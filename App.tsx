import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { controls, hasLockAccess, lockScreen, native, onHomePressed, openAccessibilitySettings } from './src/lib/native';
import { labelPrefs } from './src/components/AppIcon';
import { Onboarding } from './src/liquid/Onboarding';
import { ClassicIconContext, NotificationDotsContext, useNotificationCounts } from './src/lib/iconContext';
import { usePalette } from './src/lib/theme';
import { AppPicker, PickerRequest } from './src/screens/AppPicker';
import { Drawer } from './src/screens/Drawer';
import { HomeHandle, HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/Settings';
import { AppSheet, FolderSheet, LauncherMenu, MindfulCard, ModesSheet, NotesSheet } from './src/screens/Sheets';
import { LauncherProvider, useStore } from './src/state/store';
import { ControlCentre } from './src/liquid/ControlCentre';
import { GlassStage } from './src/liquid/Glass';
import { LiquidFolder } from './src/liquid/LiquidFolder';
import { ContextMenu, MenuTarget } from './src/liquid/ContextMenu';
import type { LibraryGroup } from './src/lib/library';
import type { AppEntry, GestureName } from './src/types';

type Overlay = 'drawer' | 'search' | 'settings' | 'notes' | 'menu' | 'modes' | 'control' | null;

function Launcher() {
  const { state, ready, appMap, launch, tap, mode } = useStore();
  const p = usePalette(state.settings, mode.accent !== state.modes[0].accent ? mode.accent : undefined);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [appSheet, setAppSheet] = useState<{ app: AppEntry; homeId?: string } | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderManage, setFolderManage] = useState<string | null>(null);
  // 0.6: an App Library group shown as a folder, and the iOS style app menu.
  const [group, setGroup] = useState<LibraryGroup | null>(null);
  const [menu, setMenu] = useState<MenuTarget>(null);
  const liquid = state.settings.look === 'liquid';
  const [picker, setPicker] = useState<PickerRequest | null>(null);
  const home = useRef<HomeHandle>(null);

  const closeAll = useCallback(() => {
    setOverlay(null);
    setAppSheet(null);
    setFolderId(null);
    setFolderManage(null);
    setPicker(null);
    setGroup(null);
    setMenu(null);
  }, []);

  // Home button while Orbit is in front: close everything, back to page one.
  useEffect(() => onHomePressed(() => {
    closeAll();
    home.current?.stopEditing();
    home.current?.resetToFirstPage();
  }), [closeAll]);

  // Back never leaves the launcher; it only closes what is open.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      home.current?.stopEditing();
      closeAll();
      return true;
    });
    return () => sub.remove();
  }, [closeAll]);

  const onGesture = useCallback(
    (g: GestureName) => {
      const action = state.settings.gestures[g];
      if (action.type !== 'none') tap('select');
      switch (action.type) {
        // 0.6: with the App Library on, "all apps" means the App Library page.
        case 'drawer': return home.current?.openLibrary() ? undefined : setOverlay('drawer');
        case 'search': return setOverlay('search');
        case 'notifications': return native.notifications();
        case 'quickSettings': return native.quickSettings();
        case 'settings': return setOverlay('settings');
        case 'notes': return setOverlay('notes');
        case 'torch': return native.torch();
        case 'focus': return setOverlay('modes');
        case 'controlCentre': return setOverlay('control');
        case 'lock': {
          if (hasLockAccess()) return lockScreen();
          Alert.alert(
            'Turn on Orbit screen lock',
            'To lock the phone with a gesture, Android needs Orbit screen lock switched on in Accessibility settings. It reads nothing on your screen.\n\nIf Android says the setting is restricted, open App info for Orbit, tap the three dots, choose "Allow restricted settings", then try again.',
            [
              { text: 'Not now', style: 'cancel' },
              { text: 'App info', onPress: () => native.appInfo('com.novasec.orbit') },
              { text: 'Open settings', onPress: () => openAccessibilitySettings() },
            ]
          );
          return;
        }
        case 'app': {
          const app = appMap.get(action.key);
          if (app) launch(app);
          return;
        }
      }
    },
    [state.settings.gestures, appMap, launch, tap]
  );

  const pick = useCallback((r: PickerRequest) => setPicker(r), []);

  // 0.4: notification dots follow the app coming back to the front, so
  // turning on access in Android settings shows dots straight away.
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setAppActive(st === 'active'));
    return () => sub.remove();
  }, []);
  const counts = useNotificationCounts(state.settings.notificationDots, appActive);
  const dots = React.useMemo(() => (counts ? { counts, showCount: state.settings.notificationCounts } : null), [counts, state.settings.notificationCounts]);
  const openAppSheet = useCallback((app: AppEntry, homeId?: string) => setAppSheet({ app, homeId }), []);
  // 0.6: a long press on an app opens the iOS style menu; More options opens the full sheet.
  const openAppMenu = useCallback((app: AppEntry, homeId?: string) => (liquid ? setMenu({ app, homeId }) : setAppSheet({ app, homeId })), [liquid]);

  // 0.8: Settings > General. Hide the status bar and the navigation bar (swipe from the edge shows them for a moment).
  const hideStatus = !!state.settings.hideStatusBar;
  const hideNav = !!state.settings.hideNavBar;
  useEffect(() => {
    if (!ready || !appActive) return;
    controls.setSystemBars(hideStatus, hideNav);
  }, [ready, hideStatus, hideNav, appActive]);
  labelPrefs.followFontSize = state.settings.labelsFollowFontSize !== false;

  if (!ready) return <View style={styles.root} />;

  return (
    <ClassicIconContext.Provider value={state.settings.classicIcons ?? 'rounded'}>
    <NotificationDotsContext.Provider value={dots}>
    <View style={styles.root}>
      <StatusBar style="light" hidden={hideStatus} />
      <GlassStage settings={state.settings}>
      <HomeScreen
        ref={home}
        onGesture={onGesture}
        onAppLongPress={openAppMenu}
        onOpenGroup={setGroup}
        onFolderOpen={setFolderId}
        onFolderLongPress={liquid ? setFolderManage : setFolderId}
        onSettings={() => setOverlay('settings')}
        onControlCentre={() => setOverlay('control')}
        onMenu={() => setOverlay('menu')}
        onSearch={() => setOverlay('search')}
        onNotes={() => setOverlay('notes')}
        onModes={() => setOverlay('modes')}
        onFocus={() => setOverlay('modes')}
      />
      {liquid ? <LiquidFolder id={folderId} group={folderId ? null : group} onClose={() => { setFolderId(null); setGroup(null); }} onManage={() => { setFolderManage(folderId); setFolderId(null); }} onAppLongPress={openAppMenu} /> : null}
      {liquid ? <ContextMenu target={menu} onClose={() => setMenu(null)} onMore={openAppSheet} onEditHome={() => home.current?.startEditing()} /> : null}
      <ControlCentre
        visible={overlay === 'control'}
        onClose={() => setOverlay(null)}
        onNotes={() => setOverlay('notes')}
        onModes={() => setOverlay('modes')}
        onSettings={() => setOverlay('settings')}
      />
      </GlassStage>
      <Drawer
        visible={overlay === 'drawer' || overlay === 'search'}
        focusSearch={overlay === 'search'}
        onClose={() => setOverlay(null)}
        p={p}
        onAppLongPress={openAppSheet}
        openSettings={() => setOverlay('settings')}
      />
      <SettingsScreen visible={overlay === 'settings'} onClose={() => setOverlay(null)} p={p} pick={pick} />
      <NotesSheet visible={overlay === 'notes'} onClose={() => setOverlay(null)} p={p} />
      <ModesSheet visible={overlay === 'modes'} onClose={() => setOverlay(null)} p={p} openSettings={() => setOverlay('settings')} />
      <LauncherMenu
        visible={overlay === 'menu'}
        onClose={() => setOverlay(null)}
        p={p}
        openSettings={() => setOverlay('settings')}
        openNotes={() => setOverlay('notes')}
        openModes={() => setOverlay('modes')}
        pick={pick}
      />
      <FolderSheet id={liquid ? folderManage : folderId} onClose={() => (liquid ? setFolderManage(null) : setFolderId(null))} p={p} onAppLongPress={openAppSheet} pick={pick} />
      <AppSheet target={appSheet} onClose={() => setAppSheet(null)} p={p} pick={pick} />
      <AppPicker req={picker} onClose={() => setPicker(null)} p={p} />
      <MindfulCard p={p} />
      {state.settings.setupDone === false ? <Onboarding /> : null}
    </View>
    </NotificationDotsContext.Provider>
    </ClassicIconContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LauncherProvider>
        <Launcher />
      </LauncherProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'transparent' },
});
