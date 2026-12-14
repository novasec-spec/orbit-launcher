import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LiquidGlyph } from '../components/AppIcon';
import { getShortcuts, native, Shortcut, startShortcut } from '../lib/native';
import { useStore } from '../state/store';
import type { AppEntry, IconName } from '../types';
import { Glass } from './Glass';
import { openWith } from './motion';

export type MenuTarget = { app: AppEntry; homeId?: string } | null;

type Item = { key: string; label: string; icon?: IconName; image?: string | null; danger?: boolean; run: () => void };

/**
 * 0.6: the iOS style menu that opens when you long press an app: the icon
 * lifts over a blurred screen with a short list of actions under it. The
 * full list of options (lock, limits, rename, hide) is under More options.
 */
export function ContextMenu({ target, onClose, onMore, onEditHome }: { target: MenuTarget; onClose: () => void; onMore: (app: AppEntry, homeId?: string) => void; onEditHome: () => void }) {
  const { state, dispatch, mode, labelOf, tap } = useStore();
  const { width } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);

  useEffect(() => {
    setShortcuts([]);
    anim.setValue(0);
    if (!target) return;
    openWith(anim, !!state.settings.reduceMotion, 'menu').start();
    let alive = true;
    getShortcuts(target.app.pkg).then((list) => alive && setShortcuts(list.slice(0, 4)));
    return () => {
      alive = false;
    };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!target) return null;
  const { app } = target;
  const key = app.key;
  const homeItem = target.homeId ? state.home.find((h) => h.id === target.homeId) : state.home.find((h) => h.type === 'app' && h.ref === key);
  const inDock = mode.dock.includes(key);
  const act = (fn: () => void) => () => {
    tap('select');
    onClose();
    fn();
  };

  const shortcutItems: Item[] = shortcuts.map((sc) => ({ key: sc.id, label: sc.label, image: sc.icon, icon: 'flash-outline', run: act(() => startShortcut(app.pkg, sc.id)) }));
  const homeActions: Item[] = [
    { key: 'edit', label: 'Edit Home Screen', icon: 'apps-outline', run: act(onEditHome) },
    homeItem
      ? { key: 'home', label: 'Remove from Home Screen', icon: 'remove-circle-outline', run: act(() => dispatch({ type: 'REMOVE_HOME', id: homeItem.id })) }
      : { key: 'home', label: 'Add to Home Screen', icon: 'add-circle-outline', run: act(() => dispatch({ type: 'ADD_HOME', key })) },
    { key: 'dock', label: inDock ? 'Remove from Dock' : 'Add to Dock', icon: inDock ? 'albums-outline' : 'albums', run: act(() => dispatch({ type: inDock ? 'DOCK_REMOVE' : 'DOCK_ADD', key })) },
  ];
  const appActions: Item[] = [
    { key: 'info', label: 'App Info', icon: 'information-circle-outline', run: act(() => native.appInfo(app.pkg)) },
    { key: 'more', label: 'More Options', icon: 'ellipsis-horizontal-circle-outline', run: act(() => onMore(app, target.homeId)) },
  ];
  if (!app.system) appActions.push({ key: 'del', label: 'Uninstall App', icon: 'trash-outline', danger: true, run: act(() => native.uninstall(app.pkg)) });
  const items: Item[][] = [shortcutItems, homeActions, appActions].filter((g) => g.length > 0);

  const menuW = Math.min(260, width - 80);
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: anim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu">
        <Glass radius={0} tone="dark" plain style={StyleSheet.absoluteFill} />
      </Pressable>
      <View style={styles.center} pointerEvents="box-none">
        <Animated.View style={{ alignItems: 'center', transform: [{ scale }] }}>
          <View style={styles.lift}>
            <LiquidGlyph app={app} size={76} />
          </View>
          <Text style={styles.name} numberOfLines={1}>{labelOf(app)}</Text>
          <Glass radius={14} plain thick tone="dark" style={{ width: menuW, marginTop: 14 }}>
            <ScrollView style={{ maxHeight: 420 }} bounces={false}>
              {items.map((group, gi) => (
                <View key={gi} style={gi > 0 ? styles.gap : undefined}>
                  {group.map((it, i) => (
                    <Pressable key={it.key} onPress={it.run} style={({ pressed }) => [styles.row, i > 0 && styles.sep, pressed && { backgroundColor: 'rgba(255,255,255,0.12)' }]} accessibilityRole="button" accessibilityLabel={it.label}>
                      <Text style={[styles.label, it.danger && { color: '#FF453A' }]} numberOfLines={1}>{it.label}</Text>
                      {it.image ? <Image source={{ uri: it.image }} style={styles.img} /> : it.icon ? <Ionicons name={it.icon} size={19} color={it.danger ? '#FF453A' : '#fff'} /> : null}
                    </Pressable>
                  ))}
                </View>
              ))}
            </ScrollView>
          </Glass>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  lift: { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 14, borderRadius: 18 },
  name: { color: '#fff', fontSize: 15, fontWeight: '600', marginTop: 8, maxWidth: 240 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, height: 46 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.2)' },
  gap: { borderTopWidth: 7, borderTopColor: 'rgba(0,0,0,0.25)' },
  label: { color: '#fff', fontSize: 16, flex: 1 },
  img: { width: 22, height: 22, borderRadius: 5 },
});
