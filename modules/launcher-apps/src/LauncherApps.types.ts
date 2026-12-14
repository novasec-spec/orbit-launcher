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

export type NotificationsChangedEvent = { counts: Record<string, number> };

export type LauncherAppsModuleEvents = {
  onPackagesChanged: (e: PackagesChangedEvent) => void;
  onHomePressed: (e: HomePressedEvent) => void;
  /** 0.4: unread notification count per package. */
  onNotificationsChanged: (e: NotificationsChangedEvent) => void;
};

/** Foreground time per app from Android's usage stats (0.3). */
export type NativeUsage = { pkg: string; foregroundMs: number; lastUsed: number };

/** An app shortcut from the long press menu (0.4). */
export type NativeShortcut = { id: string; label: string; longLabel: string | null; icon: string | null };

/** 0.8: what is playing now, from Android's media sessions. */
export type NowPlaying = {
  pkg: string;
  app: string;
  title: string;
  artist: string;
  playing: boolean;
  durationMs: number;
  positionMs: number;
  art: string | null;
};
