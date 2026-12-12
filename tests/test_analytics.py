"""Site analytics: Cloudflare Web Analytics is loaded only when a valid token is configured, on every page, and the footer says so."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import config
from sitegen import render
from tests.test_breaks import payload_for_all

TOKEN = "0123456789abcdef0123456789abcdef"
BEACON = "static.cloudflareinsights.com/beacon.min.js"


def pages(payload):
    spot = payload["spots"][0]
    return {
        "home": render.index_page(payload),
        "breaks": render.breaks_page(payload),
        "break": render.spot_page(spot, payload),
        "map": render.map_page(payload),
        "alerts": render.profile_page(payload),
        "feedback": render.feedback_page(payload),
        "404": render.not_found_page(payload),
    }


class Analytics(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = payload_for_all()

    def test_no_token_means_nothing_is_loaded_and_the_footer_claims_nothing(self):
        for name, html in pages(dict(self.base, analytics_token="")).items():
            self.assertNotIn("cloudflare", html.lower().replace("cloudflare.com/web-analytics", ""), name)
            self.assertNotIn("counted with", html, name)

    def test_a_valid_token_loads_the_beacon_on_every_page(self):
        for name, html in pages(dict(self.base, analytics_token=TOKEN)).items():
            self.assertEqual(html.count(BEACON), 1, name)
            self.assertIn("data-cf-beacon='{\"token\": \"%s\"}'" % TOKEN, html, name)

    def test_the_footer_says_what_is_counted_whenever_it_is_on(self):
        html = render.index_page(dict(self.base, analytics_token=TOKEN))
        self.assertIn("Visits are counted with", html)
        self.assertIn("no cookies, no personal data", html)

    def test_a_malformed_token_is_ignored_so_it_can_never_inject_markup(self):
        for bad in ('x"><script>alert(1)</script>', "0123", TOKEN.upper(), TOKEN + "0", None, 5):
            html = render.index_page(dict(self.base, analytics_token=bad))
            self.assertNotIn(BEACON, html, repr(bad))
            self.assertNotIn("alert(1)", html, repr(bad))

    def test_the_configured_token_is_empty_or_32_hex_characters(self):
        self.assertRegex(config.ANALYTICS_TOKEN, r"^([0-9a-f]{32})?$")

    def test_the_built_payload_carries_the_configured_token(self):
        self.assertEqual(self.base["analytics_token"], config.ANALYTICS_TOKEN)


if __name__ == "__main__":
    unittest.main()
