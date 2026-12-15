// Run with: npm test   (plain Node, no extra packages)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  LatestError,
  ageLabel,
  ageMinutes,
  bandIcon,
  fetchLatest,
  formatSurf,
  isOld,
  pacificTime,
  parseLatest,
} from './latest.ts';

const sample = JSON.parse(readFileSync(new URL('./fixtures/latest.sample.json', import.meta.url), 'utf8'));

test('the real sample parses: 28 rows, detail for the 3 breaks it carries', () => {
  const latest = parseLatest(sample);
  assert.equal(latest.rows.length, 28);
  assert.deepEqual(Object.keys(latest.spots).sort(), ['coronado', 'swamis', 'tourmaline']);
  assert.ok(latest.generatedLabel.length > 0);
  assert.equal(latest.sources.length, 3);
  assert.ok(latest.headline && latest.headline.title.length > 0);
});

test('rows follow the ranking in the file, best first', () => {
  const latest = parseLatest(sample);
  assert.deepEqual(latest.rows.slice(0, 5).map((r) => r.slug), sample.ranking.slice(0, 5));
});

test('a break the ranking leaves out is still listed, after the ranked ones', () => {
  const raw = { ...sample, ranking: sample.ranking.slice(2) };
  const latest = parseLatest(raw);
  assert.equal(latest.rows.length, 28);
  assert.deepEqual(latest.rows.slice(0, 3).map((r) => r.slug), sample.ranking.slice(2, 5));
  const left = new Set(sample.ranking.slice(0, 2));
  assert.ok(latest.rows.slice(-2).every((r) => left.has(r.slug)));
});

test('a break with detail carries its conditions, hours and week', () => {
  const s = parseLatest(sample).spots.swamis;
  assert.ok(s.now);
  assert.equal(typeof s.now.swellFt, 'number');
  assert.ok(Array.isArray(s.now.surfFt) && s.now.surfFt.length === 2);
  assert.ok(s.timeline.length > 0 && s.outlook.length > 0);
  assert.ok(s.notes.length > 0);
});

test('a surf window in the data is read as start, end and peak', () => {
  const raw = { breaks: [{ slug: 'a', name: 'A' }], spots: [{ slug: 'a', name: 'A', window: { start: '2026-12-18T06:00:00-08:00', end: '2026-12-18T09:00:00-08:00', peak: '2026-12-18T08:00:00-08:00', peak_rating: 8.8 } }] };
  const w = parseLatest(raw).spots.a.window;
  assert.deepEqual(w, { start: '2026-12-18T06:00:00-08:00', end: '2026-12-18T09:00:00-08:00', peak: '2026-12-18T08:00:00-08:00', peakRating: 8.8 });
});

test('missing and odd fields are tolerated, never thrown on', () => {
  const raw = {
    breaks: [{ slug: 'a', name: 'A', rating: 'high', band: 'purple' }, { slug: 5 }, null, 'x'],
    spots: [{ slug: 'a', name: 'A', now: 7, timeline: [null, { time: 3 }, { time: '2026-12-15T06:00:00-08:00' }], outlook: 'none', water: 4 }],
  };
  const latest = parseLatest(raw);
  assert.equal(latest.rows.length, 1);
  assert.equal(latest.rows[0].rating, 0);
  assert.equal(latest.rows[0].band, 'red');
  const s = latest.spots.a;
  assert.equal(s.now, null);
  assert.equal(s.timeline.length, 1);
  assert.deepEqual(s.outlook, []);
  assert.equal(s.waterTempF, null);
  assert.equal(latest.headline, null);
});

test('nothing to show at all is an error with a plain message', () => {
  for (const bad of [null, 'text', 4, [], {}, { breaks: [] }, { breaks: [{ slug: 1 }] }]) {
    assert.throws(() => parseLatest(bad), LatestError);
  }
});

test('surf ranges read the way the site writes them', () => {
  assert.equal(formatSurf([2, 3]), '2–3 ft');
  assert.equal(formatSurf([4, 4]), '4 ft');
  assert.equal(formatSurf(null), '–');
});

test('clock times are read from the text, in Pacific, whatever the phone thinks', () => {
  assert.equal(pacificTime('2026-12-15T06:00:00-08:00'), '6:00 AM');
  assert.equal(pacificTime('2026-12-15T12:30:00-08:00'), '12:30 PM');
  assert.equal(pacificTime('2026-12-15T00:05:00-08:00'), '12:05 AM');
  assert.equal(pacificTime('2026-12-15T16:43:00-08:00'), '4:43 PM');
  assert.equal(pacificTime('not a time'), '');
});

test('age is worked out even when the file writes six digits of seconds', () => {
  const built = '2026-12-14T18:01:05.743061-08:00';
  const now = new Date('2026-12-15T04:01:05-08:00');
  assert.equal(ageMinutes(built, now), 600);
  assert.equal(ageMinutes('garbage', now), null);
  assert.equal(ageMinutes(built, new Date('2026-12-14T17:00:00-08:00')), 0);
});

test('age wording and when data counts as old', () => {
  assert.equal(ageLabel(0), 'just now');
  assert.equal(ageLabel(35), '35 min ago');
  assert.equal(ageLabel(180), '3 h ago');
  assert.equal(ageLabel(3 * 24 * 60), '3 days ago');
  assert.equal(ageLabel(null), '');
  assert.equal(isOld(10 * 60), false);
  assert.equal(isOld(12 * 60), true);
  assert.equal(isOld(null), false);
});

test('every band has an icon, so colour is never the only signal', () => {
  assert.deepEqual(['green', 'yellow', 'orange', 'red'].map((b) => bandIcon(b as never)), ['✓', '!', '▼', '✕']);
});

test('fetchLatest returns parsed data on success', async () => {
  const fake = (async () => ({ ok: true, status: 200, json: async () => sample })) as unknown as typeof fetch;
  const latest = await fetchLatest(fake);
  assert.equal(latest.rows.length, 28);
});

test('fetchLatest turns every failure into a plain message', async () => {
  const notOk = (async () => ({ ok: false, status: 503, json: async () => ({}) })) as unknown as typeof fetch;
  await assert.rejects(fetchLatest(notOk), /answered 503/);

  const offline = (async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
  await assert.rejects(fetchLatest(offline), /Couldn't reach the surf data/);

  const hangs = ((_u: unknown, init?: RequestInit) =>
    new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as unknown as typeof fetch;
  await assert.rejects(fetchLatest(hangs, undefined, 20), /took too long/);

  const garbage = (async () => ({ ok: true, status: 200, json: async () => ({ nope: 1 }) })) as unknown as typeof fetch;
  await assert.rejects(fetchLatest(garbage), /no breaks/);
});
