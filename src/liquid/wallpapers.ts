import type { ImageSourcePropType } from 'react-native';
import type { SceneId, WallpaperId } from '../types';

export type GradientLayer = { colors: [string, string, ...string[]]; start: { x: number; y: number }; end: { x: number; y: number }; locations?: [number, number, ...number[]] };
export type WallpaperDef = { id: WallpaperId; name: string; layers: GradientLayer[]; dark: boolean };

/** Orbit's own wallpapers: layered gradients that read like soft colour fields. */
export const WALLPAPERS: WallpaperDef[] = [
  {
    id: 'aurora',
    name: 'Aurora',
    dark: true,
    layers: [
      { colors: ['#0B1030', '#1B1F5E', '#3A1C71'], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(0,212,255,0.55)', 'rgba(0,212,255,0)'], start: { x: 0, y: 0.15 }, end: { x: 0.75, y: 0.55 } },
      { colors: ['rgba(255,64,160,0)', 'rgba(255,64,160,0.55)'], start: { x: 0.2, y: 0.45 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(120,255,200,0.35)', 'rgba(120,255,200,0)'], start: { x: 1, y: 0 }, end: { x: 0.45, y: 0.4 } },
    ],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    dark: false,
    layers: [
      { colors: ['#FF7E5F', '#FEB47B', '#FFD1A1'], start: { x: 0, y: 0 }, end: { x: 0, y: 1 } },
      { colors: ['rgba(155,60,255,0.55)', 'rgba(155,60,255,0)'], start: { x: 0, y: 0 }, end: { x: 0.8, y: 0.5 } },
      { colors: ['rgba(255,60,90,0)', 'rgba(255,60,90,0.45)'], start: { x: 0.2, y: 0.5 }, end: { x: 1, y: 1 } },
    ],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    dark: true,
    layers: [
      { colors: ['#021B3A', '#04508C', '#0AA5C8'], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(80,255,220,0.45)', 'rgba(80,255,220,0)'], start: { x: 1, y: 0.1 }, end: { x: 0.3, y: 0.6 } },
      { colors: ['rgba(0,0,40,0)', 'rgba(0,0,40,0.5)'], start: { x: 0.5, y: 0.5 }, end: { x: 0.5, y: 1 } },
    ],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    dark: true,
    layers: [
      { colors: ['#15161A', '#2A2D35', '#0E0F12'], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)'], start: { x: 0, y: 0 }, end: { x: 0.7, y: 0.6 } },
      { colors: ['rgba(124,156,255,0)', 'rgba(124,156,255,0.22)'], start: { x: 0.3, y: 0.4 }, end: { x: 1, y: 1 } },
    ],
  },
  {
    id: 'blossom',
    name: 'Blossom',
    dark: false,
    layers: [
      { colors: ['#FBD3E9', '#BB377D'], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(255,255,255,0.6)', 'rgba(255,255,255,0)'], start: { x: 0, y: 0 }, end: { x: 0.6, y: 0.5 } },
      { colors: ['rgba(110,60,255,0)', 'rgba(110,60,255,0.4)'], start: { x: 0.4, y: 0.4 }, end: { x: 1, y: 1 } },
    ],
  },
  {
    id: 'forest',
    name: 'Forest',
    dark: true,
    layers: [
      { colors: ['#0B2B1E', '#145A3A', '#0B3D2E'], start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
      { colors: ['rgba(200,255,120,0.38)', 'rgba(200,255,120,0)'], start: { x: 0, y: 0 }, end: { x: 0.7, y: 0.55 } },
      { colors: ['rgba(0,60,90,0)', 'rgba(0,60,90,0.55)'], start: { x: 0.3, y: 0.5 }, end: { x: 1, y: 1 } },
    ],
  },
];

export type SceneDef = { id: SceneId; name: string; image: ImageSourcePropType; thumb: ImageSourcePropType; dark: boolean };

/**
 * 0.3: scenic picture wallpapers. Orbit draws them itself with
 * tools/wallpapers/make_wallpapers.py. Each is a little wider than a phone,
 * so the home screen can slide it as you change pages.
 */
export const SCENES: SceneDef[] = [
  { id: 'aurora-lake', name: 'Aurora', image: require('../../assets/wallpapers/aurora-lake.jpg'), thumb: require('../../assets/wallpapers/aurora-lake-thumb.jpg'), dark: true },
  { id: 'savanna', name: 'Savanna', image: require('../../assets/wallpapers/savanna.jpg'), thumb: require('../../assets/wallpapers/savanna-thumb.jpg'), dark: true },
  { id: 'peaks', name: 'Peaks', image: require('../../assets/wallpapers/peaks.jpg'), thumb: require('../../assets/wallpapers/peaks-thumb.jpg'), dark: true },
  { id: 'lagoon', name: 'Lagoon', image: require('../../assets/wallpapers/lagoon.jpg'), thumb: require('../../assets/wallpapers/lagoon-thumb.jpg'), dark: false },
  { id: 'dunes', name: 'Dunes', image: require('../../assets/wallpapers/dunes.jpg'), thumb: require('../../assets/wallpapers/dunes-thumb.jpg'), dark: false },
  { id: 'pines', name: 'Pines', image: require('../../assets/wallpapers/pines.jpg'), thumb: require('../../assets/wallpapers/pines-thumb.jpg'), dark: false },
  { id: 'nebula', name: 'Nebula', image: require('../../assets/wallpapers/nebula.jpg'), thumb: require('../../assets/wallpapers/nebula-thumb.jpg'), dark: true },
  { id: 'liquid', name: 'Liquid', image: require('../../assets/wallpapers/liquid.jpg'), thumb: require('../../assets/wallpapers/liquid-thumb.jpg'), dark: true },
];

export function sceneDef(id: WallpaperId): SceneDef | null {
  return SCENES.find((w) => w.id === id) ?? null;
}

/** How much wider than the screen a scene is drawn, for the page slide. */
export const PARALLAX_EXTRA = 0.18;

export function wallpaperDef(id: WallpaperId): WallpaperDef | null {
  return WALLPAPERS.find((w) => w.id === id) ?? null;
}

/** Lighten (amt > 0) or darken (amt < 0) a #RRGGBB colour. */
export function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
