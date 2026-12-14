import { useColorScheme } from 'react-native';
import type { Settings } from '../types';

export const ACCENTS = ['#7C9CFF', '#4ADE80', '#F59E0B', '#F472B6', '#22D3EE', '#A78BFA', '#F87171', '#FACC15'];

export type Palette = {
  dark: boolean;
  text: string;
  textDim: string;
  surface: string;
  surfaceStrong: string;
  border: string;
  sheet: string;
  accent: string;
  danger: string;
  scrim: string;
  /** True when the Liquid look is on: sheets and panels use glass. */
  liquid: boolean;
};

export function makePalette(dark: boolean, accent: string, liquid = false): Palette {
  const base: Omit<Palette, 'liquid'> = dark
    ? {
        dark,
        text: '#F5F7FF',
        textDim: 'rgba(245,247,255,0.65)',
        surface: 'rgba(20,24,38,0.55)',
        surfaceStrong: 'rgba(16,19,30,0.94)',
        border: 'rgba(255,255,255,0.12)',
        sheet: '#141826',
        accent,
        danger: '#F87171',
        scrim: 'rgba(0,0,0,0.55)',
      }
    : {
        dark,
        text: '#10131E',
        textDim: 'rgba(16,19,30,0.6)',
        surface: 'rgba(255,255,255,0.6)',
        surfaceStrong: 'rgba(248,249,252,0.96)',
        border: 'rgba(0,0,0,0.1)',
        sheet: '#F7F8FC',
        accent,
        danger: '#DC2626',
        scrim: 'rgba(0,0,0,0.35)',
      };
  if (!liquid) return { ...base, liquid };
  // Liquid: see-through sheets with a frosted tint, softer scrim.
  return dark
    ? // 0.6: iOS style system greys for sheets and lists.
      { ...base, liquid, sheet: 'rgba(28,28,30,0.96)', surfaceStrong: 'rgba(18,18,20,0.94)', border: 'rgba(84,84,88,0.6)', scrim: 'rgba(0,0,0,0.3)', accent: base.accent }
    : { ...base, liquid, sheet: 'rgba(242,242,247,0.97)', surfaceStrong: 'rgba(242,242,247,0.95)', border: 'rgba(60,60,67,0.29)', scrim: 'rgba(0,0,0,0.2)' };
}

export function usePalette(settings: Settings, accentOverride?: string): Palette {
  const scheme = useColorScheme();
  const dark = settings.theme === 'system' ? scheme !== 'light' : settings.theme === 'dark';
  return makePalette(dark, accentOverride ?? settings.accent, settings.look === 'liquid');
}

/** Text on the home screen sits on the wallpaper, so it is always light with a shadow. */
export const wallpaperText = {
  color: '#FFFFFF',
  textShadowColor: 'rgba(0,0,0,0.55)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
} as const;
