import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, FolderIcon, LiquidFolderIcon } from '../components/AppIcon';
import { HomeHeader } from '../components/HomeHeader';
import { Glass, wallpaperScroll } from '../liquid/Glass';
import { IOSWidgets, LiquidMostUsed, LiquidNotes } from '../liquid/Widgets';
import { AppLibrary } from '../liquid/AppLibrary';
import { TodayView } from '../liquid/TodayView';
import type { LibraryGroup } from '../lib/library';
import { suggest } from '../lib/search';
import { wallpaperText } from '../lib/theme';
import { useStore } from '../state/store';
import type { AppEntry, GestureName, HomeItem } from '../types';

export type HomeHandle = {
  resetToFirstPage: () => void;
  stopEditing: () => void;
  isEditing: () => boolean;
  /** 0.6: scroll to the App Library page. False when it is turned off. */
  openLibrary: () => boolean;
  /** 0.6: start editing the home screen (from an app's menu). */
  startEditing: () => void;
};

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
  /** 0.6: open an App Library group as a folder. */
  onOpenGroup?: (g: LibraryGroup) => void;
  /** 0.8: open Orbit settings (the weather widget uses it). */
  onSettings?: () => void;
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

type PillHandle = { swipeStart: () => void; swipeEnd: () => void };

/**
 * 0.7: the Search pill, or page dots while you swipe. It keeps its own state, and
 * each dot's brightness follows the swipe on the native side, so swiping between
 * pages never re-renders the home pages themselves.
 */
const PillSlot = React.memo(
  forwardRef<PillHandle, {
    width: number;
    offset: number;
    pageCount: number;
    today: boolean;
    library: boolean;
    libraryIndex: number;
    showSearch: boolean;
    onSearch: () => void;
  }>(function PillSlot({ width, offset, pageCount, today, library, libraryIndex, showSearch, onSearch }, ref) {
    const [swiping, setSwiping] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useImperativeHandle(ref, () => ({
      swipeStart: () => {
        if (timer.current) clearTimeout(timer.current);
        setSwiping(true);
      },
      swipeEnd: () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setSwiping(false), 900);
      },
    }));
    useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
    const lit = (i: number, dim: number) =>
      wallpaperScroll.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [dim, 1, dim], extrapolate: 'clamp' });
    const showDots = (swiping || !showSearch) && (pageCount > 1 || today || library);
    return (
      <View style={styles.pillSlot}>
        {showDots ? (
          <Glass radius={12} plain style={styles.liquidDots}>
            {today ? (
              <Animated.View style={{ opacity: lit(0, 0.45) }}>
                <Ionicons name="search" size={9} color="#fff" />
              </Animated.View>
            ) : null}
            {Array.from({ length: pageCount }, (_, i) => (
              <Animated.View key={i} style={[styles.liquidDot, { opacity: lit(i + offset, 0.4) }]} />
            ))}
            {library ? (
              <Animated.View style={{ opacity: lit(libraryIndex, 0.45) }}>
                <Ionicons name="grid" size={9} color="#fff" />
              </Animated.View>
            ) : null}
          </Glass>
        ) : showSearch ? (
          <Pressable onPress={onSearch} accessibilityLabel="Search">
            <Glass radius={16} plain style={styles.liquidSearch}>
              <Ionicons name="search" size={13} color="#fff" />
              <Text style={styles.searchPillText}>Search</Text>
            </Glass>
          </Pressable>
        ) : null}
      </View>
    );
  })
);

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
  const lastTap = useRef(0);

  // 0.6: a Today page can sit before page one and an App Library page after
  // the last one. `page` is the pager's own index, so page one is `offset`.
  const today = liquid && (s.showTodayView ?? true);
  const library = liquid && (s.showAppLibrary ?? true);
  const offset = today ? 1 : 0;
  const [page, setPage] = useState(offset);
  const pageRef = useRef(offset);
  const liquidRef = useRef(liquid);
  liquidRef.current = liquid;
  // 0.7: the pill slot keeps its own "swiping" state, so a swipe never re-renders the pages.
  const pill = useRef<PillHandle>(null);
  const libraryIndexRef = useRef(-1);
  const goPage = useCallback(
    (i: number, animated = true) => {
      pager.current?.scrollTo({ x: i * width, animated });
      if (!animated) wallpaperScroll.setValue(i * width);
      pageRef.current = i;
      // 0.7: the liquid look moves its dots natively, so it skips this re-render.
      if (!liquidRef.current) setPage(i);
    },
    [width]
  );

  useImperativeHandle(ref, () => ({
    resetToFirstPage: () => goPage(offset),
    stopEditing: () => setEditing(false),
    isEditing: () => editingRef.current,
    openLibrary: () => {
      if (!library || libraryIndexRef.current < 0) return false;
      setEditing(false);
      goPage(libraryIndexRef.current);
      return true;
    },
    startEditing: () => {
      if (pageRef.current < offset || pageRef.current === libraryIndexRef.current) goPage(offset);
      setEditing(true);
    },
  }));

  // Start on page one, and go back to it when the Today page is turned on or off.
  const placed = useRef(false);
  useEffect(() => {
    placed.current = false;
    const t = setTimeout(() => {
      goPage(offset, false);
      placed.current = true;
    }, 60);
    return () => clearTimeout(t);
  }, [offset, goPage]);

  // Sizes measured on screen: the pager, each page's grid, and the bar with the dock.
  const [pagerH, setPagerH] = useState(0);
  const [bottomH, setBottomH] = useState(0);
  const [gridH, setGridH] = useState<Record<number, number>>({});
  const setGridHeight = (i: number, h: number) =>
    setGridH((g) => (Math.abs((g[i] ?? 0) - h) < 1 ? g : { ...g, [i]: h }));

  const iconSize = Math.round(Math.min(liquid ? 66 : 64, (width / s.columns) * (liquid ? 0.64 : 0.62)) * s.iconScale);
  const cellWidth = width / s.columns;
  const perPage = s.columns * s.rows;

  const homeItems = useMemo(() => {
    const placed = state.home.filter((h) => {
      if (h.type === 'folder') return !!state.folders[h.ref];
      return appMap.has(h.ref) && isVisible(h.ref);
    });
    if (!s.autoArrange) return placed;
    // 0.8: Auto arrange. Folders first, then every app not in the dock or a folder, A to Z.
    // New installs show up by themselves. Turning it off brings back the hand-made layout.
    const folders = placed.filter((h) => h.type === 'folder');
    const taken = new Set<string>(state.dock);
    for (const f of folders) for (const k of state.folders[f.ref]?.apps ?? []) taken.add(k);
    const ids = new Map(placed.filter((h) => h.type === 'app').map((h) => [h.ref, h.id]));
    const rest = visibleApps
      .filter((a) => !taken.has(a.key))
      .sort((a, b) => labelOf(a).localeCompare(labelOf(b), undefined, { sensitivity: 'base' }))
      .map((a): HomeItem => ({ id: ids.get(a.key) ?? `auto-${a.key}`, type: 'app', ref: a.key }));
    return [...folders, ...rest];
  }, [state.home, state.folders, state.dock, appMap, isVisible, s.autoArrange, visibleApps, labelOf]);
  const openNotesAll = state.notes.filter((n) => !n.done);
  // 0.3: "Most used" row on page one (Liquid look).
  const mostCount = Math.min(s.columns, 5);
  // 0.6: with the Today view on, Most used and notes live there instead of page one.
  const showMost = liquid && s.showMostUsed && mostUsed.length > 0 && !today;
  const notesOnPageOne = s.showNotesCard && openNotesAll.length > 0 && !today;
  // Liquid: widgets (two rows, like iOS small widgets), notes and the Most used row
  // live on page one and take some of its rows.
  const firstRows = liquid
    ? Math.max(1, s.rows - (s.showWidgets ? 2 : 0) - (notesOnPageOne ? 1 : 0) - (showMost ? 1 : 0))
    : s.rows;
  const firstCap = liquid ? firstRows * s.columns : perPage;
  const minCell = iconSize + (s.showLabels ? 26 : 10);
  const cellHeight = (pageIndex: number) => {
    const h = gridH[pageIndex];
    const rowsOn = pageIndex === 0 ? firstRows : s.rows;
    return h ? Math.max(minCell, Math.floor((h - 8) / rowsOn)) : minCell;
  };
  const pages = useMemo(() => {
    const out: HomeItem[][] = [homeItems.slice(0, firstCap)];
    for (let i = firstCap; i < homeItems.length; i += perPage) out.push(homeItems.slice(i, i + perPage));
    return out;
  }, [homeItems, perPage, firstCap]);
  const libraryIndex = library ? offset + pages.length : -1;
  libraryIndexRef.current = libraryIndex;

  // 0.6: the dock and the Search pill slide away on the Today and App Library pages, as on iOS.
  const barShift = useMemo(() => {
    if (!liquid) return null;
    const H = 260;
    const inR: number[] = [];
    const outR: number[] = [];
    if (today) {
      inR.push(0, width);
      outR.push(H, 0);
    }
    if (library) {
      const L = libraryIndex * width;
      if (!inR.length) {
        inR.push(0);
        outR.push(0);
      }
      inR.push(Math.max(inR[inR.length - 1], L - width), L);
      outR.push(0, H);
    }
    if (inR.length < 2) return null;
    return wallpaperScroll.interpolate({ inputRange: inR, outputRange: outR, extrapolate: 'clamp' });
  }, [liquid, today, library, libraryIndex, width]);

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
  const qcAnywhere = s.qcSwipeFrom === 'anywhere';
  const maxTouches = useRef(1);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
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
          // 0.6: the Today and App Library pages scroll up and down themselves.
          if (pageRef.current < offsetRef.current || pageRef.current === libraryIndexRef.current) return false;
          const vertical = Math.abs(g.dy) > 14 && Math.abs(g.dy) > Math.abs(g.dx) * 1.4;
          const edge = g.x0 < 28 && g.dx > 16 && Math.abs(g.dx) > Math.abs(g.dy);
          return vertical || edge;
        },
        onPanResponderRelease: (_e, g) => {
          if (g.x0 < 28 && g.dx > 50 && Math.abs(g.dx) > Math.abs(g.dy)) return onGesture('swipeLeftEdge');
          if (Math.abs(g.dy) < 50) return;
          if (g.dy < 0) onGesture(maxTouches.current >= 2 ? 'twoFingerUp' : 'swipeUp');
          else if (ccOn && (qcAnywhere || g.x0 > width * 0.55)) onControlCentre!();
          else onGesture('swipeDown');
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [onGesture, ccOn, onControlCentre, width, qcAnywhere]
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
    if (goTo !== pageIndex) goPage(goTo + offset);
  };

  // 0.6: each cell has a fixed height, so rows spread down the page evenly as on iOS.
  const cellBox = (item: HomeItem, pageIndex: number, key?: string) => (
    <View key={key} style={{ width: cellWidth, height: cellHeight(pageIndex), alignItems: 'center', justifyContent: 'center' }}>
      {renderItem(item)}
    </View>
  );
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
        {cellBox(item, pageIndex)}
      </DragCell>
    ) : liquid ? (
      cellBox(item, pageIndex, item.id)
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
            <Glass radius={18} plain style={styles.editPill}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.editText}>Add</Text>
            </Glass>
          </Pressable>
          <Pressable onPress={() => { tap(); setEditing(false); }} accessibilityLabel="Done editing">
            <Glass radius={18} plain style={styles.editPill}>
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
        contentOffset={{ x: offset * width, y: 0 }}
        onLayout={(e) => setPagerH(e.nativeEvent.layout.height)}
        onScrollBeginDrag={() => pill.current?.swipeStart()}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          pageRef.current = i;
          if (!liquid) setPage(i);
          pill.current?.swipeEnd();
        }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: wallpaperScroll } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        scrollEnabled={!editing}
        // 0.7: quicker, snappier page swipes that stop on the next page.
        decelerationRate="fast"
        disableIntervalMomentum
        overScrollMode="never"
        nestedScrollEnabled
        style={{ flex: 1 }}
      >
        {today ? (
          <View key="today" style={{ width, height: pagerH || undefined, flex: pagerH ? undefined : 1 }}>
            <TodayView onSearch={props.onSearch} onNotes={props.onNotes} onModes={props.onModes} onFocus={props.onFocus} onAppLongPress={(a) => props.onAppLongPress(a)} onSettings={props.onSettings} bottomInset={8} />
          </View>
        ) : null}
        {pages.map((items, i) => (
          <Pressable
            key={i}
            style={{ width, height: liquid && pagerH ? pagerH : undefined, flex: liquid && pagerH ? undefined : 1, paddingBottom: liquid ? bottomH : 0 }}
            onPress={onEmptyPress}
            onLongPress={onEmptyLongPress}
            delayLongPress={400}
          >
            {liquid && i === 0 ? (
              <>
                {s.showWidgets ? <IOSWidgets /> : <View style={{ height: 8 }} />}
                {showMost ? <LiquidMostUsed count={mostCount} iconSize={iconSize} onLongPress={(a) => props.onAppLongPress(a)} /> : null}
                {notesOnPageOne ? <LiquidNotes notes={openNotes} onPress={props.onNotes} /> : null}
              </>
            ) : null}
            <View
              style={[styles.grid, liquid && { flex: 1, paddingTop: 8, alignContent: 'flex-start' }]}
              onLayout={liquid ? (e) => setGridHeight(i, e.nativeEvent.layout.height) : undefined}
            >
              {items.map((it, idx) => renderCell(it, idx, items, i))}
              {items.length === 0 ? (
                <Text style={[styles.empty, wallpaperText, { width }]}>
                  {library ? 'Long press here to add apps, or swipe left to the App Library.' : 'Long press here to add apps, or swipe up for all apps.'}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))}
        {library ? (
          <View key="library" style={{ width, height: pagerH || undefined, flex: pagerH ? undefined : 1 }}>
            <AppLibrary onSearch={props.onSearch} onOpenGroup={(g) => props.onOpenGroup?.(g)} onAppLongPress={(a) => props.onAppLongPress(a)} bottomInset={8} />
          </View>
        ) : null}
      </Animated.ScrollView>

      {liquid ? (
        // 0.6: the Search pill (or page dots while swiping) and the dock float over the
        // bottom of the pages, and slide away on the Today and App Library pages.
        <Animated.View
          style={[styles.bottomBar, { bottom: insets.bottom }, barShift ? { transform: [{ translateY: barShift }] } : null]}
          onLayout={(e) => setBottomH(e.nativeEvent.layout.height)}
          pointerEvents="box-none"
        >
          {devApps.length > 0 ? (
            <View style={[styles.devRow, { justifyContent: 'center', marginBottom: 8 }]}>
              {devApps.map((a) => (
                <Pressable key={a.key} onPress={() => launch(a)}>
                  <Glass radius={14} plain style={{ paddingHorizontal: 12, paddingVertical: 5 }}>
                    <Text style={styles.editText}>{labelOf(a)}</Text>
                  </Glass>
                </Pressable>
              ))}
            </View>
          ) : null}
          <PillSlot
            ref={pill}
            width={width}
            offset={offset}
            pageCount={pages.length}
            today={today}
            library={library}
            libraryIndex={libraryIndex}
            showSearch={s.showDockSearch}
            onSearch={props.onSearch}
          />
          <Glass radius={34} plain style={[styles.liquidDock, { minHeight: iconSize + 26 }]}>
            {dockApps.map((a) => (
              <AppIcon key={a.key} app={a} label={labelOf(a)} size={iconSize} width={(width - 40) / Math.max(4, dockApps.length)} showLabel={false} onWallpaper liquid jiggle={editing} onRemove={() => { tap('select'); dispatch({ type: 'DOCK_REMOVE', key: a.key }); }} locked={state.locked.includes(a.key)} mindful={state.mindful.includes(a.key)} onPress={() => launch(a)} onLongPress={() => { tap('medium'); props.onAppLongPress(a); }} />
            ))}
            {dockApps.length === 0 ? <Text style={[styles.empty, wallpaperText, { marginTop: 0 }]}>Long press an app and choose Add to Dock</Text> : null}
          </Glass>
        </Animated.View>
      ) : (
        <>
          {pages.length > 1 ? (
            <View style={styles.dots}>
              {pages.map((_, i) => (
                <View key={i} style={[styles.dot, { opacity: i === page ? 1 : 0.4, width: i === page ? 16 : 6 }]} />
              ))}
            </View>
          ) : null}
          {s.showDockSearch ? (
            <Pressable onPress={props.onSearch} style={styles.searchPill} accessibilityLabel="Search">
              <Ionicons name="search" size={18} color="#fff" />
              <Text style={[styles.searchText, wallpaperText]}>Search apps, or type a command</Text>
              <Ionicons name="sparkles-outline" size={16} color="#fff" />
            </Pressable>
          ) : null}
          <View style={[styles.dock, { borderColor: mode.accent + '55' }]}>
            {dockApps.map((a) => (
              <AppIcon key={a.key} app={a} label={labelOf(a)} size={iconSize} width={(width - 24) / Math.max(4, dockApps.length)} showLabel={false} onWallpaper locked={state.locked.includes(a.key)} mindful={state.mindful.includes(a.key)} onPress={() => launch(a)} onLongPress={() => { tap('medium'); props.onAppLongPress(a); }} />
            ))}
            {dockApps.length === 0 ? <Text style={[styles.empty, wallpaperText, { marginTop: 0 }]}>Long press an app and choose Add to dock</Text> : null}
          </View>
        </>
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
  liquidDots: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7 },
  liquidDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  liquidSearch: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, height: 30 },
  searchPillText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  pillSlot: { alignItems: 'center', justifyContent: 'center', height: 34, marginBottom: 8 },
  bottomBar: { position: 'absolute', left: 0, right: 0 },
  liquidDock: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginHorizontal: 12, marginBottom: 10, paddingVertical: 12, paddingHorizontal: 6 },
  dock: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginHorizontal: 12, marginBottom: 8, paddingVertical: 4, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.25)', borderWidth: 1, minHeight: 72 },
});
