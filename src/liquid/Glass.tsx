import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import type { ComponentRef, RefObject } from 'react';
import type { Settings } from '../types';
import { PARALLAX_EXTRA, sceneDef, wallpaperDef } from './wallpapers';

/**
 * 0.3: the home pager writes its scroll position here, and scenic
 * wallpapers slide a little with it (the page-swipe parallax).
 */
export const wallpaperScroll = new Animated.Value(0);

type GlassCtx = { target: RefObject<ComponentRef<typeof View> | null> | null; blur: boolean; strength: number };
const Ctx = createContext<GlassCtx>({ target: null, blur: false, strength: 0.7 });

/** A scenic picture wallpaper that slides as you swipe between home pages. */
function SceneWallpaper({ id, parallax }: { id: Settings['wallpaper']; parallax: boolean }) {
  const scene = sceneDef(id);
  const { width, height } = useWindowDimensions();
  if (!scene) return null;
  const extra = Math.round(width * PARALLAX_EXTRA);
  // Fully slid after four pages; later pages keep the last position.
  const translateX = parallax
    ? wallpaperScroll.interpolate({ inputRange: [0, width * 4], outputRange: [0, -extra], extrapolate: 'clamp' })
    : -extra / 2;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      <Animated.Image
        source={scene.image}
        resizeMode="cover"
        fadeDuration={0}
        style={{ position: 'absolute', top: 0, left: 0, width: width + extra, height: Math.max(height, 1), transform: [{ translateX }] }}
      />
    </View>
  );
}

/** Orbit's own wallpaper: a scenic picture (0.3) or layered gradients (0.2). */
export function Wallpaper({ id, parallax = false }: { id: Settings['wallpaper']; parallax?: boolean }) {
  if (sceneDef(id)) return <SceneWallpaper id={id} parallax={parallax} />;
  const def = wallpaperDef(id);
  if (!def) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {def.layers.map((l, i) => (
        <LinearGradient key={i} colors={l.colors} start={l.start} end={l.end} locations={l.locations} style={StyleSheet.absoluteFill} />
      ))}
    </View>
  );
}

/**
 * Puts Orbit's wallpaper in a blur target so glass panels can blur it.
 * With the phone's own wallpaper nothing in the app can be blurred (Android
 * draws it behind the app), so glass falls back to a frosted tint.
 */
export function GlassStage({ settings, children }: { settings: Settings; children: React.ReactNode }) {
  const target = useRef<ComponentRef<typeof View> | null>(null);
  const liquid = settings.look === 'liquid';
  const own = settings.wallpaper !== 'system';
  const blur = liquid && own && !settings.lowEnd && settings.blurEffect !== false;
  return (
    <Ctx.Provider value={{ target: blur ? target : null, blur, strength: settings.glass }}>
      {own ? (
        <BlurTargetView ref={target} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Wallpaper id={settings.wallpaper} parallax={settings.parallax} />
        </BlurTargetView>
      ) : null}
      {children}
    </Ctx.Provider>
  );
}

export function useGlass() {
  return useContext(Ctx);
}

type GlassProps = {
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** 'light' reads as clear glass, 'dark' as smoked glass. */
  tone?: 'light' | 'dark';
  /** Extra opacity for panels that hold text, like Control Centre. */
  thick?: boolean;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  /** 0.6: iOS style material: blur and tint only, no sheen or bright rim. */
  plain?: boolean;
  /**
   * 0.7: tint only, no live blur. Used for panels inside lists and pages
   * that scroll, since blurring every frame is what made scrolling heavy.
   */
  lite?: boolean;
};

/** A rounded glass panel: blur (when possible), tint, a light sheen on top and a bright rim. */
// 0.6: plain (iOS material) is now the default everywhere; pass plain={false} for the 0.2 to 0.5 sheen.
export function Glass({ radius = 28, style, children, tone = 'light', thick, pointerEvents, plain = true, lite }: GlassProps) {
  const g = useGlass();
  const blur = g.blur && !lite;
  const target = blur ? g.target : null;
  const strength = g.strength;
  const k = Math.max(0.2, Math.min(1, strength));
  const tint = tone === 'dark' ? `rgba(12,14,22,${(thick ? 0.5 : 0.28) + (blur ? 0 : 0.12)})` : `rgba(255,255,255,${(thick ? 0.2 : 0.12) + (blur ? 0 : 0.06)})`;
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]} pointerEvents={pointerEvents}>
      {blur && target ? (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={Math.round(30 + 60 * k)}
          tint={tone === 'dark' ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} pointerEvents="none" />
      {plain ? null : (
      <LinearGradient
        colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']}
        locations={[0, 0.35, 0.7]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      )}
      {plain ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: 'rgba(255,255,255,0.32)', borderBottomColor: 'rgba(255,255,255,0.12)' }]} />
      )}
      {children}
    </View>
  );
}
