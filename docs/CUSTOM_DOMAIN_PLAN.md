# Moving the site to swellpeak.app: the switch-over plan

Status: plan only. Nothing in this document has been done yet, and no code has changed.
Written 2026-12-16, after `swellpeak.app` was registered at Cloudflare (registered 2026-12-16, paid through 2027-12-16).

Today the site lives at `https://colinwehmann-wq.github.io/swell-conditions-app/`. The goal is
`https://swellpeak.app/`, with the old address sending people to the new one.

## What I found in the code

The site builds its pages with relative links, and its web address comes from one setting, so the
site itself is easy to move. The harder parts are the things that remember the old address.

### Changes needed (small, on one branch)

| Where | What | Notes |
|---|---|---|
| `config.py:33` `SITE_URL` | `https://swellpeak.app` (no sub-folder) | Feeds the sitemap, social-share image address, canonical links, the 404 page's asset prefix, and the "click" link on every alert and digest |
| `worker/src/snooze.js:53` `SITE_URL` | same | The link in the "alerts snoozed" notification |
| `worker/wrangler.toml:17` `ALLOWED_ORIGINS` | **add** `https://swellpeak.app`, keep the old origin for now | Without this, My alerts and the feedback form stop working on the new address (the Worker rejects unknown origins) |
| `app/src/data/latest.ts:7` `SITE_URL` | same | The Expo prototype's data and privacy links. The old address would still redirect, but update it |
| `README.md:4,152,164` | links and the "until the site moves" note | |
| `worker/test/snooze.test.mjs:220` | expects `.../swell-conditions-app/profile/` | Update to the new address; the other Worker tests only use the origin |

No change needed: page links (they are relative), the install manifest (`start_url "./"`), the 404
page (it builds its prefix from the URL, so an empty path works), the repo URL and LICENSE (the repo
keeps its name), the public ntfy topic names, the `User-Agent` strings, and the profile service address.

### Things that remember the old address

1. **My alerts remembers each person's profile id in browser storage** (`sitegen/assets/profile.js`,
   `localStorage`), and browser storage does not move between addresses. After the switch, someone who
   opens My alerts from a bookmark of the page, without the private link, sees an empty form. Their
   profile and their alerts are not affected, because those live in the Worker, but they cannot edit it
   from that browser until they use their private link (`.../profile/#<id>`). A browser keeps the `#<id>`
   part across a redirect, so a saved private link still works.
2. **Smaller storage that resets:** the theme choice, the map's remembered mode, and the "feedback
   already sent" flag. Harmless.
3. **Cloudflare Web Analytics** is set up for the `colinwehmann-wq.github.io` host in Cloudflare's
   dashboard. The beacon itself has no address in the code. I have not checked whether visits from the
   new host are counted until it's added, so this is a dashboard check after the switch.
4. **Phone home-screen shortcuts** saved from the old address should follow the redirect, but I haven't
   tested that.

## The DNS records (from GitHub's own published list, read 2026-12-16)

Add these in Cloudflare, under the domain's DNS settings, set to **DNS only** (grey cloud, not proxied)
so GitHub can issue the HTTPS certificate:

- Four `A` records for the name `@` (the bare domain): `185.199.108.153`, `185.199.109.153`,
  `185.199.110.153`, `185.199.111.153`
- Optional four `AAAA` records for `@`: `2606:50c0:8000::153`, `2606:50c0:8001::153`,
  `2606:50c0:8002::153`, `2606:50c0:8003::153`
- One `CNAME` record for `www` pointing to `colinwehmann-wq.github.io`

Re-read the list at `https://api.github.com/meta` (the `pages` entry) before you add them. It can change.

Recommended: verify the domain in your GitHub account settings (Pages, "Add a domain") so nobody else
can claim it for their own Pages site. GitHub gives you a `TXT` record to add.

## The order of operations

Order matters. Setting the domain in GitHub before the site is rebuilt for it breaks the pages and
styles until the next hourly build, and the new address has to be allowed by the Worker before anyone
uses My alerts there.

| # | Step | Who | Check |
|---|---|---|---|
| 0 | Optional: tell your testers to save their My alerts private link (see Decisions) | You | |
| 1 | Add the DNS records and, if you want, the verification record | You, in Cloudflare | `dig swellpeak.app` shows GitHub's addresses |
| 2 | Merge the code branch (address changes above). The site rebuilds, but nothing points at it yet | You push and merge; I prepare it | Tests pass; the old address still works |
| 3 | Deploy the Worker (`cd worker && npx wrangler deploy`) | You | Health check OK; both origins allowed |
| 4 | In the repo's Settings, Pages: set the custom domain to `swellpeak.app` | You | GitHub shows the DNS check passed |
| 5 | When GitHub offers it, tick **Enforce HTTPS** | You | `https://swellpeak.app/` loads with a valid certificate |
| 6 | Check the live site, My alerts, the feedback form, a test alert, snooze and Undo | Me, with you for the phone | See the list below |
| 7 | In Cloudflare Web Analytics, add the new host (or a new site) and update the token if needed | You (I can read the dashboard) | A visit to the new address shows up |
| 8 | Update the Expo prototype address and merge | Me, you merge | The app still loads data |

Steps 4 and 5 are the moment of change. Between merging step 2 and finishing step 4, pages on the old
address may not look right, so do them back to back.

Certificate issuance and DNS spread take anywhere from minutes to a few hours. I haven't verified the
exact time GitHub needs.

## What to check at step 6

- `https://swellpeak.app/` loads with the right styles and a valid certificate; `http://` goes to `https://`.
- The old address redirects to the new one (GitHub documents this for project sites with a custom domain; I will confirm it), including a link with a `#<id>` ending.
- My alerts loads a profile from its private link, saves a change, and sends a test alert.
- A test alert's Snooze, the confirmation and Undo all work, and the tap-through link opens the new address.
- The feedback form posts successfully.
- The sitemap, share image and installed-app name use the new address.
- The map page still loads its tiles.

## Rolling back

- **Before step 4:** nothing has changed for the public. Revert the merged branch if needed.
- **After step 4:** remove the custom domain in Settings, Pages. The site returns to the old address.
  Keep the old origin in the Worker's allowed list for at least a few weeks, so both addresses work.
- The domain itself and its DNS records can stay in place.

## Decisions for you

1. **Warn your testers first?** A short message to the ntfy channels telling people to save their private
   link would prevent confusion. It goes to other people's channels, so it needs your explicit OK and
   your wording. I would only send it with your approval.
2. **How long to keep the old origin allowed in the Worker.** I suggest at least 30 days.
3. **Whether to buy `swellpeak.io` as well.** Not needed for the move. Skip it unless you want to
   stop someone else taking it.
4. **When.** Everything here can be done in one sitting of about an hour of your time, with waiting for
   DNS and the certificate in between.
