import { Ionicons } from '@expo/vector-icons';
import React, { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LiquidGlyph } from '../components/AppIcon';
import { buildLibrary, LibraryGroup } from '../lib/library';
import { useStore } from '../state/store';
import type { AppEntry } from '../types';
import { Glass } from './Glass';

/** One app in a library card: just the icon, tap to open, long press for its menu. */
const Tile = memo(function Tile({ app, size, onPress, onLongPress }: { app: AppEntry; size: number; onPress: (a: AppEntry) => void; onLongPress: (a: AppEntry) => void }) {
  return (
    <Pressable
      onPress={() => onPress(app)}
      onLongPress={() => onLongPress(app)}
      delayLongPress={350}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.9 : 1 }] })}
      accessibilityLabel={app.label}
    >
      <LiquidGlyph app={app} size={size} />
    </Pressable>
  );
});

/** A group card: three big icons and a cluster of small ones that opens the whole group. */
function GroupCard({ group, side, onRun, onLong, onOpen }: { group: LibraryGroup; side: number; onRun: (a: AppEntry) => void; onLong: (a: AppEntry) => void; onOpen: (g: LibraryGroup) => void }) {
  const pad = 12;
  const big = (side - pad * 3) / 2;
  const showAll = group.apps.length <= 4;
  const main = showAll ? group.apps : group.apps.slice(0, 3);
  const rest = showAll ? [] : group.apps.slice(3, 7);
  const mini = (big - 8) / 2;
  return (
    <View style={{ width: side, marginBottom: 18 }}>
      <Glass radius={26} plain style={{ width: side, height: side, padding: pad }}>
        <View style={styles.cardGrid}>
          {main.map((a) => (
            <View key={a.key} style={{ width: big, height: big }}>
              <Tile app={a} size={big} onPress={onRun} onLongPress={onLong} />
            </View>
          ))}
          {rest.length ? (
            <Pressable onPress={() => onOpen(group)} style={[styles.miniGrid, { width: big, height: big }]} accessibilityLabel={`All ${group.name} apps`}>
              {rest.map((a) => (
                <View key={a.key} pointerEvents="none">
                  <LiquidGlyph app={a} size={mini} />
                </View>
              ))}
            </Pressable>
          ) : null}
        </View>
      </Glass>
      <Pressable onPress={() => onOpen(group)} hitSlop={6}>
        <Text style={styles.cardName} numberOfLines={1}>{group.name}</Text>
      </Pressable>
    </View>
  );
}

/**
 * 0.6: the App Library, after the last home page. Every app sorted into
 * groups, with a search field at the top that opens the full A to Z list.
 */
export function AppLibrary({ onSearch, onOpenGroup, onAppLongPress, bottomInset }: { onSearch: () => void; onOpenGroup: (g: LibraryGroup) => void; onAppLongPress: (a: AppEntry) => void; bottomInset: number }) {
  const { visibleApps, mostUsed, launch, tap } = useStore();
  const { width } = useWindowDimensions();
  const groups = useMemo(() => buildLibrary(visibleApps.filter((a) => a.pkg !== 'com.novasec.orbit'), mostUsed), [visibleApps, mostUsed]);
  const side = Math.min(190, (width - 24 * 2 - 20) / 2);
  const onLong = (a: AppEntry) => {
    tap('medium');
    onAppLongPress(a);
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.22)' }]} pointerEvents="none" />
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + 24 }} showsVerticalScrollIndicator={false} overScrollMode="never">
        <Pressable onPress={() => { tap(); onSearch(); }} style={{ marginHorizontal: 24, marginTop: 14, marginBottom: 18 }} accessibilityLabel="Search App Library">
          <Glass radius={12} plain style={styles.search}>
            <Ionicons name="search" size={17} color="rgba(255,255,255,0.75)" />
            <Text style={styles.searchText}>App Library</Text>
          </Glass>
        </Pressable>
        <View style={styles.cards}>
          {groups.map((g) => (
            <GroupCard key={g.id} group={g} side={side} onRun={launch} onLong={onLong} onOpen={(x) => { tap(); onOpenGroup(x); }} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 38 },
  searchText: { color: 'rgba(255,255,255,0.75)', fontSize: 16 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 24 },
  cardGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' },
  cardName: { color: '#fff', fontSize: 13, fontWeight: '500', textAlign: 'center', marginTop: 6, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 2 },
});
