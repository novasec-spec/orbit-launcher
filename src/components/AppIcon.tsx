import { Ionicons } from '@expo/vector-icons';
import React, { memo, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { getIcon } from '../lib/native';
import { wallpaperText } from '../lib/theme';
import type { AppEntry, Folder } from '../types';

const NEW_MS = 3 * 24 * 3600 * 1000;

export const AppGlyph = memo(function AppGlyph({ app, size }: { app: AppEntry; size: number }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const p = getIcon(app, Math.round(Math.min(256, size * 2.5)));
    p?.then((u) => alive && setUri(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [app.key, size]); // eslint-disable-line react-hooks/exhaustive-deps

  if (app.demoIcon) {
    return (
      <View style={[styles.demo, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: app.demoColor ?? '#334' }]}>
        <Ionicons name={app.demoIcon} size={size * 0.55} color="#fff" />
      </View>
    );
  }
  if (!uri) return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.12)' }} />;
  return <Image source={{ uri }} style={{ width: size, height: size }} fadeDuration={0} />;
});

type Props = {
  app: AppEntry;
  label: string;
  size: number;
  showLabel: boolean;
  labelColor?: string;
  onWallpaper?: boolean;
  locked?: boolean;
  mindful?: boolean;
  dimmed?: boolean;
  width?: number;
  onPress: () => void;
  onLongPress?: () => void;
};

export const AppIcon = memo(function AppIcon({ app, label, size, showLabel, labelColor, onWallpaper, locked, mindful, dimmed, width, onPress, onLongPress }: Props) {
  const isNew = app.installedAt > 0 && Date.now() - app.installedAt < NEW_MS;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.cell, { width: width ?? size + 24, opacity: dimmed ? 0.35 : pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View>
        <AppGlyph app={app} size={size} />
        {locked ? (
          <View style={styles.badge}>
            <Ionicons name="lock-closed" size={11} color="#fff" />
          </View>
        ) : mindful ? (
          <View style={styles.badge}>
            <Ionicons name="leaf" size={11} color="#fff" />
          </View>
        ) : isNew ? (
          <View style={styles.newDot} />
        ) : null}
      </View>
      {showLabel ? (
        <Text numberOfLines={1} style={[styles.label, onWallpaper ? wallpaperText : { color: labelColor }]}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
});

export const FolderIcon = memo(function FolderIcon({ folder, apps, size, showLabel, onPress, onLongPress, width }: { folder: Folder; apps: AppEntry[]; size: number; showLabel: boolean; width?: number; onPress: () => void; onLongPress?: () => void }) {
  const mini = size * 0.38;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.cell, { width: width ?? size + 24, opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`Folder ${folder.name}`}
    >
      <View style={[styles.folder, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: folder.color + '55', borderColor: folder.color }]}>
        {apps.slice(0, 4).map((a) => (
          <View key={a.key} style={{ margin: 1 }}>
            <AppGlyph app={a} size={mini} />
          </View>
        ))}
      </View>
      {showLabel ? (
        <Text numberOfLines={1} style={[styles.label, wallpaperText]}>
          {folder.name}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  cell: { alignItems: 'center', paddingVertical: 6 },
  label: { fontSize: 12, marginTop: 5, maxWidth: '100%', textAlign: 'center' },
  demo: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -4, bottom: -4, backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 9, width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  newDot: { position: 'absolute', right: -2, top: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#4ADE80', borderWidth: 1.5, borderColor: '#0B1020' },
  folder: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', borderWidth: 1, padding: 3 },
});
