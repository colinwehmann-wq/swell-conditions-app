// Run with: npm test   (plain Node, no extra packages)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ProfileError,
  ProfileNotFound,
  PROFILE_API,
  compassName,
  describeBusy,
  describeDays,
  describeQuiet,
  fetchProfile,
  hourLabel,
  parseProfile,
  parseProfileLink,
  prefLines,
  resumeAlerts,
  snoozeLabel,
} from './profile.ts';

const ID = 'AbCdEfGhIjKlMnOpQrStUv'; // 22 characters, like a real one

// The shape the profile service answers with (worker/src/index.js `view`), with a topic that must never reach the screen.
const response = {
  id: 'someone-elses-id-the-response-must-not-be-trusted-for',
  topic: 'fake-test-channel-name',
  created: '2026-12-01T10:00:00.000Z',
  updated: '2026-12-10T10:00:00.000Z',
  snoozed_until: null,
  snooze: 'token',
  profile: {
    v: 1,
    name: 'Colin',
    breaks: ['swamis', 'windansea', 'tourmaline'],
    prefs: { height_ft: [3, 6], period_min_s: 10, wind: 'offshore', wind_max_kn: 12, swell_dir_deg: [200, 300], tide_ft: [1, 4] },
    overrides: { windansea: { height_ft: [4, 8] } },
    alerts: { lead_min: 60, min_hours: 1, quiet_from: 22, quiet_to: 4, busy: [{ days: [0, 1, 2, 3, 4], from: 8, to: 17 }] },
  },
};

// ---------------------------------------------------------------- the link

test('a bare id, with or without stray whitespace, is accepted', () => {
  assert.equal(parseProfileLink(ID), ID);
  assert.equal(parseProfileLink(`  ${ID}\n`), ID);
});

test('the whole private link is accepted, on the new address and the old one', () => {
  assert.equal(parseProfileLink(`https://swellpeak.app/profile/#${ID}`), ID);
  assert.equal(parseProfileLink(`https://colinwehmann-wq.github.io/swell-conditions-app/profile/#${ID}`), ID);
  assert.equal(parseProfileLink(`swellpeak.app/profile#${ID}`), ID);
});

test('a link inside a sentence, with punctuation or invisible characters, still works', () => {
  assert.equal(parseProfileLink(`my link is https://swellpeak.app/profile/#${ID}. Thanks!`), ID);
  assert.equal(parseProfileLink(`https://swellpeak.app/profile/#${ID}\u200b`), ID);
  assert.equal(parseProfileLink(`\ufeffhttps://swellpeak.app/profile/#${ID}`), ID);
});

test('anything that is not a valid id is refused', () => {
  const bad: unknown[] = [
    '',
    '   ',
    ID.slice(0, 21),
    ID + 'x',
    `https://swellpeak.app/profile/#${ID}x`,
    `https://swellpeak.app/profile/#${ID.slice(0, 21)}`,
    'AbCdEfGhIjKlMnOpQrSt!!',
    'https://swellpeak.app/profile/',
    `https://swellpeak.app/profile/${ID}`, // in the path, not after the #
    '../../etc/passwd',
    undefined,
    null,
    42,
    {},
  ];
  for (const input of bad) assert.equal(parseProfileLink(input), null, String(input));
});

// ---------------------------------------------------------------- reading the profile

test('a real-shaped answer is read in full, and the private channel name is not kept', () => {
  const p = parseProfile(response, ID);
  assert.equal(p.id, ID, 'the id is the one we asked for, not the one in the response');
  assert.equal(p.name, 'Colin');
  assert.deepEqual(p.breaks, ['swamis', 'windansea', 'tourmaline']);
  assert.deepEqual(p.prefs, { heightFt: [3, 6], periodMinS: 10, wind: 'offshore', windMaxKn: 12, swellDirDeg: [200, 300], tideFt: [1, 4] });
  assert.equal(p.overrideCount, 1);
  assert.deepEqual(p.alerts, { leadMin: 60, minHours: 1, quiet: [22, 4], busy: [{ days: [0, 1, 2, 3, 4], from: 8, to: 17 }] });
  assert.equal(p.snoozedUntil, null);
  assert.ok(!JSON.stringify(p).includes('fake-test-channel-name'), 'the topic must not be kept');
  assert.ok(!JSON.stringify(p).includes('token'), 'nor the snooze token');
});

test('a snooze is carried through as the service wrote it', () => {
  const p = parseProfile({ ...response, snoozed_until: '2026-12-20T04:00:00.000Z' }, ID);
  assert.equal(p.snoozedUntil, '2026-12-20T04:00:00.000Z');
});

test('a bare profile with nothing set reads as "not set", not as a crash', () => {
  const p = parseProfile({ profile: {} }, ID);
  assert.equal(p.name, '');
  assert.deepEqual(p.breaks, []);
  assert.deepEqual(p.prefs, { heightFt: null, periodMinS: null, wind: 'light', windMaxKn: null, swellDirDeg: null, tideFt: null });
  assert.equal(p.overrideCount, 0);
  assert.deepEqual(p.alerts, { leadMin: null, minHours: null, quiet: null, busy: [] });
  assert.equal(p.snoozedUntil, null);
});

test('wrong types are ignored field by field', () => {
  const p = parseProfile(
    {
      snoozed_until: 12345,
      profile: {
        name: 7,
        breaks: ['swamis', 3, null, 'blacks'],
        prefs: { height_ft: 'big', period_min_s: '10', wind: 'sideways', swell_dir_deg: [1], tide_ft: [1, 'x'] },
        overrides: 'no',
        alerts: { lead_min: 'soon', quiet_from: 22, quiet_to: 99, busy: 'always' },
      },
    },
    ID,
  );
  assert.equal(p.name, '');
  assert.deepEqual(p.breaks, ['swamis', 'blacks']);
  assert.deepEqual(p.prefs, { heightFt: null, periodMinS: null, wind: 'light', windMaxKn: null, swellDirDeg: null, tideFt: null });
  assert.equal(p.overrideCount, 0);
  assert.deepEqual(p.alerts, { leadMin: null, minHours: null, quiet: null, busy: [] });
  assert.equal(p.snoozedUntil, null);
});

test('busy times that make no sense are dropped, good ones kept, days tidied', () => {
  const busy = [
    { days: [4, 0, 0, 2], from: 9, to: 17 }, // kept, sorted and de-duplicated
    { days: [], from: 9, to: 17 }, // no days
    { days: [7], from: 9, to: 17 }, // not a weekday
    { days: [0], from: 17, to: 9 }, // ends before it starts
    { days: [0], from: 9, to: 9 }, // empty
    { days: [0], from: 9.5, to: 17 }, // not a whole hour
    { days: [5, 6], from: 0, to: 24 }, // kept: all day
    'nope',
  ];
  assert.deepEqual(parseProfile({ profile: { alerts: { busy } } }, ID).alerts.busy, [
    { days: [0, 2, 4], from: 9, to: 17 },
    { days: [5, 6], from: 0, to: 24 },
  ]);
});

test('lists are capped, so a huge answer cannot swamp the screen', () => {
  const many = Array.from({ length: 100 }, (_, i) => `break-${i}`);
  const blocks = Array.from({ length: 100 }, () => ({ days: [0], from: 9, to: 10 }));
  const p = parseProfile({ profile: { breaks: many, alerts: { busy: blocks }, name: 'x'.repeat(500) } }, ID);
  assert.equal(p.breaks.length, 40);
  assert.equal(p.alerts.busy.length, 14);
  assert.equal(p.name.length, 40);
});

test('an answer with no profile in it is an error, not an empty profile', () => {
  for (const raw of [null, 'text', 5, [], {}, { profile: 'x' }, { profile: [] }]) {
    assert.throws(() => parseProfile(raw, ID), ProfileError);
  }
});

// ---------------------------------------------------------------- plain words

test('hours read the way the website writes them', () => {
  assert.deepEqual([0, 1, 8, 12, 13, 17, 23, 24].map(hourLabel), ['12 AM', '1 AM', '8 AM', '12 PM', '1 PM', '5 PM', '11 PM', '12 AM']);
});

test('weekdays are grouped into runs', () => {
  assert.equal(describeDays([0, 1, 2, 3, 4]), 'Mon–Fri');
  assert.equal(describeDays([5, 6]), 'Sat, Sun');
  assert.equal(describeDays([0, 2, 4]), 'Mon, Wed, Fri');
  assert.equal(describeDays([0, 1]), 'Mon, Tue');
  assert.equal(describeDays([0, 1, 2, 4, 5, 6]), 'Mon–Wed, Fri–Sun');
  assert.equal(describeDays([0, 1, 2, 3, 4, 5, 6]), 'Every day');
  assert.equal(describeDays([4, 0, 2, 1, 3]), 'Mon–Fri');
});

test('a busy time and quiet hours are written out', () => {
  assert.equal(describeBusy({ days: [0, 1, 2, 3, 4], from: 9, to: 17 }), 'Mon–Fri, 9 AM–5 PM');
  assert.equal(describeBusy({ days: [5, 6], from: 0, to: 24 }), 'Sat, Sun, 12 AM–12 AM');
  assert.equal(describeQuiet([22, 4]), '10 PM–4 AM');
  assert.equal(describeQuiet(null), '');
});

test('compass names for the directions in a profile', () => {
  assert.deepEqual([0, 90, 180, 200, 270, 300, 359, 360, -10].map(compassName), ['N', 'E', 'S', 'SSW', 'W', 'WNW', 'N', 'N', 'N']);
});

test('the ideal conditions read as label and value, with "Any" for anything not set', () => {
  assert.deepEqual(prefLines(parseProfile(response, ID).prefs), [
    { label: 'Swell height', value: '3–6 ft' },
    { label: 'Swell period', value: '10 s or longer' },
    { label: 'Wind', value: 'Offshore or calm' },
    { label: 'Swell direction', value: 'SSW to WNW' },
    { label: 'Tide', value: '1–4 ft' },
  ]);
  assert.deepEqual(prefLines(parseProfile({ profile: {} }, ID).prefs), [
    { label: 'Swell height', value: 'Any' },
    { label: 'Swell period', value: 'Any' },
    { label: 'Wind', value: 'Up to 12 kn, any direction' },
    { label: 'Swell direction', value: 'Any' },
    { label: 'Tide', value: 'Any' },
  ]);
});

test('a snooze that is still running is shown in Pacific time; one that has ended is not', () => {
  const now = Date.parse('2026-12-19T20:00:00-08:00'); // Saturday evening
  assert.equal(snoozeLabel('2026-12-20T04:00:00-08:00', now), 'Sun 4:00 AM');
  assert.equal(snoozeLabel('2026-12-20T12:00:00+00:00', now), 'Sun 4:00 AM', 'the same moment written in UTC');
  assert.equal(snoozeLabel('2026-12-20T12:00:00.123456+00:00', now), 'Sun 4:00 AM', 'with the six-digit fraction the files use');
  assert.equal(snoozeLabel('2026-12-19T04:00:00-08:00', now), '');
  assert.equal(snoozeLabel(null, now), '');
  assert.equal(snoozeLabel('not a time', now), '');
});

// ---------------------------------------------------------------- talking to the service

type Call = { url: string; init: RequestInit };
function fakeFetch(status: number, body?: unknown) {
  const calls: Call[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(body === undefined || status === 204 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { f, calls };
}
const throwingFetch = (() => Promise.reject(new TypeError('Network request failed'))) as typeof fetch;
const hangingFetch = ((_url: unknown, init?: RequestInit) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  })) as typeof fetch;

test('reading a profile asks for exactly that profile, and reads the answer', async () => {
  const { f, calls } = fakeFetch(200, response);
  const p = await fetchProfile(f, ID);
  assert.equal(p.name, 'Colin');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${PROFILE_API}/api/profile/${ID}`);
  assert.equal(calls[0].init.method, 'GET');
});

test('a profile that does not exist is told apart from a service that is down', async () => {
  await assert.rejects(fetchProfile(fakeFetch(404, { error: 'No such profile.' }).f, ID), ProfileNotFound);
  await assert.rejects(fetchProfile(fakeFetch(500, 'oops').f, ID), (e: unknown) => e instanceof ProfileError && !(e instanceof ProfileNotFound));
  await assert.rejects(fetchProfile(fakeFetch(429, { error: 'slow down' }).f, ID), /Too many tries/);
  await assert.rejects(fetchProfile(fakeFetch(200, 'this is not json').f, ID), /could not read/);
  await assert.rejects(fetchProfile(throwingFetch, ID), /Check your connection/);
  await assert.rejects(fetchProfile(hangingFetch, ID, PROFILE_API, 20), /too long/);
});

test('an id that is not valid never reaches the network', async () => {
  for (const bad of ['', '../admin/profiles', `${ID}/snooze`, ID.slice(1), 'x'.repeat(40)]) {
    const { f, calls } = fakeFetch(200, response);
    await assert.rejects(fetchProfile(f, bad), ProfileNotFound);
    await assert.rejects(resumeAlerts(f, bad), ProfileNotFound);
    assert.equal(calls.length, 0, bad);
  }
});

test('ending a snooze sends the same request as the website, and 204 means done', async () => {
  const { f, calls } = fakeFetch(204);
  await resumeAlerts(f, ID);
  assert.equal(calls[0].url, `${PROFILE_API}/api/profile/${ID}/snooze`);
  assert.equal(calls[0].init.method, 'DELETE');
});

test('ending a snooze reports a missing profile, a busy service and a bad connection', async () => {
  await assert.rejects(resumeAlerts(fakeFetch(404, { error: 'No such profile.' }).f, ID), ProfileNotFound);
  await assert.rejects(resumeAlerts(fakeFetch(429, {}).f, ID), /Too many tries/);
  await assert.rejects(resumeAlerts(fakeFetch(503, {}).f, ID), ProfileError);
  await assert.rejects(resumeAlerts(throwingFetch, ID), /Check your connection/);
});

test('no error message ever contains the id, which is the profile\'s only protection', async () => {
  // Each attempt is a function, so they run one at a time and none rejects before it is being watched.
  const attempts: (() => Promise<unknown>)[] = [
    () => fetchProfile(fakeFetch(404, {}).f, ID),
    () => fetchProfile(fakeFetch(500, {}).f, ID),
    () => fetchProfile(fakeFetch(429, {}).f, ID),
    () => fetchProfile(fakeFetch(200, 'junk').f, ID),
    () => fetchProfile(throwingFetch, ID),
    () => fetchProfile(hangingFetch, ID, PROFILE_API, 10),
    () => resumeAlerts(fakeFetch(404, {}).f, ID),
    () => resumeAlerts(fakeFetch(500, {}).f, ID),
    () => resumeAlerts(throwingFetch, ID),
  ];
  for (const attempt of attempts) {
    let caught: unknown = null;
    try {
      await attempt();
    } catch (e) {
      caught = e;
    }
    assert.ok(caught instanceof ProfileError, 'expected an error');
    assert.ok(!caught.message.includes(ID), caught.message);
  }
});
