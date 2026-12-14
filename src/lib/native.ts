import { Alert, Linking } from 'react-native';
import LauncherApps from '../../modules/launcher-apps';
import type { DeviceInfo, NativeShortcut } from '../../modules/launcher-apps';
import type { AppEntry, ClassicIconStyle, IconName, SystemUsage } from '../types';

/** True when running as a real build with the Orbit native module. */
export const hasNative = LauncherApps != null;

const DEMO: Array<[string, string, IconName, string, string]> = [
  ['WhatsApp', 'com.whatsapp', 'logo-whatsapp', '#25D366', 'social'],
  ['Chrome', 'com.android.chrome', 'globe-outline', '#4285F4', 'other'],
  ['Gmail', 'com.google.android.gm', 'mail-outline', '#EA4335', 'work'],
  ['Phone', 'com.google.android.dialer', 'call-outline', '#34A853', 'other'],
  ['Messages', 'com.google.android.apps.messaging', 'chatbubble-outline', '#1A73E8', 'social'],
  ['Camera', 'com.android.camera', 'camera-outline', '#5F6368', 'media'],
  ['Photos', 'com.google.android.apps.photos', 'images-outline', '#FBBC05', 'media'],
  ['YouTube', 'com.google.android.youtube', 'logo-youtube', '#FF0000', 'media'],
  ['Spotify', 'com.spotify.music', 'musical-notes-outline', '#1DB954', 'media'],
  ['TikTok', 'com.zhiliaoapp.musically', 'logo-tiktok', '#111111', 'social'],
  ['Instagram', 'com.instagram.android', 'logo-instagram', '#E1306C', 'social'],
  ['X', 'com.twitter.android', 'logo-twitter', '#111111', 'social'],
  ['Termux', 'com.termux', 'terminal-outline', '#000000', 'work'],
  ['Expo Go', 'host.exp.exponent', 'code-slash-outline', '#000020', 'work'],
  ['GitHub', 'com.github.android', 'logo-github', '#24292F', 'work'],
  ['Calendar', 'com.google.android.calendar', 'calendar-outline', '#1A73E8', 'work'],
  ['Clock', 'com.google.android.deskclock', 'alarm-outline', '#5E97F6', 'other'],
  ['Maps', 'com.google.android.apps.maps', 'map-outline', '#34A853', 'maps'],
  ['Settings', 'com.android.settings', 'settings-outline', '#5F6368', 'other'],
  ['Play Store', 'com.android.vending', 'logo-google-playstore', '#01875F', 'other'],
  ['Files', 'com.google.android.documentsui', 'folder-outline', '#F9AB00', 'other'],
  ['M-Pesa', 'com.safaricom.mpesa.lifestyle', 'wallet-outline', '#4CAF50', 'other'],
  ['Calculator', 'com.google.android.calculator', 'calculator-outline', '#FF7043', 'other'],
  ['Notes', 'com.novasec.notes', 'document-text-outline', '#7C9CFF', 'work'],
  ['Telegram', 'org.telegram.messenger', 'paper-plane-outline', '#229ED9', 'social'],
  ['Discord', 'com.discord', 'logo-discord', '#5865F2', 'social'],
  ['Netflix', 'com.netflix.mediaclient', 'film-outline', '#E50914', 'media'],
  ['Duolingo', 'com.duolingo', 'school-outline', '#58CC02', 'other'],
];

export function demoApps(): AppEntry[] {
  return DEMO.map(([label, pkg, demoIcon, demoColor, category]) => ({
    key: `${pkg}/main`,
    pkg,
    activity: null,
    label,
    category,
    installedAt: 0,
    system: false,
    demoIcon,
    demoColor,
  })).sort((a, b) => a.label.localeCompare(b.label));
}

export async function loadApps(): Promise<AppEntry[]> {
  if (!LauncherApps) return demoApps();
  const list = await LauncherApps.getInstalledApps();
  return list.map((a) => ({ ...a, activity: a.activity || null }));
}

const iconMemo = new Map<string, Promise<string>>();
/** 0.5: icons already rendered, so a re-mounted icon shows at once (no blank flash while scrolling). */
const iconReady = new Map<string, string>();
function remember(id: string, p: Promise<string>): Promise<string> {
  const q = p.then((u) => {
    iconReady.set(id, u);
    return u;
  });
  q.catch(() => iconMemo.delete(id));
  iconMemo.set(id, q);
  return q;
}
export function getIcon(app: AppEntry, size: number): Promise<string> | null {
  if (!LauncherApps || app.demoIcon) return null;
  const id = `${app.key}@${size}`;
  return iconMemo.get(id) ?? remember(id, LauncherApps.getAppIcon(app.pkg, app.activity, size));
}

/** Square, unmasked icon for the Liquid style. Falls back to the normal icon on older builds. */
export function getIconSquare(app: AppEntry, size: number): Promise<string> | null {
  if (!LauncherApps || app.demoIcon) return null;
  if (typeof (LauncherApps as any).getAppIconSquare !== 'function') return getIcon(app, size);
  const id = `sq:${app.key}@${size}`;
  return iconMemo.get(id) ?? remember(id, LauncherApps.getAppIconSquare(app.pkg, app.activity, size));
}

/** Id of an icon in the caches, matching the getters below. */
export function iconId(kind: 'rounded' | 'square', app: AppEntry, size: number, style: ClassicIconStyle): string {
  if (style === 'original') return kind === 'square' ? `sq:${app.key}@${size}` : `${app.key}@${size}`;
  const tile = style === 'colour' ? 'color' : 'dark';
  return kind === 'square' ? `sqc:${tile}:${app.key}@${size}` : `rd:${tile}:${app.key}@${size}`;
}

/** The icon's file if it is already rendered, else null. */
export function peekIcon(id: string): string | null {
  return iconReady.get(id) ?? null;
}

/** 0.5: square icon for the Liquid look with white plates swapped for a tile. */
export function getIconSquareClean(app: AppEntry, size: number, style: ClassicIconStyle): Promise<string> | null {
  if (style === 'original') return getIconSquare(app, size);
  if (!LauncherApps || app.demoIcon) return null;
  if (typeof (LauncherApps as any).getAppIconSquareClean !== 'function') return getIconSquare(app, size);
  const id = iconId('square', app, size, style);
  const p = iconMemo.get(id);
  if (p) return p;
  return remember(id, LauncherApps.getAppIconSquareClean(app.pkg, app.activity, size, style === 'colour' ? 'color' : 'dark'));
}

/** 0.5: render icons ahead of time, a few at a time, so the drawer scrolls without blank tiles. */
export async function prefetchIcons(apps: AppEntry[], size: number, liquid: boolean, style: ClassicIconStyle) {
  for (let i = 0; i < apps.length; i += 6) {
    await Promise.all(apps.slice(i, i + 6).map((a) => (liquid ? getIconSquareClean(a, size, style) : getIconRounded(a, size, style))?.catch(() => null)));
  }
}

/** 0.4: rounded Classic icon with white plates swapped for a tile. Falls back to the plain icon on older builds. */
export function getIconRounded(app: AppEntry, size: number, style: ClassicIconStyle): Promise<string> | null {
  if (style === 'original') return getIcon(app, size);
  if (!LauncherApps || app.demoIcon) return null;
  if (typeof (LauncherApps as any).getAppIconRounded !== 'function') return getIcon(app, size);
  const tile = style === 'colour' ? 'color' : 'dark';
  const id = `rd:${tile}:${app.key}@${size}`;
  return iconMemo.get(id) ?? remember(id, LauncherApps.getAppIconRounded(app.pkg, app.activity, size, tile));
}

const has = (fn: string) => !!LauncherApps && typeof (LauncherApps as any)[fn] === 'function';

export type Shortcut = NativeShortcut;

/** 0.4: true when Android shares app shortcuts with Orbit (only the default home app gets them). */
export function canUseShortcuts(): boolean {
  if (!has('canUseShortcuts')) return false;
  try {
    return LauncherApps!.canUseShortcuts();
  } catch {
    return false;
  }
}

export async function getShortcuts(pkg: string): Promise<Shortcut[]> {
  if (!has('getShortcuts')) return [];
  try {
    return await LauncherApps!.getShortcuts(pkg);
  } catch {
    return [];
  }
}

export function startShortcut(pkg: string, id: string) {
  return guard('Shortcut', () => LauncherApps!.startShortcut(pkg, id));
}

/** 0.4: notification dots. */
export function hasNotificationAccess(): boolean {
  if (!has('hasNotificationAccess')) return false;
  try {
    return LauncherApps!.hasNotificationAccess();
  } catch {
    return false;
  }
}

export function getNotificationCounts(): Record<string, number> {
  if (!has('getNotificationCounts')) return {};
  try {
    return LauncherApps!.getNotificationCounts() ?? {};
  } catch {
    return {};
  }
}

export function onNotificationsChanged(cb: (counts: Record<string, number>) => void): () => void {
  if (!has('getNotificationCounts')) return () => {};
  const sub = LauncherApps!.addListener('onNotificationsChanged', (e) => cb(e?.counts ?? {}));
  return () => sub.remove();
}

export function openNotificationAccess() {
  return guard('Notification access', () => LauncherApps!.openNotificationAccess());
}

/** 0.4: lock the screen from a gesture. */
export function hasLockAccess(): boolean {
  if (!has('hasLockAccess')) return false;
  try {
    return LauncherApps!.hasLockAccess();
  } catch {
    return false;
  }
}

export function lockScreen() {
  return guard('Lock screen', () => LauncherApps!.lockScreen());
}

export function openAccessibilitySettings() {
  return guard('Accessibility settings', () => LauncherApps!.openAccessibilitySettings());
}

export async function clearIcons() {
  iconMemo.clear();
  iconReady.clear();
  if (LauncherApps) await LauncherApps.clearIconCache();
}

function demoNotice(what: string) {
  Alert.alert('Preview mode', `${what} works in the installed Orbit app. You are running a preview without the native module.`);
}

async function guard(what: string, fn: () => Promise<unknown>) {
  if (!LauncherApps) return demoNotice(what);
  try {
    await fn();
  } catch (e: any) {
    Alert.alert('Could not do that', String(e?.message ?? e));
  }
}

export const native = {
  launch: (app: AppEntry) => guard(`Opening ${app.label}`, () => LauncherApps!.launchApp(app.pkg, app.activity)),
  appInfo: (pkg: string) => guard('App info', () => LauncherApps!.openAppInfo(pkg)),
  uninstall: (pkg: string) => guard('Uninstall', () => LauncherApps!.uninstallApp(pkg)),
  isDefault: (): boolean => (LauncherApps ? LauncherApps.isDefaultLauncher() : false),
  homeSettings: () => guard('Default home picker', () => LauncherApps!.openHomeSettings()),
  notifications: () => guard('Notifications', () => LauncherApps!.expandNotifications(false)),
  quickSettings: () => guard('Quick settings', () => LauncherApps!.expandNotifications(true)),
  systemSettings: (action: string) => guard('System settings', () => LauncherApps!.openSystemSettings(action)),
  webSearch: async (q: string) => {
    if (!LauncherApps) return Linking.openURL('https://www.google.com/search?q=' + encodeURIComponent(q));
    return guard('Web search', () => LauncherApps!.webSearch(q));
  },
  openUrl: async (url: string) => {
    if (!LauncherApps) return Linking.openURL(url);
    return guard('Open link', () => LauncherApps!.openUrl(url));
  },
  timer: (sec: number, msg: string | null) => guard('Timer', () => LauncherApps!.setTimer(sec, msg)),
  alarm: (h: number, m: number, msg: string | null) => guard('Alarm', () => LauncherApps!.setAlarm(h, m, msg)),
  dial: (num: string) => guard('Dialer', () => LauncherApps!.openDialer(num)),
  clock: () => guard('Clock', () => LauncherApps!.openClock()),
  calendar: () => guard('Calendar', () => LauncherApps!.openCalendar()),
  torch: () => guard('Torch', () => LauncherApps!.toggleTorch()),
  /** Android 10+ settings panel (Wi-Fi, internet, volume), else the full settings page. */
  panel: (panelAction: string, fallback: string) =>
    guard('Settings panel', () => {
      const sdk = LauncherApps!.getDeviceInfo().sdkInt;
      return LauncherApps!.openSystemSettings(sdk >= 29 ? panelAction : fallback);
    }),
  deviceInfo: (): DeviceInfo | null => (LauncherApps ? LauncherApps.getDeviceInfo() : null),
};

/** 0.3: true when Usage access is on for Orbit (older builds: false). */
export function hasUsageAccess(): boolean {
  if (!LauncherApps || typeof (LauncherApps as any).hasUsageAccess !== 'function') return false;
  try {
    return LauncherApps.hasUsageAccess();
  } catch {
    return false;
  }
}

/** 0.3: Android's foreground time per package for the last `days` days. */
export async function loadSystemUsage(days = 7): Promise<Record<string, SystemUsage> | null> {
  if (!hasUsageAccess()) return null;
  const list = await LauncherApps!.getUsageStats(days);
  const out: Record<string, SystemUsage> = {};
  for (const u of list) out[u.pkg] = { foregroundMs: u.foregroundMs, lastUsed: u.lastUsed };
  return out;
}

/** Opens Android's Usage access page, where the user can switch it on for Orbit. */
export function openUsageAccess() {
  return native.systemSettings('android.settings.USAGE_ACCESS_SETTINGS');
}

export function onPackagesChanged(cb: () => void): () => void {
  if (!LauncherApps) return () => {};
  const sub = LauncherApps.addListener('onPackagesChanged', cb);
  return () => sub.remove();
}

export function onHomePressed(cb: () => void): () => void {
  if (!LauncherApps) return () => {};
  const sub = LauncherApps.addListener('onHomePressed', cb);
  return () => sub.remove();
}

export const SYSTEM_SETTINGS: Array<{ words: string[]; label: string; action: string; icon: IconName }> = [
  { words: ['wifi', 'wi-fi', 'internet'], label: 'Wi-Fi settings', action: 'android.settings.WIFI_SETTINGS', icon: 'wifi-outline' },
  { words: ['bluetooth', 'bt'], label: 'Bluetooth settings', action: 'android.settings.BLUETOOTH_SETTINGS', icon: 'bluetooth-outline' },
  { words: ['battery', 'power'], label: 'Battery settings', action: 'android.intent.action.POWER_USAGE_SUMMARY', icon: 'battery-half-outline' },
  { words: ['display', 'brightness', 'screen'], label: 'Display settings', action: 'android.settings.DISPLAY_SETTINGS', icon: 'sunny-outline' },
  { words: ['sound', 'volume', 'ringtone'], label: 'Sound settings', action: 'android.settings.SOUND_SETTINGS', icon: 'volume-high-outline' },
  { words: ['data', 'mobile data', 'sim'], label: 'Mobile data settings', action: 'android.settings.DATA_ROAMING_SETTINGS', icon: 'cellular-outline' },
  { words: ['hotspot', 'tether'], label: 'Hotspot and tethering', action: 'android.settings.WIRELESS_SETTINGS', icon: 'radio-outline' },
  { words: ['location', 'gps'], label: 'Location settings', action: 'android.settings.LOCATION_SOURCE_SETTINGS', icon: 'location-outline' },
  { words: ['apps', 'applications'], label: 'Apps settings', action: 'android.settings.APPLICATION_SETTINGS', icon: 'apps-outline' },
  { words: ['storage'], label: 'Storage settings', action: 'android.settings.INTERNAL_STORAGE_SETTINGS', icon: 'server-outline' },
  { words: ['developer', 'dev options', 'adb'], label: 'Developer options', action: 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS', icon: 'construct-outline' },
  { words: ['accessibility'], label: 'Accessibility settings', action: 'android.settings.ACCESSIBILITY_SETTINGS', icon: 'accessibility-outline' },
  { words: ['security', 'lock screen', 'fingerprint'], label: 'Security settings', action: 'android.settings.SECURITY_SETTINGS', icon: 'shield-checkmark-outline' },
  { words: ['airplane', 'flight mode'], label: 'Airplane mode', action: 'android.settings.AIRPLANE_MODE_SETTINGS', icon: 'airplane-outline' },
  { words: ['wallpaper'], label: 'Wallpaper picker', action: 'android.intent.action.SET_WALLPAPER', icon: 'image-outline' },
  { words: ['settings', 'system'], label: 'Phone settings', action: 'android.settings.SETTINGS', icon: 'settings-outline' },
  { words: ['home app', 'default launcher', 'launcher'], label: 'Default home app', action: 'android.settings.HOME_SETTINGS', icon: 'home-outline' },
];

// ---- 0.8: Quick Controls. Each call is safe on older builds and in preview mode. ----

export type { NowPlaying } from '../../modules/launcher-apps';
import type { NowPlaying as NowPlayingT } from '../../modules/launcher-apps';

function safe<T>(fn: string, run: () => T, fallback: T): T {
  if (!has(fn)) return fallback;
  try {
    return run();
  } catch {
    return fallback;
  }
}

export const controls = {
  getVolume: () => safe('getVolume', () => LauncherApps!.getVolume(), 0.5),
  setVolume: (v: number) => safe('setVolume', () => LauncherApps!.setVolume(v), false),
  canWriteSettings: () => safe('canWriteSettings', () => LauncherApps!.canWriteSettings(), false),
  openWriteSettings: () => guard('Modify system settings', () => LauncherApps!.openWriteSettings()),
  getBrightness: () => safe('getBrightness', () => LauncherApps!.getBrightness(), 0.5),
  setBrightness: (v: number) => safe('setBrightness', () => LauncherApps!.setBrightness(v), false),
  getAutoRotate: () => safe('getAutoRotate', () => LauncherApps!.getAutoRotate(), true),
  setAutoRotate: (on: boolean) => safe('setAutoRotate', () => LauncherApps!.setAutoRotate(on), false),
  getConnectivity: () =>
    safe('getConnectivity', () => LauncherApps!.getConnectivity(), { wifi: null, bluetooth: null, airplane: false } as {
      wifi: boolean | null;
      bluetooth: boolean | null;
      airplane: boolean;
    }),
  getNowPlaying: (): NowPlayingT | null => safe('getNowPlaying', () => LauncherApps!.getNowPlaying(), null),
  media: (action: 'play' | 'pause' | 'toggle' | 'next' | 'previous') => safe('mediaControl', () => LauncherApps!.mediaControl(action), false),
  setSystemBars: (hideStatus: boolean, hideNav: boolean) => {
    if (!has('setSystemBars')) return;
    LauncherApps!.setSystemBars(hideStatus, hideNav).catch(() => {});
  },
};
