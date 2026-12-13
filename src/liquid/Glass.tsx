import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useRef } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { ComponentRef, RefObject } from 'react';
import type { Settings } from '../types';
import { wallpaperDef } from './wallpapers';

type GlassCtx = { target: RefObject<ComponentRef<typeof View> | null> | null; blur: boolean; strength: number };
const Ctx = createContext<GlassCtx>({ target: null, blur: false, strength: 0.7 });

/** Orbit's own wallpaper, drawn as layered gradients. */
export function Wallpaper({ id }: { id: Settings['wallpaper'] }) {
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
  const blur = liquid && own && !settings.lowEnd;
  return (
    <Ctx.Provider value={{ target: blur ? target : null, blur, strength: settings.glass }}>
      {own ? (
        <BlurTargetView ref={target} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Wallpaper id={settings.wallpaper} />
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
};

/** A rounded glass panel: blur (when possible), tint, a light sheen on top and a bright rim. */
export function Glass({ radius = 28, style, children, tone = 'light', thick, pointerEvents }: GlassProps) {
  const { target, blur, strength } = useGlass();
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
      <LinearGradient
        colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']}
        locations={[0, 0.35, 0.7]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: 'rgba(255,255,255,0.32)', borderBottomColor: 'rgba(255,255,255,0.12)' }]} />
      {children}
    </View>
  );
}
