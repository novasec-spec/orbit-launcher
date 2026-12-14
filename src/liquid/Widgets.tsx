import { Ionicons } from '@expo/vector-icons';
import * as Battery from 'expo-battery';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { native } from '../lib/native';
import { useStore } from '../state/store';
import { describe, useWeather } from '../lib/weather';
import type { AppEntry, Note } from '../types';
import { Glass } from './Glass';

function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 } as const;

/** Big clock across the top, like a lock screen. */
export function LiquidClock() {
  const { tap } = useStore();
  const now = useNow(15_000);
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <Pressable onPress={() => { tap(); native.clock(); }} style={styles.clockWrap} accessibilityLabel="Open clock">
      <Text style={[styles.clockDate, shadow]}>{date}</Text>
      <Text style={[styles.clockTime, shadow]}>{time}</Text>
    </Pressable>
  );
}

/** Two square widgets: calendar day and battery with mode and focus. */
export function LiquidWidgets({ onModePress, onFocusPress }: { onModePress: () => void; onFocusPress: () => void }) {
  const { state, mode, tap } = useStore();
  const { width } = useWindowDimensions();
  const now = useNow(state.focus ? 1000 : 30_000);
  const level = Battery.useBatteryLevel();
  const charging = Battery.useBatteryState() === Battery.BatteryState.CHARGING;
  const pct = level >= 0 ? Math.round(level * 100) : null;
  const side = Math.min(180, (width - 22 * 2 - 16) / 2);

  let focusLeft: string | null = null;
  if (state.focus) {
    const ms = Math.max(0, state.focus.endsAt - now.getTime());
    focusLeft = `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  }
  const weekday = now.toLocaleDateString([], { weekday: 'long' }).toUpperCase();
  const month = now.toLocaleDateString([], { day: 'numeric', month: 'long' });
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const low = pct !== null && pct < 20 && !charging;

  return (
    <View style={styles.row}>
      <Glass radius={26} style={[styles.widget, { width: side, height: side, justifyContent: 'space-between' }]}>
        <Pressable onPress={() => { tap(); native.calendar(); }} accessibilityLabel="Open calendar">
          <Text style={[styles.weekday, { color: mode.accent }]}>{weekday}</Text>
          <Text style={[styles.small, shadow, { marginTop: 2 }]}>{month}</Text>
        </Pressable>
        <Pressable onPress={() => { tap(); native.clock(); }} accessibilityLabel="Open clock">
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.day, shadow]}>{time}</Text>
        </Pressable>
      </Glass>
      <Glass radius={26} style={[styles.widget, { width: side, height: side, justifyContent: 'space-between' }]}>
        {state.settings.showBattery && pct !== null ? (
          <View>
            <View style={styles.inline}>
              <Ionicons name={charging ? 'battery-charging' : 'battery-half'} size={18} color={low ? '#FF6B6B' : '#fff'} />
              <Text style={[styles.big, shadow]}>{pct}%</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: low ? '#FF6B6B' : charging ? '#4ADE80' : '#fff' }]} />
            </View>
          </View>
        ) : (
          <View />
        )}
        <Pressable onPress={onModePress} style={styles.modeRow} accessibilityLabel="Switch mode">
          <View style={[styles.modeDot, { backgroundColor: mode.accent }]}>
            <Ionicons name={mode.icon} size={14} color="#fff" />
          </View>
          <Text style={[styles.small, shadow, { flex: 1 }]} numberOfLines={1}>{mode.name}</Text>
          <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.8)" />
        </Pressable>
        <Pressable onPress={onFocusPress} style={styles.modeRow} accessibilityLabel="Focus">
          <View style={[styles.modeDot, { backgroundColor: focusLeft ? '#22C55E' : 'rgba(255,255,255,0.25)' }]}>
            <Ionicons name="hourglass-outline" size={14} color="#fff" />
          </View>
          <Text style={[styles.small, shadow, { flex: 1, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{focusLeft ?? 'Focus'}</Text>
        </Pressable>
      </Glass>
    </View>
  );
}

/** Glass notes widget. */
export function LiquidNotes({ notes, onPress }: { notes: Note[]; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ marginHorizontal: 22, marginTop: 14 }} accessibilityLabel="Notes">
      <Glass radius={22} lite style={{ padding: 14 }}>
        <View style={[styles.inline, { marginBottom: 6 }]}>
          <Ionicons name="create" size={15} color="#FFD60A" />
          <Text style={[styles.notesTitle, shadow]}>Notes</Text>
        </View>
        {notes.map((n) => (
          <View key={n.id} style={[styles.inline, { marginTop: 4 }]}>
            <Ionicons name="ellipse-outline" size={12} color="rgba(255,255,255,0.8)" />
            <Text numberOfLines={1} style={[styles.noteLine, shadow]}>{n.text}</Text>
          </View>
        ))}
      </Glass>
    </Pressable>
  );
}

/**
 * 0.3: "Most used" glass row on page one. It fills itself from how often
 * you open apps, so the apps you reach for most are always one tap away.
 */
export function LiquidMostUsed({ count, iconSize, onLongPress }: { count: number; iconSize: number; onLongPress: (app: AppEntry) => void }) {
  const { state, mostUsed, labelOf, launch, tap } = useStore();
  const { width } = useWindowDimensions();
  const apps = mostUsed.slice(0, count);
  if (!apps.length) return null;
  const inner = width - 22 * 2 - 12;
  return (
    <View style={{ marginHorizontal: 22, marginTop: 14 }}>
      <Glass radius={26} style={{ paddingTop: 10, paddingBottom: 4, paddingHorizontal: 6 }}>
        <View style={[styles.inline, { paddingHorizontal: 8 }]}>
          <Ionicons name="flame" size={14} color="#FF9F0A" />
          <Text style={[styles.mostTitle, shadow]}>Most used</Text>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {apps.map((a) => (
            <AppIcon
              key={a.key}
              app={a}
              label={labelOf(a)}
              size={Math.round(iconSize * 0.82)}
              width={inner / count}
              showLabel
              onWallpaper
              liquid
              locked={state.locked.includes(a.key)}
              mindful={state.mindful.includes(a.key)}
              onPress={() => launch(a)}
              onLongPress={() => { tap('medium'); onLongPress(a); }}
            />
          ))}
        </View>
      </Glass>
    </View>
  );
}

/** Side of an iOS style small (2 by 2) widget for this screen width. */
export function smallWidgetSide(width: number) {
  return Math.min(176, (width - 24 * 2 - 20) / 2);
}

/** 0.7: small calendar day widget (weekday in red over a big date). */
export function CalendarSmall({ side, lite }: { side: number; lite?: boolean }) {
  const { tap } = useStore();
  const now = useNow(60_000);
  const weekday = now.toLocaleDateString([], { weekday: 'long' }).toUpperCase();
  const month = now.toLocaleDateString([], { month: 'long' });
  return (
    <Pressable onPress={() => { tap(); native.calendar(); }} accessibilityLabel="Open calendar">
      <Glass radius={24} lite={lite} thick style={[styles.iosSmall, { width: side, height: side }]}>
        <Text style={styles.iosWeekday}>{weekday}</Text>
        <Text style={styles.iosDate}>{now.getDate()}</Text>
        <Text style={[styles.iosSub, { marginTop: 'auto' }]}>{month}</Text>
      </Glass>
    </Pressable>
  );
}

/** 0.7: small battery widget with a coloured ring. */
export function BatterySmall({ side, lite }: { side: number; lite?: boolean }) {
  const { state, tap } = useStore();
  const level = Battery.useBatteryLevel();
  const charging = Battery.useBatteryState() === Battery.BatteryState.CHARGING;
  const pct = level >= 0 ? Math.round(level * 100) : null;
  const low = pct !== null && pct <= 20 && !charging;
  const ring = low ? '#FF453A' : charging ? '#30D158' : '#fff';
  return (
    <Pressable onPress={() => { tap(); native.systemSettings('android.intent.action.POWER_USAGE_SUMMARY'); }} accessibilityLabel="Battery">
      <Glass radius={24} lite={lite} tone="dark" style={[styles.iosSmall, { width: side, height: side, alignItems: 'center', justifyContent: 'center' }]}>
        {state.settings.showBattery !== false && pct !== null ? (
          <>
            <View style={[styles.ring, { width: side * 0.52, height: side * 0.52, borderRadius: side * 0.26, borderColor: ring }]}>
              <Ionicons name={charging ? 'flash' : 'phone-portrait-outline'} size={side * 0.18} color="#fff" />
            </View>
            <Text style={[styles.iosBig, { marginTop: 10 }]}>{pct}%</Text>
          </>
        ) : (
          <Ionicons name="battery-half-outline" size={40} color="#fff" />
        )}
      </Glass>
    </Pressable>
  );
}

/** 0.7: small analog clock widget. The hands are plain views turned by the time. */
export function AnalogClockSmall({ side, lite }: { side: number; lite?: boolean }) {
  const { tap } = useStore();
  const now = useNow(1000);
  const face = side - 24;
  const h = (now.getHours() % 12) + now.getMinutes() / 60;
  const m = now.getMinutes() + now.getSeconds() / 60;
  const sec = now.getSeconds();
  const hand = (len: number, w: number, deg: number, color: string) => (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${deg}deg` }] }]}>
      <View style={{ width: w, height: len, borderRadius: w / 2, backgroundColor: color, transform: [{ translateY: -len / 2 }] }} />
    </View>
  );
  return (
    <Pressable onPress={() => { tap(); native.clock(); }} accessibilityLabel="Open clock">
      <Glass radius={24} lite={lite} tone="dark" style={[styles.iosSmall, { width: side, height: side, padding: 12 }]}>
        <View style={{ width: face, height: face, borderRadius: face / 2, backgroundColor: 'rgba(255,255,255,0.94)' }}>
          {Array.from({ length: 12 }, (_, i) => (
            <View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${i * 30}deg` }] }]}>
              <View style={{ width: i % 3 === 0 ? 3 : 1.5, height: i % 3 === 0 ? 9 : 6, marginTop: 5, backgroundColor: i % 3 === 0 ? '#1C1C1E' : '#8E8E93', borderRadius: 1 }} />
            </View>
          ))}
          {hand(face * 0.26, 4, h * 30, '#1C1C1E')}
          {hand(face * 0.38, 3, m * 6, '#1C1C1E')}
          {hand(face * 0.42, 1.5, sec * 6, '#FF9F0A')}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF9F0A', borderWidth: 1.5, borderColor: '#1C1C1E' }} />
          </View>
        </View>
      </Glass>
    </Pressable>
  );
}

/**
 * 0.6: two iOS style small widgets for the top of page one. Each takes two rows.
 * 0.7: you pick the pair in Settings, and they skip the live blur so swiping stays smooth.
 */
export function IOSWidgets() {
  const { state } = useStore();
  const { width } = useWindowDimensions();
  const side = smallWidgetSide(width);
  const pair = state.settings.pageOneWidgets ?? 'calendar-battery';
  return (
    <View style={[styles.row, { paddingHorizontal: 24, marginTop: 14 }]}>
      {pair === 'clock-battery' ? <AnalogClockSmall side={side} lite /> : pair.startsWith('month') ? <MonthSmall side={side} lite /> : <CalendarSmall side={side} lite />}
      {pair === 'calendar-clock' || pair === 'month-clock' ? <AnalogClockSmall side={side} lite /> : <BatterySmall side={side} lite />}
    </View>
  );
}

/** 0.8: small widget with the whole month, today in a red circle. */
export function MonthSmall({ side, lite }: { side: number; lite?: boolean }) {
  const { tap } = useStore();
  const now = useNow(60_000);
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cells: Array<number | null> = [...Array.from({ length: first }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const rows = cells.length / 7;
  const cell = (side - 20) / 7;
  const fs = Math.max(8, Math.min(11, cell * 0.52));
  return (
    <Pressable onPress={() => { tap(); native.calendar(); }} accessibilityLabel="Open calendar">
      <Glass radius={24} lite={lite} tone="dark" style={{ width: side, height: side, paddingHorizontal: 10, paddingTop: 10 }}>
        <Text style={[styles.iosWeekday, { fontSize: 11 }]}>{now.toLocaleDateString([], { month: 'long' }).toUpperCase()}</Text>
        <View style={{ flexDirection: 'row', marginTop: 3 }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <Text key={i} style={{ width: cell, textAlign: 'center', color: 'rgba(255,255,255,0.55)', fontSize: fs - 1, fontWeight: '600' }}>{d}</Text>
          ))}
        </View>
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', height: Math.min(cell, (side - 44) / rows) }}>
            {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
              const today = d === now.getDate();
              return (
                <View key={i} style={{ width: cell, alignItems: 'center', justifyContent: 'center' }}>
                  {d ? (
                    <View style={today ? { backgroundColor: '#FF453A', borderRadius: 99, minWidth: fs + 7, height: fs + 7, alignItems: 'center', justifyContent: 'center' } : null}>
                      <Text style={{ color: today ? '#fff' : i === 0 || i === 6 ? 'rgba(255,255,255,0.6)' : '#fff', fontSize: fs, fontWeight: today ? '700' : '500', fontVariant: ['tabular-nums'] }}>{d}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </Glass>
    </Pressable>
  );
}

/** 0.8: weather now and for the next hours, for the city chosen in Settings. */
export function WeatherWidget({ onSetup }: { onSetup: () => void }) {
  const { state, tap } = useStore();
  const city = state.settings.weatherCity ?? null;
  const unit = state.settings.weatherUnit ?? 'c';
  const w = useWeather(city, unit);
  if (!city) {
    return (
      <Pressable onPress={() => { tap(); onSetup(); }} style={{ marginHorizontal: 20, marginTop: 14 }} accessibilityLabel="Set up weather">
        <Glass radius={24} lite style={[styles.inline, { padding: 16, gap: 12 }]}>
          <Ionicons name="partly-sunny" size={28} color="#FFD60A" />
          <View style={{ flex: 1 }}>
            <Text style={styles.iosBig}>Weather</Text>
            <Text style={styles.iosSub}>Tap to pick your city in Settings</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.6)" />
        </Glass>
      </Pressable>
    );
  }
  const now = w ? describe(w.code, w.isDay) : null;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ padding: 16, backgroundColor: w ? (w.isDay ? 'rgba(64,140,230,0.35)' : 'rgba(20,30,70,0.45)') : undefined }}>
        <View style={[styles.inline, { justifyContent: 'space-between' }]}>
          <View style={styles.inline}>
            <Text style={[styles.iosBig, { fontSize: 17 }]} numberOfLines={1}>{city.name}</Text>
            <Ionicons name="navigate" size={12} color="#fff" />
          </View>
          {now ? <Ionicons name={now.icon} size={22} color="#fff" /> : null}
        </View>
        <View style={[styles.inline, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
          <Text style={{ color: '#fff', fontSize: 50, fontWeight: '200', letterSpacing: -1 }}>{w ? `${w.temp}°` : '--'}</Text>
          {w && now ? (
            <View style={{ alignItems: 'flex-end', paddingBottom: 8 }}>
              <Text style={[styles.small, { fontWeight: '600' }]}>{now.text}</Text>
              <Text style={styles.small}>H:{w.high}° L:{w.low}°</Text>
            </View>
          ) : (
            <Text style={[styles.iosSub, { paddingBottom: 10 }]}>Loading</Text>
          )}
        </View>
        {w ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            {w.hours.slice(0, 5).map((h, i) => {
              const d = describe(h.code, h.isDay);
              return (
                <View key={h.time} style={{ alignItems: 'center', gap: 5, flex: 1 }}>
                  <Text style={[styles.iosSub, { color: '#fff', fontSize: 12 }]}>{i === 0 ? 'Now' : new Date(h.time).toLocaleTimeString([], { hour: 'numeric' })}</Text>
                  <Ionicons name={d.icon} size={18} color="#fff" />
                  <Text style={[styles.small, { fontWeight: '600' }]}>{h.temp}°</Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </Glass>
    </View>
  );
}

/** 0.8: the apps opened last from Orbit, newest first. */
export function RecentlyOpenedWidget({ onLongPress }: { onLongPress: (app: AppEntry) => void }) {
  const { state, appMap, labelOf, launch, tap, isVisible } = useStore();
  const { width } = useWindowDimensions();
  const apps = Object.entries(state.usage)
    .filter(([key, u]) => u.last > 0 && isVisible(key))
    .sort((a, b) => b[1].last - a[1].last)
    .map(([key]) => appMap.get(key))
    .filter((a): a is AppEntry => !!a)
    .slice(0, 8);
  const inner = width - 20 * 2 - 12;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ paddingTop: 12, paddingBottom: 6, paddingHorizontal: 6, minHeight: 96 }}>
        <Text style={[styles.iosHeader, { paddingHorizontal: 10, marginBottom: 6 }]}>RECENTLY OPENED</Text>
        {apps.length === 0 ? (
          <Text style={[styles.iosSub, { paddingHorizontal: 10, paddingVertical: 14, textAlign: 'center' }]}>Apps you open show up here</Text>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {apps.map((a) => (
              <AppIcon
                key={a.key}
                app={a}
                label={labelOf(a)}
                size={Math.min(56, Math.round((inner / 4) * 0.66))}
                width={inner / 4}
                showLabel
                onWallpaper
                liquid
                locked={state.locked.includes(a.key)}
                mindful={state.mindful.includes(a.key)}
                onPress={() => launch(a)}
                onLongPress={() => { tap('medium'); onLongPress(a); }}
              />
            ))}
          </View>
        )}
      </Glass>
    </View>
  );
}

/** 0.7: a row of two small widgets for the Today view: clock and battery. */
export function TodaySmalls() {
  const { width } = useWindowDimensions();
  const side = Math.min(176, (width - 20 * 2 - 16) / 2);
  return (
    <View style={[styles.row, { paddingHorizontal: 20, marginTop: 14 }]}>
      <AnalogClockSmall side={side} lite />
      <BatterySmall side={side} lite />
    </View>
  );
}

/** 0.7: how many times you opened each app from Orbit today, top four with bars. */
export function OpensTodayWidget() {
  const { state, appMap, labelOf, launch } = useStore();
  const today = new Date().toISOString().slice(0, 10);
  const rows = Object.entries(state.usage)
    .filter(([, u]) => u.day === today && u.today > 0)
    .map(([key, u]) => ({ app: appMap.get(key), n: u.today }))
    .filter((r): r is { app: AppEntry; n: number } => !!r.app)
    .sort((a, b) => b.n - a.n);
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  const top = rows.slice(0, 4);
  const max = top[0]?.n ?? 1;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ padding: 14 }}>
        <View style={[styles.inline, { justifyContent: 'space-between' }]}>
          <Text style={styles.iosHeader}>OPENED TODAY</Text>
          <Text style={[styles.iosHeader, { color: '#fff' }]}>{total} {total === 1 ? 'open' : 'opens'}</Text>
        </View>
        {top.length === 0 ? (
          <Text style={[styles.iosSub, { marginTop: 8 }]}>Apps you open from Orbit today show up here.</Text>
        ) : (
          top.map((r, i) => (
            <Pressable key={r.app.key} onPress={() => launch(r.app)} style={[styles.inline, { marginTop: 8 }]} accessibilityLabel={`Open ${labelOf(r.app)}`}>
              <Text style={[styles.small, { width: 96 }]} numberOfLines={1}>{labelOf(r.app)}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.max(6, (r.n / max) * 100)}%`, backgroundColor: BAR_COLOURS[i % BAR_COLOURS.length] }]} />
              </View>
              <Text style={[styles.small, { width: 28, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>{r.n}</Text>
            </Pressable>
          ))
        )}
      </Glass>
    </View>
  );
}
const BAR_COLOURS = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2'];

/** 0.7: round shortcut buttons: torch, Wi-Fi, Bluetooth, a 5 minute timer and a new note. */
export function QuickActionsWidget({ onNotes }: { onNotes: () => void }) {
  const { tap } = useStore();
  const [torch, setTorch] = useState(false);
  const run = (fn: () => unknown) => () => {
    tap('select');
    fn();
  };
  const items: Array<{ icon: React.ComponentProps<typeof Ionicons>['name']; label: string; color: string; on?: boolean; run: () => void }> = [
    { icon: torch ? 'flashlight' : 'flashlight-outline', label: 'Torch', color: '#FF9F0A', on: torch, run: run(() => { native.torch(); setTorch((v) => !v); }) },
    { icon: 'wifi', label: 'Wi-Fi', color: '#0A84FF', run: run(() => native.panel('android.settings.panel.action.WIFI', 'android.settings.WIFI_SETTINGS')) },
    { icon: 'bluetooth', label: 'Bluetooth', color: '#0A84FF', run: run(() => native.systemSettings('android.settings.BLUETOOTH_SETTINGS')) },
    { icon: 'timer-outline', label: '5 min', color: '#FF9F0A', run: run(() => native.timer(300, null)) },
    { icon: 'create-outline', label: 'Note', color: '#FFD60A', run: run(onNotes) },
  ];
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ paddingVertical: 12, paddingHorizontal: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {items.map((it) => (
            <Pressable key={it.label} onPress={it.run} style={{ alignItems: 'center', width: 60 }} accessibilityLabel={it.label}>
              <View style={[styles.quick, { backgroundColor: it.on ? it.color : 'rgba(255,255,255,0.16)' }]}>
                <Ionicons name={it.icon} size={22} color={it.on ? '#000' : '#fff'} />
              </View>
              <Text style={[styles.iosSub, { fontSize: 11, marginTop: 5 }]} numberOfLines={1}>{it.label}</Text>
            </Pressable>
          ))}
        </View>
      </Glass>
    </View>
  );
}

/** 0.6: medium Suggestions widget for the Today view: up to 8 of your most used apps. */
export function TodaySuggestions({ onLongPress }: { onLongPress: (app: AppEntry) => void }) {
  const { state, mostUsed, labelOf, launch, tap } = useStore();
  const { width } = useWindowDimensions();
  const apps = mostUsed.slice(0, 8);
  if (!apps.length) return null;
  const inner = width - 20 * 2 - 12;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ paddingTop: 12, paddingBottom: 6, paddingHorizontal: 6 }}>
        <Text style={[styles.iosHeader, { paddingHorizontal: 10, marginBottom: 6 }]}>SUGGESTIONS</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {apps.map((a) => (
            <AppIcon
              key={a.key}
              app={a}
              label={labelOf(a)}
              size={Math.min(56, Math.round((inner / 4) * 0.66))}
              width={inner / 4}
              showLabel
              onWallpaper
              liquid
              locked={state.locked.includes(a.key)}
              mindful={state.mindful.includes(a.key)}
              onPress={() => launch(a)}
              onLongPress={() => { tap('medium'); onLongPress(a); }}
            />
          ))}
        </View>
      </Glass>
    </View>
  );
}

/** 0.6: mode and focus widget for the Today view. */
export function ModeFocusWidget({ onModePress, onFocusPress }: { onModePress: () => void; onFocusPress: () => void }) {
  const { state, mode } = useStore();
  const now = useNow(state.focus ? 1000 : 30_000);
  let focusLeft: string | null = null;
  if (state.focus) {
    const ms = Math.max(0, state.focus.endsAt - now.getTime());
    focusLeft = `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  }
  return (
    <View style={{ marginHorizontal: 20, marginTop: 14 }}>
      <Glass radius={24} lite style={{ padding: 14, gap: 12 }}>
        <Pressable onPress={onModePress} style={styles.modeRow} accessibilityLabel="Switch mode">
          <View style={[styles.modeDot, { backgroundColor: mode.accent }]}>
            <Ionicons name={mode.icon} size={14} color="#fff" />
          </View>
          <Text style={[styles.small, { flex: 1 }]} numberOfLines={1}>{mode.name}</Text>
          <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
        </Pressable>
        <View style={styles.hair} />
        <Pressable onPress={onFocusPress} style={styles.modeRow} accessibilityLabel="Focus">
          <View style={[styles.modeDot, { backgroundColor: focusLeft ? '#5E5CE6' : 'rgba(255,255,255,0.22)' }]}>
            <Ionicons name="moon" size={13} color="#fff" />
          </View>
          <Text style={[styles.small, { flex: 1, fontVariant: ['tabular-nums'] }]} numberOfLines={1}>{focusLeft ? `Focus, ${focusLeft} left` : 'Focus'}</Text>
          <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.7)" />
        </Pressable>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  iosSmall: { padding: 14 },
  iosWeekday: { color: '#FF453A', fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
  iosDate: { color: '#fff', fontSize: 50, fontWeight: '300', letterSpacing: -1.5, marginTop: -2 },
  iosSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '500' },
  iosBig: { color: '#fff', fontSize: 20, fontWeight: '600' },
  iosHeader: { color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  quick: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 6, alignItems: 'center', justifyContent: 'center' },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.25)', marginLeft: 34 },
  mostTitle: { color: '#fff', fontWeight: '700', fontSize: 13 },
  clockWrap: { alignItems: 'center', paddingTop: 14, paddingBottom: 4 },
  clockDate: { color: '#fff', fontSize: 17, fontWeight: '600', opacity: 0.92 },
  clockTime: { color: '#fff', fontSize: 78, fontWeight: '700', letterSpacing: -2, marginTop: -6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, marginTop: 10 },
  widget: { padding: 14 },
  weekday: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  day: { color: '#fff', fontSize: 46, fontWeight: '300', letterSpacing: -1.5 },
  small: { color: '#fff', fontSize: 14, fontWeight: '500' },
  big: { color: '#fff', fontSize: 26, fontWeight: '600', letterSpacing: -0.5 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 8, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modeDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  notesTitle: { color: '#fff', fontWeight: '700', fontSize: 14 },
  noteLine: { color: '#fff', fontSize: 14, flex: 1 },
});
