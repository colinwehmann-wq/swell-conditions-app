"""The profile page: its form logic (sitegen/assets/profile.js, run under Node, skipped without it) and
the page the site generator makes for it."""
import json
import os
import re
import shutil
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import config
from sitegen import render

PROFILE_JS = os.path.join(ROOT, "sitegen", "assets", "profile.js")
NODE = shutil.which("node")

RUNNER = """
const P = require(process.argv[1]);
const input = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const out = {
  built: input.values.map(v => P.buildProfile(v)),
  valuesFromProfile: input.profiles.map(p => P.valuesFromProfile(p)),
  links: P.subscribeLinks('swell-abc'),
  ids: input.ids.map(i => P.validId(i)),
  nearest: input.degs.map(d => P.nearestDirection(d)),
  defaults: P.DEFAULTS,
  directions: P.DIRECTIONS.length,
  presets: Object.keys(P.PRESETS),
  applied: Object.keys(P.PRESETS).concat(['nonsense']).map(k => P.applyPreset(input.base || {}, k)),
  presetsBuilt: Object.keys(P.PRESETS).map(k => P.buildProfile(P.applyPreset(input.base || {}, k))),
  hours: [0, 1, 9, 11, 12, 13, 17, 23, 24].map(h => P.hourLabel(h)),
  kept: [[{alerts:{busy:[1,2]}},{alerts:{busy:[1,2]}}],[{alerts:{busy:[1]}},{alerts:{}}],[{alerts:{busy:[1]}},null],[{alerts:{busy:[]}},{alerts:{}}],[{alerts:{}},null],[{alerts:{busy:[1,2]}},{alerts:{busy:[1]}}]].map(a => P.busyKept(a[0], a[1])),
  dayNames: P.DAY_NAMES, maxBusy: P.MAX_BUSY, newBusy: P.NEW_BUSY,
  snooze: [[null, 0], ['', 0], ['junk', 0], ['2026-12-13T12:00:00.000Z', Date.parse('2026-12-12T18:00:00Z')],
           ['2026-12-13T12:00:00.000Z', Date.parse('2026-12-13T12:00:00Z')], ['2026-12-13T12:00:00.000Z', Date.parse('2026-12-14T00:00:00Z')]]
    .map(a => P.snoozeLabel(a[0], a[1])),
};
process.stdout.write(JSON.stringify(out));
"""

GOOD = {"breaks": ["swamis"], "height_min": "3", "height_max": "6", "period_min": "10", "wind": "offshore", "wind_max": "12",
        "dir_from": "", "dir_to": "", "tide_min": "", "tide_max": "", "lead_min": "60", "min_hours": "1",
        "quiet_on": False, "quiet_from": "22", "quiet_to": "4"}


def run(values=(), profiles=(), ids=(), degs=(), base=None):
    out = subprocess.run([NODE, "-e", RUNNER, PROFILE_JS],
                         input=json.dumps({"values": list(values), "profiles": list(profiles), "ids": list(ids), "degs": list(degs),
                                           "base": base or GOOD}),
                         capture_output=True, text=True, timeout=60, check=True)
    return json.loads(out.stdout)


# Runs the page's keepUnshown, then the Worker's own validator (worker/src/validate.js) over the result, so the two cannot drift.
KEEP_RUNNER = """
const P = require(process.argv[1]);
const input = JSON.parse(require('fs').readFileSync(0, 'utf8'));
import(process.argv[2]).then(({ clean }) => {
  const out = input.cases.map(c => {
    const before = JSON.stringify([c.built, c.stored]);
    const kept = P.keepUnshown(c.built, c.stored);
    const after = JSON.stringify([c.built, c.stored]);
    return { kept, untouched: before === after, cleaned: clean(kept), naive: clean(Object.assign({}, c.built, { overrides: (c.stored || {}).overrides })) };
  });
  process.stdout.write(JSON.stringify(out));
});
"""
VALIDATE_JS = os.path.join(ROOT, "worker", "src", "validate.js")


def keep(*cases):
    out = subprocess.run([NODE, "-e", KEEP_RUNNER, PROFILE_JS, VALIDATE_JS],
                         input=json.dumps({"cases": [{"built": b, "stored": st} for b, st in cases]}),
                         capture_output=True, text=True, timeout=60, check=True)
    return json.loads(out.stdout)


def built(breaks=("swamis", "windansea")):
    return run([dict(GOOD, breaks=list(breaks))])["built"][0]["profile"]


OVERRIDES = {"windansea": {"height_ft": [4, 8]}, "swamis": {"period_min_s": 12, "wind": "any"}}


@unittest.skipUnless(NODE, "Node is not installed")
class SavingKeepsWhatTheFormCannotShow(unittest.TestCase):
    """The service replaces the whole profile on a save, and the form has no control for a name or a break's own
    settings. A save used to erase both."""

    def test_the_name_and_break_settings_survive_a_save(self):
        r = keep((built(), {"name": "Colin", "overrides": OVERRIDES}))[0]
        self.assertEqual(r["kept"]["name"], "Colin")
        self.assertEqual(r["kept"]["overrides"], OVERRIDES)
        self.assertTrue(r["cleaned"]["ok"], r["cleaned"])
        self.assertEqual(r["cleaned"]["profile"]["name"], "Colin")
        self.assertEqual(r["cleaned"]["profile"]["overrides"]["windansea"], {"height_ft": [4, 8]})
        self.assertEqual(r["cleaned"]["profile"]["overrides"]["swamis"]["period_min_s"], 12)

    def test_what_the_form_does_change_is_not_overridden(self):
        r = keep((built(), {"name": "Colin", "overrides": OVERRIDES, "prefs": {"height_ft": [9, 9]}, "breaks": ["blacks"]}))[0]
        self.assertEqual(r["kept"]["breaks"], ["swamis", "windansea"])
        self.assertEqual(r["kept"]["prefs"]["height_ft"], [3, 6])

    def test_a_break_taken_off_the_list_loses_its_own_settings_so_the_service_accepts_the_save(self):
        r = keep((built(["swamis"]), {"overrides": OVERRIDES}))[0]
        self.assertEqual(list(r["kept"]["overrides"]), ["swamis"])
        self.assertTrue(r["cleaned"]["ok"], r["cleaned"])
        # the reason it matters: sending the old settings as they were is refused
        self.assertFalse(r["naive"]["ok"])
        self.assertTrue(any("not in this profile" in e for e in r["naive"]["errors"]), r["naive"])

    def test_a_new_profile_or_one_with_nothing_hidden_is_unchanged(self):
        for stored in (None, {}, {"name": "", "overrides": {}}):
            r = keep((built(), stored))[0]
            self.assertEqual(r["kept"]["overrides"], {})
            self.assertNotIn("name", r["kept"])
            self.assertTrue(r["cleaned"]["ok"])

    def test_odd_stored_values_are_ignored_not_trusted(self):
        for stored in ({"name": 7, "overrides": []}, {"name": None, "overrides": "x"}, "text", 5):
            r = keep((built(), stored))[0]
            self.assertEqual(r["kept"]["overrides"], {}, stored)
            self.assertNotIn("name", r["kept"], stored)

    def test_the_inputs_are_not_changed(self):
        self.assertTrue(keep((built(), {"name": "Colin", "overrides": OVERRIDES}))[0]["untouched"])


@unittest.skipUnless(NODE, "Node is not installed")
class FormLogic(unittest.TestCase):
    def build(self, **over):
        return run([dict(GOOD, **over)])["built"][0]

    def test_a_good_form_becomes_a_profile(self):
        p = self.build()["profile"]
        self.assertEqual(p["breaks"], ["swamis"])
        self.assertEqual(p["prefs"], {"height_ft": [3, 6], "period_min_s": 10, "wind": "offshore", "wind_max_kn": 12,
                                      "swell_dir_deg": None, "tide_ft": None})
        self.assertEqual(p["alerts"], {"lead_min": 60, "min_hours": 1, "quiet_from": None, "quiet_to": None, "busy": []})

    def test_no_break_picked(self):
        self.assertIn("Pick at least one break.", self.build(breaks=[])["errors"])

    def test_height_problems(self):
        self.assertTrue(any("bigger than the biggest" in e for e in self.build(height_min="9", height_max="3")["errors"]))
        self.assertTrue(any("smallest and biggest" in e for e in self.build(height_min="")["errors"]))
        self.assertTrue(any("0 and 30" in e for e in self.build(height_max="40")["errors"]))

    def test_period_and_wind_limits(self):
        self.assertTrue(any("period" in e for e in self.build(period_min="40")["errors"]))
        self.assertTrue(any("wind speed" in e for e in self.build(wind="light", wind_max="99")["errors"]))

    def test_wind_speed_is_ignored_when_wind_does_not_matter(self):
        p = self.build(wind="any", wind_max="")["profile"]
        self.assertEqual(p["prefs"]["wind"], "any")
        self.assertEqual(p["prefs"]["wind_max_kn"], 12)

    def test_direction_needs_both_ends_or_neither(self):
        self.assertTrue(any("both ends" in e for e in self.build(dir_from="202.5", dir_to="")["errors"]))
        self.assertEqual(self.build(dir_from="202.5", dir_to="292.5")["profile"]["prefs"]["swell_dir_deg"], [202.5, 292.5])

    def test_a_swell_window_may_wrap_past_north(self):
        self.assertEqual(self.build(dir_from="337.5", dir_to="22.5")["profile"]["prefs"]["swell_dir_deg"], [337.5, 22.5])

    def test_tide_needs_both_ends_or_neither_and_in_order(self):
        self.assertTrue(any("lowest and a highest" in e for e in self.build(tide_min="1")["errors"]))
        self.assertTrue(any("higher than" in e for e in self.build(tide_min="4", tide_max="1")["errors"]))
        self.assertEqual(self.build(tide_min="1", tide_max="4")["profile"]["prefs"]["tide_ft"], [1, 4])
        self.assertEqual(self.build(tide_min="-0.5", tide_max="2")["profile"]["prefs"]["tide_ft"], [-0.5, 2])

    def test_quiet_hours(self):
        a = self.build(quiet_on=True, quiet_from="22", quiet_to="4")["profile"]["alerts"]
        self.assertEqual((a["quiet_from"], a["quiet_to"]), (22, 4))
        self.assertTrue(any("Quiet hours" in e for e in self.build(quiet_on=True, quiet_from="5", quiet_to="5")["errors"]))
        # unticked: the hours in the boxes are not sent
        self.assertIsNone(self.build(quiet_on=False, quiet_from="22", quiet_to="4")["profile"]["alerts"]["quiet_from"])

    def test_lead_and_minimum_hours(self):
        a = self.build(lead_min="90", min_hours="2")["profile"]["alerts"]
        self.assertEqual((a["lead_min"], a["min_hours"]), (90, 2))

    def test_the_form_and_a_stored_profile_round_trip(self):
        built = self.build(breaks=["swamis", "windansea"], dir_from="202.5", dir_to="292.5", tide_min="1", tide_max="4",
                           quiet_on=True, lead_min="120", min_hours="3")["profile"]
        values = run(profiles=[built])["valuesFromProfile"][0]
        self.assertEqual(values["breaks"], ["swamis", "windansea"])
        self.assertEqual((values["dir_from"], values["dir_to"]), ("202.5", "292.5"))
        self.assertEqual((values["tide_min"], values["tide_max"]), ("1", "4"))
        self.assertEqual((values["lead_min"], values["min_hours"], values["quiet_on"]), ("120", "3", True))
        self.assertEqual(run([values])["built"][0]["profile"], built)

    # ---- the FOMO guard
    WORK = {"days": [0, 1, 2, 3, 4], "from": 9, "to": 17}

    def test_fomo_busy_times_become_part_of_the_alerts(self):
        got = self.build(busy=[self.WORK, {"days": [6, 5, 5], "from": 0, "to": 24}])["profile"]["alerts"]["busy"]
        self.assertEqual(got, [self.WORK, {"days": [5, 6], "from": 0, "to": 24}])      # days sorted and de-duplicated

    def test_fomo_no_busy_times_is_the_default(self):
        self.assertEqual(self.build()["profile"]["alerts"]["busy"], [])
        self.assertEqual(run()["defaults"]["busy"], [])

    def test_fomo_each_busy_time_needs_a_day_and_an_end_after_its_start(self):
        self.assertIn("Pick at least one day for each busy time, or remove it.", self.build(busy=[dict(self.WORK, days=[])])["errors"])
        for bad in ({"from": 17, "to": 9}, {"from": 9, "to": 9}, {"from": 9, "to": 25}, {"from": -1, "to": 5}, {"from": 24, "to": 24}):
            errors = self.build(busy=[dict(self.WORK, **bad)])["errors"]
            self.assertIn("Each busy time has to end after it starts, for example 9 AM until 5 PM.", errors, bad)

    def test_fomo_the_same_mistake_in_two_busy_times_is_reported_once(self):
        errors = self.build(busy=[dict(self.WORK, days=[]), dict(self.WORK, days=[])])["errors"]
        self.assertEqual(len(errors), 1)

    def test_fomo_there_is_a_limit_on_how_many_busy_times(self):
        run_max = run()["maxBusy"]
        self.assertEqual(run_max, 14)
        self.assertIn("more than 14", " ".join(self.build(busy=[self.WORK] * 15)["errors"]))
        self.assertNotIn("errors", self.build(busy=[self.WORK] * 14))

    def test_fomo_busy_times_survive_a_save_and_reload(self):
        built = self.build(busy=[self.WORK, {"days": [5], "from": 18, "to": 22}])["profile"]
        values = run(profiles=[built])["valuesFromProfile"][0]
        self.assertEqual(values["busy"], built["alerts"]["busy"])
        self.assertEqual(run([values])["built"][0]["profile"], built)

    def test_fomo_an_older_profile_with_no_busy_times_loads_with_none(self):
        old = {"breaks": ["swamis"], "prefs": {}, "alerts": {"lead_min": 60}}
        self.assertEqual(run(profiles=[old])["valuesFromProfile"][0]["busy"], [])

    def test_fomo_an_out_of_date_service_that_drops_busy_times_is_noticed(self):
        self.assertEqual(run()["kept"], [True, False, False, True, True, False])

    def test_fomo_hours_read_naturally_and_midnight_is_twelve_am(self):
        self.assertEqual(run()["hours"], ["12 AM", "1 AM", "9 AM", "11 AM", "12 PM", "1 PM", "5 PM", "11 PM", "12 AM"])
        self.assertEqual(run()["dayNames"], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
        self.assertEqual(run()["newBusy"], self.WORK)                    # "Add a busy time" starts as the work week

    def test_snooze_the_page_says_when_it_ends_in_pacific_time_and_only_while_it_lasts(self):
        # 12:00 UTC on 13 Dec is 4 AM PST on Sunday.
        self.assertEqual(run()["snooze"], ["", "", "", "Sun 4:00 AM", "", ""])

    def test_no_profile_gives_the_defaults(self):
        got = run(profiles=[None])["valuesFromProfile"][0]
        self.assertEqual(got, run()["defaults"])
        self.assertEqual(got["breaks"], [])
        self.assertEqual(got["wind"], "light")

    def test_nearest_compass_point_and_wraparound(self):
        self.assertEqual(run(degs=[200, 359, 1, 250])["nearest"], ["202.5", "0", "0", "247.5"])

    def test_subscribe_links(self):
        links = run()["links"]
        self.assertEqual(links["app"], "ntfy://ntfy.sh/swell-abc")
        self.assertEqual(links["web"], "https://ntfy.sh/swell-abc")

    def test_ids_are_checked_before_they_reach_the_server(self):
        got = run(ids=["22Tz2frOYx2WfOC1nmLZkQ", "short", "../../etc/passwd", None, "A" * 23])["ids"]
        self.assertEqual(got, [True, False, False, False, False])

    def test_four_presets_each_make_a_valid_profile(self):
        r = run()
        self.assertEqual(r["presets"], ["beginner", "intermediate", "advanced", "longboard"])
        for built in r["presetsBuilt"]:
            self.assertIn("profile", built, built)

    def test_a_preset_changes_size_period_and_wind_and_nothing_else(self):
        r = run(base=dict(GOOD, breaks=["swamis", "windansea"], dir_from="202.5", dir_to="292.5", tide_min="1", tide_max="4",
                          quiet_on=True, lead_min="120", min_hours="3"))
        for applied in r["applied"]:
            self.assertEqual(applied["breaks"], ["swamis", "windansea"])
            self.assertEqual((applied["dir_from"], applied["dir_to"], applied["tide_min"], applied["tide_max"]), ("202.5", "292.5", "1", "4"))
            self.assertEqual((applied["lead_min"], applied["min_hours"], applied["quiet_on"]), ("120", "3", True))

    def test_presets_are_ordered_by_ambition(self):
        a = dict(zip(["beginner", "intermediate", "advanced", "longboard"], run()["applied"]))
        self.assertLess(float(a["beginner"]["height_max"]), float(a["advanced"]["height_max"]))
        self.assertLess(float(a["beginner"]["period_min"]), float(a["advanced"]["period_min"]))
        self.assertEqual(a["advanced"]["wind"], "offshore")
        self.assertLessEqual(float(a["longboard"]["height_min"]), 2)           # longboarders want small days too

    def test_an_unknown_preset_changes_nothing(self):
        r = run()
        self.assertEqual(r["applied"][-1], GOOD)

    def test_sixteen_compass_points(self):
        self.assertEqual(run()["directions"], 16)


def page():
    breaks = [{"slug": s["slug"], "name": s["name"], "area": s["area"], "aliases": []} for s in config.SPOTS]
    return render.profile_page({"breaks": breaks, "spots": [], "site_url": config.SITE_URL, "repo_url": "https://example.test/repo",
                                "profiles_api": config.PROFILES_API, "sources": {"waves": "w", "tides": "t", "forecast": "f"}})


class ProfilePage(unittest.TestCase):
    def test_a_save_goes_through_keep_unshown_and_the_remembered_profile_is_cleared_on_delete(self):
        # The submit handler needs a browser, so check the wiring in the source: the profile sent on a save is the one
        # keepUnshown built, the busy-times check looks at what was sent, and a delete forgets the remembered profile.
        js = open(PROFILE_JS, encoding="utf-8").read()
        self.assertIn("var toSend = keepUnshown(built.profile, loaded);", js)
        self.assertIn("call('PUT', '/api/profile/' + id, toSend)", js)
        self.assertIn("call('POST', '/api/profile', toSend)", js)
        self.assertNotIn("built.profile)", js.replace("keepUnshown(built.profile, loaded)", "").replace("busyKept(built.profile", ""))
        self.assertIn("loaded = data.profile || null;", js)
        self.assertIn("id = null; topic = null; loaded = null; store(null);", js)

    def test_every_break_can_be_picked(self):
        html = page()
        for s in config.SPOTS:
            self.assertIn('name="break" value="%s"' % s["slug"], html)

    def test_it_knows_where_the_service_is(self):
        self.assertIn('data-api="%s"' % config.PROFILES_API, page())

    def test_the_form_fields_the_script_reads_exist(self):
        html = page()
        for name in ("height_min", "height_max", "period_min", "wind", "wind_max", "dir_from", "dir_to", "tide_min", "tide_max",
                     "lead_min", "min_hours", "quiet_on", "quiet_from", "quiet_to"):
            self.assertIn('name="%s"' % name, html, name)
        for hook in ("data-pf-save", "data-pf-delete", "data-pf-status", "data-pf-errors", "data-pf-saved", "data-pf-link",
                     "data-pf-topic", "data-pf-app", "data-pf-web", "data-pf-copy-link", "data-pf-copy-topic", "data-pf-test"):
            self.assertIn(hook, html, hook)

    def test_it_loads_its_script_and_is_in_the_nav(self):
        html = page()
        self.assertIn('assets/profile.js', html)
        self.assertIn('href="../profile/"', html)             # the header link, from a page one level down

    def test_direction_options_cover_the_compass(self):
        html = page()
        self.assertIn('<option value="">any direction</option>', html)
        for deg in ("0", "202.5", "292.5", "337.5"):
            self.assertIn('<option value="%s">' % deg, html)

    def test_quiet_hours_default_to_night(self):
        html = page()
        self.assertRegex(html, r'name="quiet_from">.*<option value="22" selected>10 PM</option>')
        self.assertRegex(html, r'name="quiet_to">.*<option value="4" selected>4 AM</option>')

    def test_every_page_has_a_my_alerts_button_that_is_not_in_the_hidden_menu(self):
        # The menu links are hidden on a phone, so the button has to sit outside them.
        for prefix, href in (("", "./profile/"), ("../", "../profile/"), ("../../", "../../profile/")):
            header = render._header(prefix)
            self.assertIn('class="top-cta" href="%s"' % href, header)
            nav = header[header.index('<nav'):header.index('</nav>')]
            self.assertNotIn("profile/", nav)
        self.assertIn("data-menu", render._header(""))

    def test_the_home_page_and_break_pages_point_to_it(self):
        import inspect
        self.assertIn('href="profile/"', inspect.getsource(render.index_page))
        self.assertIn('href="../../profile/"', inspect.getsource(render.spot_page))

    def test_the_phone_menu_script_and_styles_exist(self):
        with open(os.path.join(ROOT, "sitegen", "assets", "site.js")) as f:
            self.assertIn("data-menu", f.read())
        with open(os.path.join(ROOT, "sitegen", "assets", "style.css")) as f:
            css = f.read()
        self.assertIn(".nav.is-open", css)
        self.assertIn(".top-cta", css)

    def test_the_page_offers_presets_and_explains_the_height_numbers_and_what_is_stored(self):
        html = page()
        for key in ("beginner", "intermediate", "advanced", "longboard"):
            self.assertIn('data-preset="%s"' % key, html)
        self.assertIn("the height of the swell offshore", html)
        self.assertIn("What is stored", html)
        self.assertIn("No name, email or phone number", html)

    def test_fomo_the_page_has_the_guard_and_explains_it_in_plain_words(self):
        html = page()
        self.assertIn("FOMO guard", html)
        for hook in ("data-fomo-list", "data-fomo-add", "data-fomo-empty"):
            self.assertIn(hook, html, hook)
        self.assertIn("Nothing is sent while you", html)
        self.assertIn("Times are Pacific", html)

    def test_snooze_the_page_has_a_hidden_notice_with_a_resume_button(self):
        html = page()
        self.assertIn("data-pf-snooze", html)
        self.assertIn("data-pf-snooze-until", html)
        self.assertIn("data-pf-resume", html)
        self.assertRegex(html, r'<p class="pf-snooze" data-pf-snooze role="status" hidden>')
        css = open(os.path.join(ROOT, "sitegen", "assets", "style.css")).read()
        self.assertIn(".pf-snooze[hidden] { display: none; }", css)

    def test_snooze_the_script_resumes_through_the_owners_own_link_only(self):
        with open(PROFILE_JS) as f:
            js = f.read()
        self.assertIn("'DELETE', '/api/profile/' + id + '/snooze'", js)
        self.assertIn("Snooze until tomorrow", js)               # the test alert carries the button, so it can be tried

    def test_the_delete_button_stays_hidden_until_there_is_a_profile(self):
        css = open(os.path.join(ROOT, "sitegen", "assets", "style.css")).read()
        self.assertIn(".pf-actions .btn[hidden] { display: none; }", css)
        self.assertIn("data-pf-delete hidden", page())

    def test_the_script_never_uses_innerhtml(self):
        with open(PROFILE_JS) as f:
            self.assertIsNone(re.search(r"innerHTML|outerHTML|document\.write", f.read()))


if __name__ == "__main__":
    unittest.main()
