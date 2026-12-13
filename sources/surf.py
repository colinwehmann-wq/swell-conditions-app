"""Surf height: a rough guess at how big the waves will look, from the swell height the site already shows.

The site's height is swell height, measured offshore (sources/evaluate.py). People ride the face of a breaking wave,
which is bigger. The two are tied together by the seafloor, so this is an estimate, not a measurement.

Calibration (tools/fit_surf_estimate.py): San Diego's National Weather Service surf forecasts for 2023 to 2025
(about 1,100 days) paired with the Torrey Pines buoy's swell height. The NWS surf height came out about 1.36 times
the swell height we estimate from the buoy's standard record, and 1.19 times the buoy's own measured swell height,
which is what the live site shows (its swell height is about 0.87 of that estimate). Tested on a held-out year, the
ratio was off by about half a foot on average, and adding the period did not help: the NWS numbers do not
follow the textbook rule that long-period swell breaks bigger (that rule, Komar-Gaughan, overshoots by about 1.3 ft).

What this cannot do: it is one county-wide number. A reef, a point and a beach break turn the same swell into
different surf, so a given break can run bigger or smaller. It is also the forecasters' view of surf, not a gauge.
"""
import math

SURF_PER_SWELL = 1.2          # surf height / the live swell height
SPREAD = (0.8, 1.2)           # the range shown: 88% of the days the NWS surf height fell inside it


def _round(x):
    return int(math.floor(x + 0.5))


def estimate(swell_ft):
    """Best single guess at surf height (ft), or None."""
    if swell_ft is None:
        return None
    return SURF_PER_SWELL * swell_ft


def surf_range(swell_ft):
    """(low, high) in whole feet, or None. At least a foot wide, never below 1 ft."""
    est = estimate(swell_ft)
    if est is None:
        return None
    lo = max(1, _round(est * SPREAD[0]))
    hi = max(lo + 1, _round(est * SPREAD[1]))
    return lo, hi


def range_text(swell_ft):
    """'4–6 ft', or '—' when there is no swell height."""
    r = surf_range(swell_ft)
    return "%d–%d ft" % r if r else "—"


def span_range(lo_swell_ft, hi_swell_ft):
    """The surf range covering a span of swell heights (a day's lowest to highest), or None."""
    a, b = surf_range(lo_swell_ft), surf_range(hi_swell_ft)
    if not a or not b:
        return None
    return a[0], b[1]


def span_text(lo_swell_ft, hi_swell_ft):
    r = span_range(lo_swell_ft, hi_swell_ft)
    if not r:
        return "—"
    return "%d ft" % r[0] if r[0] == r[1] else "%d–%d ft" % r
