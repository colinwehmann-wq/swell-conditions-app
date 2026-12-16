// Reads Swellpeak's published data (data/latest.json) into the few shapes the screens need.
// Pure TypeScript with no React Native imports, so the tests run on plain Node.
//
// The file has no version number and may gain or lose fields, so everything here tolerates a missing or odd value
// instead of throwing: a surprise in one field should dim one line on a screen, never crash the app.

export const SITE_URL = 'https://swellpeak.app/';
export const LATEST_URL = SITE_URL + 'data/latest.json';
export const PRIVACY_URL = SITE_URL + 'privacy/';

export type Band = 'green' | 'yellow' | 'orange' | 'red';
export type FtRange = [number, number];

export type BreakRow = { slug: string; name: string; area: string; rating: number; band: Band; label: string; size: string };

export type Words = { size: string; power: string; wind: string; tide: string };

export type Conditions = {
  swellFt: number | null;
  surfFt: FtRange | null;
  periodS: number | null;
  swellDir: string;
  windKn: number | null;
  windDir: string;
  windRelation: string;
  tideFt: number | null;
  tideState: string;
  words: Words;
};

export type HourPoint = { time: string; rating: number; band: Band; label: string; surfFt: FtRange | null; periodS: number | null };
export type DayOutlook = { weekday: string; day: string; rating: number; band: Band; label: string; surfFt: FtRange | null; confidence: string };
export type PeakWindow = { start: string; end: string; peak: string; peakRating: number | null };

export type Spot = {
  slug: string;
  name: string;
  area: string;
  notes: string;
  rating: number;
  band: Band;
  label: string;
  now: Conditions | null;
  window: PeakWindow | null;
  windowSoon: boolean;
  timelineLabel: string;
  timeline: HourPoint[];
  outlook: DayOutlook[];
  waterTempF: number | null;
  wetsuit: string;
  wetsuitHint: string;
  board: string;
  boardWhy: string;
  sunrise: string | null;
  sunset: string | null;
};

export type Headline = { kicker: string; title: string; sub: string; slug: string | null };

export type Latest = {
  generated: string;
  generatedLabel: string;
  headline: Headline | null;
  rows: BreakRow[];
  spots: Record<string, Spot>;
  sources: string[];
};

export class LatestError extends Error {}

// ------------------------------------------------------------------ tolerant readers

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
export const asObj = (v: unknown): Obj => (isObj(v) ? v : {});
export const asArr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const band = (v: unknown): Band => (v === 'green' || v === 'yellow' || v === 'orange' || v === 'red' ? v : 'red');

export const range = (v: unknown): FtRange | null =>
  Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number' ? [v[0], v[1]] : null;

function words(v: unknown): Words {
  const w = asObj(v);
  return { size: str(w.size), power: str(w.power), wind: str(w.wind), tide: str(w.tide) };
}

function conditions(v: unknown): Conditions | null {
  if (!isObj(v)) return null;
  return {
    swellFt: num(v.height_ft),
    surfFt: range(v.surf_ft),
    periodS: num(v.period_s),
    swellDir: str(v.swell_dir),
    windKn: num(v.wind_kn),
    windDir: str(v.wind_dir),
    windRelation: str(v.wind_relation),
    tideFt: num(v.tide_ft),
    tideState: str(v.tide_state),
    words: words(v.words),
  };
}

function windowOf(v: unknown): PeakWindow | null {
  if (!isObj(v) || typeof v.start !== 'string' || typeof v.end !== 'string') return null;
  return { start: v.start, end: v.end, peak: str(v.peak, v.start), peakRating: num(v.peak_rating) };
}

function breakRow(v: unknown): BreakRow | null {
  if (!isObj(v) || typeof v.slug !== 'string' || typeof v.name !== 'string') return null;
  return {
    slug: v.slug,
    name: v.name,
    area: str(v.area),
    rating: num(v.rating) ?? 0,
    band: band(v.band),
    label: str(v.label),
    size: str(v.size),
  };
}

function spot(v: unknown): Spot | null {
  if (!isObj(v) || typeof v.slug !== 'string' || typeof v.name !== 'string') return null;
  const water = asObj(v.water);
  const suit = asObj(water.suit);
  const board = asObj(v.board);
  const sun = asObj(v.sun);
  return {
    slug: v.slug,
    name: v.name,
    area: str(v.area),
    notes: str(v.notes),
    rating: num(v.rating) ?? 0,
    band: band(v.band),
    label: str(v.label),
    now: conditions(v.now),
    window: windowOf(v.window),
    windowSoon: v.window_soon === true,
    timelineLabel: str(v.timeline_label),
    timeline: asArr(v.timeline).flatMap((p) => {
      if (!isObj(p) || typeof p.time !== 'string') return [];
      return [{ time: p.time, rating: num(p.rating) ?? 0, band: band(p.band), label: str(p.label), surfFt: range(p.surf_ft), periodS: num(p.period_s) }];
    }),
    outlook: asArr(v.outlook).flatMap((o) => {
      if (!isObj(o)) return [];
      return [{ weekday: str(o.weekday), day: str(o.day), rating: num(o.rating) ?? 0, band: band(o.band), label: str(o.label), surfFt: range(o.surf_range_ft), confidence: str(o.confidence) }];
    }),
    waterTempF: num(water.temp_f),
    wetsuit: str(suit.label),
    wetsuitHint: str(suit.hint),
    board: str(board.label),
    boardWhy: str(board.why),
    sunrise: typeof sun.sunrise === 'string' ? sun.sunrise : null,
    sunset: typeof sun.sunset === 'string' ? sun.sunset : null,
  };
}

/** Turn the published file into what the screens use. Throws LatestError only when there is nothing to show at all. */
export function parseLatest(raw: unknown): Latest {
  if (!isObj(raw)) throw new LatestError('The surf data was not in the expected format.');
  const found = asArr(raw.breaks).map(breakRow).filter((r): r is BreakRow => r !== null);
  if (found.length === 0) throw new LatestError('The surf data had no breaks in it.');

  // The file ranks breaks best first. Follow that order, then add anything it left out, best rating first.
  const bySlug = new Map(found.map((r) => [r.slug, r]));
  const ranked: BreakRow[] = [];
  for (const slug of asArr(raw.ranking)) {
    const r = typeof slug === 'string' ? bySlug.get(slug) : undefined;
    if (r) {
      ranked.push(r);
      bySlug.delete(r.slug);
    }
  }
  const rest = [...bySlug.values()].sort((a, b) => b.rating - a.rating);

  const spots: Record<string, Spot> = {};
  for (const s of asArr(raw.spots).map(spot)) if (s) spots[s.slug] = s;

  const h = asObj(raw.headline);
  const sources = Object.values(asObj(raw.sources)).filter((s): s is string => typeof s === 'string');

  return {
    generated: str(raw.generated),
    generatedLabel: str(raw.generated_label),
    headline: typeof h.title === 'string' ? { kicker: str(h.kicker), title: h.title, sub: str(h.sub), slug: typeof h.slug === 'string' ? h.slug : null } : null,
    rows: [...ranked, ...rest],
    spots,
    sources,
  };
}

// ------------------------------------------------------------------ formatting

export const bandIcon = (b: Band): string => ({ green: '✓', yellow: '!', orange: '▼', red: '✕' })[b];

/** "2–3 ft", "2 ft" or "–" when there is no estimate. */
export function formatSurf(r: FtRange | null): string {
  if (!r) return '–';
  return r[0] === r[1] ? `${r[0]} ft` : `${r[0]}–${r[1]} ft`;
}

/** The clock time written in an ISO string, as written: the data is in Pacific time and so is every surf break in it,
 *  whatever time zone the phone is in. "2026-12-15T06:00:00-08:00" -> "6:00 AM". */
export function pacificTime(iso: string): string {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Minutes since the data was built, or null if its time can't be read. Fractions of a second are dropped first,
 *  because the file writes six digits and not every JavaScript engine reads that. */
export function ageMinutes(generated: string, now: Date): number | null {
  const t = Date.parse(generated.replace(/\.\d+/, ''));
  return Number.isFinite(t) ? Math.max(0, Math.round((now.getTime() - t) / 60000)) : null;
}

export function ageLabel(minutes: number | null): string {
  if (minutes === null) return '';
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const h = Math.round(minutes / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** The site rebuilds hourly from 4 AM to 7 PM Pacific, so a night's gap is normal. Half a day or more is not. */
export const isOld = (minutes: number | null): boolean => minutes !== null && minutes >= 12 * 60;

// ------------------------------------------------------------------ network

/** Download the published file as JSON, without interpreting it. `fetchFn` is passed in so tests don't touch the network. */
export async function fetchLatestRaw(fetchFn: typeof fetch, url: string = LATEST_URL, timeoutMs = 15000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    if (!res.ok) throw new LatestError(`The surf data service answered ${res.status}.`);
    return await res.json();
  } catch (e) {
    if (e instanceof LatestError) throw e;
    if (e instanceof Error && e.name === 'AbortError') throw new LatestError('The surf data took too long to load.');
    throw new LatestError("Couldn't reach the surf data. Check your connection.");
  } finally {
    clearTimeout(timer);
  }
}

/** Download and parse the published file. */
export async function fetchLatest(fetchFn: typeof fetch, url: string = LATEST_URL, timeoutMs = 15000): Promise<Latest> {
  return parseLatest(await fetchLatestRaw(fetchFn, url, timeoutMs));
}
