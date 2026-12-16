"""The web address appears in a few places that cannot import each other (the Python site, the Worker, the
phone app). These tests keep them in step, and keep the Worker's list of allowed websites in step with the
site, which is what stops My alerts and the feedback form working on a new address."""
import os
import re
import unittest
from urllib.parse import urlparse

import config

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD_ORIGIN = "https://colinwehmann-wq.github.io"


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()


def origin(url):
    p = urlparse(url)
    return "%s://%s" % (p.scheme, p.netloc)


def allowed_origins():
    m = re.search(r'^ALLOWED_ORIGINS\s*=\s*"([^"]*)"', read("worker", "wrangler.toml"), re.M)
    assert m, "ALLOWED_ORIGINS not found in worker/wrangler.toml"
    return [s.strip() for s in m.group(1).split(",") if s.strip()]


class SiteAddress(unittest.TestCase):
    def test_site_url_is_the_root_of_a_domain(self):
        p = urlparse(config.SITE_URL)
        self.assertEqual(p.scheme, "https")
        self.assertEqual(p.path, "", "SITE_URL is served from the root of its own domain: no sub-folder, no trailing slash")
        self.assertEqual(config.SITE_URL, "https://swellpeak.app")

    def test_worker_links_to_the_same_site(self):
        m = re.search(r'export const SITE_URL = "([^"]+)";', read("worker", "src", "snooze.js"))
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), config.SITE_URL)

    def test_phone_app_points_at_the_same_site(self):
        m = re.search(r"export const SITE_URL = '([^']+)';", read("app", "src", "data", "latest.ts"))
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), config.SITE_URL + "/")

    def test_phone_app_talks_to_the_same_profile_service_as_the_website(self):
        m = re.search(r"export const PROFILE_API = '([^']+)';", read("app", "src", "data", "profile.ts"))
        self.assertIsNotNone(m)
        self.assertEqual(m.group(1), config.PROFILES_API)

    def test_phone_app_reads_the_same_profile_id_shape_as_the_service(self):
        # The service accepts exactly 22 characters from A-Z a-z 0-9 _ - (worker/src/index.js); the app must agree.
        service = re.search(r"const ID_RE = (/[^/]+/)", read("worker", "src", "index.js"))
        app = re.search(r"export const ID_RE = (/[^/]+/)", read("app", "src", "data", "profile.ts"))
        self.assertIsNotNone(service)
        self.assertIsNotNone(app)
        self.assertEqual(app.group(1), service.group(1))


class WorkerAllowsTheSite(unittest.TestCase):
    def test_new_address_is_allowed_or_my_alerts_and_feedback_stop_working(self):
        self.assertIn(origin(config.SITE_URL), allowed_origins())

    def test_old_address_stays_allowed_during_the_move(self):
        # Take this out only after the old address has been redirecting for at least 30 days.
        self.assertIn(OLD_ORIGIN, allowed_origins())

    def test_only_known_sites_are_allowed(self):
        for o in allowed_origins():
            self.assertTrue(o.startswith("https://") or o.startswith("http://localhost:"), o)
            self.assertEqual(urlparse(o).path, "", o)


class PagesUseTheNewAddress(unittest.TestCase):
    def test_nothing_in_the_site_code_still_builds_old_github_io_links(self):
        for rel in (("config.py",), ("sitegen", "render.py"), ("sitegen", "build.py"), ("check.py",),
                    ("tools", "profile_alerts.py"), ("tools", "feedback_forward.py"),
                    ("worker", "src", "snooze.js"), ("worker", "src", "index.js")):
            self.assertNotIn("github.io", read(*rel), "/".join(rel))


if __name__ == "__main__":
    unittest.main()
