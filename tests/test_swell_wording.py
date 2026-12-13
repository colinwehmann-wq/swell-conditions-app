"""Every height on the site and in alerts is swell height (offshore, from the buoy or the model), never the face of the
wave, and the wording says so. These tests keep the labels from drifting back to a bare "Size" or "Wave height"."""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sitegen import render
from tests.test_breaks import payload_for_all


class SwellWording(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.payload = payload_for_all()
        cls.spot = render.spot_page(cls.payload["spots"][0], cls.payload)
        cls.home = render.index_page(cls.payload)
        cls.alerts = render.profile_page(cls.payload)

    def test_the_break_page_shows_surf_and_swell_height_with_a_plain_note(self):
        self.assertIn("<dt>Surf (est.)</dt>", self.spot)
        self.assertIn("<dt>Swell height</dt>", self.spot)
        self.assertNotIn("<dt>Size</dt>", self.spot)
        self.assertRegex(self.spot, r"<dt>Surf \(est\.\)</dt><dd>\d+–\d+ ft</dd>")
        self.assertIn("Swell height is measured offshore, not the face of the wave you ride.", self.spot)
        self.assertIn("Surf is our estimate", self.spot)

    def test_the_hourly_table_and_tooltips_say_swell(self):
        self.assertIn('<th scope="col">Swell height</th>', self.spot)
        self.assertIn('<th scope="col">Surf (est.)</th>', self.spot)
        self.assertNotIn('<th scope="col">Size</th>', self.spot)
        self.assertRegex(self.spot, r'data-tip="[^"]*Surf about \d+–\d+ ft\|[^"]*\d ft swell at \d+ s')
        self.assertRegex(self.spot, r'aria-label="[^"]*surf about \d+–\d+ ft from a [\d.]+ ft swell at \d+ s')

    def test_the_week_grid_says_surf_height_range(self):
        self.assertIn("expected surf height range", self.home)
        self.assertRegex(self.home, r'data-tip="[^"]*Surf about \d+–\d+ ft · peak ~')

    def test_the_home_page_explains_swell_height_versus_wave_face(self):
        self.assertIn("<h3>Swell height, not wave face</h3>", self.home)
        self.assertIn("It is not the size of the wave you ride", self.home)
        self.assertIn("Surf is our estimate of that: swell height times about 1.2", self.home)
        self.assertIn("three years of the National Weather Service", self.home)
        self.assertIn("Swell height, period and direction come from live NOAA buoy readings.", self.home)
        self.assertNotIn("Wave size, period and direction", self.home)

    def test_what_a_break_likes_says_swell_height(self):
        self.assertRegex(self.spot, r"<strong>Swell height:</strong> about [\d.]+–[\d.]+ ft is ideal")
        self.assertNotIn("<strong>Size:</strong>", self.spot)

    def test_my_alerts_calls_it_swell_height_everywhere(self):
        self.assertIn("Swell height, from", self.alerts)
        self.assertIn("Swell height here is <strong>the height of the swell offshore</strong>", self.alerts)
        self.assertNotRegex(self.alerts, r"Wave height")
        js = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "sitegen", "assets", "profile.js")).read()
        self.assertNotRegex(js, r"[Ww]ave height")
        self.assertIn("swell height", js)

    def test_alerts_say_swell(self):
        from sources import profiles
        cfg = {"slug": "swamis", "name": "Swami's", "offshore_dir_deg": [40, 110]}
        import datetime
        tz = datetime.timezone(datetime.timedelta(hours=-7))
        t = datetime.datetime(2026, 10, 20, 8, tzinfo=tz)
        peak = {"time": t, "cond": (4.0, 14.0, 250, 3.0, 75, 2.5), "score": 80.0, "tide_state": "rising"}
        window = {"start": t, "end": t, "hours": 1, "peak": peak}
        _title, body = profiles.message("Swami's", window, cfg, t)
        self.assertIn("surf about 4–6 ft; 4.0 ft swell at 14 s", body)
        self.assertNotRegex(body, r"\d ft at \d")


if __name__ == "__main__":
    unittest.main()
