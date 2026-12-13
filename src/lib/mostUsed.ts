import type { AppEntry, SystemUsage, Usage } from '../types';

const DAY = 24 * 3600 * 1000;

export type Ranked = { app: AppEntry; score: number; strong: boolean };

/**
 * Ranks apps by how much you use them (0.3).
 * Counts opens from Orbit itself and, when Usage access is on, Android's
 * own foreground time for the last week, so it works from the first day.
 * Recent use counts more than old use.
 */
export function rankMostUsed(
  apps: AppEntry[],
  usage: Record<string, Usage>,
  system: Record<string, SystemUsage> | null,
  now = Date.now()
): Ranked[] {
  const out: Ranked[] = [];
  for (const app of apps) {
    const u = usage[app.key];
    const sys = system?.[app.pkg];
    let score = 0;
    let strong = false;
    if (u && u.count > 0) {
      const days = (now - u.last) / DAY;
      const fade = Math.exp(-Math.max(0, days) / 10);
      score += Math.log2(1 + u.count) * 3 * (0.35 + 0.65 * fade);
      score += Math.max(0, 3 - days) * 0.8;
      if (u.day === new Date(now).toISOString().slice(0, 10)) score += Math.min(4, u.today * 0.5);
      if (u.count >= 3 && days < 14) strong = true;
    }
    if (sys && sys.foregroundMs > 0) {
      const minutes = sys.foregroundMs / 60000;
      const days = (now - sys.lastUsed) / DAY;
      score += Math.log2(1 + minutes) * 2.2;
      score += Math.max(0, 2 - days) * 0.8;
      if (minutes >= 30 && days < 7) strong = true;
    }
    if (score > 0) out.push({ app, score, strong });
  }
  return out.sort((a, b) => b.score - a.score);
}
