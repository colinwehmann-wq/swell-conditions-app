// A My alerts profile, as the app sees it: take the private link someone already has from the website, read the profile it
// points at, and show it. The profile service is the one the website talks to (worker/). The only thing the app changes
// on it is ending a snooze early.
//
// The id in the link is the one thing protecting a profile, so it is checked before it goes anywhere near a web address
// and it never appears in an error message. The profile's ntfy channel name is private too: it is not kept or shown.

import { asArr, asObj, formatSurf, isObj, num, range, str, type FtRange } from './latest.ts';

export const PROFILE_API = 'https://swell-profiles.swellcheck.workers.dev';
export const ID_RE = /^[A-Za-z0-9_-]{22}$/;

export class ProfileError extends Error {}
/** The service has no profile with that id: a mistyped link, or a profile that was deleted. */
export class ProfileNotFound extends ProfileError {}

export type WindMode = 'offshore' | 'light' | 'any';
export type Busy = { days: number[]; from: number; to: number };

export type MyProfile = {
  id: string;
  name: string;
  breaks: string[];
  prefs: {
    heightFt: FtRange | null;
    periodMinS: number | null;
    wind: WindMode;
    windMaxKn: number | null;
    swellDirDeg: FtRange | null;
    tideFt: FtRange | null;
  };
  /** How many breaks have their own settings instead of the profile's. */
  overrideCount: number;
  alerts: { leadMin: number | null; minHours: number | null; quiet: [number, number] | null; busy: Busy[] };
  /** When a snooze ends, as the service wrote it, or null. It may already be in the past. */
  snoozedUntil: string | null;
};

// ------------------------------------------------------------------ the link

// Copied text often carries a line break or invisible characters from the app it came out of.
const INVISIBLE = /[\u200b-\u200f\u2028\u2029\u2060\ufeff]/g;
const FRAGMENT = /#([A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/;

/** The profile id from what someone pasted: the whole private link ("…/profile/#<id>", on either the new or the old
 *  website address) or just the id. null when there is no valid id in it. */
export function parseProfileLink(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const text = input.replace(INVISIBLE, '').trim();
  if (ID_RE.test(text)) return text;
  const m = FRAGMENT.exec(text);
  return m ? m[1] : null;
}

// ------------------------------------------------------------------ reading what the service sends

const WIND_MODES: readonly WindMode[] = ['offshore', 'light', 'any'];
const MAX_BREAKS = 40;
const MAX_BUSY = 14;

const hour = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null;

function busyBlocks(v: unknown): Busy[] {
  const out: Busy[] = [];
  for (const item of asArr(v).slice(0, MAX_BUSY)) {
    const b = asObj(item);
    const days = asArr(b.days).filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6);
    const from = hour(b.from, 0, 23);
    const to = hour(b.to, 1, 24);
    if (!days.length || from === null || to === null || to <= from) continue;
    out.push({ days: [...new Set(days)].sort((x, y) => x - y), from, to });
  }
  return out;
}

/** The service's answer for one profile, read leniently: a field that is missing or the wrong type becomes "not set",
 *  not a crash. `id` is the one we asked for, not one the response claims. */
export function parseProfile(raw: unknown, id: string): MyProfile {
  const top = asObj(raw);
  if (!isObj(top.profile)) throw new ProfileError('The profile service sent something the app could not read.');
  const p = top.profile;
  const prefs = asObj(p.prefs);
  const alerts = asObj(p.alerts);
  const quietFrom = hour(alerts.quiet_from, 0, 23);
  const quietTo = hour(alerts.quiet_to, 0, 23);
  return {
    id,
    name: str(p.name).slice(0, 40),
    breaks: asArr(p.breaks)
      .filter((b): b is string => typeof b === 'string')
      .slice(0, MAX_BREAKS),
    prefs: {
      heightFt: range(prefs.height_ft),
      periodMinS: num(prefs.period_min_s),
      wind: WIND_MODES.find((w) => w === prefs.wind) ?? 'light',
      windMaxKn: num(prefs.wind_max_kn),
      swellDirDeg: range(prefs.swell_dir_deg),
      tideFt: range(prefs.tide_ft),
    },
    overrideCount: Object.keys(asObj(p.overrides)).length,
    alerts: {
      leadMin: num(alerts.lead_min),
      minHours: num(alerts.min_hours),
      quiet: quietFrom !== null && quietTo !== null ? [quietFrom, quietTo] : null,
      busy: busyBlocks(alerts.busy),
    },
    snoozedUntil: typeof top.snoozed_until === 'string' ? top.snoozed_until : null,
  };
}

// ------------------------------------------------------------------ plain words

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function hourLabel(h: number): string {
  if (h === 0 || h === 24) return '12 AM';
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
}

export const compassName = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

/** [0,1,2,3,4] -> "Mon–Fri", [5,6] -> "Sat, Sun", all seven -> "Every day". */
export function describeDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    if (j - i >= 2) parts.push(`${DAY_NAMES[sorted[i]]}–${DAY_NAMES[sorted[j]]}`);
    else for (let k = i; k <= j; k++) parts.push(DAY_NAMES[sorted[k]]);
    i = j + 1;
  }
  return parts.join(', ');
}

export const describeBusy = (b: Busy): string => `${describeDays(b.days)}, ${hourLabel(b.from)}–${hourLabel(b.to)}`;

export function describeQuiet(q: [number, number] | null): string {
  return q ? `${hourLabel(q[0])}–${hourLabel(q[1])}` : '';
}

/** The conditions a person called ideal, as label and value pairs for the screen. */
export function prefLines(p: MyProfile['prefs']): { label: string; value: string }[] {
  const wind =
    p.wind === 'offshore' ? 'Offshore or calm' : p.wind === 'any' ? 'Any' : `Up to ${p.windMaxKn ?? 12} kn, any direction`;
  return [
    { label: 'Swell height', value: p.heightFt ? formatSurf(p.heightFt) : 'Any' },
    { label: 'Swell period', value: p.periodMinS ? `${p.periodMinS} s or longer` : 'Any' },
    { label: 'Wind', value: wind },
    { label: 'Swell direction', value: p.swellDirDeg ? `${compassName(p.swellDirDeg[0])} to ${compassName(p.swellDirDeg[1])}` : 'Any' },
    { label: 'Tide', value: p.tideFt ? formatSurf(p.tideFt) : 'Any' },
  ];
}

/** "Sun 4:00 AM" for a snooze that is still running, in Pacific time like everything else, or '' when it has ended or
 *  can't be read. Built from the parts so every phone writes it the same way. */
export function snoozeLabel(until: string | null, nowMs: number): string {
  const end = until ? Date.parse(until.replace(/\.\d+/, '')) : NaN;
  if (!Number.isFinite(end) || end <= nowMs) return '';
  try {
    const got: Record<string, string> = {};
    new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'America/Los_Angeles',
    })
      .formatToParts(new Date(end))
      .forEach((part) => {
        got[part.type] = part.value;
      });
    return `${got.weekday} ${got.hour}:${got.minute} ${String(got.dayPeriod).toUpperCase()}`;
  } catch {
    return new Date(end).toISOString();
  }
}

// ------------------------------------------------------------------ network

async function call(fetchFn: typeof fetch, method: 'GET' | 'DELETE', path: string, base: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(base + path, { method, signal: controller.signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new ProfileError('The profile service took too long to answer.');
    throw new ProfileError("Couldn't reach the profile service. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
}

const NOT_FOUND = "That link doesn't match a profile. Copy the whole private link from My alerts on the website and try again.";

function checkId(id: string): void {
  // Checked first, so nothing odd can ever be placed into the web address.
  if (!ID_RE.test(id)) throw new ProfileNotFound(NOT_FOUND);
}

export async function fetchProfile(fetchFn: typeof fetch, id: string, base: string = PROFILE_API, timeoutMs = 15000): Promise<MyProfile> {
  checkId(id);
  const res = await call(fetchFn, 'GET', `/api/profile/${encodeURIComponent(id)}`, base, timeoutMs);
  if (res.status === 404) throw new ProfileNotFound(NOT_FOUND);
  if (res.status === 429) throw new ProfileError('Too many tries just now. Wait a minute and try again.');
  if (!res.ok) throw new ProfileError(`The profile service answered ${res.status}. Try again in a moment.`);
  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    throw new ProfileError('The profile service sent something the app could not read.');
  }
  return parseProfile(raw, id);
}

/** End a snooze now, the same as the Resume button on the website. */
export async function resumeAlerts(fetchFn: typeof fetch, id: string, base: string = PROFILE_API, timeoutMs = 15000): Promise<void> {
  checkId(id);
  const res = await call(fetchFn, 'DELETE', `/api/profile/${encodeURIComponent(id)}/snooze`, base, timeoutMs);
  if (res.status === 404) throw new ProfileNotFound(NOT_FOUND);
  if (res.status === 429) throw new ProfileError('Too many tries just now. Wait a minute and try again.');
  if (!res.ok) throw new ProfileError(`The profile service answered ${res.status}. Try again in a moment.`);
}
