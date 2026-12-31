# Editing a profile in the Swellpeak app: plan

Written 2026-12-16. A plan to review, not a build. Nothing in the app changes until you approve it.

## What this is

Today the app can **bring in** an existing My alerts profile and show it, and it can end a snooze. To change anything (the
breaks, the ideal conditions, the busy times) a person still has to go to the website. This plan is how to let them do it
inside the app.

It stays within what the website already does. Same fields, same limits, same four starting points. The point is that
someone with only the app never needs the website.

## What I found that shapes the plan

I read the website's form, the Worker's save rules and the app's current code. I have not run a save against the live
service, so everything below is from the code.

1. **A save replaces the whole profile.** `PUT /api/profile/:id` runs the request through the Worker's `clean()` and
   stores the result. Anything not in the request, or not a field `clean()` knows, is gone. So the app must send back
   everything it did not change, not just the fields on screen.
2. **The website's own save already throws two things away.** Its form always sends `overrides: {}` and never sends a
   `name`, so saving on the website erases both. The website has no control for either, so in practice they exist only
   on a profile made by hand through the service. Today that rarely matters, but it is a quiet data-loss path, and
   it is worth fixing (see decision 2).
3. **One thing I wrote is slightly wrong.** The app's My alerts screen says a break's own settings can be seen "on the
   website". The website cannot show them. I'll fix that wording in the first slice.
4. **The website rounds some values on the way through.** It snaps a swell direction to the nearest of 16 compass points
   and resets "top wind speed" to 12 when wind is set to "I don't mind". The app should not do that: a value the person
   did not touch should be saved exactly as it was.
5. **Limits the app must respect** (from `worker/src/validate.js` and `index.js`): at most 40 breaks and 14 busy times,
   a request under 8,192 bytes, height 0 to 30 ft, period 0 to 25 s, wind speed 0 to 40 kn, tide -3 to 8 ft, lead time
   30 to 240 minutes, at least 1 hour of good conditions. The Worker re-checks everything, so the app's checks are
   there to give friendly messages first.
6. **There is no check for two editors at once.** If someone edits on the website and in the app, the later save wins
   and the earlier one is lost without a word. The service does keep an `updated` time we can use.
7. **Every save is one write against the free plan's 1,000-writes-a-day allowance** (the Worker's own comment says so).
   So: a Save button, never saving as you type.

## What editing would cover

| Area | Controls | Same as the website? |
|---|---|---|
| Breaks | Pick from the 28, grouped by area, at least 1 | Yes |
| Ideal conditions | Swell height range, minimum period, wind (offshore, light, or any) with a top speed, swell direction window, tide range | Yes |
| Starting points | Beginner, Intermediate, Advanced, Longboard (set size, period and wind only) | Yes |
| Alert timing | How long before the peak (30, 60, 90, 120 or 180 min); only if it lasts 1, 2 or 3 hours; quiet hours | Yes |
| FOMO guard | Up to 14 busy times: days, start hour, end hour | Yes |

**Not in this version:** per-break settings (no screen for them anywhere), a profile name, **making a new profile** and
**deleting one**. Deleting stays on the website, and "Remove from this phone" only forgets it here.

Why no new profiles yet: a profile made in the app would have a private ntfy channel the person must subscribe to in
the ntfy app, because the app cannot send alerts itself until the developer accounts exist. Creating one is Phase 3
work, together with push. (Apple has a rule about letting people delete an account inside an app when the app lets them
create one. Whether an anonymous profile counts is a question for the guidelines at that point.)

## How it would work

**Safe saving.** The app keeps the profile exactly as the service sent it. Editing changes a copy, and saving merges
the changes into the original: only the controls a person touched change, and `name`, `overrides` and anything else
ride along untouched. A test proves the rule: load a profile, save with no edits, and the stored result must be
identical.

**Checking.** The app checks each field in plain words before sending (the same messages the website uses). If the
service still refuses, its list of problems is shown at the top of the screen.

**Screens.** An **Edit** button on My alerts opens one Edit screen with the sections above. Breaks open a list with
checkmarks. Numbers use minus and plus buttons with typed entry as a fallback. Days are tappable chips and hours are
picked from a short list. **Save** and **Discard** sit at the top, and going back with unsaved changes asks first. After
a save, My alerts shows what the service actually kept ("Saved"), and says so if anything was dropped.

**Two editors.** Before saving, the app fetches the profile again. If its `updated` time has changed since the person
started, it says "this profile was changed somewhere else" and offers to reload. A tiny gap remains between that
check and the save. Closing it fully needs a small Worker change: accept the `updated` time the app last saw and
answer 409 if it no longer matches. That is a Worker deploy, so it is decision 3.

**No new packages expected.** The controls are simple enough to build from what is installed. Before adding anything I
would check whether `@expo/ui`, already in the app, has usable pickers.

## Build order

Each step is its own branch and pull request, safe to merge alone. The Edit button only appears at step 2.

| Step | What | Rough size |
|---|---|---|
| 1 | **The safe model, no screens.** Keep the stored profile whole, convert it to and from form values, send a save, and add tests, including running everything the app builds through the Worker's real `clean()`. Fix the overrides wording and keep the `updated` time. | 1 session |
| 2 | **Edit screen: conditions and alert timing**, with starting points, Save and Discard, and the unsaved-changes prompt. First time the Edit button appears. | 1 to 2 sessions |
| 3 | **Breaks list.** | 1 session |
| 4 | **FOMO guard and quiet hours.** | 1 to 2 sessions |
| 5 | **Changed-elsewhere check** (and the optional Worker change), offline and timeout behaviour. | 1 session |
| 6 | **Accessibility pass** (screen reader labels, large text, 44-point touch targets), your phone test, docs. | 1 session |

About 6 to 8 working sessions, part-time. Steps 2 to 4 can be reordered.

## How I would test it

- **Contract tests (the important ones).** The app's tests import the Worker's actual `validate.js` and check that
  everything the app can build is accepted, and everything the website's rules reject is also rejected by the app.
  If the two drift apart, a test fails.
- **The no-edit rule.** Real-shaped profiles, including ones with a name and overrides, load and save with no edits and
  come back identical.
- **Each control's limits,** at and just past each edge (height 30 and 30.5, 14 and 15 busy times, and so on).
- **A look in the browser preview** against a stand-in service, as I did for the import screen, for layout and wording.
- **Your phone,** on a profile you are happy to change. Browsers cannot show some native behaviour, such as the
  unsaved-changes pop-up.

## Risks

| Risk | What reduces it |
|---|---|
| Saving wipes a field the screen does not show | Merge into the stored profile; the no-edit test |
| Two devices overwrite each other | Changed-elsewhere check; optional `updated` check in the Worker |
| Someone saves a profile that can never alert (no breaks, or a tiny height range) | At least one break is required, same as the website; I'd add a gentle warning on very narrow ranges |
| The app's rules drift from the Worker's | The contract tests above |
| Free-plan write allowance | Save button only; revisit the plan before launch |
| A bad save from a half-finished edit | Nothing is sent until Save, and the Worker validates again |

## What I need from you

1. **Scope.** Is the list above right for version 1 (everything the website edits, no names, no per-break settings, no
   new profiles, no deleting)? I recommend yes.
2. **Fix the website's save?** **Done 2026-12-16** (branch `website-save-keeps-hidden-fields`): a save now keeps the
   `name` and the per-break settings it does not show, and drops a break's settings only when that break is taken off the
   list. The page remembers the profile as the service last sent it, and `keepUnshown` merges it into what the form builds.
3. **Worker change for two editors?** Reject a save if the profile changed since it was loaded. It needs a Worker deploy.
   I recommend yes, at step 5.
4. **Starting points.** Include the four presets in the app? I recommend yes: new people should not face a blank form.

## What this does not do

It does not add push alerts, new profiles, or accounts, and it does not change what the alert job does with a profile.
It also does not make the website and the app the same screen: the app is built for a phone, the website is not
going away.
