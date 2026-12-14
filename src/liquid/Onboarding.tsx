import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, FlatList, Image, Pressable, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { controls, hasNotificationAccess, hasUsageAccess, native, openNotificationAccess, openUsageAccess } from '../lib/native';
import { useStore } from '../state/store';
import type { IconName, SceneId } from '../types';
import { SCENES } from './wallpapers';

const BLUE = '#0A84FF';
type Step = 'welcome' | 'wallpaper' | 'default' | 'finish';

/**
 * 0.8: first-run setup. Welcome, pick a wallpaper (dark or light), make Orbit
 * the home app, then switch on the extras that need Android's permission.
 * Shown once; Settings > General > Run setup again brings it back.
 */
export function Onboarding() {
  const { state, dispatch, tap } = useStore();
  const s = state.settings;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [step, setStep] = useState<Step>('welcome');
  const fade = useRef(new Animated.Value(0)).current;
  const [active, setActive] = useState(0);
  const [perm, setPerm] = useState(() => read());

  function read() {
    return {
      isDefault: native.isDefault(),
      notifications: hasNotificationAccess(),
      usage: hasUsageAccess(),
      write: controls.canWriteSettings(),
    };
  }

  // Coming back from Android settings, see what changed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setPerm(read());
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [step, fade]);

  const set = useCallback((patch: Partial<typeof s>) => dispatch({ type: 'SET_SETTINGS', patch }), [dispatch]);
  const finish = () => {
    tap('select');
    set({ setupDone: true });
  };
  const go = (next: Step) => {
    tap();
    setStep(next);
  };

  const scenes = SCENES;
  const chosen = scenes.find((w) => w.id === s.wallpaper) ?? scenes[0];
  const backdrop = step === 'welcome' ? null : chosen.image;
  const lightMode = s.theme === 'light';

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]}>
      {backdrop ? <Image source={backdrop} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={step === 'wallpaper' ? 0 : 18} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: step === 'welcome' ? '#05060B' : 'rgba(0,0,0,0.35)' }]} />
      <Animated.View style={[styles.fill, { opacity: fade, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 20 }]}>
        {step === 'welcome' ? (
          <View style={[styles.fill, styles.centre, { paddingHorizontal: 32 }]}>
            <View style={styles.logo}>
              <Ionicons name="planet" size={74} color="#fff" />
            </View>
            <Text style={styles.hello}>Welcome to Orbit</Text>
            <Text style={styles.lead}>A smooth home screen with glass widgets and quick controls. No ads, ever.</Text>
            <View style={{ flex: 1 }} />
            <Primary label="Get started" onPress={() => go('wallpaper')} />
            <Pressable onPress={finish} hitSlop={10} style={{ marginTop: 16 }}>
              <Text style={styles.skip}>Skip setup</Text>
            </Pressable>
          </View>
        ) : null}

        {step === 'wallpaper' ? (
          <View style={styles.fill}>
            <Text style={[styles.title, { textAlign: 'center' }]}>Select a Wallpaper</Text>
            <View style={[styles.segment, { alignSelf: 'center', marginTop: 14 }]}>
              {(['dark', 'light'] as const).map((m) => {
                const on = m === 'light' ? lightMode : !lightMode;
                return (
                  <Pressable key={m} onPress={() => { tap('select'); set({ theme: m }); }} style={[styles.segItem, on && styles.segOn]} accessibilityState={{ selected: on }}>
                    <Ionicons name={m === 'dark' ? 'moon' : 'sunny'} size={14} color={on ? '#111' : '#fff'} />
                    <Text style={[styles.segText, on && { color: '#111' }]}>{m === 'dark' ? 'Dark' : 'Light'}</Text>
                  </Pressable>
                );
              })}
            </View>
            <FlatList
              data={scenes}
              horizontal
              keyExtractor={(w) => w.id}
              showsHorizontalScrollIndicator={false}
              snapToInterval={width * 0.62 + 16}
              decelerationRate="fast"
              contentContainerStyle={{ paddingHorizontal: width * 0.19 - 8, alignItems: 'center' }}
              style={{ flexGrow: 0, marginTop: 24 }}
              onMomentumScrollEnd={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / (width * 0.62 + 16));
                const w = scenes[Math.max(0, Math.min(scenes.length - 1, i))];
                setActive(i);
                if (w) set({ wallpaper: w.id as SceneId });
              }}
              initialScrollIndex={Math.max(0, scenes.indexOf(chosen))}
              getItemLayout={(_d, i) => ({ length: width * 0.62 + 16, offset: (width * 0.62 + 16) * i, index: i })}
              renderItem={({ item, index }) => {
                const on = item.id === s.wallpaper;
                return (
                  <Pressable onPress={() => { tap('select'); setActive(index); set({ wallpaper: item.id }); }} style={{ marginHorizontal: 8 }} accessibilityLabel={`${item.name} wallpaper`}>
                    <Image source={item.thumb} style={[styles.card, { width: width * 0.62, height: Math.min(height * 0.5, width * 0.62 * 2), borderColor: on ? '#fff' : 'transparent' }]} />
                    <Text style={[styles.cardName, { opacity: on ? 1 : 0.7 }]}>{item.name}</Text>
                  </Pressable>
                );
              }}
            />
            <Pressable onPress={() => { tap('select'); set({ wallpaper: 'system' }); go('default'); }} hitSlop={8} style={{ alignSelf: 'center', marginTop: 14 }}>
              <Text style={styles.link}>Use my phone's wallpaper instead</Text>
            </Pressable>
            <View style={{ flex: 1 }} />
            <View style={{ paddingHorizontal: 28 }}>
              <Primary label="Set as Wallpaper" onPress={() => go('default')} />
            </View>
            <Dots count={scenes.length} active={active} />
          </View>
        ) : null}

        {step === 'default' ? (
          <View style={[styles.fill, styles.centre, { paddingHorizontal: 24 }]}>
            <Dialog
              icon="home"
              title={perm.isDefault ? 'Orbit is your home screen' : 'Set as Default'}
              body={perm.isDefault ? 'Pressing Home brings you back to Orbit.' : 'Make Orbit your home app so Home opens it. Android asks you to pick Orbit in the next screen.'}
              cancel={perm.isDefault ? undefined : 'Not now'}
              ok={perm.isDefault ? 'Next' : 'Set as default'}
              onCancel={() => go('finish')}
              onOk={() => (perm.isDefault ? go('finish') : native.homeSettings())}
            />
            {!perm.isDefault ? (
              <Pressable onPress={() => go('finish')} hitSlop={8} style={{ marginTop: 18 }}>
                <Text style={styles.skip}>Next</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {step === 'finish' ? (
          <View style={[styles.fill, styles.centre, { paddingHorizontal: 20 }]}>
            <View style={styles.dialog}>
              <Text style={styles.dTitle}>Finish setting up</Text>
              <Text style={styles.dBody}>Turn these on to get everything. You can change them later in Settings.</Text>
              <Row icon="options" label="Quick Controls" sub="Swipe down on home" right={<Switch value={s.controlCentre} onValueChange={(v) => set({ controlCentre: v })} trackColor={{ true: '#30D158', false: '#555' }} thumbColor="#fff" />} />
              <Row icon="musical-notes" label="Notification access" sub="App badges and now playing" done={perm.notifications} onPress={() => openNotificationAccess()} />
              <Row icon="stats-chart" label="Usage access" sub="Most used apps" done={perm.usage} onPress={() => openUsageAccess()} />
              <Row icon="sunny" label="Modify system settings" sub="Brightness and rotation lock" done={perm.write} onPress={() => controls.openWriteSettings()} />
              <Row icon="home" label="Default home app" sub="Home opens Orbit" done={perm.isDefault} onPress={() => native.homeSettings()} />
              <View style={{ height: 16 }} />
              <Primary label="Done" onPress={finish} />
            </View>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function Primary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.primary, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

function Dots({ count, active }: { count: number; active: number }) {
  return (
    <View style={[styles.centre, { flexDirection: 'row', gap: 6, marginTop: 14 }]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === active ? '#fff' : 'rgba(255,255,255,0.4)' }} />
      ))}
    </View>
  );
}

function Dialog({ icon, title, body, cancel, ok, onCancel, onOk }: { icon: IconName; title: string; body: string; cancel?: string; ok: string; onCancel: () => void; onOk: () => void }) {
  return (
    <View style={styles.dialog}>
      <View style={[styles.dIcon]}>
        <Ionicons name={icon} size={26} color="#fff" />
      </View>
      <Text style={styles.dTitle}>{title}</Text>
      <Text style={styles.dBody}>{body}</Text>
      <View style={[styles.dButtons]}>
        {cancel ? (
          <Pressable onPress={onCancel} style={styles.dButton}>
            <Text style={[styles.dButtonText, { color: 'rgba(255,255,255,0.8)' }]}>{cancel}</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onOk} style={[styles.dButton, { backgroundColor: BLUE }]}>
          <Text style={styles.dButtonText}>{ok}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Row({ icon, label, sub, done, onPress, right }: { icon: IconName; label: string; sub: string; done?: boolean; onPress?: () => void; right?: React.ReactNode }) {
  return (
    <Pressable onPress={done ? undefined : onPress} disabled={!onPress || done} style={styles.row} accessibilityLabel={`${label}${done ? ', on' : ''}`}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      {right ?? (done ? <Ionicons name="checkmark-circle" size={24} color="#30D158" /> : <Text style={styles.open}>Open</Text>)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#05060B', zIndex: 50, elevation: 50 },
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  logo: { width: 130, height: 130, borderRadius: 40, backgroundColor: 'rgba(10,132,255,0.35)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center', marginTop: 80 },
  hello: { color: '#fff', fontSize: 34, fontWeight: '700', marginTop: 30, textAlign: 'center' },
  lead: { color: 'rgba(255,255,255,0.75)', fontSize: 16, textAlign: 'center', marginTop: 12, lineHeight: 22 },
  title: { color: '#fff', fontSize: 26, fontWeight: '700' },
  skip: { color: 'rgba(255,255,255,0.75)', fontSize: 15 },
  link: { color: '#fff', fontSize: 14, textDecorationLine: 'underline' },
  primary: { alignSelf: 'stretch', backgroundColor: BLUE, borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, padding: 3 },
  segItem: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 17 },
  segOn: { backgroundColor: '#fff' },
  segText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  card: { borderRadius: 26, borderWidth: 3 },
  cardName: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  dialog: { alignSelf: 'stretch', backgroundColor: 'rgba(28,28,32,0.96)', borderRadius: 26, padding: 22 },
  dIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 14 },
  dTitle: { color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  dBody: { color: 'rgba(255,255,255,0.75)', fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 21, marginBottom: 6 },
  dButtons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  dButton: { flex: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  dButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.12)' },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  rowLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  rowSub: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 1 },
  open: { color: BLUE, fontSize: 15, fontWeight: '600' },
});
