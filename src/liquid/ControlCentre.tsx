import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { controls, hasNotificationAccess, native, openNotificationAccess, type NowPlaying } from '../lib/native';
import { useStore } from '../state/store';
import type { AppEntry, IconName, QcExtra } from '../types';
import { Glass } from './Glass';

type Props = {
  visible: boolean;
  onClose: () => void;
  onNotes: () => void;
  onModes: () => void;
  onSettings: () => void;
};

const BLUE = '#0A84FF';

/** A tile surface that follows Settings > Quick Controls > Tiles. */
function Surface({ solid, radius, style, children, lit }: { solid: boolean; radius: number; style?: object; children?: React.ReactNode; lit?: string | null }) {
  if (lit) return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: lit }, style]}>{children}</View>;
  if (solid) return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: 'rgba(44,44,50,0.96)' }, style]}>{children}</View>;
  return (
    <Glass radius={radius} tone="dark" thick lite style={style}>
      {children}
    </Glass>
  );
}

function Round({ icon, label, onPress, onLongPress, active, color, size = 52 }: { icon: IconName; label: string; onPress: () => void; onLongPress?: () => void; active?: boolean | null; color?: string; size?: number }) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={styles.roundWrap} accessibilityLabel={label} accessibilityState={{ checked: !!active }}>
      {({ pressed }) => (
        <View style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: active ? color ?? BLUE : 'rgba(255,255,255,0.18)', transform: [{ scale: pressed ? 0.9 : 1 }] }]}>
          <Ionicons name={icon} size={size * 0.42} color="#fff" />
        </View>
      )}
    </Pressable>
  );
}

/** Tall slider you drag up and down for brightness and volume. */
const VSlider = memo(function VSlider({
  icon,
  label,
  width,
  height,
  read,
  write,
  solid,
  onBlocked,
}: {
  icon: IconName;
  label: string;
  width: number;
  height: number;
  read: () => number;
  write: (v: number) => boolean;
  solid: boolean;
  onBlocked?: () => void;
}) {
  const value = useRef(read());
  const fill = useRef(new Animated.Value(value.current)).current;
  const start = useRef(0);
  const lastSent = useRef(0);
  const blocked = useRef(false);
  const [shown, setShown] = useState(Math.round(value.current * 100));

  useEffect(() => {
    const v = read();
    value.current = v;
    fill.setValue(v);
    setShown(Math.round(v * 100));
  }, [read, fill]);

  const send = useCallback(
    (v: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastSent.current < 60) return;
      lastSent.current = now;
      const ok = write(v);
      if (!ok && !blocked.current) {
        blocked.current = true;
        onBlocked?.();
      }
    },
    [write, onBlocked]
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          start.current = value.current;
          blocked.current = false;
        },
        onPanResponderMove: (_e, g) => {
          const v = Math.max(0, Math.min(1, start.current - g.dy / height));
          value.current = v;
          fill.setValue(v);
          send(v);
        },
        onPanResponderRelease: () => {
          send(value.current, true);
          setShown(Math.round(value.current * 100));
        },
      }),
    [fill, height, send]
  );

  const translateY = fill.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  return (
    <View {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel={`${label} ${shown}%`}>
      <Surface solid={solid} radius={Math.min(30, width / 2.4)} style={{ width, height }}>
        <Animated.View style={[styles.sliderFill, { height, transform: [{ translateY }] }]} />
        <View style={styles.sliderIcon} pointerEvents="none">
          <Ionicons name={icon} size={26} color="#8E8E93" />
        </View>
      </Surface>
    </View>
  );
});

/** Now playing: small card in the grid, big card when tapped. */
function MediaCard({ np, access, expanded, onToggle, width, height, solid }: { np: NowPlaying | null; access: boolean; expanded: boolean; onToggle: () => void; width: number; height: number; solid: boolean }) {
  const { tap } = useStore();
  const act = (a: 'toggle' | 'next' | 'previous') => {
    tap('select');
    controls.media(a);
  };
  const title = !access ? 'Now playing' : np ? np.title || np.app : 'Not Playing';
  const sub = !access ? 'Tap to allow Notification access' : np ? np.artist || np.app : '';
  const buttons = (big: boolean) => (
    <View style={[styles.inline, { justifyContent: 'space-around', alignSelf: 'stretch' }]}>
      <Pressable hitSlop={10} onPress={() => act('previous')} disabled={!np} accessibilityLabel="Previous">
        <Ionicons name="play-back" size={big ? 34 : 22} color={np ? '#fff' : 'rgba(255,255,255,0.4)'} />
      </Pressable>
      <Pressable hitSlop={10} onPress={() => act('toggle')} disabled={!np} accessibilityLabel={np?.playing ? 'Pause' : 'Play'}>
        <Ionicons name={np?.playing ? 'pause' : 'play'} size={big ? 44 : 28} color={np ? '#fff' : 'rgba(255,255,255,0.4)'} />
      </Pressable>
      <Pressable hitSlop={10} onPress={() => act('next')} disabled={!np} accessibilityLabel="Next">
        <Ionicons name="play-forward" size={big ? 34 : 22} color={np ? '#fff' : 'rgba(255,255,255,0.4)'} />
      </Pressable>
    </View>
  );

  if (expanded) {
    const art = Math.min(width - 48, 260);
    const pct = np && np.durationMs > 0 ? Math.min(1, np.positionMs / np.durationMs) : 0;
    return (
      <Surface solid={solid} radius={30} style={{ width, padding: 24, alignItems: 'center' }}>
        <Pressable onPress={onToggle} style={{ alignItems: 'center', alignSelf: 'stretch' }} accessibilityLabel="Make now playing smaller">
          {np?.art ? (
            <Image source={{ uri: np.art }} style={{ width: art, height: art, borderRadius: 18 }} />
          ) : (
            <View style={[styles.artEmpty, { width: art, height: art, borderRadius: 18 }]}>
              <Ionicons name="musical-notes" size={art * 0.35} color="rgba(255,255,255,0.5)" />
            </View>
          )}
          <Text numberOfLines={1} style={[styles.npTitle, { fontSize: 20, marginTop: 18 }]}>{title}</Text>
          <Text numberOfLines={1} style={styles.npSub}>{sub || ' '}</Text>
        </Pressable>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${pct * 100}%` }]} />
        </View>
        <View style={{ height: 18 }} />
        {buttons(true)}
        {!access ? (
          <Pressable onPress={() => openNotificationAccess()} style={styles.allow}>
            <Text style={styles.allowText}>Allow Notification access</Text>
          </Pressable>
        ) : null}
      </Surface>
    );
  }

  return (
    <Pressable onPress={() => (access ? onToggle() : openNotificationAccess())} accessibilityLabel="Now playing">
      <Surface solid={solid} radius={28} style={{ width, height, padding: 14, justifyContent: 'space-between' }}>
        <View style={[styles.inline, { gap: 10 }]}>
          {np?.art ? (
            <Image source={{ uri: np.art }} style={{ width: 40, height: 40, borderRadius: 8 }} />
          ) : (
            <View style={[styles.artEmpty, { width: 40, height: 40, borderRadius: 8 }]}>
              <Ionicons name="musical-notes" size={18} color="rgba(255,255,255,0.6)" />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.npTitle}>{title}</Text>
            {sub ? <Text numberOfLines={2} style={styles.npSub}>{sub}</Text> : null}
          </View>
        </View>
        {buttons(false)}
      </Surface>
    </Pressable>
  );
}

function SmallTile({ icon, label, onPress, size, solid, tint }: { icon: IconName; label: string; onPress: () => void; size: number; solid: boolean; tint?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label}>
      {({ pressed }) => (
        <Surface solid={solid} radius={size / 2.6} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] }}>
          <Ionicons name={icon} size={26} color={tint ?? '#fff'} />
        </Surface>
      )}
    </Pressable>
  );
}

/** Quick Controls (0.8): swipe down on home to open, swipe up or tap outside to close. */
export function ControlCentre({ visible, onClose, onNotes, onModes, onSettings }: Props) {
  const { state, mode, apps, launch, tap } = useStore();
  const s = state.settings;
  const insets = useSafeAreaInsets();
  const { width, height: screenH } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [torchOn, setTorchOn] = useState(false);
  const [net, setNet] = useState(() => controls.getConnectivity());
  const [rotate, setRotate] = useState(() => controls.getAutoRotate());
  const [np, setNp] = useState<NowPlaying | null>(null);
  const [access, setAccess] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [timerMin, setTimerMin] = useState(5);
  const [note, setNote] = useState<string | null>(null);
  const solid = s.qcTiles === 'solid';

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.spring(anim, { toValue: visible ? 1 : 0, useNativeDriver: true, speed: 20, bounciness: visible ? 4 : 0 }).start(({ finished }) => {
      if (finished && !visible) {
        setMounted(false);
        setExpanded(false);
        setNote(null);
      }
    });
  }, [visible, anim]);

  // Read the phone's state only while the panel is open, so home stays light.
  useEffect(() => {
    if (!visible) return;
    const readNet = () => {
      setNet(controls.getConnectivity());
      setRotate(controls.getAutoRotate());
    };
    const readMedia = () => {
      const ok = hasNotificationAccess();
      setAccess(ok);
      setNp(ok ? controls.getNowPlaying() : null);
    };
    readNet();
    readMedia();
    const a = setInterval(readNet, 2000);
    const b = setInterval(readMedia, 1000);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [visible]);

  const swipeUp = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy < -16 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -50) onClose();
        },
      }),
    [onClose]
  );

  const needWrite = useCallback(() => setNote('write'), []);
  const readBrightness = useCallback(() => controls.getBrightness(), []);
  const writeBrightness = useCallback((v: number) => controls.setBrightness(v), []);
  const readVolume = useCallback(() => controls.getVolume(), []);
  const writeVolume = useCallback((v: number) => controls.setVolume(v), []);

  if (!mounted) return null;

  const find = (re: RegExp): AppEntry | undefined => apps.find((a) => re.test(a.pkg.toLowerCase()) || re.test(a.label.toLowerCase()));
  const run = (fn: () => void, close = true) => {
    tap('select');
    fn();
    if (close) onClose();
  };
  const pad = 20;
  const gap = 12;
  const size = Math.min(84, (width - pad * 2 - gap * 3) / 4);
  const calc = find(/calculator|calc/);
  const camera = find(/camera/);

  const toggleRotate = () => {
    tap('select');
    if (!controls.canWriteSettings()) {
      setNote('write');
      return;
    }
    if (controls.setAutoRotate(!rotate)) setRotate(!rotate);
  };

  const extra = (x: QcExtra) => {
    switch (x) {
      case 'camera':
        return <SmallTile key={x} icon="camera" label="Camera" size={size} solid={solid} onPress={() => run(() => (camera ? launch(camera) : native.systemSettings('android.settings.APPLICATION_SETTINGS')))} />;
      case 'calculator':
        return <SmallTile key={x} icon="calculator" label="Calculator" size={size} solid={solid} onPress={() => run(() => (calc ? launch(calc) : native.systemSettings('android.settings.APPLICATION_SETTINGS')))} />;
      case 'settings':
        return <SmallTile key={x} icon="settings" label="Orbit settings" size={size} solid={solid} onPress={() => run(onSettings)} />;
      case 'record':
        // Android has no public way for a launcher to start screen recording, so this opens quick settings, where the Screen record tile lives.
        return <SmallTile key={x} icon="radio-button-on" label="Screen record" size={size} solid={solid} tint="#FF453A" onPress={() => run(() => native.quickSettings())} />;
      case 'notes':
        return <SmallTile key={x} icon="create" label="Notes" size={size} solid={solid} onPress={() => run(onNotes)} />;
      case 'focus':
        return <SmallTile key={x} icon={mode.icon} label={state.focus ? 'Focus on' : mode.name} size={size} solid={solid} tint={state.focus ? '#30D158' : mode.accent} onPress={() => run(onModes)} />;
      case 'notifications':
        return <SmallTile key={x} icon="notifications" label="Notifications" size={size} solid={solid} onPress={() => run(() => native.notifications())} />;
      case 'alarm':
        return <SmallTile key={x} icon="alarm" label="Alarm" size={size} solid={solid} onPress={() => run(() => native.clock())} />;
      default:
        return null;
    }
  };

  const bg =
    s.qcBackground === 'dark' ? (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.88)' }]} />
    ) : s.qcBackground === 'clear' ? (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
    ) : (
      <Glass radius={0} tone="dark" thick style={StyleSheet.absoluteFill} />
    );

  const extras = (s.qcExtras ?? ['camera', 'calculator', 'settings', 'record']).slice(0, 8);
  const full = size * 4 + gap * 3;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]} {...swipeUp.panHandlers}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close Quick Controls">
        {bg}
      </Pressable>
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-50, 0] }) }] }]}
        pointerEvents="box-none"
      >
        <ScrollView
          contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 30, paddingHorizontal: pad, alignItems: 'center', minHeight: screenH }}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
        >
          {expanded ? (
            <MediaCard np={np} access={access} expanded onToggle={() => setExpanded(false)} width={full} height={0} solid={solid} />
          ) : (
            <>
              <View style={[styles.row, { gap }]}>
                <Surface solid={solid} radius={28} style={{ width: size * 2 + gap, height: size * 2 + gap, padding: 8 }}>
                  <View style={styles.quad}>
                    <Round icon="airplane" label="Airplane mode" color="#FF9F0A" active={net.airplane} onPress={() => run(() => native.systemSettings('android.settings.AIRPLANE_MODE_SETTINGS'))} />
                    <Round icon="cellular" label="Mobile data" color="#30D158" active={!net.airplane} onPress={() => run(() => native.panel('android.settings.panel.action.INTERNET_CONNECTIVITY', 'android.settings.DATA_ROAMING_SETTINGS'))} />
                    <Round icon="wifi" label="Wi-Fi" active={net.wifi} onPress={() => run(() => native.panel('android.settings.panel.action.WIFI', 'android.settings.WIFI_SETTINGS'))} />
                    <Round icon="bluetooth" label="Bluetooth" active={net.bluetooth} onPress={() => run(() => native.systemSettings('android.settings.BLUETOOTH_SETTINGS'))} />
                  </View>
                </Surface>
                <MediaCard np={np} access={access} expanded={false} onToggle={() => setExpanded(true)} width={size * 2 + gap} height={size * 2 + gap} solid={solid} />
              </View>

              <View style={[styles.row, { gap, marginTop: gap }]}>
                <View style={{ gap }}>
                  <View style={[styles.row, { gap }]}>
                    <Surface solid={solid} radius={size / 2} style={styles.centre}>
                      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
                        <Round icon={rotate ? 'phone-portrait-outline' : 'lock-closed'} label={rotate ? 'Rotation lock is off' : 'Rotation locked'} active={!rotate} color="#FF453A" size={size * 0.78} onPress={toggleRotate} />
                      </View>
                    </Surface>
                    <Surface solid={solid} radius={size / 2} style={styles.centre}>
                      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
                        <Round icon="contrast" label="Dark mode" size={size * 0.78} onPress={() => run(() => native.systemSettings('android.settings.DARK_THEME_SETTINGS'))} />
                      </View>
                    </Surface>
                  </View>
                  <Pressable
                    onPress={() => run(() => native.timer(timerMin * 60, null))}
                    onLongPress={() => {
                      tap('select');
                      setTimerMin((m) => (m === 1 ? 5 : m === 5 ? 10 : m === 10 ? 15 : m === 15 ? 30 : 1));
                    }}
                    accessibilityLabel={`Start a ${timerMin} minute timer. Long press to change it`}
                  >
                    {({ pressed }) => (
                      <Surface solid={solid} radius={size / 2} style={[styles.inline, { width: size * 2 + gap, height: size, paddingHorizontal: 18, gap: 10, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
                        <View style={[styles.tileIcon, { backgroundColor: '#FF9F0A' }]}>
                          <Ionicons name="timer" size={20} color="#fff" />
                        </View>
                        <Text style={styles.timerText}>{timerMin}m</Text>
                      </Surface>
                    )}
                  </Pressable>
                </View>
                <VSlider icon="sunny" label="Brightness" width={size} height={size * 2 + gap} read={readBrightness} write={writeBrightness} solid={solid} onBlocked={needWrite} />
                <VSlider icon="volume-high" label="Volume" width={size} height={size * 2 + gap} read={readVolume} write={writeVolume} solid={solid} />
              </View>

              {note === 'write' ? (
                <Pressable onPress={() => run(() => controls.openWriteSettings())} style={[styles.allow, { marginTop: gap }]}>
                  <Text style={styles.allowText}>Allow Orbit to change brightness and rotation</Text>
                </Pressable>
              ) : null}

              <View style={[styles.row, { gap, marginTop: gap, flexWrap: 'wrap', width: full }]}>
                <Pressable onPress={() => { tap('select'); native.torch(); setTorchOn((v) => !v); }} accessibilityLabel="Torch">
                  {({ pressed }) => (
                    <Surface solid={solid} radius={size / 2.6} lit={torchOn ? 'rgba(255,255,255,0.92)' : null} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                      <Ionicons name={torchOn ? 'flashlight' : 'flashlight-outline'} size={26} color={torchOn ? '#111' : '#fff'} />
                    </Surface>
                  )}
                </Pressable>
                {extras.map(extra)}
              </View>
            </>
          )}
          <Text style={styles.hint}>{expanded ? 'Tap the cover to go back' : 'Swipe up or tap outside to close'}</Text>
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  inline: { flexDirection: 'row', alignItems: 'center' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  quad: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-around' },
  roundWrap: { width: '50%', alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  round: { alignItems: 'center', justifyContent: 'center' },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  timerText: { color: '#fff', fontSize: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  sliderFill: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: '#fff' },
  sliderIcon: { position: 'absolute', left: 0, right: 0, bottom: 16, alignItems: 'center' },
  npTitle: { color: '#fff', fontSize: 15, fontWeight: '600' },
  npSub: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
  artEmpty: { backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  progress: { alignSelf: 'stretch', height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 16, overflow: 'hidden' },
  progressFill: { height: 5, backgroundColor: '#fff' },
  allow: { backgroundColor: BLUE, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, marginTop: 16 },
  allowText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  hint: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 22 },
});
