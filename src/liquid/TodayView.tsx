import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { native } from '../lib/native';
import { useStore } from '../state/store';
import type { AppEntry } from '../types';
import { Glass } from './Glass';
import { LiquidNotes, ModeFocusWidget, TodaySuggestions } from './Widgets';

const shadow = { textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 } as const;

/**
 * 0.6: the Today view, to the left of page one, in the iOS style:
 * the date and time, a search field, then a column of widgets.
 */
export function TodayView({
  onSearch,
  onNotes,
  onModes,
  onFocus,
  onAppLongPress,
  bottomInset,
}: {
  onSearch: () => void;
  onNotes: () => void;
  onModes: () => void;
  onFocus: () => void;
  onAppLongPress: (app: AppEntry) => void;
  bottomInset: number;
}) {
  const { state, tap } = useStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const notes = state.notes.filter((n) => !n.done).slice(0, 4);

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* The wallpaper dims a little here, as on iOS. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.22)' }]} pointerEvents="none" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 24 }} showsVerticalScrollIndicator={false} overScrollMode="never">
        <Pressable onPress={() => { tap(); native.clock(); }} style={styles.clock} accessibilityLabel="Open clock">
          <Text style={[styles.date, shadow]}>{date}</Text>
          <Text style={[styles.time, shadow]}>{time}</Text>
        </Pressable>
        <Pressable onPress={() => { tap(); onSearch(); }} style={{ marginHorizontal: 20, marginTop: 8 }} accessibilityLabel="Search">
          <Glass radius={12} plain style={styles.search}>
            <Ionicons name="search" size={17} color="rgba(255,255,255,0.75)" />
            <Text style={styles.searchText}>Search</Text>
          </Glass>
        </Pressable>
        {state.settings.showMostUsed ? <TodaySuggestions onLongPress={onAppLongPress} /> : null}
        <ModeFocusWidget onModePress={onModes} onFocusPress={onFocus} />
        {notes.length > 0 ? (
          <LiquidNotes notes={notes} onPress={onNotes} />
        ) : (
          <Pressable onPress={onNotes} style={{ marginHorizontal: 20, marginTop: 14 }} accessibilityLabel="Notes">
            <Glass radius={22} plain style={[styles.search, { paddingVertical: 14 }]}>
              <Ionicons name="create" size={16} color="#FFD60A" />
              <Text style={[styles.searchText, { color: '#fff' }]}>Add a note</Text>
            </Glass>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  clock: { paddingTop: 22, paddingBottom: 10, paddingHorizontal: 24 },
  date: { color: '#fff', fontSize: 17, fontWeight: '600', opacity: 0.9 },
  time: { color: '#fff', fontSize: 64, fontWeight: '300', letterSpacing: -2, marginTop: -4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 38 },
  searchText: { color: 'rgba(255,255,255,0.75)', fontSize: 16 },
});
