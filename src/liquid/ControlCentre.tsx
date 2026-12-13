import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { native } from '../lib/native';
import { useStore } from '../state/store';
import type { AppEntry, IconName } from '../types';
import { Glass } from './Glass';

type Props = {
  visible: boolean;
  onClose: () => void;
  onNotes: () => void;
  onModes: () => void;
  onSettings: () => void;
};

function Round({ icon, label, onPress, active, color }: { icon: IconName; label: string; onPress: () => void; active?: boolean; color?: string }) {
  return (
    <Pressable onPress={onPress} style={styles.roundWrap} accessibilityLabel={label}>
      {({ pressed }) => (
        <View style={[styles.round, { backgroundColor: active ? color ?? '#0A84FF' : 'rgba(255,255,255,0.16)', transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
          <Ionicons name={icon} size={22} color="#fff" />
        </View>
      )}
    </Pressable>
  );
}

function Tile({ icon, label, onPress, size, wide, tall, sub, tint }: { icon: IconName; label?: string; sub?: string; onPress: () => void; size: number; wide?: boolean; tall?: boolean; tint?: string }) {
  const gap = 12;
  return (
    <Pressable onPress={onPress} accessibilityLabel={label ?? icon}>
      {({ pressed }) => (
        <Glass radius={wide || tall ? 26 : size / 2.6} tone="dark" thick style={{ width: wide ? size * 2 + gap : size, height: tall ? size * 2 + gap : size, transform: [{ scale: pressed ? 0.95 : 1 }] }}>
          <View style={[styles.tileInner, wide && styles.tileWide, tall && styles.tileTall]}>
            <View style={[styles.tileIcon, tint ? { backgroundColor: tint } : null]}>
              <Ionicons name={icon} size={wide ? 18 : 24} color="#fff" />
            </View>
            {label && (wide || tall) ? (
              <View style={{ flexShrink: 1 }}>
                <Text numberOfLines={1} style={styles.tileLabel}>{label}</Text>
                {sub ? <Text numberOfLines={1} style={styles.tileSub}>{sub}</Text> : null}
              </View>
            ) : null}
          </View>
        </Glass>
      )}
    </Pressable>
  );
}

/** Glass Control Centre: swipe down from the right, or open from settings. */
export function ControlCentre({ visible, onClose, onNotes, onModes, onSettings }: Props) {
  const { state, mode, apps, launch, tap } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.spring(anim, { toValue: visible ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: visible ? 6 : 0 }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, anim]);

  const swipeUp = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy < -16 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -50) onClose();
        },
      }),
    [onClose]
  );

  const find = (re: RegExp): AppEntry | undefined => apps.find((a) => re.test(a.pkg.toLowerCase()) || re.test(a.label.toLowerCase()));
  const run = (fn: () => void, close = true) => {
    tap('select');
    fn();
    if (close) onClose();
  };

  if (!mounted) return null;
  const pad = 20;
  const gap = 12;
  const size = Math.min(84, (width - pad * 2 - gap * 3) / 4);
  const calc = find(/calculator|calc/);
  const camera = find(/camera/);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]} {...swipeUp.panHandlers}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close Control Centre">
        <Glass radius={0} tone="dark" thick style={StyleSheet.absoluteFill} />
      </Pressable>
      <Animated.View
        style={[
          styles.panel,
          { paddingTop: insets.top + 28, paddingHorizontal: pad, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }, { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] },
        ]}
        pointerEvents="box-none"
      >
        <View style={[styles.row, { gap }]}>
          <Glass radius={28} tone="dark" thick style={{ width: size * 2 + gap, height: size * 2 + gap, padding: 10 }}>
            <View style={styles.quad}>
              <Round icon="airplane" label="Airplane mode" color="#FF9F0A" onPress={() => run(() => native.systemSettings('android.settings.AIRPLANE_MODE_SETTINGS'))} />
              <Round icon="cellular" label="Mobile data" active color="#30D158" onPress={() => run(() => native.panel('android.settings.panel.action.INTERNET_CONNECTIVITY', 'android.settings.DATA_ROAMING_SETTINGS'))} />
              <Round icon="wifi" label="Wi-Fi" active onPress={() => run(() => native.panel('android.settings.panel.action.WIFI', 'android.settings.WIFI_SETTINGS'))} />
              <Round icon="bluetooth" label="Bluetooth" active onPress={() => run(() => native.systemSettings('android.settings.BLUETOOTH_SETTINGS'))} />
            </View>
          </Glass>
          <View style={{ gap }}>
            <Tile icon={mode.icon} label={mode.name} sub="Mode" tint={mode.accent} wide size={size} onPress={() => run(onModes)} />
            <Tile icon="hourglass-outline" label={state.focus ? 'Focus on' : 'Focus'} sub={state.focus ? 'Tap to manage' : 'Start a session'} tint={state.focus ? '#30D158' : undefined} wide size={size} onPress={() => run(onModes)} />
          </View>
        </View>

        <View style={[styles.row, { gap, marginTop: gap }]}>
          <Pressable onPress={() => { tap('select'); native.torch(); setTorchOn((v) => !v); }} accessibilityLabel="Torch">
            {({ pressed }) => (
              <Glass radius={size / 2.6} tone={torchOn ? 'light' : 'dark'} thick style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.95 : 1 }], backgroundColor: torchOn ? 'rgba(255,255,255,0.85)' : undefined }}>
                <Ionicons name={torchOn ? 'flashlight' : 'flashlight-outline'} size={26} color={torchOn ? '#111' : '#fff'} />
              </Glass>
            )}
          </Pressable>
          <Tile icon="timer-outline" label="Timer" size={size} onPress={() => run(() => native.clock())} />
          <Tile icon="calculator-outline" label="Calculator" size={size} onPress={() => run(() => (calc ? launch(calc) : native.systemSettings('android.settings.APPLICATION_SETTINGS')))} />
          <Tile icon="camera-outline" label="Camera" size={size} onPress={() => run(() => camera && launch(camera))} />
        </View>

        <View style={[styles.row, { gap, marginTop: gap }]}>
          <Tile icon="sunny" label="Brightness" sub="Display" tall size={size} onPress={() => run(() => native.systemSettings('android.settings.DISPLAY_SETTINGS'))} />
          <Tile icon="volume-high" label="Volume" sub="Sound" tall size={size} onPress={() => run(() => native.panel('android.settings.panel.action.VOLUME', 'android.settings.SOUND_SETTINGS'))} />
          <View style={{ gap }}>
            <View style={[styles.row, { gap }]}>
              <Tile icon="create-outline" label="Notes" size={size} onPress={() => run(onNotes)} />
              <Tile icon="notifications-outline" label="Notifications" size={size} onPress={() => run(() => native.notifications())} />
            </View>
            <View style={[styles.row, { gap }]}>
              <Tile icon="settings-outline" label="Orbit settings" size={size} onPress={() => run(onSettings)} />
              <Tile icon="options-outline" label="Quick settings" size={size} onPress={() => run(() => native.quickSettings())} />
            </View>
          </View>
        </View>

        <Text style={styles.hint}>Swipe up or tap outside to close</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { alignItems: 'center' },
  row: { flexDirection: 'row' },
  quad: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-around' },
  roundWrap: { width: '50%', alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  tileInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tileWide: { flexDirection: 'row', justifyContent: 'flex-start', paddingHorizontal: 12, gap: 10 },
  tileTall: { justifyContent: 'flex-end', alignItems: 'flex-start', padding: 14, gap: 8 },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: '#fff', fontSize: 14, fontWeight: '600' },
  tileSub: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  hint: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 22 },
});
