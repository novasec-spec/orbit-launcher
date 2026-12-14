import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Button, Chips, Field, Row, SectionTitle, Sheet, Stepper, SwitchRow } from '../components/ui';
import { clearIcons, controls, hasLockAccess, hasNative, hasNotificationAccess, native, openAccessibilitySettings, openNotificationAccess, openUsageAccess } from '../lib/native';
import { ACCENTS, Palette } from '../lib/theme';
import { SCENES, WALLPAPERS } from '../liquid/wallpapers';
import { useStore } from '../state/store';
import type { ClassicIconStyle, DrawerBackground, GestureAction, GestureName, Mode, PageOneWidgets, QcExtra, SceneId, Settings, TodayWidget, WeatherCity } from '../types';
import { searchCities } from '../lib/weather';
import type { PickerRequest } from './AppPicker';

const GESTURES: Array<{ name: GestureName; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
  { name: 'swipeUp', label: 'Swipe up', icon: 'arrow-up-outline' },
  { name: 'swipeDown', label: 'Swipe down', icon: 'arrow-down-outline' },
  { name: 'doubleTap', label: 'Double tap', icon: 'finger-print-outline' },
  { name: 'swipeLeftEdge', label: 'Swipe in from left edge', icon: 'arrow-forward-outline' },
  { name: 'twoFingerUp', label: 'Two-finger swipe up', icon: 'hand-left-outline' },
];

const ACTIONS: Array<{ value: GestureAction['type']; label: string }> = [
  { value: 'none', label: 'Nothing' },
  { value: 'drawer', label: 'App drawer' },
  { value: 'search', label: 'Search' },
  { value: 'notifications', label: 'Notifications' },
  { value: 'quickSettings', label: 'Quick settings' },
  { value: 'notes', label: 'Notes' },
  { value: 'torch', label: 'Torch' },
  { value: 'focus', label: 'Modes and focus' },
  { value: 'controlCentre', label: 'Control Centre' },
  { value: 'lock', label: 'Lock the screen' },
  { value: 'settings', label: 'Orbit settings' },
  { value: 'app', label: 'Open an app' },
];

const CATEGORIES = ['social', 'media', 'games', 'news', 'work', 'maps', 'other'];

export function SettingsScreen({ visible, onClose, p, pick }: { visible: boolean; onClose: () => void; p: Palette; pick: (r: PickerRequest) => void }) {
  const { state, dispatch, apps, appMap, labelOf, refreshApps, authenticate, usageAccess, refreshSystemUsage, mostUsed } = useStore();
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'SET_SETTINGS', patch });
  // 0.4: re-read Android permissions when coming back from Android settings.
  const [, bump] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && bump((n) => n + 1));
    return () => sub.remove();
  }, []);
  const notifAccess = hasNotificationAccess();
  const lockAccess = hasLockAccess();
  const usesLock = Object.values(s.gestures).some((g) => g.type === 'lock');
  const [openGesture, setOpenGesture] = useState<GestureName | null>(null);
  const [openMode, setOpenMode] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const device = native.deviceInfo();
  const isDefault = native.isDefault();

  const unused = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
    return apps.filter((a) => !a.system && (state.usage[a.key]?.last ?? 0) < cutoff && a.installedAt > 0 && a.installedAt < cutoff).slice(0, 15);
  }, [apps, state.usage]);

  const names = (keys: string[]) => keys.map((k) => (appMap.get(k) ? labelOf(appMap.get(k)!) : null)).filter(Boolean).join(', ') || 'None';
  const actionLabel = (a: GestureAction) => (a.type === 'app' ? `Open ${appMap.get(a.key) ? labelOf(appMap.get(a.key)!) : 'app'}` : ACTIONS.find((x) => x.value === a.type)?.label ?? a.type);

  const setGesture = (name: GestureName, type: GestureAction['type']) => {
    if (type === 'app') {
      pick({ title: `${GESTURES.find((g) => g.name === name)?.label} opens`, multi: false, onDone: ([key]) => key && dispatch({ type: 'SET_GESTURE', name, action: { type: 'app', key } }) });
    } else dispatch({ type: 'SET_GESTURE', name, action: { type } as GestureAction });
  };

  const updateMode = (m: Mode, patch: Partial<Mode>) => dispatch({ type: 'UPDATE_MODE', mode: { ...m, ...patch } });

  const exportBackup = async () => {
    const { usage, ...rest } = state;
    const json = JSON.stringify({ orbitBackup: 1, ...rest }, null, 1);
    await Clipboard.setStringAsync(json);
    Share.share({ message: json, title: 'Orbit backup' }).catch(() => {});
  };

  const importBackup = () => {
    try {
      const data = JSON.parse(importText);
      if (!data || data.orbitBackup !== 1) throw new Error('This is not an Orbit backup.');
      dispatch({ type: 'IMPORT', state: { ...data, usage: state.usage } });
      setImportText('');
      setShowImport(false);
      Alert.alert('Backup restored');
    } catch (e: any) {
      Alert.alert('Could not import', String(e?.message ?? e));
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} p={p} title="Orbit settings" full>
      {!hasNative ? (
        <Row p={p} icon="alert-circle-outline" title="Preview mode" subtitle="You are running without the native module, so a demo app list is shown. Install the Orbit APK to use your real apps." />
      ) : !isDefault ? (
        <Row p={p} icon="home-outline" title="Set Orbit as default home app" subtitle="Android asks which home app to use" onPress={native.homeSettings} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />
      ) : (
        <Row p={p} icon="checkmark-circle-outline" title="Orbit is your home app" />
      )}

      <SectionTitle p={p}>General</SectionTitle>
      <SwitchRow p={p} icon="remove-outline" title="Hide navigation bar" subtitle="More room for home. Swipe up from the bottom edge to see it for a moment." value={s.hideNavBar ?? false} onChange={(hideNavBar) => set({ hideNavBar })} />
      <SwitchRow p={p} icon="phone-portrait-outline" title="Hide status bar" subtitle="Hides the time and icons at the top while you're on home" value={s.hideStatusBar ?? false} onChange={(hideStatusBar) => set({ hideStatusBar })} />
      <SwitchRow p={p} icon="grid-outline" title="Auto arrange home screen" subtitle="Folders first, then every app A to Z. New apps show up by themselves. Turn off to arrange by hand again." value={s.autoArrange ?? false} onChange={(autoArrange) => set({ autoArrange })} />
      <SwitchRow p={p} icon="water-outline" title="Blur effect" subtitle="Live blur behind glass. Off is lighter and smoother on older phones." value={s.blurEffect ?? true} onChange={(blurEffect) => set({ blurEffect })} />
      <SwitchRow p={p} icon="text-outline" title="Flexible text size" subtitle="App names follow Android's font size" value={s.labelsFollowFontSize ?? true} onChange={(labelsFollowFontSize) => set({ labelsFollowFontSize })} />
      <Row p={p} icon="sparkles-outline" title="Run setup again" subtitle="Wallpaper, default home app and permissions" onPress={() => { onClose(); set({ setupDone: false }); }} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />

      <SectionTitle p={p}>Themes</SectionTitle>
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 6 }}>Sets the wallpaper, light or dark, and the accent colour in one tap.</Text>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', paddingVertical: 10 }}>
        {THEMES.map((th) => {
          const scene = SCENES.find((w) => w.id === th.wallpaper);
          const on = s.wallpaper === th.wallpaper && s.accent === th.accent && s.theme === th.theme;
          return (
            <Pressable key={th.name} onPress={() => set({ wallpaper: th.wallpaper, theme: th.theme, accent: th.accent })} style={[liquidStyles.wp, { borderColor: on ? p.accent : p.border }]} accessibilityLabel={`${th.name} theme`}>
              {scene ? <Image source={scene.thumb} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
              <View style={{ position: 'absolute', top: 6, right: 6, width: 12, height: 12, borderRadius: 6, backgroundColor: th.accent, borderWidth: 1, borderColor: '#fff' }} />
              <Text style={liquidStyles.wpName}>{th.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <SectionTitle p={p}>Look</SectionTitle>
      {/* 0.6: the iOS style look is the only one, so the Liquid / Classic switch is gone. */}
      <>
          <Text style={{ color: p.textDim, fontSize: 12, marginTop: 6 }}>Wallpaper. Orbit's own wallpapers let the glass blur properly. With your phone's wallpaper the glass is frosted instead.</Text>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', paddingVertical: 10 }}>
            <Pressable onPress={() => set({ wallpaper: 'system' })} style={[liquidStyles.wp, { borderColor: s.wallpaper === 'system' ? p.accent : p.border, alignItems: 'center', justifyContent: 'center', backgroundColor: p.dark ? '#ffffff10' : '#00000008' }]} accessibilityLabel="Phone wallpaper">
              <Ionicons name="phone-portrait-outline" size={20} color={p.text} />
              <Text style={{ color: p.text, fontSize: 10, marginTop: 4 }}>Phone</Text>
            </Pressable>
            {SCENES.map((w) => (
              <Pressable key={w.id} onPress={() => set({ wallpaper: w.id })} style={[liquidStyles.wp, { borderColor: s.wallpaper === w.id ? p.accent : p.border }]} accessibilityLabel={`${w.name} wallpaper`}>
                <Image source={w.thumb} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <Text style={liquidStyles.wpName}>{w.name}</Text>
              </Pressable>
            ))}
            {WALLPAPERS.map((w) => (
              <Pressable key={w.id} onPress={() => set({ wallpaper: w.id })} style={[liquidStyles.wp, { borderColor: s.wallpaper === w.id ? p.accent : p.border }]} accessibilityLabel={`${w.name} wallpaper`}>
                {w.layers.map((l, i) => (
                  <LinearGradient key={i} colors={l.colors} start={l.start} end={l.end} style={StyleSheet.absoluteFill} />
                ))}
                <Text style={liquidStyles.wpName}>{w.name}</Text>
              </Pressable>
            ))}
          </View>
          <SwitchRow p={p} icon="swap-horizontal-outline" title="Slide wallpaper with pages" subtitle="The picture wallpapers move a little as you swipe between home pages" value={s.parallax} onChange={(parallax) => set({ parallax })} />
          <Stepper p={p} icon="water-outline" title="Glass strength" value={s.glass} min={0.2} max={1} step={0.1} format={(v) => `${Math.round(v * 100)}%`} onChange={(glass) => set({ glass })} />
          <SwitchRow p={p} icon="apps-outline" title="Widgets on page one" subtitle="Two small widgets at the top of page one. Pick the pair below." value={s.showWidgets} onChange={(showWidgets) => set({ showWidgets })} />
          {s.showWidgets ? (
            <Chips<PageOneWidgets>
              p={p}
              value={s.pageOneWidgets ?? 'calendar-battery'}
              onChange={(pageOneWidgets) => set({ pageOneWidgets })}
              options={[
                { value: 'calendar-battery', label: 'Calendar + battery', icon: 'calendar-outline' },
                { value: 'clock-battery', label: 'Clock + battery', icon: 'time-outline' },
                { value: 'calendar-clock', label: 'Calendar + clock', icon: 'calendar-number-outline' },
                { value: 'month-clock', label: 'Month + clock', icon: 'calendar-clear-outline' },
                { value: 'month-battery', label: 'Month + battery', icon: 'grid-outline' },
              ]}
            />
          ) : null}
          <SwitchRow p={p} icon="today-outline" title="Today view" subtitle="Swipe right from page one for the time, search, suggestions, notes and focus" value={s.showTodayView ?? true} onChange={(showTodayView) => set({ showTodayView })} />
          {(s.showTodayView ?? true) ? (
            <TodayWidgetList p={p} value={s.todayWidgets ?? []} onChange={(todayWidgets) => set({ todayWidgets })} />
          ) : null}
          <SwitchRow p={p} icon="file-tray-stacked-outline" title="App Library" subtitle="Swipe left past your last page, or up from home, to see every app sorted into groups" value={s.showAppLibrary ?? true} onChange={(showAppLibrary) => set({ showAppLibrary })} />
          <SwitchRow p={p} icon="options-outline" title="Quick Controls" subtitle={s.qcSwipeFrom === 'anywhere' ? 'Swipe down anywhere on the home screen' : 'Swipe down on the right half of the home screen'} value={s.controlCentre} onChange={(controlCentre) => set({ controlCentre })} />
          <Text style={{ color: p.textDim, fontSize: 12 }}>Long press an app for its menu, or long press empty space to edit the home screen. Icons wobble, you can drag one to a new spot (let go at the edge to move it to the next page), and the minus button takes it off.</Text>
      </>
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 8 }}>App icons. White squares and circles behind icons are swapped for a tile that suits the app.</Text>
      <Chips<ClassicIconStyle>
        p={p}
        value={s.classicIcons ?? 'rounded'}
        onChange={(classicIcons) => set({ classicIcons })}
        options={[
          { value: 'rounded', label: 'Tinted tiles', icon: 'square-outline' },
          { value: 'colour', label: 'Colour tiles', icon: 'color-palette-outline' },
          { value: 'original', label: 'As the app made it', icon: 'ellipse-outline' },
        ]}
      />
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 8 }}>App drawer background</Text>
      <Chips<DrawerBackground>
        p={p}
        value={s.drawerBackground ?? 'blur'}
        onChange={(drawerBackground) => set({ drawerBackground })}
        options={[
          { value: 'blur', label: 'Blurred wallpaper', icon: 'water-outline' },
          { value: 'solid', label: 'Solid', icon: 'square' },
          { value: 'glass', label: 'See-through', icon: 'eye-outline' },
        ]}
      />

      <SectionTitle p={p}>Quick Controls</SectionTitle>
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 6 }}>Background</Text>
      <Chips<Settings['qcBackground']>
        p={p}
        value={s.qcBackground ?? 'blur'}
        onChange={(qcBackground) => set({ qcBackground })}
        options={[
          { value: 'blur', label: 'Glass', icon: 'water-outline' },
          { value: 'dark', label: 'Dark', icon: 'moon-outline' },
          { value: 'clear', label: 'Clear', icon: 'eye-outline' },
        ]}
      />
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 8 }}>Tile style</Text>
      <Chips<Settings['qcTiles']>
        p={p}
        value={s.qcTiles ?? 'glass'}
        onChange={(qcTiles) => set({ qcTiles })}
        options={[
          { value: 'glass', label: 'Glass', icon: 'square-outline' },
          { value: 'solid', label: 'Solid', icon: 'square' },
        ]}
      />
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 8 }}>Swipe down from</Text>
      <Chips<Settings['qcSwipeFrom']>
        p={p}
        value={s.qcSwipeFrom ?? 'right'}
        onChange={(qcSwipeFrom) => set({ qcSwipeFrom })}
        options={[
          { value: 'right', label: 'Right half', icon: 'arrow-down-outline' },
          { value: 'anywhere', label: 'Anywhere', icon: 'swap-vertical-outline' },
        ]}
      />
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 8 }}>Custom controls. Tap to add or take off, up to 8.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 }}>
        {QC_EXTRAS.map((x) => {
          const list = s.qcExtras ?? [];
          const on = list.includes(x.id);
          return (
            <Pressable
              key={x.id}
              onPress={() => set({ qcExtras: on ? list.filter((y) => y !== x.id) : [...list, x.id].slice(0, 8) })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: on ? p.accent : p.border, backgroundColor: on ? p.accent + '22' : 'transparent' }}
              accessibilityState={{ selected: on }}
            >
              <Ionicons name={on ? 'checkmark-circle' : x.icon} size={16} color={on ? p.accent : p.textDim} />
              <Text style={{ color: p.text, fontSize: 13 }}>{x.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {!controls.canWriteSettings() ? (
        <Row p={p} icon="sunny-outline" title="Allow brightness and rotation" subtitle="Turn on Modify system settings for Orbit so the brightness slider and rotation lock work" onPress={() => controls.openWriteSettings()} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />
      ) : null}
      <Text style={{ color: p.textDim, fontSize: 12 }}>Android doesn't let apps switch Wi-Fi, mobile data, airplane mode or screen recording on and off, so those buttons open the phone's own setting or quick settings.</Text>

      <SectionTitle p={p}>Weather</SectionTitle>
      <WeatherSettings p={p} city={s.weatherCity ?? null} unit={s.weatherUnit ?? 'c'} onCity={(weatherCity) => set({ weatherCity })} onUnit={(weatherUnit) => set({ weatherUnit })} />

      <SectionTitle p={p}>Most used apps</SectionTitle>
      <SwitchRow p={p} icon="flame-outline" title="Suggestions widget" subtitle={(s.showTodayView ?? true) ? 'Your most used apps at the top of the Today view' : 'A row on page one that fills itself with the apps you open most'} value={s.showMostUsed} onChange={(showMostUsed) => set({ showMostUsed })} />
      <SwitchRow p={p} icon="add-circle-outline" title="Add often used apps to home" subtitle="Orbit puts an app you use a lot on your home pages by itself. If you take it off, it stays off." value={s.autoAddMostUsed} onChange={(autoAddMostUsed) => set({ autoAddMostUsed })} />
      {hasNative ? (
        usageAccess ? (
          <SwitchRow p={p} icon="analytics-outline" title="Count Android's app usage" subtitle="Also uses the last week of usage from Android, not only opens from Orbit" value={s.useSystemUsage} onChange={(useSystemUsage) => { set({ useSystemUsage }); setTimeout(() => refreshSystemUsage(true), 0); }} />
        ) : (
          <Row p={p} icon="analytics-outline" title="Turn on Usage access" subtitle="Lets Most used know your favourite apps from day one. In the list, pick Orbit and switch it on." onPress={() => openUsageAccess()} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />
        )
      ) : null}
      <Text style={{ color: p.textDim, fontSize: 12, marginTop: 4 }}>
        {mostUsed.length ? `Right now: ${mostUsed.slice(0, 5).map((a) => labelOf(a)).join(', ')}` : 'Open a few apps from Orbit and they show up here.'}
      </Text>

      <SectionTitle p={p}>Notification badges</SectionTitle>
      <SwitchRow p={p} icon="notifications-outline" title="Dots on app icons" subtitle="A red dot on apps that have notifications waiting" value={s.notificationDots} onChange={(notificationDots) => set({ notificationDots })} />
      {s.notificationDots ? (
        <SwitchRow p={p} icon="keypad-outline" title="Show the number" subtitle="Shows how many, not only a dot" value={s.notificationCounts} onChange={(notificationCounts) => set({ notificationCounts })} />
      ) : null}
      {hasNative && s.notificationDots && !notifAccess ? (
        <Row p={p} icon="key-outline" title="Turn on Notification access" subtitle="Pick Orbit and switch it on. Orbit only counts notifications per app and reads nothing in them. If Android says it's restricted, open Orbit's App info, tap the three dots and allow restricted settings." onPress={() => openNotificationAccess()} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />
      ) : null}

      <SectionTitle p={p}>Appearance</SectionTitle>
      <Chips p={p} value={s.theme} onChange={(theme) => set({ theme })} options={[{ value: 'system', label: 'System', icon: 'phone-portrait-outline' }, { value: 'light', label: 'Light', icon: 'sunny-outline' }, { value: 'dark', label: 'Dark', icon: 'moon-outline' }]} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', paddingVertical: 8 }}>
        {ACCENTS.map((c) => (
          <Pressable key={c} onPress={() => set({ accent: c })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: s.accent === c ? 3 : 0, borderColor: p.text }} accessibilityLabel={`Accent ${c}`} />
        ))}
      </View>
      <Stepper p={p} icon="contrast-outline" title="Dim wallpaper" value={s.wallpaperDim} min={0} max={0.7} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(wallpaperDim) => set({ wallpaperDim })} />
      <Stepper p={p} icon="resize-outline" title="Icon size" value={s.iconScale} min={0.7} max={1.3} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(iconScale) => set({ iconScale })} />
      <SwitchRow p={p} icon="text-outline" title="Show app labels" value={s.showLabels} onChange={(showLabels) => set({ showLabels })} />
      <SwitchRow p={p} icon="pulse-outline" title="Haptic feedback" value={s.haptics} onChange={(haptics) => set({ haptics })} />
      <SwitchRow p={p} icon="speedometer-outline" title="Low-end mode" subtitle="Renders fewer items off screen for older phones" value={s.lowEnd} onChange={(lowEnd) => set({ lowEnd })} />
      <SwitchRow p={p} icon="contrast-outline" title="Reduce motion" subtitle="Folders, menus and the app list open with a short fade, no bounce" value={s.reduceMotion ?? false} onChange={(reduceMotion) => set({ reduceMotion })} />

      <SectionTitle p={p}>Home and dock</SectionTitle>
      <Stepper p={p} icon="grid-outline" title="Columns" value={s.columns} min={3} max={7} onChange={(columns) => set({ columns })} />
      <Stepper p={p} icon="reorder-four-outline" title="Rows per page" value={s.rows} min={2} max={8} onChange={(rows) => set({ rows })} />
      <SwitchRow p={p} icon="time-outline" title="Clock, date and chips" value={s.showClock} onChange={(showClock) => set({ showClock })} />
      <SwitchRow p={p} icon="battery-half-outline" title="Battery chip" value={s.showBattery} onChange={(showBattery) => set({ showBattery })} />
      <SwitchRow p={p} icon="bulb-outline" title="Smart suggestions" subtitle="Learns which apps you use at each hour, on this phone only" value={s.showSuggestions} onChange={(showSuggestions) => set({ showSuggestions })} />
      <SwitchRow p={p} icon="create-outline" title="Notes card" value={s.showNotesCard} onChange={(showNotesCard) => set({ showNotesCard })} />
      <SwitchRow p={p} icon="search-outline" title="Search bar above dock" value={s.showDockSearch} onChange={(showDockSearch) => set({ showDockSearch })} />
      <SwitchRow p={p} icon="lock-closed-outline" title="Lock layout" value={s.lockLayout} onChange={(lockLayout) => set({ lockLayout })} />

      <SectionTitle p={p}>Gestures</SectionTitle>
      {hasNative && usesLock && !lockAccess ? (
        <Row p={p} icon="lock-closed-outline" title="Turn on Orbit screen lock" subtitle="Needed for the lock gesture. In Accessibility settings, pick Orbit screen lock and switch it on. It reads nothing on your screen." onPress={() => openAccessibilitySettings()} right={<Ionicons name="chevron-forward" size={20} color={p.textDim} />} />
      ) : null}
      {GESTURES.map((g) => (
        <View key={g.name}>
          <Row p={p} icon={g.icon} title={g.label} subtitle={actionLabel(s.gestures[g.name])} onPress={() => setOpenGesture(openGesture === g.name ? null : g.name)} right={<Ionicons name={openGesture === g.name ? 'chevron-up' : 'chevron-down'} size={20} color={p.textDim} />} />
          {openGesture === g.name ? <Chips p={p} value={s.gestures[g.name].type} onChange={(t) => setGesture(g.name, t)} options={ACTIONS} /> : null}
        </View>
      ))}
      <Text style={{ color: p.textDim, fontSize: 12 }}>{s.look === 'liquid' ? 'Long press empty space edits the home screen; the Add button there opens the Orbit menu.' : 'Long press empty space always opens the Orbit menu.'}</Text>

      <SectionTitle p={p}>Modes</SectionTitle>
      <SwitchRow p={p} icon="calendar-outline" title="Switch modes by schedule" subtitle="Uses each mode's hours below" value={s.autoModes} onChange={(autoModes) => set({ autoModes })} />
      {state.modes.map((m) => (
        <View key={m.id}>
          <Row p={p} icon={m.icon} title={m.name} subtitle={m.blockCategories.length ? `Hides ${m.blockCategories.join(', ')}` : 'Shows everything'} onPress={() => setOpenMode(openMode === m.id ? null : m.id)} right={<Ionicons name={openMode === m.id ? 'chevron-up' : 'chevron-down'} size={20} color={p.textDim} />} />
          {openMode === m.id ? (
            <View style={{ paddingLeft: 30 }}>
              <Text style={{ color: p.textDim, marginTop: 4 }}>Hide these kinds of apps</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 }}>
                {CATEGORIES.map((c) => {
                  const on = m.blockCategories.includes(c);
                  return (
                    <Pressable key={c} onPress={() => updateMode(m, { blockCategories: on ? m.blockCategories.filter((x) => x !== c) : [...m.blockCategories, c] })} style={{ borderWidth: 1, borderColor: on ? p.danger : p.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                      <Text style={{ color: on ? p.danger : p.text }}>{c}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Row p={p} icon="checkmark-done-outline" title="Only allow these apps" subtitle={m.allow ? names(m.allow) : 'Off, category rules apply'} onPress={() => pick({ title: `${m.name}: allowed apps`, multi: true, initial: m.allow ?? [], confirmLabel: 'Save', onDone: (keys) => updateMode(m, { allow: keys.length ? keys : null }) })} />
              <Row p={p} icon="albums-outline" title="Dock apps" subtitle={names(m.dock)} onPress={() => pick({ title: `${m.name} dock (up to 6)`, multi: true, initial: m.dock, confirmLabel: 'Save', onDone: (keys) => updateMode(m, { dock: keys.slice(0, 6) }) })} />
              {m.id !== 'everyday' ? (
                <>
                  <Stepper p={p} icon="play-outline" title="Starts at" value={m.startHour ?? 0} min={0} max={23} format={(v) => `${v}:00`} onChange={(startHour) => updateMode(m, { startHour })} />
                  <Stepper p={p} icon="stop-outline" title="Ends at" value={m.endHour ?? 0} min={0} max={23} format={(v) => `${v}:00`} onChange={(endHour) => updateMode(m, { endHour })} />
                </>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}

      <SectionTitle p={p}>Privacy</SectionTitle>
      <Row p={p} icon="eye-off-outline" title="Hidden apps" subtitle={names(state.hidden)} onPress={async () => {
        if (state.hidden.length && !(await authenticate('Show hidden apps'))) return;
        pick({ title: 'Hidden apps', multi: true, includeHidden: true, initial: state.hidden, confirmLabel: 'Save', onDone: (keys) => {
          state.hidden.filter((k) => !keys.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'hidden', key: k }));
          keys.filter((k) => !state.hidden.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'hidden', key: k }));
        } });
      }} />
      <Row p={p} icon="lock-closed-outline" title="Locked apps" subtitle={names(state.locked)} onPress={async () => {
        if (state.locked.length && !(await authenticate('Change locked apps'))) return;
        pick({ title: 'Locked apps', multi: true, initial: state.locked, confirmLabel: 'Save', onDone: (keys) => {
          state.locked.filter((k) => !keys.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'locked', key: k }));
          keys.filter((k) => !state.locked.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'locked', key: k }));
        } });
      }} />
      <Text style={{ color: p.textDim, marginTop: 6 }}>Private phrase: type it in search to open hidden apps after your fingerprint.</Text>
      <Field p={p} value={s.vaultPhrase} onChangeText={(vaultPhrase) => set({ vaultPhrase })} placeholder="vault" />

      <SectionTitle p={p}>Wellbeing</SectionTitle>
      <Row p={p} icon="leaf-outline" title="Mindful launch apps" subtitle={names(state.mindful)} onPress={() => pick({ title: 'Pause before opening', multi: true, initial: state.mindful, confirmLabel: 'Save', onDone: (keys) => {
        state.mindful.filter((k) => !keys.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'mindful', key: k }));
        keys.filter((k) => !state.mindful.includes(k)).forEach((k) => dispatch({ type: 'TOGGLE_LIST', list: 'mindful', key: k }));
      } })} />
      <Stepper p={p} icon="timer-outline" title="Pause length" value={s.mindfulSeconds} min={2} max={15} format={(v) => `${v} s`} onChange={(mindfulSeconds) => set({ mindfulSeconds })} />
      <Text style={{ color: p.textDim, marginTop: 6 }}>Apps you have not opened from Orbit in 30 days</Text>
      {unused.length === 0 ? <Text style={{ color: p.textDim, fontSize: 13 }}>Nothing yet. Orbit starts counting from today.</Text> : null}
      {unused.map((a) => (
        <Row key={a.key} p={p} icon="trash-outline" title={labelOf(a)} subtitle="Tap to uninstall, Android asks you to confirm" onPress={() => native.uninstall(a.pkg)} />
      ))}

      <SectionTitle p={p}>Developer</SectionTitle>
      <SwitchRow p={p} icon="code-slash-outline" title="Developer row on home" subtitle="Termux, Expo Go and GitHub when installed" value={s.showDevRow} onChange={(showDevRow) => set({ showDevRow })} />
      {device ? <Row p={p} icon="hardware-chip-outline" title={`${device.manufacturer} ${device.model}`} subtitle={`Android ${device.release}, API ${device.sdkInt}, ${device.abi}`} onPress={() => Clipboard.setStringAsync(`${device.manufacturer} ${device.model}, Android ${device.release} (API ${device.sdkInt}), ${device.abi}`)} right={<Ionicons name="copy-outline" size={18} color={p.textDim} />} /> : null}
      <Row p={p} icon="construct-outline" title="Developer options" onPress={() => native.systemSettings('android.settings.APPLICATION_DEVELOPMENT_SETTINGS')} />
      <Row p={p} icon="refresh-outline" title="Reload app list and icons" onPress={async () => { await clearIcons(); await refreshApps(); Alert.alert('Reloaded', `${apps.length} apps found.`); }} />

      <SectionTitle p={p}>Backup</SectionTitle>
      <Row p={p} icon="share-outline" title="Export setup" subtitle="Copies a backup and opens the share sheet" onPress={exportBackup} />
      <Row p={p} icon="download-outline" title="Import setup" onPress={() => setShowImport(!showImport)} />
      {showImport ? (
        <View>
          <Field p={p} value={importText} onChangeText={setImportText} placeholder="Paste an Orbit backup here" />
          <Button p={p} title="Restore backup" icon="checkmark" onPress={importBackup} />
        </View>
      ) : null}
      <Row
        p={p}
        icon="refresh-circle-outline"
        danger
        title="Reset Orbit"
        subtitle="Restores default layout and settings"
        onPress={() =>
          Alert.alert('Reset Orbit?', 'Your home screen, folders, modes, notes and settings go back to defaults.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Reset', style: 'destructive', onPress: () => dispatch({ type: 'RESET' }) },
          ])
        }
      />

      <SectionTitle p={p}>About</SectionTitle>
      <Row p={p} icon="planet-outline" title="Orbit launcher 0.8.0" subtitle={`${apps.length} apps · no ads, no analytics. Only the weather city you pick is sent to Open-Meteo.`} />
    </Sheet>
  );
}

const liquidStyles = StyleSheet.create({
  wp: { width: 58, height: 92, borderRadius: 14, borderWidth: 2, overflow: 'hidden', justifyContent: 'flex-end' },
  wpName: { color: '#fff', fontSize: 10, fontWeight: '600', textAlign: 'center', paddingBottom: 5, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
});

/** 0.7: which widgets the Today view shows, and in what order. */
const THEMES: Array<{ name: string; wallpaper: SceneId; theme: Settings['theme']; accent: string }> = [
  { name: 'Midnight', wallpaper: 'nebula', theme: 'dark', accent: '#0A84FF' },
  { name: 'Aurora', wallpaper: 'aurora-lake', theme: 'dark', accent: '#BF5AF2' },
  { name: 'Savanna', wallpaper: 'savanna', theme: 'dark', accent: '#FFD60A' },
  { name: 'Lagoon', wallpaper: 'lagoon', theme: 'light', accent: '#64D2FF' },
  { name: 'Dunes', wallpaper: 'dunes', theme: 'light', accent: '#FF9F0A' },
  { name: 'Pines', wallpaper: 'pines', theme: 'light', accent: '#30D158' },
];

const QC_EXTRAS: Array<{ id: QcExtra; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
  { id: 'camera', label: 'Camera', icon: 'camera-outline' },
  { id: 'calculator', label: 'Calculator', icon: 'calculator-outline' },
  { id: 'settings', label: 'Orbit settings', icon: 'settings-outline' },
  { id: 'record', label: 'Screen record', icon: 'radio-button-on-outline' },
  { id: 'notes', label: 'Notes', icon: 'create-outline' },
  { id: 'focus', label: 'Mode and focus', icon: 'planet-outline' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications-outline' },
  { id: 'alarm', label: 'Alarm', icon: 'alarm-outline' },
];

/** 0.8: pick the city for the weather widget. Uses Open-Meteo, which needs no account. */
function WeatherSettings({ p, city, unit, onCity, onUnit }: { p: Palette; city: WeatherCity | null; unit: 'c' | 'f'; onCity: (c: WeatherCity | null) => void; onUnit: (u: 'c' | 'f') => void }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<WeatherCity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const r = await searchCities(q.trim());
      setResults(r);
      if (!r.length) setError('No places found with that name');
    } catch {
      setError("Couldn't reach the weather service. Check the internet and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <Row p={p} icon="location-outline" title={city ? `${city.name}${city.country ? `, ${city.country}` : ''}` : 'No city yet'} subtitle={city ? 'Shown on the weather widget in the Today view' : 'Search for your city below'} right={city ? <Pressable onPress={() => onCity(null)} hitSlop={8}><Ionicons name="close-circle" size={20} color={p.textDim} /></Pressable> : undefined} />
      <Field p={p} value={q} onChangeText={setQ} placeholder="Search for a city, then press enter" onSubmit={search} />
      {busy ? <Text style={{ color: p.textDim, fontSize: 12, marginTop: 6 }}>Searching</Text> : null}
      {error ? <Text style={{ color: p.textDim, fontSize: 12, marginTop: 6 }}>{error}</Text> : null}
      {results.map((r) => (
        <Row
          key={`${r.lat},${r.lon}`}
          p={p}
          icon="pin-outline"
          title={r.name}
          subtitle={r.country}
          onPress={() => {
            onCity(r);
            setResults([]);
            setQ('');
          }}
        />
      ))}
      <Chips<'c' | 'f'>
        p={p}
        value={unit}
        onChange={onUnit}
        options={[
          { value: 'c', label: 'Celsius' },
          { value: 'f', label: 'Fahrenheit' },
        ]}
      />
    </View>
  );
}

const TODAY_WIDGETS: Array<{ id: TodayWidget; title: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
  { id: 'weather', title: 'Weather', icon: 'partly-sunny-outline' },
  { id: 'recent', title: 'Recently opened', icon: 'time-outline' },
  { id: 'suggestions', title: 'Suggestions', icon: 'flame-outline' },
  { id: 'smalls', title: 'Clock and battery', icon: 'time-outline' },
  { id: 'quick', title: 'Quick actions', icon: 'flashlight-outline' },
  { id: 'opens', title: 'Opened today', icon: 'bar-chart-outline' },
  { id: 'modefocus', title: 'Mode and focus', icon: 'planet-outline' },
  { id: 'notes', title: 'Notes', icon: 'create-outline' },
];

function TodayWidgetList({ p, value, onChange }: { p: Palette; value: TodayWidget[]; onChange: (v: TodayWidget[]) => void }) {
  // Turned on widgets first, in their order, then the rest.
  const ordered = [...value.map((id) => TODAY_WIDGETS.find((w) => w.id === id)!).filter(Boolean), ...TODAY_WIDGETS.filter((w) => !value.includes(w.id))];
  const toggle = (id: TodayWidget) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const up = (id: TodayWidget) => {
    const i = value.indexOf(id);
    if (i <= 0) return;
    const next = [...value];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange(next);
  };
  return (
    <View style={{ borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: p.border, overflow: 'hidden' }}>
      <Text style={{ color: p.textDim, fontSize: 12, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 }}>Today view widgets. Tap to show or hide, and use the arrow to move one up.</Text>
      {ordered.map((w) => {
        const on = value.includes(w.id);
        const i = value.indexOf(w.id);
        return (
          <View key={w.id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 10 }}>
            <Pressable onPress={() => toggle(w.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={`${on ? 'Hide' : 'Show'} ${w.title}`}>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? p.accent : p.textDim} />
              <Ionicons name={w.icon} size={18} color={p.text} />
              <Text style={{ color: on ? p.text : p.textDim, fontSize: 15 }}>{w.title}</Text>
            </Pressable>
            {on && i > 0 ? (
              <Pressable onPress={() => up(w.id)} hitSlop={8} accessibilityLabel={`Move ${w.title} up`}>
                <Ionicons name="arrow-up-circle-outline" size={22} color={p.text} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
