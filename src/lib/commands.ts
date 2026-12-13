import type { AppEntry, IconName, Mode } from '../types';
import { evaluate } from './calc';
import { native, SYSTEM_SETTINGS } from './native';

export type CommandResult = {
  id: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  run: () => void | Promise<void>;
};

export type CommandContext = {
  apps: AppEntry[];
  modes: Mode[];
  findApp: (q: string) => AppEntry | undefined;
  launch: (app: AppEntry) => void;
  addNote: (text: string) => void;
  setMode: (id: string) => void;
  startFocus: (minutes: number) => void;
  openSettings: () => void;
  copy: (text: string) => void;
};

function parseDuration(s: string): number | null {
  // "10", "10m", "90s", "1h30m", "1:30"
  const t = s.trim().toLowerCase();
  if (/^\d+$/.test(t)) return Number(t) * 60;
  const colon = t.match(/^(\d+):(\d{2})$/);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
  let total = 0;
  let matched = false;
  for (const m of t.matchAll(/(\d+)\s*(h|hr|hrs|hours?|m|min|mins|minutes?|s|sec|secs|seconds?)/g)) {
    matched = true;
    const n = Number(m[1]);
    const u = m[2][0];
    total += u === 'h' ? n * 3600 : u === 'm' ? n * 60 : n;
  }
  return matched ? total : null;
}

function parseTime(s: string): { h: number; m: number } | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, '');
  const m = t.match(/^(\d{1,2})(?::|\.)?(\d{2})?(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return { h, m: min };
}

const fmt = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ');
};

/**
 * The command bar: turns typed text into actions. Each block below is an
 * independent command, so new ones can be appended without touching others.
 */
export function runCommands(raw: string, ctx: CommandContext): CommandResult[] {
  const q = raw.trim();
  const lower = q.toLowerCase();
  const out: CommandResult[] = [];
  if (!q) return out;

  // Calculator
  const value = evaluate(q);
  if (value !== null) {
    out.push({ id: 'calc', icon: 'calculator-outline', title: `= ${value.toLocaleString()}`, subtitle: 'Tap to copy', run: () => ctx.copy(String(value)) });
  }

  // timer 10 / timer 1h30m / timer 5m tea
  let m = lower.match(/^timer\s+(\S+)(?:\s+(.+))?$/);
  if (m) {
    const sec = parseDuration(m[1]);
    if (sec) out.push({ id: 'timer', icon: 'timer-outline', title: `Start a ${fmt(sec)} timer`, subtitle: m[2] ? `Label: ${m[2]}` : 'Clock app', run: () => native.timer(sec, m![2] ?? null) });
  }

  // alarm 6:30 / alarm 7am wake up
  m = lower.match(/^alarm\s+(\S+)(?:\s+(.+))?$/);
  if (m) {
    const t = parseTime(m[1]);
    if (t) out.push({ id: 'alarm', icon: 'alarm-outline', title: `Set an alarm for ${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')}`, subtitle: m[2] ? `Label: ${m[2]}` : 'Clock app', run: () => native.alarm(t.h, t.m, m![2] ?? null) });
  }

  // note buy milk
  m = q.match(/^(?:note|n)\s+(.+)$/i);
  if (m) out.push({ id: 'note', icon: 'create-outline', title: `Save note: ${m[1]}`, subtitle: 'Quick capture', run: () => ctx.addNote(m![1]) });

  // call 0712345678
  m = q.match(/^(?:call|dial)\s+([+\d][\d\s-]{2,})$/i);
  if (m) out.push({ id: 'call', icon: 'call-outline', title: `Call ${m[1].trim()}`, subtitle: 'Opens the dialer', run: () => native.dial(m![1].replace(/[\s-]/g, '')) });

  // focus 25
  m = lower.match(/^(?:focus|pomodoro)(?:\s+(\d+))?$/);
  if (m) {
    const mins = Number(m[1] ?? 25);
    out.push({ id: 'focus', icon: 'hourglass-outline', title: `Start a ${mins} min focus session`, subtitle: 'Switches to Study mode until it ends', run: () => ctx.startFocus(mins) });
  }

  // mode study
  m = lower.match(/^mode\s+(.+)$/);
  if (m) {
    for (const mode of ctx.modes.filter((x) => x.name.toLowerCase().startsWith(m![1]))) {
      out.push({ id: `mode-${mode.id}`, icon: mode.icon, title: `Switch to ${mode.name} mode`, run: () => ctx.setMode(mode.id) });
    }
  }

  // torch / flashlight
  if (/^(torch|flash|flashlight|tochi)$/.test(lower)) {
    out.push({ id: 'torch', icon: 'flashlight-outline', title: 'Toggle torch', run: () => native.torch() });
  }

  // open X / uninstall X / info X
  m = lower.match(/^(open|launch|uninstall|info)\s+(.+)$/);
  if (m) {
    const app = ctx.findApp(m[2]);
    if (app) {
      if (m[1] === 'uninstall') out.push({ id: 'uninstall', icon: 'trash-outline', title: `Uninstall ${app.label}`, subtitle: 'Android asks you to confirm', run: () => native.uninstall(app.pkg) });
      else if (m[1] === 'info') out.push({ id: 'info', icon: 'information-circle-outline', title: `App info for ${app.label}`, run: () => native.appInfo(app.pkg) });
      else out.push({ id: 'open', icon: 'open-outline', title: `Open ${app.label}`, run: () => ctx.launch(app) });
    }
  }

  // URLs
  if (/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(q) && !/\s/.test(q)) {
    const url = /^https?:\/\//i.test(q) ? q : `https://${q}`;
    out.push({ id: 'url', icon: 'link-outline', title: `Open ${q}`, subtitle: 'In your browser', run: () => native.openUrl(url) });
  }

  // System settings shortcuts
  for (const s of SYSTEM_SETTINGS) {
    if (lower.length >= 2 && s.words.some((w) => w.startsWith(lower) || lower === w)) {
      out.push({ id: `set-${s.action}`, icon: s.icon, title: s.label, subtitle: 'Android settings', run: () => native.systemSettings(s.action) });
    }
  }

  if (/^orbit|launcher settings$/.test(lower)) {
    out.push({ id: 'orbit-settings', icon: 'options-outline', title: 'Orbit settings', run: () => ctx.openSettings() });
  }

  return out.slice(0, 6);
}

export const COMMAND_HINTS = [
  'timer 10m',
  'alarm 6:30',
  'note call the plumber',
  'focus 25',
  'mode study',
  '12*7+3',
  'call 0712345678',
  'wifi',
  'torch',
];
