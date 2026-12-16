# Swellpeak app prototype: plan

Written 2026-12-13. This is the first build step of [APP_LAUNCH_CHECKLIST.md](APP_LAUNCH_CHECKLIST.md) (Phase 3): a
read-only phone app you can hold in your hand before paying for any developer account. Decisions already made: Expo
(React Native), one codebase for iPhone and Android, free first release with no ads, individual developer accounts, and
ntfy retired later in favour of the app's own push.

## What the prototype is, and is not

**It is** a viewer for the data the website already publishes. It proves the build approach, shows the real numbers on a
real phone, and gives us something to react to.

**It is not** the shippable app. It has no push alerts, no accounts, no map, no photos and no store build. (Update
2026-12-16: a first My alerts screen has since been added: paste a private link to see your profile, your busy times
and snooze, and end a snooze. It reads only; editing a profile is still on the website.) Apple's App Review guideline 4.2 rejects apps that are mostly a website, so the shippable version needs
real native features (push, saved breaks, nearest break, a home-screen widget). The prototype is a stepping stone to
those, not a submission.

## What it reads

One file, `https://colinwehmann-wq.github.io/swell-conditions-app/data/latest.json`, rebuilt hourly (about 327 KB). No new
service and no key. Fields the screens need, all checked against the live file today:

| Screen | Fields |
|---|---|
| **Today** (home) | `headline` (title, sub), `ranking` (break order), `breaks[]` (slug, name, area, rating, band, label, size), `generated_label` |
| **Break detail** | the matching `spots[]` entry: `now` (height_ft, surf_ft, period_s, swell_dir, wind, tide), `window` / `window_soon`, `timeline[]` (hourly rating), `outlook[]` (7 days), `water` (temp and wetsuit hint), `board`, `sun`, `notes` |
| **Tide strip** (stretch) | `spots[].tide_day.points` |
| **Credits** | `sources` plus the data credits the site's footer shows (NOAA, NWS, Open-Meteo, Scripps CDIP). Required, so it ships from day one |

Colours and labels reuse the site's rating bands (`band` is already in the data), so the app and site agree by
construction.

## Screens (prototype)

1. **Today.** The headline, then every break ranked, each with its rating, label and surf size. Pull down to refresh.
2. **Break.** Tap a break: now, the next peak window, an hourly strip, the 7-day outlook, water temperature, board and
   wetsuit hints, and the break's description.
3. **About.** Data credits, a "swell height versus surf height" explainer, the privacy page link and the app version.

Offline: the last good file is kept on the phone, shown with its "updated" time and marked stale when old.

## Tech choices

- **Expo with TypeScript and Expo Router**, in a new `app/` folder of this repo. `node_modules` is git-ignored, and the
  existing Python and Worker tests and the CI workflow don't touch it. The repo's LICENSE already covers it.
- **A small typed data layer** (`app/src/data/`) that parses `latest.json` and tolerates missing fields, so a site change
  never crashes the app.
- **No state library, no UI kit.** Plain React Native and a handful of components. Fewer packages, easier to review.
- **Jest (via the Expo preset)** for the data layer: parsing, band colours, stale detection, and a check against a saved
  copy of a real `latest.json`.
- **Testing on a real phone with Expo Go:** a free app from the App Store (and Play Store) that runs the project from a
  dev server on this Mac over your Wi-Fi. You scan a QR code. No Apple, Google or Expo account is needed for this.

## What has to be on this Mac

Checked today:

| Need | State |
|---|---|
| Node and npm | **Installed** (Node 24, npm 11) |
| Full Xcode / iOS Simulator | **Not installed** (only the Command Line Tools). **Not needed for the prototype**, since we test on your iPhone with Expo Go. It becomes useful later; Expo's cloud build service can also build iPhone apps without it |
| Disk | 80 GB free, plenty |
| Expo Go on your iPhone | You install it from the App Store (free) |
| The Expo project's packages | **Need downloading** from the public npm registry when I create the project: a few hundred MB inside `app/node_modules`, not committed. I ask before doing it |

## Build order

1. Create the Expo project in `app/` (the one download), check it opens in Expo Go on your iPhone.
2. Data layer plus tests, against a saved real `latest.json`.
3. Today screen. Compare the first five rows with the website by eye.
4. Break screen.
5. Offline cache, stale marker, pull to refresh.
6. About screen, credits, privacy link.
7. A short note in the checklist on what worked, what didn't, and the next phase.

Each step ends in something you can see on your phone. Rough size: a handful of working sessions, not a weekend.

## Done means

- Opens in Expo Go on your iPhone and shows today's ranking.
- Numbers match the website for the same hour (spot-checked on at least five breaks).
- Airplane mode shows the last data with a stale marker.
- Tests pass and no secret, key or personal channel name is in the repo.

## Risks and loose ends

- **`latest.json` has no version number.** A site change could break the app. The data layer tolerates missing fields now;
  before launch, add a `schema` field to the file and keep old shapes for a while.
- **It is 327 KB.** Fine over Wi-Fi for a prototype. Before launch, publish a slimmer feed the app actually needs.
- **Updates need a store release** unless we use Expo's over-the-air updates later. Keep logic in the data, not the app.
- **Photos are left out** of the prototype. Their Creative Commons credits are part of the site's footer, and the app
  needs the same credits if it ever shows them.
- **Name:** Swellpeak is decided but the official trademark search isn't done. Nothing here is submitted anywhere yet.

## Not in this plan

Push notifications (Firebase and Apple's push key, needs the developer accounts), moving existing ntfy users over,
the rest of profile editing, the map, widgets, store listings and submission. Those are Phases 3 to 7 of the checklist and start once
the prototype looks right.
