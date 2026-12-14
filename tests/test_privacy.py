"""The privacy page: it exists, is linked from every page and the sitemap, and its numbers match what the Worker really does.

If the Worker's retention or limits change, these fail, which is the prompt to update the page and its date.
"""
import os
import re
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import sitegen
from sitegen import render
from tests.test_breaks import ALL, NOW, payload_for_all
from tests.test_sitegen import make_inputs

TOKEN = "0123456789abcdef0123456789abcdef"


def worker_source(name):
    with open(os.path.join(ROOT, "worker", "src", name)) as f:
        return f.read()


def plain(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))


class PrivacyPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.payload = payload_for_all()
        cls.html = render.privacy_page(cls.payload)
        cls.text = plain(cls.html)

    def test_it_says_what_is_not_collected(self):
        self.assertIn("no accounts", self.text)
        self.assertIn("name, email, phone number or location", self.text)
        self.assertIn("no cookies", self.text)

    def test_it_names_every_outside_service_a_visit_or_alert_touches(self):
        for name in ("Cloudflare", "GitHub", "ntfy.sh", "US Geological Survey"):
            self.assertIn(name, self.text, name)

    def test_the_feedback_numbers_match_the_worker(self):
        feedback = worker_source("feedback.js")
        days = int(re.search(r"KEEP_SECONDS = (\d+) \* 24 \* 3600", feedback).group(1))
        note = int(re.search(r"MAX_NOTE = (\d+)", feedback).group(1))
        self.assertEqual(days, 180)                      # the page says "six months"
        self.assertIn("six months", self.text)
        self.assertIn("up to %d characters" % note, self.text)

    def test_the_address_hash_is_kept_about_an_hour(self):
        found = re.search(r"put\(key, String\(used \+ 1\), \{ expirationTtl: (\d+) \}", worker_source("index.js"))
        self.assertIsNotNone(found, "the hourly counter write moved; check what the page says about it")
        self.assertTrue(3600 <= int(found.group(1)) <= 3900)
        self.assertIn("about an hour", self.text)

    def test_it_is_dated_and_says_how_to_reach_the_owner(self):
        self.assertIn("Last updated %s" % render.PRIVACY_UPDATED, self.text)
        self.assertIn("/feedback/", self.html)

    def test_every_page_links_to_it(self):
        spot = self.payload["spots"][0]
        pages = {
            "home": render.index_page(self.payload), "breaks": render.breaks_page(self.payload),
            "break": render.spot_page(spot, self.payload), "map": render.map_page(self.payload),
            "alerts": render.profile_page(self.payload), "feedback": render.feedback_page(self.payload),
            "privacy": self.html, "404": render.not_found_page(self.payload),
        }
        for name, html in pages.items():
            self.assertIn("/privacy/", html, name)

    def test_the_counter_is_on_this_page_when_analytics_is_on(self):
        html = render.privacy_page(dict(self.payload, analytics_token=TOKEN))
        self.assertIn("static.cloudflareinsights.com/beacon.min.js", html)

    def test_the_site_build_writes_the_page_and_lists_it(self):
        with tempfile.TemporaryDirectory() as out:
            sitegen.build(make_inputs(NOW, spots=ALL), NOW, out)
            self.assertTrue(os.path.exists(os.path.join(out, "privacy", "index.html")))
            with open(os.path.join(out, "sitemap.xml")) as f:
                self.assertIn("/privacy/", f.read())


if __name__ == "__main__":
    unittest.main()
