"""The surf-height estimate (sources/surf.py): a rough, county-wide guess at how big the waves look, from swell height."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sources import surf, words


class Estimate(unittest.TestCase):
    def test_no_swell_height_means_no_estimate(self):
        self.assertIsNone(surf.estimate(None))
        self.assertIsNone(surf.surf_range(None))
        self.assertEqual(surf.range_text(None), "—")
        self.assertEqual(surf.span_text(None, 3.0), "—")

    def test_surf_runs_about_a_fifth_bigger_than_the_swell(self):
        self.assertAlmostEqual(surf.estimate(4.0), 4.8)
        self.assertEqual(surf.surf_range(3.0), (3, 4))
        self.assertEqual(surf.surf_range(4.0), (4, 6))
        self.assertEqual(surf.surf_range(6.0), (6, 9))

    def test_the_range_is_whole_feet_at_least_a_foot_wide_and_never_below_one(self):
        for tenth in range(0, 121):
            lo, hi = surf.surf_range(tenth / 10.0)
            self.assertIsInstance(lo, int)
            self.assertIsInstance(hi, int)
            self.assertGreaterEqual(lo, 1)
            self.assertGreaterEqual(hi, lo + 1)

    def test_bigger_swell_never_gives_smaller_surf(self):
        prev = (0, 0)
        for tenth in range(0, 121):
            cur = surf.surf_range(tenth / 10.0)
            self.assertGreaterEqual(cur[0], prev[0])
            self.assertGreaterEqual(cur[1], prev[1])
            prev = cur

    def test_a_days_span_covers_its_smallest_and_biggest_hour(self):
        self.assertEqual(surf.span_range(2.0, 4.0), (2, 6))
        self.assertEqual(surf.span_text(2.0, 4.0), "2–6 ft")
        self.assertEqual(surf.span_text(0.5, 0.5), "1–2 ft")

    def test_the_period_does_not_change_it(self):
        # Against three years of NWS surf forecasts the period added nothing, so the estimate takes the height only.
        import inspect
        self.assertEqual(list(inspect.signature(surf.estimate).parameters), ["swell_ft"])


class Words(unittest.TestCase):
    def test_the_words_follow_the_estimated_surf_not_the_raw_swell(self):
        # 4 ft of swell is about 4.8 ft of surf: shoulder- to head-high, not chest-high.
        self.assertEqual(words.size_words(4.0), "shoulder- to head-high")
        self.assertEqual(words.size_words(3.0), "chest-high")
        self.assertEqual(words.size_words(None), "size unknown")

    def test_the_words_and_the_range_never_disagree_about_the_order(self):
        order = ["tiny (ankle-high)", "small (knee-high)", "waist-high", "chest-high", "shoulder- to head-high",
                 "head-high and bigger", "overhead", "well overhead — big"]
        last = 0
        for tenth in range(0, 150):
            i = order.index(words.size_words(tenth / 10.0))
            self.assertGreaterEqual(i, last)
            last = i


if __name__ == "__main__":
    unittest.main()
