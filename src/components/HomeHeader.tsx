import { Ionicons } from '@expo/vector-icons';
import * as Battery from 'expo-battery';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { native } from '../lib/native';
import { wallpaperText } from '../lib/theme';
import { useStore } from '../state/store';

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function greeting(h: number) {
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

export function HomeHeader({ onModePress, onFocusPress }: { onModePress: () => void; onFocusPress: () => void }) {
  const { state, mode, tap } = useStore();
  const now = useNow(state.focus ? 1000 : 15_000);
  const level = Battery.useBatteryLevel();
  const charging = Battery.useBatteryState() === Battery.BatteryState.CHARGING;
  const s = state.settings;

  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const pct = level >= 0 ? Math.round(level * 100) : null;
  const batteryIcon = charging ? 'battery-charging-outline' : pct !== null && pct < 20 ? 'battery-dead-outline' : pct !== null && pct < 60 ? 'battery-half-outline' : 'battery-full-outline';

  let focusLeft: string | null = null;
  if (state.focus) {
    const ms = Math.max(0, state.focus.endsAt - now.getTime());
    focusLeft = `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  }

  if (!s.showClock) {
    return <View style={{ height: 12 }} />;
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.greet, wallpaperText]}>{greeting(now.getHours())}</Text>
      <Pressable onPress={() => { tap(); native.clock(); }} accessibilityLabel="Open clock">
        <Text style={[styles.time, wallpaperText]}>{time}</Text>
      </Pressable>
      <Pressable onPress={() => { tap(); native.calendar(); }} accessibilityLabel="Open calendar">
        <Text style={[styles.date, wallpaperText]}>{date}</Text>
      </Pressable>
      <View style={styles.chips}>
        <Pressable onPress={onModePress} style={[styles.chip, { borderColor: mode.accent }]} accessibilityLabel="Switch mode">
          <Ionicons name={mode.icon} size={14} color="#fff" />
          <Text style={[styles.chipText, wallpaperText]}>{mode.name}</Text>
        </Pressable>
        {focusLeft ? (
          <Pressable onPress={onFocusPress} style={[styles.chip, { borderColor: '#4ADE80' }]} accessibilityLabel="Focus session">
            <Ionicons name="hourglass-outline" size={14} color="#fff" />
            <Text style={[styles.chipText, wallpaperText, { fontVariant: ['tabular-nums'] }]}>{focusLeft}</Text>
          </Pressable>
        ) : null}
        {s.showBattery && pct !== null ? (
          <View style={[styles.chip, { borderColor: 'rgba(255,255,255,0.35)' }]}>
            <Ionicons name={batteryIcon} size={14} color={pct < 20 && !charging ? '#F87171' : '#fff'} />
            <Text style={[styles.chipText, wallpaperText]}>{pct}%</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 6 },
  greet: { fontSize: 15, opacity: 0.9 },
  time: { fontSize: 64, fontWeight: '200', letterSpacing: -1 },
  date: { fontSize: 16, marginTop: -4 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,0.22)' },
  chipText: { fontSize: 13 },
});
