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

// One short message to the person's own private channel. The ntfy app on an iPhone shows nothing when an alert's button
// succeeds, so without these a tap looks like it did nothing. Never throws: a failed message must not undo the change, and
// the person can always see the state on the My alerts page.
async function tell(env, topic, headers, body, fetchImpl) {
  const server = (env.NTFY_SERVER || "https://ntfy.sh").replace(/\/+$/, "");
  try {
    const res = await fetchImpl(`${server}/${topic}`, { method: "POST", headers, body });
    if (!res.ok) console.log(`ntfy confirmation refused: HTTP ${res.status}`);       // visible in `wrangler tail`; never the topic or token
    return res.ok;
  } catch (e) {
    console.log(`ntfy confirmation failed: ${e && e.name}`);
    return false;
  }
}

const profileUrl = (env) => `${(env.SITE_URL || SITE_URL).replace(/\/+$/, "")}/profile/`;

// "Snoozed until ...", with an Undo button for a tap made by mistake. `undoUrl` is the unsnooze link for this profile; it
// rides only in the button, never in the text.
export function confirmSnooze(env, topic, until, undoUrl, fetchImpl = fetch) {
  return tell(env, topic, {
    Title: "Swell Check alerts snoozed",
    Tags: "zzz",
    Click: profileUrl(env),
    Actions: `http, Undo, ${undoUrl}, method=POST, clear=true`,
  }, `Your alerts are paused until ${snoozeLabel(until)} (Pacific). Tap Undo if that was a mistake, or tap here to open My alerts.`, fetchImpl);
}

export function confirmUnsnooze(env, topic, fetchImpl = fetch) {
  return tell(env, topic, {
    Title: "Swell Check alerts are back on",
    Tags: "ocean",
    Click: profileUrl(env),
  }, "Snooze undone. You will get alerts again, starting with the next check (within about half an hour).", fetchImpl);
}
