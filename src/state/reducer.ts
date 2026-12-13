import type { Folder, GestureAction, GestureName, HomeItem, LauncherState, Mode, Note, Settings } from '../types';
import { initialState, migrate } from './defaults';

export type Action =
  | { type: 'LOAD'; state: LauncherState }
  | { type: 'SET_SETTINGS'; patch: Partial<Settings> }
  | { type: 'SET_GESTURE'; name: GestureName; action: GestureAction }
  | { type: 'SEED'; home: string[]; dock: string[] }
  | { type: 'ADD_HOME'; key: string }
  | { type: 'AUTO_ADD_HOME'; keys: string[] }
  | { type: 'REMOVE_HOME'; id: string }
  | { type: 'MOVE_HOME'; id: string; delta: number }
  /** 0.5: drag and drop. Moves an item to where another one sits. */
  | { type: 'MOVE_HOME_TO'; id: string; targetId: string }
  | { type: 'DOCK_ADD'; key: string }
  | { type: 'DOCK_REMOVE'; key: string }
  | { type: 'CREATE_FOLDER'; name: string; apps: string[]; color: string }
  | { type: 'UPDATE_FOLDER'; folder: Folder }
  | { type: 'DELETE_FOLDER'; id: string }
  | { type: 'TOGGLE_LIST'; list: 'hidden' | 'locked' | 'mindful'; key: string }
  | { type: 'RENAME'; key: string; name: string | null }
  | { type: 'SET_BUDGET'; key: string; limit: number | null }
  | { type: 'RECORD_LAUNCH'; key: string; at: number }
  | { type: 'ADD_NOTE'; text: string; at: number }
  | { type: 'TOGGLE_NOTE'; id: string }
  | { type: 'DELETE_NOTE'; id: string }
  | { type: 'SET_MODE'; id: string }
  | { type: 'UPDATE_MODE'; mode: Mode }
  | { type: 'START_FOCUS'; minutes: number; at: number }
  | { type: 'END_FOCUS' }
  | { type: 'PUSH_HISTORY'; q: string }
  | { type: 'CLEAR_HISTORY' }
  | { type: 'FORGET_APP'; key: string }
  | { type: 'SET_ONBOARDED' }
  | { type: 'RESET' }
  | { type: 'IMPORT'; state: Partial<LauncherState> };

const uid = () => Math.random().toString(36).slice(2, 10);
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

function mapActiveMode(s: LauncherState, fn: (m: Mode) => Mode): Mode[] {
  return s.modes.map((m) => (m.id === s.activeMode ? fn(m) : m));
}

export function reducer(s: LauncherState, a: Action): LauncherState {
  switch (a.type) {
    case 'LOAD':
      return a.state;
    case 'SET_SETTINGS':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'SET_GESTURE':
      return { ...s, settings: { ...s.settings, gestures: { ...s.settings.gestures, [a.name]: a.action } } };
    case 'SEED': {
      if (s.home.length || s.modes.some((m) => m.dock.length)) return s;
      const home: HomeItem[] = a.home.map((ref) => ({ id: uid(), type: 'app', ref }));
      return { ...s, home, modes: s.modes.map((m) => ({ ...m, dock: [...a.dock] })) };
    }
    case 'ADD_HOME':
      if (s.home.some((h) => h.type === 'app' && h.ref === a.key)) return s;
      return { ...s, home: [...s.home, { id: uid(), type: 'app', ref: a.key }] };
    case 'AUTO_ADD_HOME': {
      const onHome = new Set(s.home.filter((h) => h.type === 'app').map((h) => h.ref));
      const keys = a.keys.filter((k) => !onHome.has(k) && !s.autoAdded.includes(k));
      if (!keys.length) return s;
      return {
        ...s,
        home: [...s.home, ...keys.map((ref) => ({ id: uid(), type: 'app' as const, ref }))],
        autoAdded: [...s.autoAdded, ...keys],
      };
    }
    case 'REMOVE_HOME':
      return { ...s, home: s.home.filter((h) => h.id !== a.id) };
    case 'MOVE_HOME': {
      const i = s.home.findIndex((h) => h.id === a.id);
      const j = i + a.delta;
      if (i < 0 || j < 0 || j >= s.home.length) return s;
      const home = [...s.home];
      [home[i], home[j]] = [home[j], home[i]];
      return { ...s, home };
    }
    case 'MOVE_HOME_TO': {
      const i = s.home.findIndex((h) => h.id === a.id);
      const j = s.home.findIndex((h) => h.id === a.targetId);
      if (i < 0 || j < 0 || i === j) return s;
      const home = [...s.home];
      const [moved] = home.splice(i, 1);
      home.splice(j, 0, moved);
      return { ...s, home };
    }
    case 'DOCK_ADD':
      return { ...s, modes: mapActiveMode(s, (m) => (m.dock.includes(a.key) || m.dock.length >= 6 ? m : { ...m, dock: [...m.dock, a.key] })) };
    case 'DOCK_REMOVE':
      return { ...s, modes: mapActiveMode(s, (m) => ({ ...m, dock: m.dock.filter((k) => k !== a.key) })) };
    case 'CREATE_FOLDER': {
      const id = `f_${uid()}`;
      const folder: Folder = { id, name: a.name, color: a.color, apps: a.apps };
      const home = s.home.filter((h) => !(h.type === 'app' && a.apps.includes(h.ref)));
      return { ...s, folders: { ...s.folders, [id]: folder }, home: [...home, { id: uid(), type: 'folder', ref: id }] };
    }
    case 'UPDATE_FOLDER':
      return { ...s, folders: { ...s.folders, [a.folder.id]: a.folder } };
    case 'DELETE_FOLDER': {
      const folder = s.folders[a.id];
      const { [a.id]: _gone, ...rest } = s.folders;
      const home = s.home.filter((h) => !(h.type === 'folder' && h.ref === a.id));
      // Additive: apps from a deleted folder go back on the home screen.
      const back: HomeItem[] = (folder?.apps ?? []).map((ref) => ({ id: uid(), type: 'app', ref }));
      return { ...s, folders: rest, home: [...home, ...back] };
    }
    case 'TOGGLE_LIST':
      return { ...s, [a.list]: toggle(s[a.list], a.key) };
    case 'RENAME': {
      const renamed = { ...s.renamed };
      if (a.name && a.name.trim()) renamed[a.key] = a.name.trim();
      else delete renamed[a.key];
      return { ...s, renamed };
    }
    case 'SET_BUDGET': {
      const budgets = { ...s.budgets };
      if (a.limit && a.limit > 0) budgets[a.key] = a.limit;
      else delete budgets[a.key];
      return { ...s, budgets };
    }
    case 'RECORD_LAUNCH': {
      const prev = s.usage[a.key];
      const day = dayKey(a.at);
      const hours = prev ? [...prev.hours] : new Array(24).fill(0);
      hours[new Date(a.at).getHours()] += 1;
      const today = prev && prev.day === day ? prev.today + 1 : 1;
      return { ...s, usage: { ...s.usage, [a.key]: { count: (prev?.count ?? 0) + 1, last: a.at, hours, today, day } } };
    }
    case 'ADD_NOTE': {
      const note: Note = { id: uid(), text: a.text.trim(), at: a.at, done: false };
      if (!note.text) return s;
      return { ...s, notes: [note, ...s.notes].slice(0, 200) };
    }
    case 'TOGGLE_NOTE':
      return { ...s, notes: s.notes.map((n) => (n.id === a.id ? { ...n, done: !n.done } : n)) };
    case 'DELETE_NOTE':
      return { ...s, notes: s.notes.filter((n) => n.id !== a.id) };
    case 'SET_MODE':
      return s.modes.some((m) => m.id === a.id) ? { ...s, activeMode: a.id } : s;
    case 'UPDATE_MODE':
      return { ...s, modes: s.modes.map((m) => (m.id === a.mode.id ? a.mode : m)) };
    case 'START_FOCUS': {
      const study = s.modes.find((m) => m.id === 'study') ? 'study' : s.activeMode;
      return { ...s, focus: { endsAt: a.at + a.minutes * 60_000, minutes: a.minutes, prevMode: s.activeMode }, activeMode: study };
    }
    case 'END_FOCUS':
      return s.focus ? { ...s, activeMode: s.focus.prevMode, focus: null } : s;
    case 'PUSH_HISTORY': {
      const q = a.q.trim();
      if (!q) return s;
      return { ...s, searchHistory: [q, ...s.searchHistory.filter((x) => x !== q)].slice(0, 12) };
    }
    case 'CLEAR_HISTORY':
      return { ...s, searchHistory: [] };
    case 'FORGET_APP': {
      // Called when an app is uninstalled: tidy every place that refers to it.
      const k = a.key;
      const folders: typeof s.folders = {};
      for (const [id, f] of Object.entries(s.folders)) folders[id] = { ...f, apps: f.apps.filter((x) => x !== k) };
      return {
        ...s,
        home: s.home.filter((h) => !(h.type === 'app' && h.ref === k)),
        folders,
        modes: s.modes.map((m) => ({ ...m, dock: m.dock.filter((x) => x !== k), allow: m.allow ? m.allow.filter((x) => x !== k) : null })),
      };
    }
    case 'SET_ONBOARDED':
      return { ...s, onboarded: true };
    case 'RESET':
      return { ...initialState(), onboarded: true };
    case 'IMPORT':
      return migrate({ ...a.state });
    default:
      return s;
  }
}
