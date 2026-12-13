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
      <Glass radius={24} style={{ padding: 14 }}>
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

const styles = StyleSheet.create({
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
