# From website to App Store and Google Play: the checklist

What it takes to turn Swell Check into an app people can download on iPhone and Android. This is a plan and a
checklist, not legal or tax advice. Fees and store rules change: the items marked **verify** are ones to confirm on the
store's own page before paying or relying on them.

Each item is tagged **(you)** when only you can do it (accounts, payments, legal choices, clicking Submit in a store
console) or **(me)** when I can build or draft it. Tick the boxes as you go.

## What we already have to build on

- **Data pipeline.** An hourly GitHub Actions run builds `data/latest.json` (ratings, forecasts, tides, surf estimates)
  and publishes it with the site. An app can read that same file, so it needs no new forecast backend.
- **Profile service.** The Cloudflare Worker already stores anonymous alert profiles, snooze and busy times, and
  feedback, with rate limits and no accounts, emails or phone numbers.
- **Alerts.** Today they go out through ntfy. The app will need its own push route (see Phase 3).
- **Rules and records.** A license, a NOTICE file for third-party credits, and a plan for what stays public
  ([PUBLIC_VS_PRIVATE_PLAN.md](PUBLIC_VS_PRIVATE_PLAN.md)).

## Phase 0: decisions to make first

- [x] **Free or paid, and ads or not.** (you) **Decided 2026-12-12: free, no ads, no purchases for the first release.**
      This keeps the forecast data terms off the critical path until monetization is revisited, at which point
      Open-Meteo's commercial terms must be reviewed first.
- [x] **Which build approach.** (you) **Decided 2026-12-13: Expo (React Native)**, one codebase for both stores,
      reading `data/latest.json` and the Worker. See "Choosing how to build it" below.
- [x] **Keep ntfy for current users?** (you) **Decided 2026-12-13: no, move everyone to the app.** ntfy keeps running
      until the app is live and people have had time to switch, then it is retired. See "Moving current users over"
      in Phase 3, which exists because of this choice.
- [x] **Individual or business account.** (you) **Decided 2026-12-13: individual** for both Apple and Google. Apple can
      upgrade it to an organization later. Google's closed test applies (see Phase 5), so line up 12 testers early.
- [ ] **Launch region and language.** (you) San Diego County, English, is the obvious first scope.

## Phase 1: business, legal and accounts

- [x] **Name.** (you) **Decided 2026-12-13: Swellpeak.** "Swell Check" was dropped: an iPhone app of that name appeared
      in App Store search and the word "Swell" plus "Check" is descriptive and crowded. About 900 alternatives were checked
      against the US App Store, `.com` and `.io` registries and web and trademark searches. Swellpeak had no App Store
      title, no web or trademark hit, and a free `.io`. Its `.com` is registered (since January 2023, Swedish hosting,
      no site loading).
- [ ] **Official trademark search for SWELLPEAK and SWELL PEAK.** (you) At tmsearch.uspto.gov, in the software and
      information-service classes. My earlier searches could not query the USPTO's own database, and "Swell" is crowded
      (for example Surfline's swell and wind chart software marks). Do this before paying for a logo.
- [ ] **Reserve the app name in App Store Connect** as soon as the Apple developer account is active. (you) Apple
      assigns names first come, first served, so do not wait.
- [ ] **Find out about `swellpeak.com`.** (you) It is registered and not serving a site. Ask the registrar about a
      purchase, or settle for `swellpeak.io` or a `.app` domain (not yet checked).
- [ ] **Social handles.** (you) Check Instagram, TikTok and similar for "swellpeak".
- [x] **Website renamed from Swell Check to Swellpeak.** (me) Done 2026-12-13 for everything people see: the site, the
      installed-app name, alert and snooze notification titles, README, LICENSE and NOTICE. Kept on purpose: the
      repository and web address (`swell-conditions-app`), the profile service address, and the public ntfy channel
      names, because changing them would break existing links, installs and subscriptions. Move the address once the
      Swellpeak domain is secured, with a redirect from the old one.
- [x] **Domain name.** (you) `swellpeak.app` was registered at Cloudflare on 2026-12-16 for one year (paid through
      2026-12-16 of next year; turn on auto-renew). Needed for a support page, privacy policy and a clean web address.
      `swellpeak.com` belongs to someone else and expires 2027-01-04; a release would come around mid to late March
      2027 at the earliest and is not to be counted on. Moving the site onto it: `docs/CUSTOM_DOMAIN_PLAN.md`.
- [ ] **Support email address.** (you) Both stores require a way for users to reach you. Use a dedicated address, not
      your personal one.
- [ ] **Apple Developer Program.** (you) The membership is $99 a year for individuals and organizations (**verify** the
      current price on Apple's enrollment page). An organization account needs a D-U-N-S number and takes longer;
      an individual account does not. An individual can be upgraded to an organization later.
- [ ] **Google Play Console account.** (you) A one-time fee, about $25 (**verify**).
- [ ] **Decide whether to form an LLC before charging money.** (you, with an accountant) An LLC keeps your personal
      assets apart from the app and is the owner you would move the copyright and the store accounts to. It has yearly
      costs (check your state's current amounts). Not needed for a free first release.
- [ ] **Lawyer review.** (you) A short review of the license, the privacy policy and any trademark filing before you
      charge money.
- [ ] **Forecast data terms.** (you, I can draft the questions) Open-Meteo's free service is for non-commercial use.
      Before the app has ads, purchases or a subscription, we need a commercial plan or a different source. Also read
      CDIP's usage terms, which I have not yet checked. NOAA and National Weather Service data are public.

## Choosing how to build it

| Approach | What it means | Good | Watch out |
|---|---|---|---|
| **A. Wrap the website** (for example Capacitor) | The existing site shown inside an app shell | Fastest, reuses most of what exists | **Apple often rejects apps that are mostly a website** (App Review guideline 4.2, minimum functionality). It only passes with real native features, and even then it is a risk |
| **B. One codebase, native screens** (React Native with Expo, or Flutter) | New screens built for the phone, reading the same `latest.json` and the Worker | One build for both stores, feels like a real app, push notifications built in, passes review more easily | The screens are a rewrite of the site's pages |
| **C. Two fully native apps** (SwiftUI for iPhone, Kotlin for Android) | Separate apps for each platform | Best fit and best widgets | Two codebases to build and maintain. Too much for one person to start with |

**My recommendation: B, with Expo (React Native).** It gives you both stores from one codebase, builds the iPhone app
without a long Xcode setup, handles push notifications on both platforms, and reads the data we already publish. The
rewrite cost is real, but it is the path least likely to be rejected and the one you can keep up alone. Flutter is an
equally good alternative if you prefer it.

## Phase 2: design and product

- [ ] **Decide the first-release screens.** (you, I can draft) Suggested: Today (best breaks right now), a Break page
      (rating, swell, surf estimate, tide, wind, hourly), the week outlook, My alerts (breaks, size, busy times,
      snooze) and About.
- [ ] **Mobile design pass.** (me) Reuse the site's look: colors, dark mode, rating words, the "swell height versus
      surf height" explanation. Check it on small and large phones.
- [ ] **App icon and splash screen.** (you or a designer; I can draft options) A 1024 by 1024 icon with no
      transparency, plus a simple launch screen.
- [ ] **Decide the native extras that make it worth installing.** (you) Good candidates: push alerts, a home-screen
      widget showing your top break, "nearest break to me" (asks location permission), and saved favorites that work
      offline. These also help with Apple's review.
- [ ] **Accessibility.** (me) Text sizing, screen-reader labels, color contrast. Both stores look at this.

## Phase 3: build

- [ ] **Create the app project** and connect it to `data/latest.json` for all forecast data. (me) The first piece is a
      read-only prototype you test on your own iPhone with Expo Go; the plan is in
      [APP_PROTOTYPE_PLAN.md](APP_PROTOTYPE_PLAN.md) (written 2026-12-13, nothing downloaded or built yet).
- [ ] **Build the screens** from Phase 2. (me)
- [ ] **Offline and error states.** (me) Last good data shown with a clear "updated at" time when the network or the
      site is down.
- [ ] **Push notifications.** (me, with accounts from you) This replaces ntfy for app users.
  - [ ] Create a Firebase project (free) for Android and iPhone push delivery. (you)
  - [ ] Create an Apple push key in your Apple account and upload it to Firebase. (you)
  - [ ] Add a "register this phone" route to the Worker, tied to the anonymous profile, plus removal when someone
        deletes their profile. (me)
  - [ ] Teach the hourly alert job to send to registered phones as well as ntfy. Store the sending credentials as
        GitHub secrets. (me; you paste the secret)
  - [ ] Snooze and Undo as notification buttons, plus a confirmation message, as the ntfy version does. (me)
- [ ] **My alerts in the app**, including busy times (the FOMO guard) and snooze status, using the existing profile
      service. (me)
- [ ] **Sign-in is not needed.** The anonymous profile keeps working. Store its private key in the phone's secure
      storage, not in plain files. (me)
- [ ] **Deep links** so a notification opens the right break. (me)
- [ ] **Protect the backend from abuse.** (me) Keep all secrets in the Worker, never in the app. Add Apple App Attest
      and Google Play Integrity checks to the profile service before launch, and tighten the rate limits.
- [ ] **Remote "update required" switch** in the Worker, so a broken old version can be told to update. (me)

### Moving current users over (because ntfy is being retired)

Nothing here switches ntfy off. ntfy keeps working until the last step, so no one loses alerts in between.

- [ ] **Bring an existing profile into the app.** (me) A person with a My alerts profile should not start over: let the app
      import it from the private profile link or a QR code on the My alerts page, keeping their breaks, size, wind, tide,
      busy times and snooze.
- [ ] **A "get the app" notice on the website and in the ntfy alerts.** (me, you approve each message) Messages to
      people's private channels are sent only with your explicit go-ahead.
- [ ] **Pick a switch-off date** and tell people what it is, at least a few weeks ahead. (you)
- [ ] **Track who has moved.** (me) Count profiles that have registered a phone and profiles still ntfy-only, without
      recording anything personal, so you know when it is safe to retire ntfy.
- [ ] **Your own alerts.** (me) Your digest and break alerts also move to the app, and your private ntfy channel stops
      being the only route to your phone. This also fixes the iPhone background delivery problem we saw with ntfy.
- [ ] **Retire ntfy.** (me) After the switch-off date, remove the ntfy sending code and the snooze-confirmation code that
      posts to ntfy, update the privacy policy, and keep a short "alerts moved to the app" note on the website.

## Phase 4: compliance and store paperwork

- [x] **Privacy policy page** on the site, in plain language. (me draft, you approve) Drafted 2026-12-13 at `/privacy/`
      (branch `privacy-policy`): covers visiting the site, alert profiles, ntfy delivery, feedback, outside services and
      how to delete. Tests tie its numbers (six months, 500 characters, about an hour) to the Worker's code. **Still to
      do before the app ships:** add the app's own data (push token, Firebase, crash reports and app analytics) once those
      exist, say that alerts move from ntfy to the app, and have the lawyer review it. Both stores need this public URL.
- [ ] **Apple "App Privacy" answers** in App Store Connect. (you, with my draft answers)
- [ ] **Google Play "Data safety" form.** (you, with my draft answers)
- [ ] **In-app delete.** (me) Apple requires people to be able to delete their data inside the app. The profile delete
      button covers this; keep it easy to find.
- [ ] **Content rating questionnaires** for both stores. (you)
- [ ] **Export compliance answer** for Apple (the app uses standard encryption only). (you)
- [ ] **Credits screen** listing data sources, the map library and the photo credits and licenses from
      [NOTICE.md](../NOTICE.md). The Creative Commons photos require attribution inside the app too. (me)
- [ ] **Safety wording.** (me) Surf conditions are an estimate, not a safety guarantee. Say so on the first screen and in
      the store description.

## Phase 5: testing

- [ ] **Test on the iOS Simulator and an Android emulator.** (me)
- [ ] **Test on real phones.** (you) You have an iPhone 14. Borrow an Android phone from a friend for a few days if you
      can: push behavior differs.
- [ ] **TestFlight (Apple's beta system).** (you invite, I prepare the build) Internal testers need no review. External
      testers need a short beta review.
- [ ] **Google Play closed test.** (you) A new personal developer account (created after November 13, 2023) must run a
      closed test with at least 12 testers opted in for 14 days in a row before it can apply for production access
      (**verify** on Google's page). Organization accounts are reportedly exempt. Line up 12 friends, such as the
      people already using My alerts, **before** you start the clock.
- [ ] **A real-world check.** (you) Use it for a full week of actual surf sessions. The most important bugs show up
      standing in a parking lot at 6 AM.

## Phase 6: the store listings

- [ ] **Listing text.** (me draft) Name, subtitle, short and long description, keywords, category (Weather or Sports).
- [ ] **Screenshots** for the required phone sizes in each store, and a 1024 by 500 feature graphic for Google Play.
      (me)
- [ ] **Support URL, marketing URL and privacy URL.** (you)
- [ ] **Review notes for Apple.** (me draft) Tell the reviewer the app needs no login, how to test alerts, and which
      native features it has. This is where you answer the "is it just a website" question before it is asked.
- [ ] **Pricing and availability.** (you) Free, countries to release in.

## Phase 7: submission and launch

- [ ] **Submit to Apple App Review.** (you click Submit; I prepare the build) First reviews usually take a day or two,
      and rejections are common the first time. Plan for one or two rounds of fixes.
- [ ] **Apply for production access on Google Play** after the closed test. (you)
- [ ] **Phased release.** (you) Roll out to a small share of people first if the store offers it.
- [ ] **Soft launch** to the friends already using Swell Check, then the broader San Diego surf community.

## Phase 8: after launch

- [ ] **Crash reporting.** (me) For example Firebase Crashlytics or Sentry. Update the privacy policy to match.
- [ ] **Usage numbers for the app.** (me) The Cloudflare analytics only cover the website. Use a privacy-respecting
      option and say so in the policy.
- [ ] **Watch store reviews and the feedback form**, and reply. (you)
- [ ] **A release routine.** (me) Version numbers, release notes, and a test before each update.
- [ ] **Yearly chores.** (you) Renew the Apple membership each year, watch for store policy emails, and renew the GitHub
      token the Worker uses before it expires on October 17, 2027.
- [ ] **Re-check forecast data terms** if you add ads or charge for anything.

## Rough costs

| Item | Cost |
|---|---|
| Apple Developer Program | $99 a year (**verify**) |
| Google Play Console | about $25, once (**verify**) |
| Domain name | about $10 to $20 a year |
| Firebase push delivery | free at this size |
| Cloudflare Workers and storage | free now; a low paid plan if traffic grows |
| Forecast data commercial plan | only if you add ads, purchases or a subscription; price not checked |
| LLC and accountant | optional until you earn money |

## A realistic order and timeline

These are estimates for part-time work, not promises.

1. **Weeks 1 to 2:** decisions, accounts, name and domain, privacy policy draft. Start the paperwork that has waiting
   periods (Apple enrollment, the 12 testers) early.
2. **Weeks 3 to 8:** build the app and push notifications, test in the simulator and on your phone.
3. **Weeks 8 to 10:** TestFlight and the Google closed test run at the same time. The 14-day Google clock sets the
   minimum.
4. **Weeks 10 to 12:** listings, review notes, submit, fix anything the reviewers raise.

## What I would do first

1. Make the Phase 0 decisions, especially free versus paid and the build approach.
2. Check the name "Swell Check" and register a domain.
3. Start the Apple enrollment and the Play Console account.
4. While those wait, I build the privacy policy page and a simple prototype app reading `latest.json`, so you can hold
   it on your phone before spending more time.
