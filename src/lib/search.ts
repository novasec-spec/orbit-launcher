import type { AppEntry, Usage } from '../types';

/** Initials of a label: "Google Maps" -> "gm", "WhatsApp" -> "wa" (camel case counts). */
export function initials(label: string): string {
  return label
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s\-_.]+/)
    .filter(Boolean)
    .map((w) => w[0].toLowerCase())
    .join('');
}

function subsequence(q: string, s: string): boolean {
  let i = 0;
  for (let j = 0; j < s.length && i < q.length; j++) if (s[j] === q[i]) i++;
  return i === q.length;
}

/** Score 0 means no match. Higher is better. */
export function scoreApp(q: string, app: AppEntry, label: string, usage?: Usage): number {
  const name = label.toLowerCase();
  let s = 0;
  if (name === q) s = 100;
  else if (name.startsWith(q)) s = 80;
  else if (name.split(/\s+/).some((w) => w.startsWith(q))) s = 65;
  else if (initials(label).startsWith(q)) s = 55;
  else if (name.includes(q)) s = 45;
  else if (app.pkg.toLowerCase().includes(q)) s = 30;
  else if (q.length >= 2 && subsequence(q, name)) s = 20;
  if (!s) return 0;
  if (usage) s += Math.min(15, Math.log2(1 + usage.count) * 3);
  return s;
}

export function searchApps(
  query: string,
  apps: AppEntry[],
  labelOf: (a: AppEntry) => string,
  usage: Record<string, Usage>,
  limit = 12
): AppEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return apps
    .map((a) => ({ a, s: scoreApp(q, a, labelOf(a), usage[a.key]) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map((x) => x.a);
}

/** Time-aware suggestions: usage this hour, nearby hours, overall count and recency. */
export function suggest(apps: AppEntry[], usage: Record<string, Usage>, now = new Date(), n = 4): AppEntry[] {
  const h = now.getHours();
  const t = now.getTime();
  return apps
    .map((a) => {
      const u = usage[a.key];
      if (!u) return { a, s: 0 };
      const hourScore = u.hours[h] * 3 + (u.hours[(h + 23) % 24] + u.hours[(h + 1) % 24]) * 1.5;
      const recency = Math.max(0, 6 - (t - u.last) / 3_600_000);
      return { a, s: hourScore + Math.log2(1 + u.count) * 2 + recency };
    })
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, n)
    .map((x) => x.a);
}
