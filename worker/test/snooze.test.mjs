import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../src/index.js";
import { snoozeLabel, snoozeToken, snoozeUntil, snoozedUntil, TOPIC_RE } from "../src/snooze.js";
import { pacificHour } from "../src/dispatch.js";

const SITE = "https://colinwehmann-wq.github.io";
const ADMIN = "k".repeat(40);

class FakeKV {
  constructor() { this.data = new Map(); this.expiry = new Map(); }
  async get(key, type) { const v = this.data.get(key); if (v === undefined) return null; return type === "json" ? JSON.parse(v) : v; }
  async put(key, value, opts = {}) { this.data.set(key, value); if (opts.expiration) this.expiry.set(key, opts.expiration); }
  async delete(key) { this.data.delete(key); this.expiry.delete(key); }
  async list({ prefix = "", limit = 1000, cursor } = {}) {
    const names = [...this.data.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? Number(cursor) : 0;
    const slice = names.slice(start, start + limit);
    return { keys: slice.map((name) => ({ name })), list_complete: start + slice.length >= names.length, cursor: String(start + slice.length) };
  }
}
const makeEnv = () => ({ PROFILES: new FakeKV(), ADMIN_KEY: ADMIN, ALLOWED_ORIGINS: SITE });
// Outgoing requests (the ntfy confirmation) are caught in env.sent and never leave the test; waitUntil work is finished before
// the call returns, as Cloudflare does after replying.
// `refuse` is a list of HTTP statuses ntfy answers with, one per attempt, before it starts taking messages; sleeps are not waited
// for but are recorded in env.slept.
const call = async (env, method, path, { body, headers = {}, now, ip = "203.0.113.9", failNtfy = false, refuse = [] } = {}) => {
  const pending = [];
  const res = await handle(new Request("https://api.example.test" + path, {
    method, headers: { "CF-Connecting-IP": ip, ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, now, {
    fetch: async (url, init) => {
      if (failNtfy) throw new Error("ntfy is down");
      (env.attempts ||= []).push(url);
      if (refuse.length) {
        const status = refuse.shift();
        return { ok: false, status, json: async () => ({ code: status * 100 + 8, http: status, error: "limit reached" }) };
      }
      (env.sent ||= []).push({ url, init });
      return { ok: true, status: 200 };
    },
    sleep: async (ms) => { (env.slept ||= []).push(ms); },
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  return res;
};
const json = async (res) => JSON.parse(await res.text());
const PROFILE = { name: "Test", breaks: ["swamis"], prefs: { height_ft: [3, 6], wind: "offshore" } };

// 2026-12-12 18:00 UTC = 10 AM Pacific (a Saturday).
const TEN_AM = Date.UTC(2026, 11, 12, 18, 0, 0);

async function makeProfile(env, now = TEN_AM) {
  const res = await call(env, "POST", "/api/profile", { body: PROFILE, now });
  assert.equal(res.status, 201);
  return json(res);
}
async function adminRow(env, topic, now = TEN_AM) {
  const res = await call(env, "GET", "/api/admin/profiles", { headers: { Authorization: "Bearer " + ADMIN }, now });
  return (await json(res)).profiles.find((p) => p.topic === topic);
}

test("the snooze ends at the first 4 AM Pacific at least five hours away", () => {
  const cases = [
    ["10 AM", Date.UTC(2026, 11, 12, 18, 0), Date.UTC(2026, 11, 13, 12, 0)],     // tomorrow 4 AM PST = 12:00 UTC
    ["6 PM", Date.UTC(2026, 11, 13, 2, 0), Date.UTC(2026, 11, 13, 12, 0)],
    ["11 PM", Date.UTC(2026, 11, 13, 7, 0), Date.UTC(2026, 11, 13, 12, 0)],      // exactly five hours: 4 AM counts
    ["11:30 PM", Date.UTC(2026, 11, 13, 7, 30), Date.UTC(2026, 11, 14, 12, 0)],  // under five hours: the one after
    ["2 AM", Date.UTC(2026, 11, 12, 10, 0), Date.UTC(2026, 11, 13, 12, 0)],
  ];
  for (const [label, now, want] of cases) {
    const got = snoozeUntil(now);
    assert.equal(pacificHour(got.getTime()), 4, label);
    assert.equal(got.getTime(), want, label);
  }
});

test("the snooze ends at 4 AM across the daylight-saving change too", () => {
  const summer = snoozeUntil(Date.UTC(2026, 6, 15, 17, 0));       // 10 AM PDT
  assert.equal(pacificHour(summer.getTime()), 4);
  assert.equal(summer.getTime(), Date.UTC(2026, 6, 16, 11, 0));  // 4 AM PDT = 11:00 UTC
});

test("the token is stable, 22 characters, and different for another topic or another key", async () => {
  const a = await snoozeToken(ADMIN, "swell-" + "a".repeat(24));
  assert.equal(a, await snoozeToken(ADMIN, "swell-" + "a".repeat(24)));
  assert.match(a, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(a, await snoozeToken(ADMIN, "swell-" + "b".repeat(24)));
  assert.notEqual(a, await snoozeToken("x".repeat(40), "swell-" + "a".repeat(24)));
});

test("the admin listing hands the job each person's snooze token, and no snooze at first", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  assert.match(made.topic, TOPIC_RE);
  const row = await adminRow(env, made.topic);
  assert.equal(row.snooze, await snoozeToken(ADMIN, made.topic));
  assert.equal(row.snoozed_until, null);
  assert.equal(made.snoozed_until, null);
});

test("the owner's own view includes the token, so the page's test alert can carry the button", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  assert.equal(made.snooze, token);
  const got = await json(await call(env, "GET", `/api/profile/${made.id}`, { now: TEN_AM }));
  assert.equal(got.snooze, token);
  const put = await json(await call(env, "PUT", `/api/profile/${made.id}`, { body: PROFILE, now: TEN_AM }));
  assert.equal(put.snooze, token);
});

test("tapping the button snoozes that profile until tomorrow 4 AM and the listing says so", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const res = await call(env, "POST", `/api/snooze/${made.topic}/${token}`, { now: TEN_AM });
  assert.equal(res.status, 200);
  const body = await json(res);
  assert.equal(body.ok, true);
  assert.equal(body.until, "2026-12-13T12:00:00.000Z");
  assert.equal((await adminRow(env, made.topic)).snoozed_until, body.until);
  // KV is told when to forget it.
  assert.equal(env.PROFILES.expiry.get("z:" + made.topic), Date.parse(body.until) / 1000);
});

test("a snooze ends by itself", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  await call(env, "POST", `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`, { now: TEN_AM });
  assert.equal(await snoozedUntil(env, made.topic, Date.UTC(2026, 11, 13, 11, 59)), "2026-12-13T12:00:00.000Z");
  assert.equal(await snoozedUntil(env, made.topic, Date.UTC(2026, 11, 13, 12, 0, 1)), null);
});

test("a wrong token, a bad topic or no admin key is refused and changes nothing", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const good = await snoozeToken(ADMIN, made.topic);
  for (const path of [
    `/api/snooze/${made.topic}/${"A".repeat(22)}`,
    `/api/snooze/${made.topic}/${good.slice(0, 21)}`,
    `/api/snooze/swell-${"c".repeat(24)}/${good}`,
    `/api/snooze/not-a-topic/${good}`,
  ]) {
    assert.equal((await call(env, "POST", path, { now: TEN_AM })).status, 404, path);
  }
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
  const bare = { PROFILES: new FakeKV(), ALLOWED_ORIGINS: SITE };
  assert.equal((await call(bare, "POST", `/api/snooze/${made.topic}/${good}`, { now: TEN_AM })).status, 503);
});

test("only POST snoozes, and a browser from another site cannot", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const path = `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`;
  assert.equal((await call(env, "GET", path, { now: TEN_AM })).status, 404);
  assert.equal((await call(env, "POST", path, { now: TEN_AM, headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
});

test("snoozing is rate limited per address", async () => {
  const env = makeEnv();
  env.SNOOZE_LIMIT_PER_HOUR = "2";
  const made = await makeProfile(env);
  const path = `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`;
  assert.equal((await call(env, "POST", path, { now: TEN_AM })).status, 200);
  assert.equal((await call(env, "POST", path, { now: TEN_AM })).status, 200);
  assert.equal((await call(env, "POST", path, { now: TEN_AM })).status, 429);
});

test("editing the profile keeps the snooze, and the profile page can read it", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  await call(env, "POST", `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`, { now: TEN_AM });
  const put = await call(env, "PUT", `/api/profile/${made.id}`, { body: { ...PROFILE, name: "Renamed" }, now: TEN_AM });
  assert.equal(put.status, 200);
  assert.equal((await json(put)).snoozed_until, "2026-12-13T12:00:00.000Z");
  const get = await call(env, "GET", `/api/profile/${made.id}`, { now: TEN_AM });
  assert.equal((await json(get)).snoozed_until, "2026-12-13T12:00:00.000Z");
});

test("the owner can resume early, and a token cannot resume", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  await call(env, "POST", `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`, { now: TEN_AM });
  assert.equal((await call(env, "DELETE", `/api/profile/${"x".repeat(22)}/snooze`, { now: TEN_AM })).status, 404);
  assert.notEqual(await env.PROFILES.get("z:" + made.topic), null);
  assert.equal((await call(env, "DELETE", `/api/profile/${made.id}/snooze`, { now: TEN_AM })).status, 204);
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
  assert.equal((await adminRow(env, made.topic)).snoozed_until, null);
});

test("deleting a profile clears its snooze", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  await call(env, "POST", `/api/snooze/${made.topic}/${await snoozeToken(ADMIN, made.topic)}`, { now: TEN_AM });
  assert.equal((await call(env, "DELETE", `/api/profile/${made.id}`, { now: TEN_AM })).status, 204);
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
});

const tap = (env, made, opts = {}) => call(env, "POST", `/api/snooze/${made.topic}/${opts.token}`, { now: TEN_AM, ...opts });

test("the label says the day and time in Pacific, without a comma", () => {
  assert.equal(snoozeLabel(new Date(Date.UTC(2026, 11, 13, 12, 0))), "Sun 4:00 AM");
  assert.equal(snoozeLabel(new Date(Date.UTC(2026, 6, 16, 11, 0))), "Thu 4:00 AM");
});

test("tapping snooze sends one confirmation to that person's own channel and nowhere else", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  assert.equal((await tap(env, made, { token })).status, 200);
  assert.equal(env.sent.length, 1);
  const { url, init } = env.sent[0];
  assert.equal(url, `https://ntfy.sh/${made.topic}`);
  assert.equal(init.method, "POST");
  assert.equal(init.headers.Title, "Swell Check alerts snoozed");
  assert.equal(init.headers.Click, `${SITE}/swell-conditions-app/profile/`);
  assert.match(init.body, /paused until Sun 4:00 AM \(Pacific\)/);
  assert.match(init.body, /Tap Undo if that was a mistake/);
  assert.equal(init.headers.Actions, `http, Undo, https://api.example.test/api/unsnooze/${made.topic}/${token}, method=POST, clear=true`);
});

test("the token rides only in the Undo button, never in the text, and the profile id is never sent", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  const { init } = env.sent[0];
  assert.ok(!init.body.includes(token));
  assert.ok(!init.headers.Title.includes(token) && !init.headers.Click.includes(token));
  assert.ok(init.headers.Actions.includes(token));
  assert.ok(!JSON.stringify(env.sent[0]).includes(made.id));
});

test("a second tap while snoozed changes nothing and sends nothing more", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const first = await json(await tap(env, made, { token }));
  const writes = env.PROFILES.expiry.size;
  const second = await json(await tap(env, made, { token }));
  assert.equal(second.until, first.until);
  assert.equal(second.already, true);
  assert.equal(env.sent.length, 1);
  assert.equal(env.PROFILES.expiry.size, writes);
});

test("a snooze that has ended can be started again, and says so again", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  const nextDay = Date.UTC(2026, 11, 13, 20, 0);          // after the first snooze ended
  const again = await json(await call(env, "POST", `/api/snooze/${made.topic}/${token}`, { now: nextDay }));
  assert.equal(again.already, undefined);
  assert.equal(env.sent.length, 2);
});

test("if ntfy is down the snooze still works", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const res = await tap(env, made, { token, failNtfy: true });
  assert.equal(res.status, 200);
  assert.equal((await json(res)).ok, true);
  assert.equal((await adminRow(env, made.topic)).snoozed_until, "2026-12-13T12:00:00.000Z");
});

test("a refused or wrong-token tap sends no confirmation", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  assert.equal((await tap(env, made, { token: "A".repeat(22) })).status, 404);
  assert.equal((env.sent || []).length, 0);
});

test("the confirmation goes to the configured ntfy server and site", async () => {
  const env = makeEnv();
  env.NTFY_SERVER = "https://ntfy.example.test/";
  env.SITE_URL = "https://site.example.test/app/";
  const made = await makeProfile(env);
  await tap(env, made, { token: await snoozeToken(ADMIN, made.topic) });
  assert.equal(env.sent[0].url, `https://ntfy.example.test/${made.topic}`);
  assert.equal(env.sent[0].init.headers.Click, "https://site.example.test/app/profile/");
});

const undo = (env, made, opts = {}) => call(env, "POST", `/api/unsnooze/${made.topic}/${opts.token}`, { now: TEN_AM, ...opts });

test("Undo ends the snooze at once and sends an 'alerts back on' notification", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  const res = await undo(env, made, { token });
  assert.equal(res.status, 200);
  assert.deepEqual(await json(res), { ok: true, was_snoozed: true });
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
  assert.equal((await adminRow(env, made.topic)).snoozed_until, null);
  assert.equal(env.sent.length, 2);
  const { url, init } = env.sent[1];
  assert.equal(url, `https://ntfy.sh/${made.topic}`);
  assert.equal(init.headers.Title, "Swell Check alerts are back on");
  assert.match(init.body, /Snooze undone/);
  assert.equal(init.headers.Actions, undefined);                 // nothing left to undo
  assert.ok(!JSON.stringify(init).includes(token));
});

test("Undo with nothing to undo changes nothing, and repeats 'back on' at most once a minute", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  assert.deepEqual(await json(await undo(env, made, { token })), { ok: true, was_snoozed: false });
  assert.equal(env.sent.length, 1);                              // told once that alerts are on
  assert.equal(env.sent[0].init.headers.Title, "Swell Check alerts are back on");
  assert.deepEqual(await json(await undo(env, made, { token })), { ok: true, was_snoozed: false });
  assert.equal(env.sent.length, 1);                              // a second tap straight after adds nothing
  assert.deepEqual(await json(await call(env, "POST", `/api/unsnooze/${made.topic}/${token}`, { now: TEN_AM + 61000 })), { ok: true, was_snoozed: false });
  assert.equal(env.sent.length, 2);                              // a minute later it may be said again
});

test("after an Undo the person can snooze again and gets a fresh confirmation", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  await undo(env, made, { token });
  const again = await json(await tap(env, made, { token }));
  assert.equal(again.already, undefined);
  assert.equal(env.sent.length, 3);
  assert.equal((await adminRow(env, made.topic)).snoozed_until, again.until);
});

test("Undo needs the right token, the POST method and no foreign origin", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  assert.equal((await undo(env, made, { token: "A".repeat(22) })).status, 404);
  assert.equal((await call(env, "GET", `/api/unsnooze/${made.topic}/${token}`, { now: TEN_AM })).status, 404);
  assert.equal((await call(env, "POST", `/api/unsnooze/${made.topic}/${token}`, { now: TEN_AM, headers: { Origin: "https://evil.example" } })).status, 403);
  assert.notEqual(await env.PROFILES.get("z:" + made.topic), null);          // still snoozed
  assert.equal(env.sent.length, 1);
});

test("Undo still works if ntfy is down", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  const res = await undo(env, made, { token, failNtfy: true });
  assert.equal(res.status, 200);
  assert.equal(await env.PROFILES.get("z:" + made.topic), null);
});

test("snoozes and undos share one hourly allowance", async () => {
  const env = makeEnv();
  env.SNOOZE_LIMIT_PER_HOUR = "3";
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  assert.equal((await tap(env, made, { token })).status, 200);
  assert.equal((await undo(env, made, { token })).status, 200);
  assert.equal((await tap(env, made, { token })).status, 200);
  assert.equal((await undo(env, made, { token })).status, 429);
});

test("when ntfy answers 'too many requests', the confirmation is retried until it gets through", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const res = await tap(env, made, { token, refuse: [429, 429] });
  assert.equal(res.status, 200);
  assert.equal(env.attempts.length, 3);
  assert.equal(env.sent.length, 1);
  assert.equal(env.sent[0].init.headers.Title, "Swell Check alerts snoozed");
  assert.deepEqual(env.slept, [2000, 5000]);
});

test("ntfy refusing every try still leaves the snooze in place, and the next tap sends the message again", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  assert.equal((await tap(env, made, { token, refuse: [429, 429, 429, 429] })).status, 200);
  assert.equal(env.attempts.length, 4);
  assert.equal(env.sent, undefined);                             // nothing reached ntfy
  assert.equal((await adminRow(env, made.topic)).snoozed_until, "2026-12-13T12:00:00.000Z");
  const again = await json(await tap(env, made, { token }));     // the person taps again, seeing nothing
  assert.equal(again.already, true);
  assert.equal(env.sent.length, 1);                              // and now it arrives
  assert.match(env.sent[0].init.body, /paused until Sun 4:00 AM/);
});

test("an answer that is not temporary (not 429 or a server error) is not retried", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  await tap(env, made, { token: await snoozeToken(ADMIN, made.topic), refuse: [403] });
  assert.equal(env.attempts.length, 1);
});

test("a repeat tap while snoozed repeats the confirmation after a minute, not before", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  await call(env, "POST", `/api/snooze/${made.topic}/${token}`, { now: TEN_AM + 30000 });
  assert.equal(env.sent.length, 1);
  const later = await call(env, "POST", `/api/snooze/${made.topic}/${token}`, { now: TEN_AM + 61000 });
  assert.equal((await json(later)).already, true);
  assert.equal(env.sent.length, 2);
  assert.ok(env.sent[1].init.headers.Actions.startsWith("http, Undo, "));      // the repeat still has the Undo button
  assert.ok(env.sent[1].init.body.includes("paused until Sun 4:00 AM"));
});

test("an Undo that ntfy refused is repeated on the next Undo tap", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  await undo(env, made, { token, refuse: [429, 429, 429, 429] });
  assert.equal(env.sent.length, 1);                              // only the snooze confirmation arrived
  assert.equal(await env.PROFILES.get("z:" + made.topic), null); // but the alerts are back on
  await undo(env, made, { token });
  assert.equal(env.sent.length, 2);
  assert.equal(env.sent[1].init.headers.Title, "Swell Check alerts are back on");
});

test("snooze, undo, snooze again inside a minute: each real change sends its own message", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  await tap(env, made, { token });
  await undo(env, made, { token });
  await tap(env, made, { token });
  assert.deepEqual(env.sent.map((m) => m.init.headers.Title), ["Swell Check alerts snoozed", "Swell Check alerts are back on", "Swell Check alerts snoozed"]);
});

test("a refused storage write for the hourly counter does not break the tap", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const put = env.PROFILES.put.bind(env.PROFILES);
  env.PROFILES.put = async (key, ...rest) => {
    if (key.startsWith("rl:")) throw new Error("KV PUT failed: 429 Too Many Requests");
    return put(key, ...rest);
  };
  const res = await tap(env, made, { token });
  assert.equal(res.status, 200);
  assert.equal((await adminRow(env, made.topic)).snoozed_until, "2026-12-13T12:00:00.000Z");
  assert.equal(env.sent.length, 1);
});

test("the retry log line names the status and ntfy's error number, never the topic or token", async () => {
  const env = makeEnv();
  const made = await makeProfile(env);
  const token = await snoozeToken(ADMIN, made.topic);
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(" "));
  try { await tap(env, made, { token, refuse: [429] }); } finally { console.log = original; }
  assert.equal(lines.length, 1);
  assert.match(lines[0], /HTTP 429 \(ntfy code 42908\), try 1/);
  assert.ok(!lines[0].includes(made.topic) && !lines[0].includes(token));
});
