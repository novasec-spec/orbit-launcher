import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { rankMostUsed } from '../lib/mostUsed';
import { hasUsageAccess, loadApps, loadSystemUsage, native, onPackagesChanged } from '../lib/native';
import type { AppEntry, LauncherState, Mode, SystemUsage } from '../types';
import { guessSeed, initialState, migrate } from './defaults';
import { Action, reducer } from './reducer';

const STATE_KEY = 'orbit.state.v1';
const APPS_KEY = 'orbit.apps.v1';

type Store = {
  state: LauncherState;
  dispatch: React.Dispatch<Action>;
  ready: boolean;
  apps: AppEntry[];
  appMap: Map<string, AppEntry>;
  /** Apps not hidden and allowed by the active mode. */
  visibleApps: AppEntry[];
  mode: Mode;
  labelOf: (a: AppEntry) => string;
  isVisible: (key: string) => boolean;
  /** Launch with lock, mindful and budget checks. */
  launch: (a: AppEntry, opts?: { skipMindful?: boolean }) => Promise<void>;
  mindfulPending: AppEntry | null;
  clearMindful: () => void;
  tap: (kind?: 'light' | 'medium' | 'select') => void;
  refreshApps: () => Promise<void>;
  authenticate: (reason: string) => Promise<boolean>;
  /** 0.3: visible apps you use most, best first (excludes the dock). */
  mostUsed: AppEntry[];
  /** 0.3: whether Android's Usage access is on for Orbit. */
  usageAccess: boolean;
  /** 0.3: re-read Usage access and Android's app usage. */
  refreshSystemUsage: (force?: boolean) => Promise<void>;
};

const ORBIT_PKG = 'com.novasec.orbit';

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}

export function LauncherProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [ready, setReady] = useState(false);
  const [apps, setApps] = useState<AppEntry[]>([]);
  const [mindfulPending, setMindful] = useState<AppEntry | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [systemUsage, setSystemUsage] = useState<Record<string, SystemUsage> | null>(null);
  const [usageAccess, setUsageAccess] = useState(false);
  const usageLoadedAt = useRef(0);

  const refreshApps = useCallback(async () => {
    try {
      const fresh = await loadApps();
      setApps(fresh);
      AsyncStorage.setItem(APPS_KEY, JSON.stringify(fresh)).catch(() => {});
      return;
    } catch (e) {
      console.warn('loadApps failed', e);
    }
  }, []);

  // Boot: cached state and app list first (instant), then the fresh list.
  useEffect(() => {
    (async () => {
      const [rawState, rawApps] = await Promise.all([AsyncStorage.getItem(STATE_KEY), AsyncStorage.getItem(APPS_KEY)]);
      let loaded = initialState();
      try {
        loaded = migrate(rawState ? JSON.parse(rawState) : null);
      } catch {}
      dispatch({ type: 'LOAD', state: loaded });
      if (rawApps) {
        try {
          setApps(JSON.parse(rawApps));
        } catch {}
      }
      setReady(true);
      refreshApps();
    })();
  }, [refreshApps]);

  // Seed a sensible first home screen once apps are known.
  useEffect(() => {
    if (!ready || !apps.length) return;
    const { dock, home } = guessSeed(apps);
    dispatch({ type: 'SEED', dock, home });
  }, [ready, apps]);

  // Debounced persistence.
  useEffect(() => {
    if (!ready) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(STATE_KEY, JSON.stringify(state)).catch(() => {});
    }, 400);
  }, [state, ready]);

  // Live updates when apps are installed or removed.
  useEffect(() => {
    return onPackagesChanged(() => {
      refreshApps();
    });
  }, [refreshApps]);

  // Tidy references to uninstalled apps.
  useEffect(() => {
    if (!ready || !apps.length) return;
    const known = new Set(apps.map((a) => a.key));
    const referenced = new Set<string>();
    state.home.forEach((h) => h.type === 'app' && referenced.add(h.ref));
    state.modes.forEach((m) => m.dock.forEach((k) => referenced.add(k)));
    Object.values(state.folders).forEach((f) => f.apps.forEach((k) => referenced.add(k)));
    referenced.forEach((k) => {
      if (!known.has(k)) dispatch({ type: 'FORGET_APP', key: k });
    });
  }, [apps, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus session end and scheduled modes, checked every 30 s.
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      if (state.focus && now >= state.focus.endsAt) {
        dispatch({ type: 'END_FOCUS' });
        if (state.settings.haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Focus session done', 'Nice work. Your previous mode is back.');
        return;
      }
      if (state.settings.autoModes && !state.focus) {
        const h = new Date().getHours();
        const inWindow = (m: Mode) => {
          if (m.startHour == null || m.endHour == null) return false;
          return m.startHour <= m.endHour ? h >= m.startHour && h < m.endHour : h >= m.startHour || h < m.endHour;
        };
        const scheduled = state.modes.find((m) => m.id !== 'everyday' && inWindow(m));
        const target = scheduled ? scheduled.id : 'everyday';
        if (target !== state.activeMode) dispatch({ type: 'SET_MODE', id: target });
      }
    };
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [state.focus, state.settings.autoModes, state.modes, state.activeMode, state.settings.haptics]);

  // 0.3: Android's own app usage for "Most used". Re-read when Orbit comes
  // back to the front (for example after turning on Usage access).
  const useSystem = state.settings.useSystemUsage;
  const refreshSystemUsage = useCallback(
    async (force = false) => {
      const access = hasUsageAccess();
      setUsageAccess(access);
      if (!access || !useSystem) {
        setSystemUsage(null);
        return;
      }
      if (!force && Date.now() - usageLoadedAt.current < 5 * 60 * 1000) return;
      try {
        setSystemUsage(await loadSystemUsage(7));
        usageLoadedAt.current = Date.now();
      } catch (e) {
        console.warn('usage stats failed', e);
      }
    },
    [useSystem]
  );

  useEffect(() => {
    if (!ready) return;
    refreshSystemUsage(true);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refreshSystemUsage(false);
    });
    return () => sub.remove();
  }, [ready, refreshSystemUsage]);

  const appMap = useMemo(() => new Map(apps.map((a) => [a.key, a])), [apps]);
  const mode = useMemo(() => state.modes.find((m) => m.id === state.activeMode) ?? state.modes[0], [state.modes, state.activeMode]);

  const isVisible = useCallback(
    (key: string) => {
      if (state.hidden.includes(key)) return false;
      const app = appMap.get(key);
      if (mode.allow && !mode.allow.includes(key)) return false;
      if (app && mode.blockCategories.includes(app.category) && !mode.dock.includes(key)) return false;
      return true;
    },
    [state.hidden, appMap, mode]
  );

  const visibleApps = useMemo(() => apps.filter((a) => isVisible(a.key)), [apps, isVisible]);

  // 0.3: most used apps, from Orbit's own counts plus Android's usage.
  const ranked = useMemo(
    () => rankMostUsed(visibleApps.filter((a) => a.pkg !== ORBIT_PKG), state.usage, systemUsage),
    [visibleApps, state.usage, systemUsage]
  );
  const mostUsed = useMemo(() => {
    const dock = new Set(mode.dock);
    return ranked.filter((r) => !dock.has(r.app.key)).slice(0, 12).map((r) => r.app);
  }, [ranked, mode.dock]);

  // 0.3: put often used apps on the home pages by themselves. Each app is
  // added once, so one you take off stays off.
  useEffect(() => {
    if (!ready || !apps.length || !state.settings.autoAddMostUsed) return;
    if (!state.home.length && !mode.dock.length) return; // wait for the first-run layout
    const placed = new Set<string>(mode.dock);
    state.home.forEach((h) => h.type === 'app' && placed.add(h.ref));
    Object.values(state.folders).forEach((f) => f.apps.forEach((k) => placed.add(k)));
    const keys = ranked
      .slice(0, 8)
      .filter((r) => r.strong && !placed.has(r.app.key) && !state.autoAdded.includes(r.app.key))
      .slice(0, 4)
      .map((r) => r.app.key);
    if (keys.length) dispatch({ type: 'AUTO_ADD_HOME', keys });
  }, [ready, apps.length, ranked, state.settings.autoAddMostUsed, state.home, state.folders, state.autoAdded, mode.dock]);
  const labelOf = useCallback((a: AppEntry) => state.renamed[a.key] ?? a.label, [state.renamed]);

  const tap = useCallback(
    (kind: 'light' | 'medium' | 'select' = 'light') => {
      if (!state.settings.haptics) return;
      if (kind === 'select') Haptics.selectionAsync().catch(() => {});
      else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    },
    [state.settings.haptics]
  );

  const authenticate = useCallback(async (reason: string) => {
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has || !enrolled) {
        Alert.alert('No screen lock set', 'Set a fingerprint, face unlock or PIN in Android settings to use locked apps.');
        return false;
      }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel' });
      return r.success;
    } catch {
      return false;
    }
  }, []);

  const launch = useCallback(
    async (a: AppEntry, opts?: { skipMindful?: boolean }) => {
      const label = state.renamed[a.key] ?? a.label;
      if (state.locked.includes(a.key)) {
        const ok = await authenticate(`Unlock ${label}`);
        if (!ok) return;
      }
      const budget = state.budgets[a.key];
      const u = state.usage[a.key];
      const today = new Date().toISOString().slice(0, 10);
      const opensToday = u && u.day === today ? u.today : 0;
      if (!opts?.skipMindful && (state.mindful.includes(a.key) || (budget && opensToday >= budget))) {
        setMindful(a);
        return;
      }
      tap('light');
      dispatch({ type: 'RECORD_LAUNCH', key: a.key, at: Date.now() });
      await native.launch(a);
    },
    [state.renamed, state.locked, state.budgets, state.usage, state.mindful, authenticate, tap]
  );

  const value: Store = {
    state,
    dispatch,
    ready,
    apps,
    appMap,
    visibleApps,
    mode,
    labelOf,
    isVisible,
    launch,
    mindfulPending,
    clearMindful: () => setMindful(null),
    tap,
    refreshApps,
    authenticate,
    mostUsed,
    usageAccess,
    refreshSystemUsage,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
