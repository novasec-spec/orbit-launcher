import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { useStore } from '../state/store';
import type { AppEntry } from '../types';
import { Glass } from './Glass';
import { openWith } from './motion';

/**
 * A folder that opens in place as a big glass card, with the apps in a 3 column grid.
 * 0.6: it also opens an App Library group (`group`), which has no options button.
 */
export function LiquidFolder({ id, group, onClose, onManage, onAppLongPress }: { id: string | null; group?: { name: string; apps: AppEntry[] } | null; onClose: () => void; onManage: () => void; onAppLongPress: (a: AppEntry) => void }) {
  const { state, appMap, labelOf, launch, isVisible, tap } = useStore();
  const { width, height } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;
  const stored = id ? state.folders[id] : null;
  const folder = stored ?? (group ? { name: group.name } : null);

  useEffect(() => {
    anim.setValue(0);
    if (folder) openWith(anim, !!state.settings.reduceMotion, 'folder').start();
  }, [id, group]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!folder) return null;
  const apps = stored ? stored.apps.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a && isVisible(a.key)) : group!.apps;
  const cardW = Math.min(360, width - 56);
  const cell = (cardW - 24) / (apps.length > 9 ? 4 : 3);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: anim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close folder">
        <Glass radius={0} tone="dark" plain style={StyleSheet.absoluteFill} />
      </Pressable>
      <Animated.View style={{ transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{folder.name}</Text>
          {stored ? (
            <Pressable onPress={() => { tap(); onManage(); }} hitSlop={10} accessibilityLabel="Folder options">
              <Glass radius={16} plain style={styles.more}>
                <Ionicons name="ellipsis-horizontal" size={18} color="#fff" />
              </Glass>
            </Pressable>
          ) : null}
        </View>
        <Glass radius={38} plain style={{ width: cardW, padding: 12 }}>
          <ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false} overScrollMode="never">
            {apps.map((a) => (
              <AppIcon
                key={a.key}
                app={a}
                label={labelOf(a)}
                size={Math.min(64, cell * 0.68)}
                width={cell}
                showLabel
                onWallpaper
                liquid
                locked={state.locked.includes(a.key)}
                mindful={state.mindful.includes(a.key)}
                onPress={() => { onClose(); launch(a); }}
                onLongPress={() => { tap('medium'); onClose(); onAppLongPress(a); }}
              />
            ))}
            {apps.length === 0 ? <Text style={styles.empty}>{stored ? 'This folder is empty. Tap the dots to choose apps.' : 'No apps here yet.'}</Text> : null}
          </ScrollView>
        </Glass>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, paddingHorizontal: 6 },
  title: { color: '#fff', fontSize: 28, fontWeight: '600', flex: 1, textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 4 },
  more: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: { color: '#fff', textAlign: 'center', padding: 24, opacity: 0.85 },
});
