import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { useStore } from '../state/store';
import type { AppEntry } from '../types';
import { Glass } from './Glass';

/** A folder that opens in place as a big glass card, with the apps in a 3 column grid. */
export function LiquidFolder({ id, onClose, onManage, onAppLongPress }: { id: string | null; onClose: () => void; onManage: () => void; onAppLongPress: (a: AppEntry) => void }) {
  const { state, appMap, labelOf, launch, isVisible, tap } = useStore();
  const { width } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;
  const folder = id ? state.folders[id] : null;

  useEffect(() => {
    anim.setValue(0);
    if (folder) Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 8 }).start();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!folder) return null;
  const apps = folder.apps.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a && isVisible(a.key));
  const cardW = Math.min(360, width - 56);
  const cell = (cardW - 24) / 3;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: anim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close folder">
        <Glass radius={0} tone="dark" style={StyleSheet.absoluteFill} />
      </Pressable>
      <Animated.View style={{ transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{folder.name}</Text>
          <Pressable onPress={() => { tap(); onManage(); }} hitSlop={10} accessibilityLabel="Folder options">
            <Glass radius={16} style={styles.more}>
              <Ionicons name="ellipsis-horizontal" size={18} color="#fff" />
            </Glass>
          </Pressable>
        </View>
        <Glass radius={38} style={{ width: cardW, padding: 12 }}>
          <View style={styles.grid}>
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
            {apps.length === 0 ? <Text style={styles.empty}>This folder is empty. Tap the dots to choose apps.</Text> : null}
          </View>
        </Glass>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, paddingHorizontal: 6 },
  title: { color: '#fff', fontSize: 30, fontWeight: '700', flex: 1, textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 4 },
  more: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: { color: '#fff', textAlign: 'center', padding: 24, opacity: 0.85 },
});
