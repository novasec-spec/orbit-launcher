import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, FolderIcon, LiquidFolderIcon } from '../components/AppIcon';
import { HomeHeader } from '../components/HomeHeader';
import { Glass, wallpaperScroll } from '../liquid/Glass';
import { LiquidMostUsed, LiquidNotes, LiquidWidgets } from '../liquid/Widgets';
import { suggest } from '../lib/search';
import { wallpaperText } from '../lib/theme';
import { useStore } from '../state/store';
import type { AppEntry, GestureName, HomeItem } from '../types';

export type HomeHandle = { resetToFirstPage: () => void; stopEditing: () => void; isEditing: () => boolean };

type Props = {
  onGesture: (g: GestureName) => void;
  onAppLongPress: (app: AppEntry, homeId?: string) => void;
  onFolderOpen: (id: string) => void;
  onFolderLongPress: (id: string) => void;
  onMenu: () => void;
  onSearch: () => void;
  onNotes: () => void;
  onModes: () => void;
  onFocus: () => void;
  /** Liquid look: swipe down on the right half. */
  onControlCentre?: () => void;
};

const DEV_PKGS = ['com.termux', 'host.exp.exponent', 'com.github.android'];

/**
 * 0.5: drag and drop while editing the home screen. The cell follows your finger,
 * and when you let go it works out which slot it landed on. Letting go at the left
 * or right edge moves it to the page before or after.
 */
function DragCell({
  enabled,
  index,
  count,
  columns,
  cellWidth,
  pageWidth,
  onDrop,
  onLift,
  children,
}: {
  enabled: boolean;
  index: number;
  count: number;
  columns: number;
  cellWidth: number;
  pageWidth: number;
  onDrop: (to: number, edge: -1 | 0 | 1) => void;
  onLift: () => void;
  children: React.ReactNode;
}) {
  const pos = useRef(new Animated.ValueXY()).current;
  const [lifted, setLifted] = useState(false);
  const height = useRef(0);
  const cfg = useRef({ enabled, index, count, columns, cellWidth, pageWidth, onDrop, onLift });
  cfg.current = { enabled, index, count, columns, cellWidth, pageWidth, onDrop, onLift };

  const responder = useMemo(() => {
    const wants = (g: { dx: number; dy: number }) => cfg.current.enabled && Math.hypot(g.dx, g.dy) > 6;
    const settle = () => {
      pos.setValue({ x: 0, y: 0 });
      setLifted(false);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => wants(g),
      onMoveShouldSetPanResponder: (_e, g) => wants(g),
      onPanResponderGrant: () => {
        setLifted(true);
        cfg.current.onLift();
      },
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_e, g) => {
        const c = cfg.current;
        const edge: -1 | 0 | 1 = g.moveX > c.pageWidth - 28 ? 1 : g.moveX < 28 ? -1 : 0;
        const col = c.index % c.columns;
        const row = Math.floor(c.index / c.columns);
        const rowH = height.current || c.cellWidth;
        const nc = Math.max(0, Math.min(c.columns - 1, col + Math.round(g.dx / c.cellWidth)));
        const nr = Math.max(0, row + Math.round(g.dy / rowH));
        const to = Math.min(c.count - 1, nr * c.columns + nc);
        settle();
        c.onDrop(to, edge);
      },
      onPanResponderTerminate: settle,
      onPanResponderTerminationRequest: () => false,
    });
  }, [pos]);

  return (
    <Animated.View
      {...responder.panHandlers}
      onLayout={(e) => (height.current = e.nativeEvent.layout.height)}
      style={[
        lifted && { zIndex: 10, elevation: 10 },
        { transform: [{ translateX: pos.x }, { translateY: pos.y }, { scale: lifted ? 1.12 : 1 }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export const HomeScreen = forwardRef<HomeHandle, Props>(function HomeScreen(props, ref) {
  const { state, dispatch, appMap, visibleApps, isVisible, labelOf, launch, mode, tap, mostUsed } = useStore();
  const s = state.settings;
  const liquid = s.look === 'liquid';
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(false);
  editingRef.current = editing;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pager = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const lastTap = useRef(0);

  useImperativeHandle(ref, () => ({
    resetToFirstPage: () => {
      pager.current?.scrollTo({ x: 0, animated: true });
      setPage(0);
    },
    stopEditing: () => setEditing(false),
    isEditing: () => editingRef.current,
  }));

  const iconSize = Math.round(Math.min(liquid ? 66 : 64, (width / s.columns) * (liquid ? 0.64 : 0.62)) * s.iconScale);
  const cellWidth = width / s.columns;
  const perPage = s.columns * s.rows;

  const homeItems = useMemo(
    () =>
      state.home.filter((h) => {
        if (h.type === 'folder') return !!state.folders[h.ref];
        return appMap.has(h.ref) && isVisible(h.ref);
      }),
    [state.home, state.folders, appMap, isVisible]
  );
  const openNotesAll = state.notes.filter((n) => !n.done);
  // 0.3: "Most used" row on page one (Liquid look).
  const mostCount = Math.min(s.columns, 5);
  const showMost = liquid && s.showMostUsed && mostUsed.length > 0;
  // Liquid: widgets, notes and the Most used row live on page one and take some of its rows.
  const firstCap = liquid
    ? Math.max(
        s.columns,
        perPage -
          (s.showWidgets ? 3 : 0) * s.columns -
          (s.showNotesCard && openNotesAll.length > 0 ? 1 : 0) * s.columns -
          (showMost ? 1 : 0) * s.columns
      )
    : perPage;
  const pages = useMemo(() => {
    const out: HomeItem[][] = [homeItems.slice(0, firstCap)];
    for (let i = firstCap; i < homeItems.length; i += perPage) out.push(homeItems.slice(i, i + perPage));
    return out;
  }, [homeItems, perPage, firstCap]);

  const dockApps = useMemo(() => mode.dock.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a && !state.hidden.includes(a.key)), [mode.dock, appMap, state.hidden]);
  const suggestions = useMemo(() => {
    if (!s.showSuggestions || liquid) return [];
    const dockSet = new Set(mode.dock);
    return suggest(visibleApps.filter((a) => !dockSet.has(a.key)), state.usage, new Date(), s.columns > 4 ? 5 : 4);
  }, [s.showSuggestions, s.columns, visibleApps, state.usage, mode.dock, liquid]);
  const devApps = useMemo(() => (s.showDevRow ? DEV_PKGS.map((p) => visibleApps.find((a) => a.pkg === p)).filter((a): a is AppEntry => !!a) : []), [s.showDevRow, visibleApps]);
  const openNotes = state.notes.filter((n) => !n.done).slice(0, 3);

  // Gestures: vertical swipes, two-finger swipe up and a left-edge swipe.
  // Captured only when clearly vertical (or from the edge), so horizontal
  // paging and icon taps keep working.
  const onGesture = props.onGesture;
  const onControlCentre = props.onControlCentre;
  const ccOn = liquid && s.controlCentre && !!onControlCentre;
  const maxTouches = useRef(1);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onPanResponderGrant: (_e, g) => {
          maxTouches.current = Math.max(1, g.numberActiveTouches);
        },
        onPanResponderMove: (_e, g) => {
          if (g.numberActiveTouches > maxTouches.current) maxTouches.current = g.numberActiveTouches;
        },
        onMoveShouldSetPanResponderCapture: (_e, g) => {
          if (editingRef.current) return false;
          const vertical = Math.abs(g.dy) > 14 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4;
          const edge = g.x0 < 28 && g.dx > 16 && Math.abs(g.dx) > Math.abs(g.dy);
          return vertical || edge;
        },
        onPanResponderRelease: (_e, g) => {
          if (g.x0 < 28 && g.dx > 50 && Math.abs(g.dx) > Math.abs(g.dy)) return onGesture('swipeLeftEdge');
          if (Math.abs(g.dy) < 50) return;
          if (g.dy < 0) onGesture(maxTouches.current >= 2 ? 'twoFingerUp' : 'swipeUp');
          else if (ccOn && g.x0 > width * 0.55) onControlCentre!();
          else onGesture('swipeDown');
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [onGesture, ccOn, onControlCentre, width]
  );

  const onEmptyLongPress = useCallback(() => {
    tap('medium');
    if (liquid) setEditing(true);
    else props.onMenu();
  }, [liquid, tap, props.onMenu]); // eslint-disable-line react-hooks/exhaustive-deps

  const onEmptyPress = useCallback(() => {
    if (editingRef.current) return setEditing(false);
    const now = Date.now();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      onGesture('doubleTap');
    } else lastTap.current = now;
  }, [onGesture]);

  // 0.5: where each page starts in the list of home items.
  const pageStart = (i: number) => (i === 0 ? 0 : firstCap + (i - 1) * perPage);
  const dropItem = (item: HomeItem, pageIndex: number, to: number, edge: -1 | 0 | 1) => {
    let target = pageStart(pageIndex) + to;
    let goTo = pageIndex;
    if (edge === 1) {
      target = pageIndex < pages.length - 1 ? pageStart(pageIndex + 1) : homeItems.length - 1;
      goTo = Math.min(pages.length - 1, pageIndex + 1);
    } else if (edge === -1 && pageIndex > 0) {
      target = pageStart(pageIndex) - 1;
      goTo = pageIndex - 1;
    }
    const other = homeItems[target];
    if (!other || other.id === item.id) return;
    tap('select');
    dispatch({ type: 'MOVE_HOME_TO', id: item.id, targetId: other.id });
    if (goTo !== pageIndex) {
      pager.current?.scrollTo({ x: goTo * width, animated: true });
      setPage(goTo);
    }
  };

  const renderCell = (item: HomeItem, index: number, items: HomeItem[], pageIndex: number) =>
    liquid && editing ? (
      <DragCell
        key={item.id}
        enabled={editing}
        index={index}
        count={items.length}
        columns={s.columns}
        cellWidth={cellWidth}
        pageWidth={width}
        onLift={() => tap('medium')}
        onDrop={(to, edge) => dropItem(item, pageIndex, to, edge)}
      >
        {renderItem(item)}
      </DragCell>
    ) : (
      renderItem(item)
    );

  const renderItem = (item: HomeItem) => {
    if (item.type === 'folder') {
      const folder = state.folders[item.ref];
      const apps = folder.apps.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a && isVisible(a.key));
      if (liquid)
        return (
          <LiquidFolderIcon
            key={item.id}
            folder={folder}
            apps={apps}
            size={iconSize}
            width={cellWidth}
            showLabel={s.showLabels}
            jiggle={editing}
            onPress={() => { tap(); props.onFolderOpen(folder.id); }}
            onLongPress={() => { tap('medium'); props.onFolderLongPress(folder.id); }}
          />
        );
      return (
        <FolderIcon
          key={item.id}
          folder={folder}
          apps={apps}
          size={iconSize}
          width={cellWidth}
          showLabel={s.showLabels}
          onPress={() => { tap(); props.onFolderOpen(folder.id); }}
          onLongPress={() => { tap('medium'); props.onFolderLongPress(folder.id); }}
        />
      );
    }
    const app = appMap.get(item.ref)!;
    return (
      <AppIcon
        key={item.id}
        app={app}
        label={labelOf(app)}
        size={iconSize}
        width={cellWidth}
        showLabel={s.showLabels}
        onWallpaper
        liquid={liquid}
        jiggle={editing}
        onRemove={() => { tap('select'); dispatch({ type: 'REMOVE_HOME', id: item.id }); }}
        locked={state.locked.includes(app.key)}
        mindful={state.mindful.includes(app.key)}
        onPress={() => launch(app)}
        onLongPress={() => { tap('medium'); props.onAppLongPress(app, item.id); }}
      />
    );
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]} {...responder.panHandlers}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${s.wallpaperDim})` }]} pointerEvents="none" />

      {liquid && editing ? (
        <View style={styles.editBar}>
          <Pressable onPress={() => { tap(); props.onMenu(); }} accessibilityLabel="Add or change">
            <Glass radius={18} style={styles.editPill}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.editText}>Add</Text>
            </Glass>
          </Pressable>
          <Pressable onPress={() => { tap(); setEditing(false); }} accessibilityLabel="Done editing">
            <Glass radius={18} style={styles.editPill}>
              <Text style={[styles.editText, { fontWeight: '700' }]}>Done</Text>
            </Glass>
          </Pressable>
        </View>
      ) : null}

      {liquid ? null : (
      <Pressable onPress={onEmptyPress} onLongPress={onEmptyLongPress} delayLongPress={400}>
        <HomeHeader onModePress={props.onModes} onFocusPress={props.onFocus} />

        {s.showNotesCard && openNotes.length > 0 ? (
          <Pressable onPress={props.onNotes} style={styles.card}>
            <View style={styles.cardHead}>
              <Ionicons name="create-outline" size={16} color="#fff" />
              <Text style={[styles.cardTitle, wallpaperText]}>Notes</Text>
            </View>
            {openNotes.map((n) => (
              <Text key={n.id} numberOfLines={1} style={[styles.cardLine, wallpaperText]}>
                {n.text}
              </Text>
            ))}
          </Pressable>
        ) : null}

        {suggestions.length > 0 ? (
          <View style={styles.suggestRow}>
            {suggestions.map((a) => (
              <AppIcon key={a.key} app={a} label={labelOf(a)} size={Math.round(iconSize * 0.8)} width={width / Math.max(4, suggestions.length) - 6} showLabel={false} onWallpaper locked={state.locked.includes(a.key)} onPress={() => launch(a)} onLongPress={() => props.onAppLongPress(a)} />
            ))}
          </View>
        ) : null}

        {devApps.length > 0 ? (
          <View style={styles.devRow}>
            <Ionicons name="code-slash" size={14} color="#fff" />
            {devApps.map((a) => (
              <Pressable key={a.key} onPress={() => launch(a)} style={styles.devChip}>
                <Text style={[{ fontSize: 13 }, wallpaperText]}>{labelOf(a)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Pressable>
      )}

      <Animated.ScrollView
        ref={pager as any}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: wallpaperScroll } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        scrollEnabled={!editing}
        style={{ flex: 1 }}
      >
        {pages.map((items, i) => (
          <Pressable key={i} style={{ width, flex: 1 }} onPress={onEmptyPress} onLongPress={onEmptyLongPress} delayLongPress={400}>
            {liquid && i === 0 ? (
              <>
                {s.showWidgets ? <LiquidWidgets onModePress={props.onModes} onFocusPress={props.onFocus} /> : <View style={{ height: 12 }} />}
                {showMost ? <LiquidMostUsed count={mostCount} iconSize={iconSize} onLongPress={(a) => props.onAppLongPress(a)} /> : null}
                {s.showNotesCard && openNotes.length > 0 ? <LiquidNotes notes={openNotes} onPress={props.onNotes} /> : null}
              </>
            ) : null}
            <View style={[styles.grid, liquid && { paddingTop: 16 }]}>{items.map((it, idx) => renderCell(it, idx, items, i))}</View>
            {items.length === 0 ? (
              <Text style={[styles.empty, wallpaperText]}>Long press here to add apps, or swipe up for all apps.</Text>
            ) : null}
          </Pressable>
        ))}
      </Animated.ScrollView>

      {pages.length > 1 && liquid ? (
        <View style={{ alignItems: 'center', paddingVertical: 6 }}>
          <Glass radius={12} style={styles.liquidDots}>
            {pages.map((_, i) => (
              <View key={i} style={[styles.liquidDot, { opacity: i === page ? 1 : 0.45 }]} />
            ))}
          </Glass>
        </View>
      ) : pages.length > 1 ? (
        <View style={styles.dots}>
          {pages.map((_, i) => (
            <View key={i} style={[styles.dot, { opacity: i === page ? 1 : 0.4, width: i === page ? 16 : 6 }]} />
          ))}
        </View>
      ) : null}

      {liquid && devApps.length > 0 ? (
        <View style={[styles.devRow, { justifyContent: 'center', marginBottom: 8 }]}>
          {devApps.map((a) => (
            <Pressable key={a.key} onPress={() => launch(a)}>
              <Glass radius={14} style={{ paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={styles.editText}>{labelOf(a)}</Text>
              </Glass>
            </Pressable>
          ))}
        </View>
      ) : null}

      {s.showDockSearch && liquid ? (
        <Pressable onPress={props.onSearch} style={{ alignSelf: 'center', marginBottom: 10 }} accessibilityLabel="Search">
          <Glass radius={18} style={styles.liquidSearch}>
            <Ionicons name="search" size={15} color="#fff" />
            <Text style={styles.editText}>Search</Text>
          </Glass>
        </Pressable>
      ) : s.showDockSearch ? (
        <Pressable onPress={props.onSearch} style={styles.searchPill} accessibilityLabel="Search">
          <Ionicons name="search" size={18} color="#fff" />
          <Text style={[styles.searchText, wallpaperText]}>Search apps, or type a command</Text>
          <Ionicons name="sparkles-outline" size={16} color="#fff" />
        </Pressable>
      ) : null}

      {liquid ? (
        <Glass radius={34} style={[styles.liquidDock, { minHeight: iconSize + 24 }]}>
          {dockApps.map((a) => (
            <AppIcon key={a.key} app={a} label={labelOf(a)} size={iconSize} width={(width - 40) / Math.max(4, dockApps.length)} showLabel={false} onWallpaper liquid jiggle={editing} onRemove={() => { tap('select'); dispatch({ type: 'DOCK_REMOVE', key: a.key }); }} locked={state.locked.includes(a.key)} mindful={state.mindful.includes(a.key)} onPress={() => launch(a)} onLongPress={() => { tap('medium'); props.onAppLongPress(a); }} />
          ))}
          {dockApps.length === 0 ? <Text style={[styles.empty, wallpaperText, { marginTop: 0 }]}>Long press an app and choose Add to dock</Text> : null}
        </Glass>
      ) : (
        <View style={[styles.dock, { borderColor: mode.accent + '55' }]}>
        {dockApps.map((a) => (
          <AppIcon key={a.key} app={a} label={labelOf(a)} size={iconSize} width={(width - 24) / Math.max(4, dockApps.length)} showLabel={false} onWallpaper locked={state.locked.includes(a.key)} mindful={state.mindful.includes(a.key)} onPress={() => launch(a)} onLongPress={() => { tap('medium'); props.onAppLongPress(a); }} />
        ))}
        {dockApps.length === 0 ? <Text style={[styles.empty, wallpaperText, { marginTop: 0 }]}>Long press an app and choose Add to dock</Text> : null}
      </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 8 },
  empty: { textAlign: 'center', marginTop: 40, paddingHorizontal: 40, opacity: 0.85 },
  card: { marginHorizontal: 18, marginTop: 10, padding: 12, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  cardTitle: { fontWeight: '700', fontSize: 13 },
  cardLine: { fontSize: 14, marginTop: 2 },
  suggestRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 12, marginHorizontal: 12, paddingVertical: 4, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.18)' },
  devRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 18, marginTop: 10 },
  devChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.3)' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  dot: { height: 6, borderRadius: 3, backgroundColor: '#fff' },
  searchPill: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 18, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
  searchText: { flex: 1, fontSize: 15, opacity: 0.9 },
  editBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8 },
  editPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 8 },
  editText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  liquidDots: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingVertical: 7 },
  liquidDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  liquidSearch: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 8 },
  liquidDock: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginHorizontal: 10, marginBottom: 10, paddingVertical: 10, paddingHorizontal: 6 },
  dock: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginHorizontal: 12, marginBottom: 8, paddingVertical: 4, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.25)', borderWidth: 1, minHeight: 72 },
});
