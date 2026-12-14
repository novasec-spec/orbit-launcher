import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type AppEntry = {
  key: string;
  pkg: string;
  activity: string | null;
  label: string;
  category: string;
  installedAt: number;
  system: boolean;
  /** Demo apps (Expo Go / web) draw an Ionicon instead of a real icon. */
  demoIcon?: IconName;
  demoColor?: string;
};

export type Folder = { id: string; name: string; color: string; apps: string[] };

/** A slot on the home grid: an app key or a folder id. */
export type HomeItem = { id: string; type: 'app' | 'folder'; ref: string };

export type Mode = {
  id: string;
  name: string;
  icon: IconName;
  accent: string;
  dock: string[];
  /** When set, only these apps show on home and in the drawer. */
  allow: string[] | null;
  /** App categories hidden in this mode, e.g. social, games, media. */
  blockCategories: string[];
  /** Optional schedule, 0-23 hours. Used when autoModes is on. */
  startHour: number | null;
  endHour: number | null;
};

export type GestureName =
  | 'swipeUp'
  | 'swipeDown'
  | 'doubleTap'
  | 'swipeLeftEdge'
  | 'twoFingerUp';

export type GestureAction =
  | { type: 'none' }
  | { type: 'drawer' }
  | { type: 'search' }
  | { type: 'notifications' }
  | { type: 'quickSettings' }
  | { type: 'settings' }
  | { type: 'notes' }
  | { type: 'torch' }
  | { type: 'focus' }
  | { type: 'controlCentre' }
  | { type: 'lock' }
  | { type: 'app'; key: string };

export type ThemeMode = 'system' | 'light' | 'dark';

/** Look of the launcher. 'liquid' is the glassy, rounded style; 'classic' is the original M1 look. */
export type LookStyle = 'liquid' | 'classic';

/** Scenic picture wallpapers added in 0.3, rendered by tools/wallpapers. */
export type SceneId = 'aurora-lake' | 'savanna' | 'peaks' | 'lagoon' | 'dunes' | 'pines' | 'nebula' | 'liquid';

/** 'system' shows the phone's own wallpaper. The others are drawn by Orbit, which lets glass blur them. */
export type WallpaperId = 'system' | 'aurora' | 'sunset' | 'ocean' | 'graphite' | 'blossom' | 'forest' | SceneId;

export type Settings = {
  theme: ThemeMode;
  accent: string;
  columns: number;
  rows: number;
  iconScale: number;
  showLabels: boolean;
  drawerLayout: 'grid' | 'list';
  wallpaperDim: number; // 0..0.7
  showClock: boolean;
  showSuggestions: boolean;
  showDockSearch: boolean;
  showBattery: boolean;
  showNotesCard: boolean;
  showDevRow: boolean;
  lockLayout: boolean;
  haptics: boolean;
  lowEnd: boolean;
  autoModes: boolean;
  mindfulSeconds: number;
  vaultPhrase: string;
  gestures: Record<GestureName, GestureAction>;
  // Added in 0.2 (Liquid look). Older saves get these from the defaults.
  look: LookStyle;
  wallpaper: WallpaperId;
  /** 0..1, how strong the glass blur and tint are. */
  glass: number;
  /** Swipe down on the right half of home opens Control Centre (Liquid look). */
  controlCentre: boolean;
  /** Clock and battery widgets on the first home page (Liquid look). */
  showWidgets: boolean;
  // Added in 0.3. Older saves get these from the defaults.
  /** The wallpaper slides a little as you swipe between home pages. */
  parallax: boolean;
  /** "Most used" row on page one, filled from how often apps are opened. */
  showMostUsed: boolean;
  /** Put often used apps on the home pages by themselves (once each). */
  autoAddMostUsed: boolean;
  /** Also count Android's own app usage (needs Usage access). */
  useSystemUsage: boolean;
  // Added in 0.4. Older saves get these from the defaults.
  /** Classic look icons: rounded with a dark tile, rounded with a colour tile, or as the app ships them. */
  classicIcons: ClassicIconStyle;
  /** Dots on icons for apps with unread notifications (needs Notification access). */
  notificationDots: boolean;
  /** Show the number of notifications in the dot, not only a dot. */
  notificationCounts: boolean;
  // Added in 0.5. Older saves get these from the defaults.
  /** App drawer background: the wallpaper blurred, solid, or the see-through glass of 0.4. */
  drawerBackground: DrawerBackground;
  // Added in 0.6 (iOS style look). Older saves get these from the defaults.
  /** A Today page to the left of page one with the time, search and widgets. */
  showTodayView: boolean;
  /** An App Library page after the last home page, with apps sorted into groups. */
  showAppLibrary: boolean;
  // Added in 0.7. Older saves get these from the defaults.
  /** Widgets on the Today view, top to bottom. */
  todayWidgets: TodayWidget[];
  /** The two small widgets at the top of page one. */
  pageOneWidgets: PageOneWidgets;
  /** Quicker, simpler animations (no bounce). */
  reduceMotion: boolean;
  // Added in 0.8.
  /** True once the first-run setup has been finished or skipped. */
  setupDone: boolean;
  hideStatusBar: boolean;
  hideNavBar: boolean;
  /** Every app on the home pages, A to Z, with new apps added by themselves. */
  autoArrange: boolean;
  /** Live blur behind glass. Off: a frosted tint only, which is lighter. */
  blurEffect: boolean;
  /** App labels follow the phone's font size. */
  labelsFollowFontSize: boolean;
  qcBackground: 'blur' | 'dark' | 'clear';
  qcTiles: 'glass' | 'solid';
  qcSwipeFrom: 'right' | 'anywhere';
  qcExtras: QcExtra[];
  weatherCity: WeatherCity | null;
  weatherUnit: 'c' | 'f';
};

/** 0.7: widgets you can show on the Today view. */
export type TodayWidget = 'suggestions' | 'smalls' | 'opens' | 'quick' | 'modefocus' | 'notes' | 'weather' | 'recent';

/** 0.7: which pair of small widgets sits at the top of page one. */
export type PageOneWidgets = 'calendar-battery' | 'clock-battery' | 'calendar-clock' | 'month-clock' | 'month-battery';
/** 0.8: extra tiles at the bottom of Quick Controls. */
export type QcExtra = 'camera' | 'calculator' | 'settings' | 'record' | 'notes' | 'focus' | 'notifications' | 'alarm';
export type WeatherCity = { name: string; country: string; lat: number; lon: number };

/** 0.5: what sits behind the app drawer. */
export type DrawerBackground = 'blur' | 'solid' | 'glass';

/** 0.4: how the Classic look draws app icons. */
export type ClassicIconStyle = 'rounded' | 'colour' | 'original';

/** Android's usage stats for one package (0.3). */
export type SystemUsage = { foregroundMs: number; lastUsed: number };

export type Usage = {
  count: number;
  last: number;
  /** Opens per hour of day, 24 buckets. Drives time-aware suggestions. */
  hours: number[];
  /** Opens today, reset daily. Used by mindful launch and budgets. */
  today: number;
  day: string;
};

export type Note = { id: string; text: string; at: number; done: boolean };

export type FocusSession = { endsAt: number; minutes: number; prevMode: string } | null;

export type LauncherState = {
  version: 1;
  settings: Settings;
  home: HomeItem[];
  folders: Record<string, Folder>;
  modes: Mode[];
  activeMode: string;
  hidden: string[];
  locked: string[];
  mindful: string[];
  budgets: Record<string, number>;
  renamed: Record<string, string>;
  usage: Record<string, Usage>;
  notes: Note[];
  searchHistory: string[];
  focus: FocusSession;
  onboarded: boolean;
  /** 0.3: apps Orbit already put on home by itself, so a removed one stays removed. */
  autoAdded: string[];
};
