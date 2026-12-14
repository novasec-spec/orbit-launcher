import type { AppEntry, LauncherState, Mode, Settings } from '../types';
import { ACCENTS } from '../lib/theme';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  accent: ACCENTS[0],
  columns: 4,
  rows: 6,
  iconScale: 1,
  showLabels: true,
  drawerLayout: 'grid',
  wallpaperDim: 0.15,
  showClock: true,
  showSuggestions: true,
  showDockSearch: true,
  showBattery: true,
  showNotesCard: true,
  showDevRow: false,
  lockLayout: false,
  haptics: true,
  lowEnd: false,
  autoModes: false,
  mindfulSeconds: 5,
  vaultPhrase: 'vault',
  gestures: {
    swipeUp: { type: 'drawer' },
    swipeDown: { type: 'search' },
    doubleTap: { type: 'search' },
    swipeLeftEdge: { type: 'notes' },
    twoFingerUp: { type: 'settings' },
  },
  look: 'liquid',
  wallpaper: 'aurora-lake',
  glass: 0.7,
  controlCentre: true,
  showWidgets: true,
  parallax: true,
  showMostUsed: true,
  autoAddMostUsed: true,
  useSystemUsage: true,
  classicIcons: 'rounded',
  notificationDots: true,
  notificationCounts: true,
  drawerBackground: 'blur',
  showTodayView: true,
  showAppLibrary: true,
  todayWidgets: ['weather', 'recent', 'suggestions', 'smalls', 'quick', 'opens', 'modefocus', 'notes'],
  pageOneWidgets: 'month-clock',
  reduceMotion: false,
  setupDone: false,
  hideStatusBar: false,
  hideNavBar: false,
  autoArrange: false,
  blurEffect: true,
  labelsFollowFontSize: true,
  qcBackground: 'blur',
  qcTiles: 'glass',
  qcSwipeFrom: 'right',
  qcExtras: ['camera', 'calculator', 'settings', 'record'],
  weatherCity: null,
  weatherUnit: 'c',
};

export const DEFAULT_MODES: Mode[] = [
  { id: 'everyday', name: 'Everyday', icon: 'planet-outline', accent: ACCENTS[0], dock: [], allow: null, blockCategories: [], startHour: null, endHour: null },
  { id: 'study', name: 'Study', icon: 'school-outline', accent: ACCENTS[1], dock: [], allow: null, blockCategories: ['social', 'games', 'media', 'news'], startHour: 8, endHour: 17 },
  { id: 'night', name: 'Night', icon: 'moon-outline', accent: ACCENTS[5], dock: [], allow: null, blockCategories: ['social', 'games', 'news', 'work'], startHour: 22, endHour: 6 },
];

export function initialState(): LauncherState {
  return {
    version: 1,
    settings: DEFAULT_SETTINGS,
    home: [],
    folders: {},
    modes: DEFAULT_MODES,
    activeMode: 'everyday',
    hidden: [],
    locked: [],
    mindful: [],
    budgets: {},
    renamed: {},
    usage: {},
    notes: [],
    searchHistory: [],
    focus: null,
    onboarded: false,
    autoAdded: [],
  };
}

/** Merge a saved state onto the defaults so new settings appear after updates (additive). */
export function migrate(saved: Partial<LauncherState> | null): LauncherState {
  const base = initialState();
  if (!saved) return base;
  return {
    ...base,
    ...saved,
    settings: {
      ...base.settings,
      ...(saved.settings ?? {}),
      // First run of 0.2 on an older save: switch to the Liquid look's 4 x 6 grid once.
      ...(saved.settings && saved.settings.look === undefined ? { columns: 4, rows: 6 } : {}),
      // First run of 0.3 on an older save: swap the old gradient default for the new scenic one.
      ...(saved.settings && saved.settings.showMostUsed === undefined && (saved.settings.wallpaper ?? 'aurora') === 'aurora' ? { wallpaper: 'aurora-lake' as const } : {}),
      gestures: {
        ...base.settings.gestures,
        ...(saved.settings?.gestures ?? {}),
        // First run of 0.6: swipe down opens search, as on an iPhone, unless it was set to something other than the old default.
        ...(saved.settings && saved.settings.showAppLibrary === undefined && (saved.settings.gestures?.swipeDown?.type ?? 'notifications') === 'notifications'
          ? { swipeDown: { type: 'search' as const } }
          : {}),
      },
      // 0.6: the iOS style look replaces the others, so every save uses it.
      look: 'liquid',
      // First run of 0.8 on an older save: the new weather and recently opened widgets go on top of the Today view.
      ...(saved.settings && saved.settings.setupDone === undefined && Array.isArray(saved.settings.todayWidgets)
        ? { todayWidgets: ['weather' as const, 'recent' as const, ...saved.settings.todayWidgets.filter((w) => w !== 'weather' && w !== 'recent')] }
        : {}),
    },
    autoAdded: saved.autoAdded ?? [],
    modes: (saved.modes ?? base.modes).map((m) => ({ ...base.modes[0], ...m, blockCategories: m.blockCategories ?? [] })),
  };
}

const HOME_GUESS = [/dialer|\.phone$|contacts/, /messaging|\.mms|messages/, /camera/, /chrome|browser|firefox|opera|brave/];
const PAGE_GUESS = [/whatsapp/, /gm$|gmail|email/, /maps/, /photos|gallery/, /youtube/, /vending|playstore/, /settings$/, /calendar/, /deskclock|clock/, /termux/, /exponent/, /calculator/];

export function guessSeed(apps: AppEntry[]): { dock: string[]; home: string[] } {
  const pick = (patterns: RegExp[], skip: Set<string>) => {
    const out: string[] = [];
    for (const re of patterns) {
      const a = apps.find((x) => re.test(x.pkg.toLowerCase()) && !skip.has(x.key));
      if (a) {
        out.push(a.key);
        skip.add(a.key);
      }
    }
    return out;
  };
  const used = new Set<string>();
  const dock = pick(HOME_GUESS, used);
  const home = pick(PAGE_GUESS, used);
  if (dock.length < 4) for (const a of apps) if (dock.length < 4 && !used.has(a.key)) { dock.push(a.key); used.add(a.key); }
  if (home.length < 8) for (const a of apps) if (home.length < 8 && !used.has(a.key)) { home.push(a.key); used.add(a.key); }
  return { dock, home };
}
