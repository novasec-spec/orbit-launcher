import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
const GroupCard = memo(function GroupCard({ group, side, onRun, onLong, onOpen }: { group: LibraryGroup; side: number; onRun: (a: AppEntry) => void; onLong: (a: AppEntry) => void; onOpen: (g: LibraryGroup) => void }) {
  const pad = 12;
  const big = (side - pad * 3) / 2;
  const showAll = group.apps.length <= 4;
  const main = showAll ? group.apps : group.apps.slice(0, 3);
  const rest = showAll ? [] : group.apps.slice(3, 7);
  const mini = (big - 8) / 2;
  if (group.id === 'hidden') {
    // 0.8: hidden apps stay out of sight until you unlock the card.
    return (
      <View style={{ width: side, marginBottom: 18 }}>
        <Pressable onPress={() => onOpen(group)} accessibilityLabel={`Hidden apps, ${group.apps.length}`}>
          <Glass radius={26} lite style={{ width: side, height: side, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Ionicons name="eye-off" size={side * 0.24} color="rgba(255,255,255,0.85)" />
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>{group.apps.length} {group.apps.length === 1 ? 'app' : 'apps'}</Text>
          </Glass>
        </Pressable>
        <Pressable onPress={() => onOpen(group)} hitSlop={6}>
          <Text style={styles.cardName} numberOfLines={1}>{group.name}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ width: side, marginBottom: 18 }}>
      <Glass radius={26} lite style={{ width: side, height: side, padding: pad }}>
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
});

/**
 * 0.6: the App Library, after the last home page. Every app sorted into
 * groups, with a search field at the top that opens the full A to Z list.
 */
export function AppLibrary({ onSearch, onOpenGroup, onAppLongPress, bottomInset }: { onSearch: () => void; onOpenGroup: (g: LibraryGroup) => void; onAppLongPress: (a: AppEntry) => void; bottomInset: number }) {
  const { state, visibleApps, appMap, mostUsed, launch, tap, authenticate } = useStore();
  const { width } = useWindowDimensions();
  // 0.7: a Recently Opened group from when each app was last opened from Orbit.
  const opened = useMemo(
    () =>
      Object.entries(state.usage)
        .filter(([, u]) => u.last > 0)
        .sort((a, b) => b[1].last - a[1].last)
        .map(([key]) => appMap.get(key))
        .filter((a): a is AppEntry => !!a && a.pkg !== 'com.novasec.orbit')
        .slice(0, 8),
    [state.usage, appMap]
  );
  const groups = useMemo(() => {
    const out = buildLibrary(visibleApps.filter((a) => a.pkg !== 'com.novasec.orbit'), mostUsed, opened);
    // 0.8: a Hidden card at the end, for apps hidden from home and the list.
    const hidden = state.hidden.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a);
    if (hidden.length) out.push({ id: 'hidden', name: 'Hidden', apps: hidden });
    return out;
  }, [visibleApps, mostUsed, opened, state.hidden, appMap]);
  // 0.7: two cards to a row, drawn as a list so only the rows on screen are kept.
  const rows = useMemo(() => {
    const out: LibraryGroup[][] = [];
    for (let i = 0; i < groups.length; i += 2) out.push(groups.slice(i, i + 2));
    return out;
  }, [groups]);
  const side = Math.min(190, (width - 24 * 2 - 20) / 2);
  const onLong = useCallback(
    (a: AppEntry) => {
      tap('medium');
      onAppLongPress(a);
    },
    [tap, onAppLongPress]
  );
  const onOpen = useCallback(
    (g: LibraryGroup) => {
      tap();
      if (g.id !== 'hidden') return onOpenGroup(g);
      authenticate('Show hidden apps').then((ok) => {
        if (ok) onOpenGroup(g);
      });
    },
    [tap, onOpenGroup, authenticate]
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.22)' }]} pointerEvents="none" />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.map((g) => g.id).join('+')}
        renderItem={({ item }) => (
          <View style={styles.cards}>
            {item.map((g) => (
              <GroupCard key={g.id} group={g} side={side} onRun={launch} onLong={onLong} onOpen={onOpen} />
            ))}
          </View>
        )}
        ListHeaderComponent={
          <Pressable onPress={() => { tap(); onSearch(); }} style={{ marginHorizontal: 24, marginTop: 14, marginBottom: 18 }} accessibilityLabel="Search App Library">
            <Glass radius={12} lite style={styles.search}>
              <Ionicons name="search" size={17} color="rgba(255,255,255,0.75)" />
              <Text style={styles.searchText}>App Library</Text>
            </Glass>
          </Pressable>
        }
        contentContainerStyle={{ paddingBottom: bottomInset + 24 }}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        removeClippedSubviews
        nestedScrollEnabled
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 38 },
  searchText: { color: 'rgba(255,255,255,0.75)', fontSize: 16 },
  cards: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 24 },
  cardGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' },
  miniGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' },
  cardName: { color: '#fff', fontSize: 13, fontWeight: '500', textAlign: 'center', marginTop: 6, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 2 },
});
