# Profile service

A small [Cloudflare Worker](https://developers.cloudflare.com/workers/) that stores anonymous surf
profiles for Swell Check: which breaks someone saved and what conditions they call ideal. The website
reads and writes it from the browser, and an hourly job reads it to send each person an alert about
an hour before their kind of conditions arrive.

There are no accounts and no emails. Making a profile returns a long random **id**; whoever holds it
can read, change and delete that profile, so it lives in the browser and can be copied as a private
link. A second random value, the **topic**, is the private [ntfy](https://ntfy.sh) channel that
person's alerts are sent to.

## API

| Request | What it does |
|---|---|
| `POST /api/profile` | Create a profile. Returns `{ id, topic, profile }` (201). |
| `GET /api/profile/:id` | Read it. |
| `PUT /api/profile/:id` | Replace it. The topic never changes. |
| `DELETE /api/profile/:id` | Delete it (204). Also ends any snooze. |
| `POST /api/unsnooze/:topic/:token` | The Undo button on the snooze confirmation: ends the snooze at once and sends an "alerts are back on" notification. Same token and rate limit as snoozing. If there is no snooze to undo it changes nothing, and repeats the "alerts are back on" message at most once a minute. |
| `DELETE /api/profile/:id/snooze` | Resume alerts early (204). |
| `POST /api/snooze/:topic/:token` | The alert's "Snooze until tomorrow" button. The token is an HMAC of the topic under `ADMIN_KEY`, so it can only snooze that one profile. Mutes alerts until the first 4 AM Pacific at least five hours away. Kept under `z:<topic>` with a KV expiry, apart from the profile. Rate limited (`SNOOZE_LIMIT_PER_HOUR`, default 40). A tap sends a short "alerts snoozed" notification, with an Undo button, to that person's own ntfy channel (the iPhone app shows nothing when a button succeeds). ntfy.sh sometimes answers 429 to the Worker's shared address, so a refused message is retried three times over about 20 seconds, and a repeat tap while snoozed sends it again (at most once a minute) if it may not have been seen. Optional vars: `NTFY_SERVER`, `SITE_URL`. |
| `GET /api/admin/profiles?cursor=` | Every profile, 100 at a time, for the alert job. Needs `Authorization: Bearer <ADMIN_KEY>`. Never returns ids. Each row also carries that person's snooze `token` and `snoozed_until`. |
| `POST /api/feedback` | Store a piece of site feedback (a break's "better / about right / worse than rated" and a note, or a general note). 201. |
| `GET /api/admin/feedback?after=` | New feedback, oldest first, for the job that forwards it to the owner's phone. Same key as the profile listing. |
| `GET /api/health` | `{ "ok": true, "dispatch": ..., "site": ... }` |

The shape of a profile, and every limit on it, is in [`src/validate.js`](src/validate.js).
New profiles are limited to 10 per address per hour, bodies to 8 KB, and writes from other websites
are refused. The address is only ever stored as a one-way hash for that hourly count.

## One-time setup (about 10 minutes, free, no card)

1. **Make a Cloudflare account** at <https://dash.cloudflare.com/sign-up> and confirm the email.
2. In Terminal, from this folder, log in. A browser tab opens; click **Allow**:

   ```bash
   cd "Swell Conditions App/worker" && npx wrangler login
   ```

3. **Deploy.** The first time it asks you to pick a free `workers.dev` name; any name is fine. It prints the
   Worker's address, like `https://swell-profiles.<your-name>.workers.dev`:

   ```bash
   npx wrangler deploy
   ```

4. **Make the alert job's key.** This copies a fresh random key to your clipboard, then stores it in
   Cloudflare (paste when asked):

   ```bash
   openssl rand -hex 32 | pbcopy
   npx wrangler secret put ADMIN_KEY
   ```

5. **Give GitHub the same key.** In the repository: Settings, Secrets and variables, Actions, New repository
   secret. Name it `PROFILES_ADMIN_KEY` and paste (the key is still on your clipboard).
6. Check it is up: open `https://swell-profiles.<your-name>.workers.dev/api/health`. You should see `{"ok":true}`.

## Feedback

The site's "How was it?" buttons and the Send feedback page post to `/api/feedback`. It is limited to 20 per address per hour
and 4 KB each, writes from other websites are refused, and only a one-way hash of the address is kept, for the hour. Feedback
is stored for six months. [`tools/feedback_forward.py`](../tools/feedback_forward.py), run by the same half-hourly workflow as the
personal alerts, forwards anything new to the owner's private phone topic (the repository secret `NTFY_TOPIC`) and never prints
it to the log, because this repository's Actions logs are public.

## Waking the alert job (so alerts arrive on time)

GitHub's own schedules are best effort: on a quiet repository they can run only every few hours, which is far too
late for "an hour before the peak", and it left the site showing the previous evening's numbers at dawn. So the Worker
wakes two workflows itself between 4 AM and 7 PM Pacific ([`src/dispatch.js`](src/dispatch.js)):

- the **personal alerts** job, every 30 minutes, when someone has a profile, and
- the **site rebuild** (`surf-check.yml`: live conditions, the owner's alerts, the public channels), once an hour, with
  the daily digest on the first run of the 5 AM hour.

GitHub's own schedules stay on as a backup.

It needs one more secret, a GitHub token that can do nothing except run Actions on this one repository:

1. Open <https://github.com/settings/personal-access-tokens/new> (a *fine-grained* token).
2. Name it `swell-alerts-wakeup`, expiry **1 year**, repository access **Only select repositories** and pick
   `swell-conditions-app`.
3. Under **Repository permissions**, set **Actions** to **Read and write**. Leave everything else alone. Generate the
   token and keep the page open; it is shown once.
4. In Terminal, store it in Cloudflare (paste when asked) and redeploy so the schedule is registered:

   ```bash
   cd "Swell Conditions App/worker"
   npx wrangler secret put GITHUB_DISPATCH_TOKEN
   npx wrangler deploy
   ```

Check it: `/api/health` shows `dispatch` (the alerts job) and `site` (the rebuild), each with the time and result of its
last wake-up (`"ok": true, "status": 204` once it works; a `401` means the token is wrong or expired). The token expires after a year; make a new one the same way.

## Running the tests

```bash
cd worker && npm test
```

They also run with the rest of the suite (`python3 -m unittest discover -s tests`).

## Limits to know about

Cloudflare's free plan allows 1,000 KV writes and 1,000 list calls a day, and 100,000 Worker requests a day.
Creating or editing a profile is one write (two for a new one, counting the rate limit), and the hourly alert
job is 24 list calls. That comfortably covers hundreds of people; past that, the paid plan is $5 a month.
