import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { IconName, WeatherCity } from '../types';

/**
 * 0.8: weather from Open-Meteo (free, no account, no key). Only the city's
 * coordinates are sent. The last result is kept on the phone and refreshed
 * every 30 minutes while a weather widget is on screen.
 */
export type Weather = {
  at: number;
  cityKey: string;
  temp: number;
  code: number;
  isDay: boolean;
  high: number;
  low: number;
  hours: Array<{ time: number; temp: number; code: number; isDay: boolean }>;
};

const KEY = 'orbit.weather.v1';
const FRESH_MS = 30 * 60 * 1000;
let memo: Weather | null = null;
const listeners = new Set<(w: Weather | null) => void>();
let inflight: Promise<void> | null = null;

const cityKey = (c: WeatherCity, unit: string) => `${c.lat.toFixed(2)},${c.lon.toFixed(2)},${unit}`;

export async function searchCities(q: string): Promise<WeatherCity[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(q.trim())}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('City search failed');
  const json = await res.json();
  return (json.results ?? []).map((r: any) => ({
    name: String(r.name),
    country: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: Number(r.latitude),
    lon: Number(r.longitude),
  }));
}

async function load(city: WeatherCity, unit: 'c' | 'f'): Promise<Weather> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day` +
    `&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto&timeformat=unixtime` +
    (unit === 'f' ? '&temperature_unit=fahrenheit' : '');
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather failed');
  const j = await res.json();
  const now = Date.now() / 1000;
  const times: number[] = j.hourly?.time ?? [];
  const start = Math.max(0, times.findIndex((t) => t + 3600 > now));
  const hours = times.slice(start, start + 6).map((t, i) => ({
    time: t * 1000,
    temp: Math.round(j.hourly.temperature_2m[start + i]),
    code: j.hourly.weather_code[start + i],
    isDay: j.hourly.is_day[start + i] === 1,
  }));
  return {
    at: Date.now(),
    cityKey: cityKey(city, unit),
    temp: Math.round(j.current?.temperature_2m ?? 0),
    code: j.current?.weather_code ?? 0,
    isDay: (j.current?.is_day ?? 1) === 1,
    high: Math.round(j.daily?.temperature_2m_max?.[0] ?? 0),
    low: Math.round(j.daily?.temperature_2m_min?.[0] ?? 0),
    hours,
  };
}

function publish(w: Weather | null) {
  memo = w;
  listeners.forEach((l) => l(w));
}

export async function refreshWeather(city: WeatherCity, unit: 'c' | 'f', force = false) {
  const key = cityKey(city, unit);
  if (!memo) {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) memo = JSON.parse(raw);
    } catch {}
  }
  if (!force && memo && memo.cityKey === key && Date.now() - memo.at < FRESH_MS) return publish(memo);
  if (inflight) return inflight;
  inflight = load(city, unit)
    .then((w) => {
      publish(w);
      AsyncStorage.setItem(KEY, JSON.stringify(w)).catch(() => {});
    })
    .catch(() => {
      // Offline or the service is down: keep showing the last result for this city.
      publish(memo && memo.cityKey === key ? memo : null);
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useWeather(city: WeatherCity | null, unit: 'c' | 'f') {
  const [w, setW] = useState<Weather | null>(city && memo && memo.cityKey === cityKey(city, unit) ? memo : null);
  useEffect(() => {
    if (!city) return;
    const key = cityKey(city, unit);
    const l = (x: Weather | null) => setW(x && x.cityKey === key ? x : null);
    listeners.add(l);
    refreshWeather(city, unit);
    const t = setInterval(() => refreshWeather(city, unit), FRESH_MS);
    return () => {
      listeners.delete(l);
      clearInterval(t);
    };
  }, [city?.lat, city?.lon, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  return w;
}

/** WMO weather codes to a short word and an Ionicon. */
export function describe(code: number, isDay = true): { text: string; icon: IconName } {
  if (code === 0) return { text: 'Clear', icon: isDay ? 'sunny' : 'moon' };
  if (code <= 2) return { text: 'Partly cloudy', icon: isDay ? 'partly-sunny' : 'cloudy-night' };
  if (code === 3) return { text: 'Cloudy', icon: 'cloud' };
  if (code === 45 || code === 48) return { text: 'Fog', icon: 'cloud' };
  if (code >= 51 && code <= 57) return { text: 'Drizzle', icon: 'rainy' };
  if (code >= 61 && code <= 67) return { text: 'Rain', icon: 'rainy' };
  if (code >= 71 && code <= 77) return { text: 'Snow', icon: 'snow' };
  if (code >= 80 && code <= 82) return { text: 'Showers', icon: 'rainy' };
  if (code === 85 || code === 86) return { text: 'Snow showers', icon: 'snow' };
  if (code >= 95) return { text: 'Thunderstorm', icon: 'thunderstorm' };
  return { text: 'Cloudy', icon: 'cloud' };
}
