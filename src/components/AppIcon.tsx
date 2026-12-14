import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Glass } from '../liquid/Glass';
import { shade } from '../liquid/wallpapers';
import { getIconRounded, getIconSquareClean, iconId, peekIcon } from '../lib/native';
import { ClassicIconContext, useNotificationDot } from '../lib/iconContext';
import { wallpaperText } from '../lib/theme';
import type { AppEntry, Folder } from '../types';

/** 0.8: Settings > General > Flexible text size. App.tsx keeps this in step with the setting. */
export const labelPrefs = { followFontSize: true };

const NEW_MS = 3 * 24 * 3600 * 1000;

export const AppGlyph = memo(function AppGlyph({ app, size, liquid }: { app: AppEntry; size: number; liquid?: boolean }) {
  if (liquid) return <LiquidGlyph app={app} size={size} />;
  return <ClassicGlyph app={app} size={size} />;
});

const ClassicGlyph = memo(function ClassicGlyph({ app, size }: { app: AppEntry; size: number }) {
  const style = useContext(ClassicIconContext);
  const px = Math.round(Math.min(256, size * 2.5));
  const [uri, setUri] = useState<string | null>(() => peekIcon(iconId('rounded', app, px, style)));
  useEffect(() => {
    let alive = true;
    const ready = peekIcon(iconId('rounded', app, px, style));
    if (ready) return setUri(ready);
    const p = getIconRounded(app, px, style);
    p?.then((u) => alive && setUri(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [app.key, size, style]); // eslint-disable-line react-hooks/exhaustive-deps

  if (app.demoIcon) {
    return (
      <View style={[styles.demo, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: app.demoColor ?? '#334' }]}>
        <Ionicons name={app.demoIcon} size={size * 0.55} color="#fff" />
      </View>
    );
  }
  const r = style === 'original' ? size / 2 : size * 0.26;
  if (!uri) return <View style={{ width: size, height: size, borderRadius: r, backgroundColor: 'rgba(255,255,255,0.12)' }} />;
  return <Image source={{ uri }} style={{ width: size, height: size }} fadeDuration={0} />;
});

/** Corner radius ratio close to a continuous-corner rounded square. */
export const SQUIRCLE = 0.2237;

/** Rounded-square icon in the iOS style (0.6; glossy in 0.2 to 0.5). */
export const LiquidGlyph = memo(function LiquidGlyph({ app, size }: { app: AppEntry; size: number }) {
  // 0.5: the same icon style setting cleans up white plates in this look too.
  const style = useContext(ClassicIconContext);
  const px = Math.round(Math.min(256, size * 2.5));
  const [uri, setUri] = useState<string | null>(() => peekIcon(iconId('square', app, px, style)));
  useEffect(() => {
    let alive = true;
    const ready = peekIcon(iconId('square', app, px, style));
    if (ready) return setUri(ready);
    const p = getIconSquareClean(app, px, style);
    p?.then((u) => alive && setUri(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [app.key, size, style]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = size * SQUIRCLE;
  const base = app.demoColor ?? '#3B4A6B';
  return (
    <View style={[styles.liquidShadow, { width: size, height: size, borderRadius: r }]}>
      <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.12)' }}>
        {app.demoIcon ? (
          <LinearGradient colors={[shade(base, 0.28), base, shade(base, -0.25)]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[StyleSheet.absoluteFill, styles.center]}>
            <Ionicons name={app.demoIcon} size={size * 0.54} color="#fff" />
          </LinearGradient>
        ) : uri ? (
          <Image source={{ uri }} style={{ width: size, height: size }} fadeDuration={0} />
        ) : null}
        {/* 0.6: iOS style icons are flat, so no gloss or bright rim, only a faint edge. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.12)' }]} />
      </View>
    </View>
  );
});

/** Spring scale on press, like icons that squish under the finger. */
function useSpringPress() {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn = () => Animated.spring(scale, { toValue: 0.86, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 12 }).start();
  return { scale, onPressIn, onPressOut };
}

/** Small wobble used by edit mode. */
function useJiggle(on: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.stopAnimation();
      v.setValue(0);
      return;
    }
    const d = 110 + Math.round(Math.random() * 40);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: d, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: -1, duration: d * 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: d, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return v.interpolate({ inputRange: [-1, 1], outputRange: ['-2deg', '2deg'] });
}

type Props = {
  app: AppEntry;
  label: string;
  size: number;
  showLabel: boolean;
  labelColor?: string;
  onWallpaper?: boolean;
  locked?: boolean;
  mindful?: boolean;
  dimmed?: boolean;
  width?: number;
  onPress: () => void;
  onLongPress?: () => void;
  /** Liquid look: glossy rounded-square icon with a springy press. */
  liquid?: boolean;
  /** Edit mode: icon wobbles and shows a remove button. */
  jiggle?: boolean;
  onRemove?: () => void;
};

export const AppIcon = memo(function AppIcon(props: Props) {
  if (props.liquid) return <LiquidAppIcon {...props} />;
  return <ClassicAppIcon {...props} />;
});

/** 0.4: red dot (with a count) for apps that have unread notifications. */
function NotificationDot({ pkg }: { pkg: string }) {
  const dot = useNotificationDot(pkg);
  if (!dot) return null;
  if (!dot.showCount) return <View style={styles.notifDot} />;
  const text = dot.count > 99 ? '99+' : String(dot.count);
  return (
    <View style={[styles.notifCount, text.length > 1 && { paddingHorizontal: 5 }]}>
      <Text style={styles.notifText}>{text}</Text>
    </View>
  );
}

function Badges({ app, locked, mindful }: { app: AppEntry; locked?: boolean; mindful?: boolean }) {
  const isNew = app.installedAt > 0 && Date.now() - app.installedAt < NEW_MS;
  const dot = useNotificationDot(app.pkg);
  if (dot) return <><NotificationDot pkg={app.pkg} />{locked || mindful ? <View style={styles.badge}><Ionicons name={locked ? 'lock-closed' : 'leaf'} size={11} color="#fff" /></View> : null}</>;
  if (locked)
    return (
      <View style={styles.badge}>
        <Ionicons name="lock-closed" size={11} color="#fff" />
      </View>
    );
  if (mindful)
    return (
      <View style={styles.badge}>
        <Ionicons name="leaf" size={11} color="#fff" />
      </View>
    );
  return isNew ? <View style={styles.newDot} /> : null;
}

function LiquidAppIcon({ app, label, size, showLabel, labelColor, onWallpaper, locked, mindful, dimmed, width, onPress, onLongPress, jiggle, onRemove }: Props) {
  const { scale, onPressIn, onPressOut } = useSpringPress();
  const rotate = useJiggle(!!jiggle);
  return (
    <Pressable
      onPress={jiggle ? undefined : onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      delayLongPress={350}
      style={[styles.cell, { width: width ?? size + 24, opacity: dimmed ? 0.35 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Animated.View style={{ transform: [{ scale }, { rotate }] }}>
        <LiquidGlyph app={app} size={size} />
        <Badges app={app} locked={locked} mindful={mindful} />
        {jiggle && onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} style={styles.remove} accessibilityLabel={`Remove ${label}`}>
            <Glass radius={12} tone="dark" plain thick style={styles.removeInner}>
              <Ionicons name="remove" size={18} color="#fff" />
            </Glass>
          </Pressable>
        ) : null}
      </Animated.View>
      {showLabel ? (
        <Text numberOfLines={1} allowFontScaling={labelPrefs.followFontSize} maxFontSizeMultiplier={1.4} style={[styles.label, styles.liquidLabel, onWallpaper ? styles.liquidOnWall : { color: labelColor }]}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

function ClassicAppIcon({ app, label, size, showLabel, labelColor, onWallpaper, locked, mindful, dimmed, width, onPress, onLongPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.cell, { width: width ?? size + 24, opacity: dimmed ? 0.35 : pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View>
        <AppGlyph app={app} size={size} />
        <Badges app={app} locked={locked} mindful={mindful} />
      </View>
      {showLabel ? (
        <Text numberOfLines={1} allowFontScaling={labelPrefs.followFontSize} maxFontSizeMultiplier={1.4} style={[styles.label, onWallpaper ? wallpaperText : { color: labelColor }]}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Liquid folder: a glass tile with a 3x3 preview of its apps. */
export const LiquidFolderIcon = memo(function LiquidFolderIcon({ folder, apps, size, showLabel, onPress, onLongPress, width, jiggle }: { folder: Folder; apps: AppEntry[]; size: number; showLabel: boolean; width?: number; onPress: () => void; onLongPress?: () => void; jiggle?: boolean }) {
  const { scale, onPressIn, onPressOut } = useSpringPress();
  const rotate = useJiggle(!!jiggle);
  const pad = size * 0.12;
  const gap = size * 0.05;
  const mini = (size - pad * 2 - gap * 2) / 3;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      delayLongPress={350}
      style={[styles.cell, { width: width ?? size + 24 }]}
      accessibilityRole="button"
      accessibilityLabel={`Folder ${folder.name}`}
    >
      <Animated.View style={{ transform: [{ scale }, { rotate }] }}>
        <Glass radius={size * SQUIRCLE} plain style={{ width: size, height: size, padding: pad, flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {apps.slice(0, 9).map((a) => (
            <LiquidGlyph key={a.key} app={a} size={mini} />
          ))}
        </Glass>
      </Animated.View>
      {showLabel ? (
        <Text numberOfLines={1} allowFontScaling={labelPrefs.followFontSize} maxFontSizeMultiplier={1.4} style={[styles.label, styles.liquidLabel, styles.liquidOnWall]}>
          {folder.name}
        </Text>
      ) : null}
    </Pressable>
  );
});

export const FolderIcon = memo(function FolderIcon({ folder, apps, size, showLabel, onPress, onLongPress, width }: { folder: Folder; apps: AppEntry[]; size: number; showLabel: boolean; width?: number; onPress: () => void; onLongPress?: () => void }) {
  const mini = size * 0.38;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.cell, { width: width ?? size + 24, opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`Folder ${folder.name}`}
    >
      <View style={[styles.folder, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: folder.color + '55', borderColor: folder.color }]}>
        {apps.slice(0, 4).map((a) => (
          <View key={a.key} style={{ margin: 1 }}>
            <AppGlyph app={a} size={mini} />
          </View>
        ))}
      </View>
      {showLabel ? (
        <Text numberOfLines={1} allowFontScaling={labelPrefs.followFontSize} maxFontSizeMultiplier={1.4} style={[styles.label, wallpaperText]}>
          {folder.name}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  cell: { alignItems: 'center', paddingVertical: 6 },
  label: { fontSize: 12, marginTop: 5, maxWidth: '100%', textAlign: 'center' },
  demo: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -4, bottom: -4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 9, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  newDot: { position: 'absolute', right: -2, top: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#4ADE80', borderWidth: 1.5, borderColor: '#0B1020' },
  center: { alignItems: 'center', justifyContent: 'center' },
  // 0.6: iOS style: no heavy drop shadow under icons, regular weight labels.
  liquidShadow: {},
  liquidLabel: { fontSize: 12, fontWeight: '400', letterSpacing: 0, marginTop: 5 },
  liquidOnWall: { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 0.5 }, textShadowRadius: 2 },
  remove: { position: 'absolute', left: -8, top: -8 },
  removeInner: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  notifDot: { position: 'absolute', right: -2, top: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF3B30', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)' },
  notifCount: { position: 'absolute', right: -6, top: -6, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.9)' },
  notifText: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 13 },
  folder: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', borderWidth: 1, padding: 3 },
});
