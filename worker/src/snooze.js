// Snooze: a one-tap "mute my alerts until tomorrow" button on each ntfy alert.
//
// Each alert the job sends carries a button that POSTs to /api/snooze/<topic>/<token>. The token is an HMAC of the
// person's private topic under ADMIN_KEY, so it can do one thing (snooze that one profile) and nothing else: it
// cannot read, change or delete the profile, and it cannot be worked out without the admin key. The alert job is
// handed each person's token by the admin listing, so no new secret and no stored token are needed, and profiles made
// before this existed get a button too.
//
// A snooze is kept apart from the profile, under `z:<topic>`, with a KV expiry at the moment it ends, so editing the
// profile never erases it and an old snooze cleans itself up.

import { pacificHour } from "./dispatch.js";

export const KEY = (topic) => `z:${topic}`;
export const TOPIC_RE = /^swell-[0-9a-f]{24}$/;
export const SNOOZE_HOUR = 4;          // Pacific: alerts start again at 4 AM, when surf hours begin
export const MIN_HOURS = 5;            // "until tomorrow" always skips at least the next five hours

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// The token for one topic: 22 characters of base64url (132 bits) from HMAC-SHA256.
export async function snoozeToken(adminKey, topic) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(adminKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`snooze:${topic}`)));
  return b64url(sig).slice(0, 22);
}

// The first 4 AM Pacific that is at least MIN_HOURS away, as a Date. Tapped at 10 AM, it is 4 AM tomorrow; tapped at
// 11 PM, it is 4 AM tomorrow, not the 4 AM five hours later that is also tomorrow.
export function snoozeUntil(now) {
  const topOfHour = Math.ceil((now + MIN_HOURS * 3600000) / 3600000) * 3600000;
  for (let t = topOfHour, i = 0; i < 48; t += 3600000, i++) {
    if (pacificHour(t) === SNOOZE_HOUR) return new Date(t);
  }
  return new Date(now + 24 * 3600000);        // unreachable: some hour in any 48 is 4 AM Pacific
}

// The end of a topic's snooze as an ISO string, or null when it is not snoozed (or has ended).
export async function snoozedUntil(env, topic, now) {
  const value = await env.PROFILES.get(KEY(topic));
  if (!value) return null;
  return Date.parse(value) > now ? value : null;
}

// "Sun 4:00 AM" for a snooze end, in Pacific time, built from the parts so no runtime adds a comma of its own.
export function snoozeLabel(date) {
  const got = {};
  new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Los_Angeles" })
    .formatToParts(date).forEach((p) => { got[p.type] = p.value; });
  return `${got.weekday} ${got.hour}:${got.minute} ${String(got.dayPeriod).toUpperCase()}`;
}

export const SITE_URL = "https://colinwehmann-wq.github.io/swell-conditions-app";

export const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ntfy.sh limits how often one address may post, and the Worker posts from addresses that many other Workers share, so
// ntfy sometimes answers 429 (too many requests) for no fault of ours. That is temporary: try again a few times over about
// twenty seconds (the Worker may keep working that long after it has replied to the button).
const RETRY_DELAYS_MS = [2000, 5000, 12000];

// ntfy's own error number from a refusal ({"code":42908,...}), or null. Only the number is logged, never the text.
async function ntfyCode(res) {
  try {
    const body = await res.json();
    return Number.isInteger(body && body.code) ? body.code : null;
  } catch {
    return null;
  }
}

// One short message to the person's own private channel. The ntfy app on an iPhone shows nothing when an alert's button
// succeeds, so without these a tap looks like it did nothing. Never throws: a failed message must not undo the change, and
// the person can always see the state on the My alerts page. Returns whether ntfy took it. Logs the status and ntfy's error
// number (visible in `wrangler tail`), never the topic or the token.
async function tell(env, topic, headers, body, fetchImpl, sleep) {
  const server = (env.NTFY_SERVER || "https://ntfy.sh").replace(/\/+$/, "");
  for (let attempt = 0; ; attempt++) {
    const more = attempt < RETRY_DELAYS_MS.length;
    try {
      const res = await fetchImpl(`${server}/${topic}`, { method: "POST", headers, body });
      if (res.ok) return true;
      const code = await ntfyCode(res);
      console.log(`ntfy message refused: HTTP ${res.status}${code ? ` (ntfy code ${code})` : ""}, try ${attempt + 1}`);
      if (!more || !(res.status === 429 || res.status >= 500)) return false;
    } catch (e) {
      console.log(`ntfy message failed: ${e && e.name}, try ${attempt + 1}`);
      if (!more) return false;
    }
    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

// A repeat tap (the person never saw the first message, or is just tapping again) gets the message again, but at most one a
// minute, so a few quick taps are not a few notifications. `kind` is "z" (snoozed) or "u" (back on). A real change, a new
// snooze or an actual undo, always sends and just records the time (force). If KV cannot be reached, send anyway.
export const NOTICE_GAP_MS = 60000;
export async function claimNotice(env, kind, topic, now, force = false) {
  const key = `n${kind}:${topic}`;
  try {
    if (!force && now - (Number(await env.PROFILES.get(key)) || 0) < NOTICE_GAP_MS) return false;
    await env.PROFILES.put(key, String(now), { expirationTtl: 120 });
  } catch {
    // KV allows one write a second per key; a missed record only risks one extra message.
  }
  return true;
}
// A message that ntfy never took frees the claim, so the next tap tries again at once.
export async function releaseNotice(env, kind, topic) {
  try { await env.PROFILES.delete(`n${kind}:${topic}`); } catch { /* best effort */ }
}

const profileUrl = (env) => `${(env.SITE_URL || SITE_URL).replace(/\/+$/, "")}/profile/`;

// "Snoozed until ...", with an Undo button for a tap made by mistake. `undoUrl` is the unsnooze link for this profile; it
// rides only in the button, never in the text.
export function confirmSnooze(env, topic, until, undoUrl, fetchImpl = fetch, sleep = defaultSleep) {
  return tell(env, topic, {
    Title: "Swell Check alerts snoozed",
    Tags: "zzz",
    Click: profileUrl(env),
    Actions: `http, Undo, ${undoUrl}, method=POST, clear=true`,
  }, `Your alerts are paused until ${snoozeLabel(until)} (Pacific). Tap Undo if that was a mistake, or tap here to open My alerts.`, fetchImpl, sleep);
}

export function confirmUnsnooze(env, topic, fetchImpl = fetch, sleep = defaultSleep) {
  return tell(env, topic, {
    Title: "Swell Check alerts are back on",
    Tags: "ocean",
    Click: profileUrl(env),
  }, "Snooze undone. You will get alerts again, starting with the next check (within about half an hour).", fetchImpl, sleep);
}
