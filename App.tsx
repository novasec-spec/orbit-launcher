import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { native, onHomePressed } from './src/lib/native';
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
import type { AppEntry, GestureName } from './src/types';

type Overlay = 'drawer' | 'search' | 'settings' | 'notes' | 'menu' | 'modes' | 'control' | null;

function Launcher() {
  const { state, ready, appMap, launch, tap, mode } = useStore();
  const p = usePalette(state.settings, mode.accent !== state.modes[0].accent ? mode.accent : undefined);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [appSheet, setAppSheet] = useState<{ app: AppEntry; homeId?: string } | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderManage, setFolderManage] = useState<string | null>(null);
  const liquid = state.settings.look === 'liquid';
  const [picker, setPicker] = useState<PickerRequest | null>(null);
  const home = useRef<HomeHandle>(null);

  const closeAll = useCallback(() => {
    setOverlay(null);
    setAppSheet(null);
    setFolderId(null);
    setFolderManage(null);
    setPicker(null);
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
        case 'drawer': return setOverlay('drawer');
        case 'search': return setOverlay('search');
        case 'notifications': return native.notifications();
        case 'quickSettings': return native.quickSettings();
        case 'settings': return setOverlay('settings');
        case 'notes': return setOverlay('notes');
        case 'torch': return native.torch();
        case 'focus': return setOverlay('modes');
        case 'controlCentre': return setOverlay('control');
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
  const openAppSheet = useCallback((app: AppEntry, homeId?: string) => setAppSheet({ app, homeId }), []);

  if (!ready) return <View style={styles.root} />;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <GlassStage settings={state.settings}>
      <HomeScreen
        ref={home}
        onGesture={onGesture}
        onAppLongPress={openAppSheet}
        onFolderOpen={setFolderId}
        onFolderLongPress={liquid ? setFolderManage : setFolderId}
        onControlCentre={() => setOverlay('control')}
        onMenu={() => setOverlay('menu')}
        onSearch={() => setOverlay('search')}
        onNotes={() => setOverlay('notes')}
        onModes={() => setOverlay('modes')}
        onFocus={() => setOverlay('modes')}
      />
      {liquid ? <LiquidFolder id={folderId} onClose={() => setFolderId(null)} onManage={() => { setFolderManage(folderId); setFolderId(null); }} onAppLongPress={openAppSheet} /> : null}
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
    </View>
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
