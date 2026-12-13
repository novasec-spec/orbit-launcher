import { createContext, useContext, useEffect, useState } from 'react';
import type { ClassicIconStyle } from '../types';
import { getNotificationCounts, hasNotificationAccess, onNotificationsChanged } from './native';

/** 0.4: how Classic icons are drawn. A context so icons don't re-render on every store change. */
export const ClassicIconContext = createContext<ClassicIconStyle>('rounded');

export type NotificationDots = { counts: Record<string, number>; showCount: boolean };

/** 0.4: unread notification counts per package, for the dots on icons. */
export const NotificationDotsContext = createContext<NotificationDots | null>(null);

export function useNotificationDot(pkg: string): { count: number; showCount: boolean } | null {
  const dots = useContext(NotificationDotsContext);
  if (!dots) return null;
  const count = dots.counts[pkg] ?? 0;
  return count > 0 ? { count, showCount: dots.showCount } : null;
}

/** Live counts while dots are on and Notification access is granted. */
export function useNotificationCounts(enabled: boolean, appActive: boolean): Record<string, number> | null {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    if (!enabled || !appActive || !hasNotificationAccess()) {
      setCounts(null);
      return;
    }
    setCounts({ ...getNotificationCounts() });
    return onNotificationsChanged((c) => setCounts({ ...c }));
  }, [enabled, appActive]);
  return counts;
}
