export type NativeApp = {
  key: string;
  pkg: string;
  activity: string;
  label: string;
  category: string;
  installedAt: number;
  system: boolean;
};

export type DeviceInfo = {
  release: string;
  sdkInt: number;
  model: string;
  manufacturer: string;
  abi: string;
};

export type PackagesChangedEvent = { action: string; pkg: string };
export type HomePressedEvent = { at: number };

export type LauncherAppsModuleEvents = {
  onPackagesChanged: (e: PackagesChangedEvent) => void;
  onHomePressed: (e: HomePressedEvent) => void;
};

/** Foreground time per app from Android's usage stats (0.3). */
export type NativeUsage = { pkg: string; foregroundMs: number; lastUsed: number };
