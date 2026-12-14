import type { AppEntry } from '../types';

/**
 * 0.6: App Library groups, in the iOS style. Android only tells us a
 * category for some apps, so the rest are sorted by words in their
 * package name and label. Anything left over goes to Utilities.
 */
export type LibraryGroup = { id: string; name: string; apps: AppEntry[] };

const FROM_CATEGORY: Record<string, string> = {
  social: 'social',
  media: 'entertainment',
  games: 'games',
  news: 'reading',
  maps: 'travel',
  work: 'productivity',
};

const NAMES: Record<string, string> = {
  social: 'Social',
  entertainment: 'Entertainment',
  photo: 'Photo & Video',
  games: 'Games',
  reading: 'Information & Reading',
  travel: 'Travel',
  productivity: 'Productivity & Finance',
  shopping: 'Shopping & Food',
  health: 'Health & Fitness',
  education: 'Education',
  creativity: 'Creativity',
  utilities: 'Utilities',
};

// Checked in order; the first group with a matching word wins.
const WORDS: Array<[string, string[]]> = [
  ['social', ['whatsapp', 'telegram', 'messenger', 'facebook', 'instagram', 'twitter', 'snapchat', 'tiktok', 'discord', 'signal', 'linkedin', 'reddit', 'threads', 'mms', 'messaging', 'dialer', 'contacts', 'skype', 'zoom', 'meet', 'teams', 'viber', 'imo']],
  ['photo', ['camera', 'gallery', 'photos', 'photo', 'snapseed', 'lightroom', 'capcut', 'inshot', 'video.editor']],
  ['entertainment', ['youtube', 'netflix', 'spotify', 'music', 'audiomack', 'boomplay', 'showmax', 'prime', 'disney', 'twitch', 'podcast', 'radio', 'player', 'mxtech', 'vlc']],
  ['games', ['game', 'games', 'supercell', 'king.', 'roblox', 'pubg', 'chess', 'puzzle', 'efootball']],
  ['shopping', ['shop', 'jumia', 'amazon', 'kilimall', 'temu', 'shein', 'aliexpress', 'glovo', 'ubereats', 'bolt.food', 'food', 'market', 'store.']],
  ['travel', ['maps', 'uber', 'bolt', 'taxi', 'little', 'airbnb', 'booking', 'airline', 'kenya-airways', 'travel', 'waze', 'transit', 'trip']],
  ['productivity', ['docs', 'sheets', 'slides', 'drive', 'office', 'word', 'excel', 'notion', 'calendar', 'gmail', 'outlook', 'mail', 'keep', 'notes', 'todo', 'tasks', 'github', 'termux', 'slack', 'mpesa', 'bank', 'equity', 'kcb', 'pay', 'wallet', 'finance', 'money', 'binance', 'safaricom', 'claude', 'chatgpt', 'gemini', 'expo', 'code']],
  ['health', ['health', 'fit', 'fitness', 'workout', 'strava', 'step', 'sleep', 'meditat', 'calm', 'headspace']],
  ['education', ['duolingo', 'learn', 'school', 'class', 'course', 'quiz', 'study', 'dictionary', 'translate']],
  ['reading', ['news', 'kindle', 'books', 'reader', 'medium', 'wikipedia', 'nation', 'standard', 'bbc', 'cnn', 'weather']],
  ['creativity', ['canva', 'draw', 'paint', 'sketch', 'design', 'figma', 'picsart']],
];

export function groupOf(app: AppEntry): string {
  const text = `${app.pkg} ${app.label}`.toLowerCase();
  for (const [group, words] of WORDS) if (words.some((w) => text.includes(w))) return group;
  return FROM_CATEGORY[app.category] ?? 'utilities';
}

/** Suggestions and Recently Added first, then the groups, biggest first, Utilities last. */
export function buildLibrary(apps: AppEntry[], suggestions: AppEntry[], recentlyOpened: AppEntry[] = []): LibraryGroup[] {
  const sorted = [...apps].sort((a, b) => a.label.localeCompare(b.label));
  const by = new Map<string, AppEntry[]>();
  for (const a of sorted) {
    const g = groupOf(a);
    if (!by.has(g)) by.set(g, []);
    by.get(g)!.push(a);
  }
  const out: LibraryGroup[] = [];
  if (suggestions.length) out.push({ id: 'suggestions', name: 'Suggestions', apps: suggestions.slice(0, 8) });
  const recent = apps.filter((a) => a.installedAt > 0).sort((a, b) => b.installedAt - a.installedAt).slice(0, 8);
  if (recent.length >= 4) out.push({ id: 'recent', name: 'Recently Added', apps: recent });
  // 0.7: the apps you opened last, newest first.
  if (recentlyOpened.length >= 4) out.push({ id: 'opened', name: 'Recently Opened', apps: recentlyOpened.slice(0, 8) });
  const groups = [...by.entries()]
    .filter(([g]) => g !== 'utilities')
    .sort((a, b) => b[1].length - a[1].length)
    .map(([g, list]) => ({ id: g, name: NAMES[g] ?? g, apps: list }));
  out.push(...groups);
  const util = by.get('utilities');
  if (util?.length) out.push({ id: 'utilities', name: NAMES.utilities, apps: util });
  return out;
}
