import { Ionicons } from '@expo/vector-icons';
import * as Battery from 'expo-battery';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { native } from '../lib/native';
import { useStore } from '../state/store';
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
      <Glass radius={22} plain style={{ padding: 14 }}>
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

/**
 * 0.6: two iOS style small widgets for the top of page one: a calendar day
 * (weekday in red over a big date) and a battery ring. Each takes two rows.
 */
export function IOSWidgets() {
  const { state, tap } = useStore();
  const { width } = useWindowDimensions();
  const now = useNow(60_000);
  const level = Battery.useBatteryLevel();
  const charging = Battery.useBatteryState() === Battery.BatteryState.CHARGING;
  const pct = level >= 0 ? Math.round(level * 100) : null;
  const side = smallWidgetSide(width);
  const low = pct !== null && pct <= 20 && !charging;
  const ring = low ? '#FF453A' : charging ? '#30D158' : '#fff';
  const weekday = now.toLocaleDateString([], { weekday: 'long' }).toUpperCase();
  const month = now.toLocaleDateString([], { month: 'long' });
  return (
    <View style={[styles.row, { paddingHorizontal: 24, marginTop: 14 }]}>
      <Pressable onPress={() => { tap(); native.calendar(); }} accessibilityLabel="Open calendar">
        <Glass radius={24} plain tone="light" thick style={[styles.iosSmall, { width: side, height: side }]}>
          <Text style={styles.iosWeekday}>{weekday}</Text>
          <Text style={styles.iosDate}>{now.getDate()}</Text>
          <Text style={[styles.iosSub, { marginTop: 'auto' }]}>{month}</Text>
        </Glass>
      </Pressable>
      <Pressable onPress={() => { tap(); native.systemSettings('android.intent.action.POWER_USAGE_SUMMARY'); }} accessibilityLabel="Battery">
        <Glass radius={24} plain tone="dark" style={[styles.iosSmall, { width: side, height: side, alignItems: 'center', justifyContent: 'center' }]}>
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
      <Glass radius={24} plain style={{ paddingTop: 12, paddingBottom: 6, paddingHorizontal: 6 }}>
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
      <Glass radius={24} plain style={{ padding: 14, gap: 12 }}>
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
