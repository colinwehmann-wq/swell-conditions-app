# Keeping Swell Check yours: public versus private

A plan for deciding what to keep public before the app work starts. This is a plan, not legal advice: have a lawyer
look at the license and any trademark filing before relying on them.

## The honest starting point

- Anything the website or an app sends to a browser or phone can be read and copied. That cannot be prevented, only
  discouraged and, if needed, taken down afterwards.
- The repository is public and, until the license in this change, had none. Anyone who has already cloned it keeps
  that copy. Going private later does not un-publish what was already public.
- The data is mostly free public data (NOAA, Open-Meteo, CDIP). A copycat can fetch the same readings. What is yours:
  the scoring model, the tuned break settings, the 12-year benchmarks, the research and descriptions, the name, the
  design, and the users.

## What is exposed today

| Thing | Where it lives | Public today? |
|---|---|---|
| Scoring code, rating logic, tests | this repo | Yes |
| Break settings (swell windows, tide, size, wind) | `config.py` | Yes, and the "ideal" ranges are also in the site's `data/latest.json` |
| 12-year benchmarks | `benchmarks.json` | Yes in the repo; the site shows only each break's "what a 7 and 9 looked like" |
| Break descriptions and research | `config.py`, `docs/` | Yes |
| Ratings, forecasts, hourly numbers | live site | Yes, by design |
| Profile service code | `worker/` | Yes |
| Secrets (ntfy topic, admin key, GitHub token) | GitHub and Cloudflare secrets | **No, and must stay that way** |
| Forecast-accuracy log | `forecast-log` branch | Yes |

Even a private repo would not hide the ratings or the "ideal" ranges, because the site publishes them. A private repo
hides the code, the history and the raw benchmarks.

## Options

**A. Stay public, add the license (this change).** PolyForm Strict lets people read it and use it noncommercially,
but not copy it into a product, distribute it or make changes. Costs nothing, keeps it usable as a portfolio piece.
It is a legal deterrent, not a technical one, and it only works if you act on violations.

**B. Make the repository private.** Hides the code, history and benchmarks. Costs and changes:
- GitHub Pages on a private repo needs a paid GitHub plan. Alternative: serve the site from Cloudflare Pages (free,
  you already use Cloudflare), which means changing the deploy step.
- Actions minutes are free and unlimited on public repos. On a private repo the free plan includes a monthly
  allowance (check GitHub's current number). Our runs use roughly 1,000 minutes a month today (site rebuilds about
  750, profile alerts about 200, tests about 65), and more if the schedule or user count grows.
- You lose the public portfolio link. A small public "showcase" repository (README, architecture notes, a few
  modules and tests) can replace it.

**C. Split.** A private repository holds the tuned parts (break settings, benchmarks, descriptions, research); a public
one holds the site generator and everything generic. The build pulls the private part in with a deploy key. Most
protection for the least loss, but the most moving parts to build and keep working.

## Recommendation

1. **Now: A.** Merge the license and NOTICE, which costs nothing and starts the paper trail.
2. **Before any app is published: decide between B and C.** The trigger is the day money is involved (paid app, ads or
   subscriptions), because that is when copying hurts and when Open-Meteo's non-commercial terms stop working anyway.
3. **If B:** move the site to Cloudflare Pages first, check the Actions minutes, then switch the repository to private.
4. **Either way, before launch:**
   - Run a name search for "Swell Check" and register the domain; consider a trademark filing.
   - Keep every secret out of the app. The app talks only to the Worker; the admin key and GitHub token never ship.
   - Tighten the Worker's rate limits, and consider Apple App Attest so only your real app is trusted.
   - Move off Open-Meteo's free tier or to another forecast source.
   - Keep the commit history: dated proof of authorship if you ever need a takedown.

## Decisions needed from you

1. Keep the license as PolyForm Strict, or loosen it to PolyForm Noncommercial (which also lets others make changes
   for noncommercial use)?
2. Is the public repository more valuable to you as a portfolio piece than the protection of making it private?
3. When do you expect to charge money, if ever? That sets the deadline for B or C.
4. Is the copyright notice in `LICENSE` (it carries your full name) what you want published?
