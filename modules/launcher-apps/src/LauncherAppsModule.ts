import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { DeviceInfo, LauncherAppsModuleEvents, NativeApp, NativeShortcut, NativeUsage, NowPlaying } from './LauncherApps.types';

declare class LauncherAppsModule extends NativeModule<LauncherAppsModuleEvents> {
  getInstalledApps(): Promise<NativeApp[]>;
  getAppIcon(pkg: string, activity: string | null, size: number): Promise<string>;
  /** Full-bleed square icon (no system mask), for the Liquid style. */
  getAppIconSquare(pkg: string, activity: string | null, size: number): Promise<string>;
  clearIconCache(): Promise<boolean>;
  launchApp(pkg: string, activity: string | null): Promise<boolean>;
  openAppInfo(pkg: string): Promise<boolean>;
  uninstallApp(pkg: string): Promise<boolean>;
  isDefaultLauncher(): boolean;
  openHomeSettings(): Promise<boolean>;
  expandNotifications(quickSettings: boolean): Promise<boolean>;
  openSystemSettings(action: string): Promise<boolean>;
  openUrl(url: string): Promise<boolean>;
  webSearch(query: string): Promise<boolean>;
  setTimer(seconds: number, message: string | null): Promise<boolean>;
  setAlarm(hour: number, minute: number, message: string | null): Promise<boolean>;
  openDialer(number: string): Promise<boolean>;
  openClock(): Promise<boolean>;
  openCalendar(): Promise<boolean>;
  setTorch(on: boolean): Promise<boolean>;
  toggleTorch(): Promise<boolean>;
  getDeviceInfo(): DeviceInfo;
  /** 0.3: true when Usage access is on for Orbit. */
  hasUsageAccess(): boolean;
  /** 0.3: foreground time per app over the last `days` days. Empty without Usage access. */
  getUsageStats(days: number): Promise<NativeUsage[]>;
  /** 0.4: rounded Classic icon; style 'dark' or 'color' sets the tile used instead of a white plate. */
  getAppIconRounded(pkg: string, activity: string | null, size: number, style: string): Promise<string>;
  /** 0.5: square cleaned icon for the Liquid look; style 'dark' or 'color'. */
  getAppIconSquareClean(pkg: string, activity: string | null, size: number, style: string): Promise<string>;
  /** 0.4: true when Android shares app shortcuts with Orbit (it is the default home app). */
  canUseShortcuts(): boolean;
  getShortcuts(pkg: string): Promise<NativeShortcut[]>;
  startShortcut(pkg: string, id: string): Promise<boolean>;
  /** 0.4: notification dots. */
  hasNotificationAccess(): boolean;
  getNotificationCounts(): Record<string, number>;
  openNotificationAccess(): Promise<boolean>;
  /** 0.4: lock the screen from a gesture. */
  hasLockAccess(): boolean;
  lockScreen(): Promise<boolean>;
  openAccessibilitySettings(): Promise<boolean>;
  /** 0.8: Quick Controls. */
  getVolume(): number;
  setVolume(level: number): boolean;
  canWriteSettings(): boolean;
  openWriteSettings(): Promise<boolean>;
  getBrightness(): number;
  setBrightness(level: number): boolean;
  getAutoRotate(): boolean;
  setAutoRotate(on: boolean): boolean;
  getConnectivity(): { wifi: boolean | null; bluetooth: boolean | null; airplane: boolean };
  getNowPlaying(): NowPlaying | null;
  mediaControl(action: 'play' | 'pause' | 'toggle' | 'next' | 'previous'): boolean;
  setSystemBars(hideStatus: boolean, hideNav: boolean): Promise<boolean>;
}

/**
 * Null when running in Expo Go or on web. The JS side falls back to a
 * demo app list so the UI can still be explored without a native build.
 */
export default requireOptionalNativeModule<LauncherAppsModule>('LauncherApps');
