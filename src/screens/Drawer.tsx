import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Image, Keyboard, Modal, PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppGlyph, AppIcon } from '../components/AppIcon';
import { Chips } from '../components/ui';
import { COMMAND_HINTS, CommandResult, runCommands } from '../lib/commands';
import { native, prefetchIcons } from '../lib/native';
import { sceneDef, wallpaperDef } from '../liquid/wallpapers';
import { searchApps, suggest } from '../lib/search';
import type { Palette } from '../lib/theme';
import { useStore } from '../state/store';
import type { AppEntry, Settings } from '../types';

type Sort = 'az' | 'used' | 'new';

const CATEGORY_LABEL: Record<string, string> = { social: 'Social', media: 'Media', work: 'Work', games: 'Games', news: 'News', maps: 'Maps', other: 'Other' };

/** 0.5: what sits behind the drawer, so the home screen no longer shows through. */
function DrawerBackdrop({ s, dark }: { s: Settings; dark: boolean }) {
  const mode = s.drawerBackground ?? 'blur';
  if (mode !== 'blur') return null;
  const liquid = s.look === 'liquid';
  const scene = liquid ? sceneDef(s.wallpaper) : null;
  const grad = liquid && !scene ? wallpaperDef(s.wallpaper) : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {scene ? (
        // The small preview picture, softened, is plenty for a blurred backdrop and costs little.
        <Image source={scene.thumb} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={4} />
      ) : grad ? (
        grad.layers.map((l, i) => <LinearGradient key={i} colors={l.colors} start={l.start} end={l.end} locations={l.locations} style={StyleSheet.absoluteFill} />)
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? (scene || grad ? 'rgba(8,10,18,0.66)' : '#0D0F17') : scene || grad ? 'rgba(246,247,251,0.74)' : '#F4F5FA' }]} />
    </View>
  );
}

type RowProps = {
  row: AppEntry[];
  grid: boolean;
  rowH: number;
  cellW: number;
  iconSize: number;
  showLabels: boolean;
  liquid: boolean;
  textColor: string;
  dimColor: string;
  locked: Set<string>;
  mindful: Set<string>;
  labelOf: (a: AppEntry) => string;
  onRun: (a: AppEntry) => void;
  onLong: (a: AppEntry) => void;
};

/** One drawer row. Memoised with steady callbacks so scrolling doesn't re-render rows that didn't change. */
const DrawerRow = memo(function DrawerRow({ row, grid, rowH, cellW, iconSize, showLabels, liquid, textColor, dimColor, locked, mindful, labelOf, onRun, onLong }: RowProps) {
  if (grid)
    return (
      <View style={{ flexDirection: 'row', height: rowH }}>
        {row.map((a) => (
          <AppIcon liquid={liquid} key={a.key} app={a} label={labelOf(a)} size={iconSize} width={cellW} showLabel={showLabels} labelColor={textColor} locked={locked.has(a.key)} mindful={mindful.has(a.key)} onPress={() => onRun(a)} onLongPress={() => onLong(a)} />
        ))}
      </View>
    );
  const a = row[0];
  return (
    <Pressable onPress={() => onRun(a)} onLongPress={() => onLong(a)} style={({ pressed }) => [styles.listRow, { height: rowH, opacity: pressed ? 0.6 : 1 }]}>
      <AppGlyph liquid={liquid} app={a} size={40} />
      <Text style={[styles.resultTitle, { color: textColor, flex: 1 }]} numberOfLines={1}>
        {labelOf(a)}
      </Text>
      {locked.has(a.key) ? <Ionicons name="lock-closed" size={15} color={dimColor} /> : null}
      {mindful.has(a.key) ? <Ionicons name="leaf-outline" size={15} color={dimColor} /> : null}
    </Pressable>
  );
});

export function Drawer({
  visible,
  focusSearch,
  onClose,
  p,
  onAppLongPress,
  openSettings,
}: {
  visible: boolean;
  focusSearch: boolean;
  onClose: () => void;
  p: Palette;
  onAppLongPress: (a: AppEntry) => void;
  openSettings: () => void;
}) {
  const { state, dispatch, apps, visibleApps, labelOf, launch, tap, authenticate, mode } = useStore();
  const s = state.settings;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState<Sort>('az');
  const [vault, setVault] = useState(false);
  const [railLetter, setRailLetter] = useState<string | null>(null);
  const input = useRef<TextInputInstance>(null);
  const list = useRef<FlatList<AppEntry[]>>(null);

  useEffect(() => {
    if (!visible) {
      setQ('');
      setVault(false);
      setCat('all');
      Keyboard.dismiss();
    } else if (focusSearch) {
      const t = setTimeout(() => input.current?.focus(), 250);
      return () => clearTimeout(t);
    }
  }, [visible, focusSearch]);

  const close = () => {
    if (q.trim()) dispatch({ type: 'PUSH_HISTORY', q });
    onClose();
  };

  const run = async (a: AppEntry) => {
    if (q.trim()) dispatch({ type: 'PUSH_HISTORY', q });
    onClose();
    await launch(a);
  };

  const pool = vault ? apps.filter((a) => state.hidden.includes(a.key)) : visibleApps;

  const categories = useMemo(() => {
    const set = new Set(pool.map((a) => a.category));
    return ['all', ...Object.keys(CATEGORY_LABEL).filter((c) => set.has(c))];
  }, [pool]);

  const listed = useMemo(() => {
    let arr = cat === 'all' ? pool : pool.filter((a) => a.category === cat);
    if (sort === 'used') arr = [...arr].sort((a, b) => (state.usage[b.key]?.count ?? 0) - (state.usage[a.key]?.count ?? 0));
    else if (sort === 'new') arr = [...arr].sort((a, b) => b.installedAt - a.installedAt);
    else arr = [...arr].sort((a, b) => labelOf(a).localeCompare(labelOf(b)));
    return arr;
  }, [pool, cat, sort, state.usage, labelOf]);

  const results = useMemo(() => (q.trim() ? searchApps(q, pool, labelOf, state.usage, 16) : []), [q, pool, labelOf, state.usage]);
  const commands: CommandResult[] = useMemo(() => {
    if (!q.trim()) return [];
    const out = runCommands(q, {
      apps: visibleApps,
      modes: state.modes,
      findApp: (name) => searchApps(name, visibleApps, labelOf, state.usage, 1)[0],
      launch: (a) => run(a),
      addNote: (text) => dispatch({ type: 'ADD_NOTE', text, at: Date.now() }),
      setMode: (id) => dispatch({ type: 'SET_MODE', id }),
      startFocus: (minutes) => dispatch({ type: 'START_FOCUS', minutes, at: Date.now() }),
      openSettings,
      copy: (text) => Clipboard.setStringAsync(text),
    });
    if (s.vaultPhrase && q.trim().toLowerCase() === s.vaultPhrase.toLowerCase() && state.hidden.length) {
      out.unshift({
        id: 'vault',
        icon: 'key-outline',
        title: 'Open private apps',
        subtitle: `${state.hidden.length} hidden`,
        run: async () => {
          if (await authenticate('Open private apps')) {
            setQ('');
            setVault(true);
          }
        },
      });
    }
    return out;
  }, [q, visibleApps, state.modes, state.hidden.length, s.vaultPhrase, labelOf, state.usage]); // eslint-disable-line react-hooks/exhaustive-deps

  const suggestions = useMemo(() => suggest(visibleApps, state.usage, new Date(), 5), [visibleApps, state.usage]);

  const cols = s.drawerLayout === 'grid' ? s.columns : 1;
  const iconSize = Math.round(Math.min(56, (width / s.columns) * 0.55) * s.iconScale);
  const cellW = (width - 28) / cols;

  const letters = useMemo(() => {
    if (sort !== 'az') return [];
    const seen: string[] = [];
    for (const a of listed) {
      const l = /[a-z]/i.test(labelOf(a)[0]) ? labelOf(a)[0].toUpperCase() : '#';
      if (!seen.includes(l)) seen.push(l);
    }
    return seen;
  }, [listed, sort, labelOf]);

  const railHeight = useRef(1);
  const jump = (y: number) => {
    if (!letters.length) return;
    const idx = Math.max(0, Math.min(letters.length - 1, Math.floor((y / railHeight.current) * letters.length)));
    const letter = letters[idx];
    if (letter === railLetter) return;
    setRailLetter(letter);
    tap('select');
    const appIdx = listed.findIndex((a) => {
      const f = labelOf(a)[0].toUpperCase();
      return letter === '#' ? !/[A-Z]/.test(f) : f === letter;
    });
    if (appIdx >= 0) list.current?.scrollToIndex({ index: Math.floor(appIdx / cols), animated: false, viewPosition: 0 });
  };
  const rail = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => jump(e.nativeEvent.locationY),
    onPanResponderMove: (e) => jump(e.nativeEvent.locationY),
    onPanResponderRelease: () => setRailLetter(null),
    onPanResponderTerminate: () => setRailLetter(null),
  });

  // FlatList with numColumns needs rows for scrollToIndex; chunk manually.
  const rows = useMemo(() => {
    const out: AppEntry[][] = [];
    for (let i = 0; i < listed.length; i += cols) out.push(listed.slice(i, i + cols));
    return out;
  }, [listed, cols]);
  const rowH = s.drawerLayout === 'grid' ? iconSize + (s.showLabels ? 40 : 20) : 60;
  const firstRows = Math.ceil(height / rowH) + 1;

  // 0.5: steady callbacks and sets so drawer rows stay memoised while scrolling.
  const runRef = useRef(run);
  runRef.current = run;
  const onRun = useCallback((a: AppEntry) => runRef.current(a), []);
  const longRef = useRef(onAppLongPress);
  longRef.current = onAppLongPress;
  const onLong = useCallback((a: AppEntry) => {
    tap('medium');
    longRef.current(a);
  }, [tap]);
  const lockedSet = useMemo(() => new Set(state.locked), [state.locked]);
  const mindfulSet = useMemo(() => new Set(state.mindful), [state.mindful]);

  // 0.5: render every icon ahead of time, shortly after the app list loads,
  // so the drawer never shows blank tiles while you scroll.
  const iconPx = Math.round(Math.min(256, iconSize * 2.5));
  useEffect(() => {
    const t = setTimeout(() => {
      prefetchIcons(visibleApps, iconPx, !!p.liquid, s.classicIcons ?? 'rounded').catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [visibleApps, iconPx, p.liquid, s.classicIcons]);

  const textStyle = { color: p.text };

  return (
    <Modal visible={visible} animationType={s.reduceMotion ? 'none' : p.liquid ? 'fade' : 'slide'} transparent onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.root, { backgroundColor: (s.drawerBackground ?? 'blur') === 'glass' ? p.surfaceStrong : p.dark ? '#0D0F17' : '#F4F5FA', paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
        <DrawerBackdrop s={s} dark={p.dark} />
        <View style={p.liquid ? styles.iosSearchRow : undefined}>
        <View style={[styles.searchBox, { borderColor: p.border, backgroundColor: p.dark ? '#ffffff10' : '#00000008' }, p.liquid && [styles.iosSearch, { backgroundColor: p.dark ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.12)' }]]}>
          <Ionicons name={vault ? 'key-outline' : 'search'} size={p.liquid ? 17 : 20} color={p.textDim} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={setQ}
            placeholder={vault ? 'Private apps' : p.liquid ? 'Search' : `Search ${pool.length} apps or type a command`}
            placeholderTextColor={p.textDim}
            style={[styles.searchInput, textStyle]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={() => {
              if (commands[0]) {
                commands[0].run();
                if (commands[0].id !== 'vault') close();
              } else if (results[0]) run(results[0]);
              else if (q.trim()) {
                native.webSearch(q.trim());
                close();
              }
            }}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear">
              <Ionicons name="close-circle" size={20} color={p.textDim} />
            </Pressable>
          ) : (
            <Pressable onPress={openSettings} hitSlop={10} accessibilityLabel="Orbit settings">
              <Ionicons name="options-outline" size={20} color={p.textDim} />
            </Pressable>
          )}
        </View>
        {p.liquid ? (
          // 0.6: iOS style Cancel beside the search field.
          <Pressable onPress={close} hitSlop={8} accessibilityLabel="Cancel">
            <Text style={{ color: p.accent, fontSize: 16 }}>Cancel</Text>
          </Pressable>
        ) : null}
        </View>

        {q.trim() ? (
          <FlatList
            data={results}
            keyExtractor={(a) => a.key}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <View>
                {commands.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={async () => {
                      await c.run();
                      if (c.id !== 'vault' && c.id !== 'calc') close();
                    }}
                    style={({ pressed }) => [styles.resultRow, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <View style={[styles.cmdIcon, { backgroundColor: p.accent + '22' }]}>
                      <Ionicons name={c.icon} size={20} color={p.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.resultTitle, textStyle]}>{c.title}</Text>
                      {c.subtitle ? <Text style={{ color: p.textDim, fontSize: 13 }}>{c.subtitle}</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => run(item)} onLongPress={() => onAppLongPress(item)} style={({ pressed }) => [styles.resultRow, { opacity: pressed ? 0.6 : 1 }]}>
                <AppGlyph liquid={p.liquid} app={item} size={40} />
                <Text style={[styles.resultTitle, textStyle, { flex: 1 }]}>{labelOf(item)}</Text>
                {state.locked.includes(item.key) ? <Ionicons name="lock-closed" size={16} color={p.textDim} /> : null}
              </Pressable>
            )}
            ListFooterComponent={
              <Pressable onPress={() => { native.webSearch(q.trim()); close(); }} style={styles.resultRow}>
                <View style={[styles.cmdIcon, { backgroundColor: p.accent + '22' }]}>
                  <Ionicons name="globe-outline" size={20} color={p.accent} />
                </View>
                <Text style={[styles.resultTitle, textStyle]}>Search the web for "{q.trim()}"</Text>
              </Pressable>
            }
          />
        ) : (
          <View style={{ flex: 1 }}>
            {!vault && state.searchHistory.length > 0 && focusSearch ? (
              <View style={styles.histRow}>
                {state.searchHistory.slice(0, 6).map((h) => (
                  <Pressable key={h} onPress={() => setQ(h)} style={[styles.hist, { borderColor: p.border }]}>
                    <Ionicons name="time-outline" size={13} color={p.textDim} />
                    <Text style={{ color: p.text, fontSize: 13 }}>{h}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => dispatch({ type: 'CLEAR_HISTORY' })} style={styles.hist}>
                  <Text style={{ color: p.textDim, fontSize: 13 }}>Clear</Text>
                </Pressable>
              </View>
            ) : null}
            {!vault && focusSearch && state.searchHistory.length === 0 ? (
              <Text style={[styles.hint, { color: p.textDim }]}>Try: {COMMAND_HINTS.join('  ·  ')}</Text>
            ) : null}

            {!vault && suggestions.length > 0 && p.liquid ? <Text style={[styles.iosTitle, { color: p.text }]}>Suggestions</Text> : null}
            {!vault && suggestions.length > 0 ? (
              <View style={[styles.suggest, { borderColor: p.border }]}>
                {suggestions.map((a) => (
                  <AppIcon liquid={p.liquid} key={a.key} app={a} label={labelOf(a)} size={iconSize} width={(width - 28) / 5} showLabel={s.showLabels} labelColor={p.text} onPress={() => run(a)} onLongPress={() => onAppLongPress(a)} />
                ))}
              </View>
            ) : null}

            <View style={styles.toolbar}>
              {vault ? (
                <Pressable onPress={() => setVault(false)} style={styles.backVault}>
                  <Ionicons name="arrow-back" size={18} color={p.accent} />
                  <Text style={{ color: p.accent }}>Back to all apps</Text>
                </Pressable>
              ) : (
                <Chips p={p} value={cat} onChange={setCat} options={categories.map((c) => ({ value: c, label: c === 'all' ? 'All' : CATEGORY_LABEL[c] }))} />
              )}
            </View>
            <View style={styles.toolbar2}>
              <Chips
                p={p}
                value={sort}
                onChange={setSort}
                options={[
                  { value: 'az', label: 'A to Z', icon: 'text-outline' },
                  { value: 'used', label: 'Most used', icon: 'flame-outline' },
                  { value: 'new', label: 'Newest', icon: 'sparkles-outline' },
                ]}
              />
              <Pressable onPress={() => dispatch({ type: 'SET_SETTINGS', patch: { drawerLayout: s.drawerLayout === 'grid' ? 'list' : 'grid' } })} hitSlop={10} accessibilityLabel="Switch layout">
                <Ionicons name={s.drawerLayout === 'grid' ? 'list-outline' : 'grid-outline'} size={22} color={p.textDim} />
              </Pressable>
            </View>
            {mode.blockCategories.length > 0 && !vault ? (
              <Text style={[styles.hint, { color: p.textDim }]}>
                {mode.name} mode hides {mode.blockCategories.join(', ')} apps.
              </Text>
            ) : null}

            <View style={{ flex: 1, flexDirection: 'row' }}>
              <FlatList
                ref={list}
                data={rows}
                keyExtractor={(r) => r[0].key}
                getItemLayout={(_d, i) => ({ length: rowH, offset: rowH * i, index: i })}
                initialNumToRender={firstRows}
                maxToRenderPerBatch={6}
                updateCellsBatchingPeriod={16}
                windowSize={s.lowEnd ? 5 : 9}
                removeClippedSubviews
                overScrollMode="never"
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 24 }}
                renderItem={({ item: row }) => (
                  <DrawerRow
                    row={row}
                    grid={s.drawerLayout === 'grid'}
                    rowH={rowH}
                    cellW={cellW}
                    iconSize={iconSize}
                    showLabels={s.showLabels}
                    liquid={!!p.liquid}
                    textColor={p.text}
                    dimColor={p.textDim}
                    locked={lockedSet}
                    mindful={mindfulSet}
                    labelOf={labelOf}
                    onRun={onRun}
                    onLong={onLong}
                  />
                )}
              />
              {letters.length > 1 ? (
                <View
                  style={styles.rail}
                  onLayout={(e) => (railHeight.current = e.nativeEvent.layout.height)}
                  {...rail.panHandlers}
                >
                  {letters.map((l) => (
                    <Text key={l} style={[styles.railLetter, { color: l === railLetter ? p.accent : p.textDim }]}>
                      {l}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
            {railLetter ? (
              <View pointerEvents="none" style={[styles.bubble, { backgroundColor: p.accent }]}>
                <Text style={styles.bubbleText}>{railLetter}</Text>
              </View>
            ) : null}
          </View>
        )}

        <Pressable onPress={close} style={styles.closeBar} accessibilityLabel="Close app drawer">
          <Ionicons name="chevron-down" size={26} color={p.textDim} />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, height: 50 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 0 },
  iosSearchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 16 },
  iosSearch: { flex: 1, height: 38, borderRadius: 11, borderWidth: 0, paddingHorizontal: 10, gap: 6 },
  iosTitle: { fontSize: 20, fontWeight: '700', paddingHorizontal: 18, marginTop: 14 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 10 },
  resultTitle: { fontSize: 16 },
  cmdIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  suggest: { flexDirection: 'row', marginHorizontal: 14, marginTop: 12, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  toolbar: { paddingHorizontal: 14, marginTop: 4 },
  toolbar2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  backVault: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 10 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12 },
  rail: { width: 26, justifyContent: 'space-around', alignItems: 'center', paddingVertical: 8 },
  railLetter: { fontSize: 11, fontWeight: '700' },
  bubble: { position: 'absolute', right: 50, top: '45%', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  bubbleText: { color: '#0B1020', fontSize: 28, fontWeight: '800' },
  closeBar: { alignItems: 'center', paddingVertical: 4 },
  histRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, marginTop: 10 },
  hist: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: 'transparent', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  hint: { paddingHorizontal: 18, marginTop: 10, fontSize: 13 },
});
