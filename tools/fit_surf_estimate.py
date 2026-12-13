#!/usr/bin/env python3
"""Fit the surf-height estimate: how big the surf is expected to look for a given offshore swell height and period.

  python3 -I tools/fit_surf_estimate.py --srf DIR            # DIR holds yearly NWS Surf Zone Forecast text files
  python3 -I tools/fit_surf_estimate.py --srf DIR --buoy 46224

The target is the National Weather Service San Diego's own "Surf Height" forecast for San Diego County (the
SRFSGX product), taken as the middle of each day's first forecast range. The archive is free from Iowa State's
Mesonet:  https://mesonet.agron.iastate.edu/cgi-bin/afos/retrieve.py?pil=SRFSGX&sdate=2023-01-01&edate=2024-01-01&limit=2000&fmt=text
It is not a measurement and it is county-wide, so this is a calibration to a regional reference, not the truth at any
one break. The predictor is the same swell height the site shows: the buoy's wave height times the swell share for
its dominant period (sources/climate.py), averaged over the morning-to-mid-afternoon hours (8 AM to 3 PM local).

Prints each candidate formula's error on a held-out year (fit on every year but the last, test on the last), then
the chosen one fitted on everything, with the width of the range to show. The result is copied into sources/surf.py.
"""
import argparse
import collections
import datetime
import glob
import math
import os
import re
import statistics as st
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))

from sources import climate  # noqa: E402
import build_benchmarks as bb  # noqa: E402

M_TO_FT = 3.28084


def nws_days(srf_dir):
    """{date: (lo, hi)} of San Diego County's surf height in the first forecast issued each day."""
    first = {}
    for path in sorted(glob.glob(os.path.join(srf_dir, "*.txt"))):
        with open(path, errors="replace") as f:
            text = f.read()
        for prod in re.split(r"\n(?=FZUS56 KSGX)", text):
            hdr = re.search(r"(\d{1,4}) (AM|PM) P[SD]T (\w{3}) (\w{3}) (\d+) (\d{4})", prod)
            blk = re.search(r"CAZ043-.*?(?=\n\$\$|\Z)", prod, re.S)
            if not (hdr and blk):
                continue
            try:
                date = datetime.date(int(hdr.group(6)), datetime.datetime.strptime(hdr.group(4), "%b").month, int(hdr.group(5)))
            except ValueError:
                continue
            hhmm = int(hdr.group(1))
            hour = (hhmm // 100 if hhmm >= 100 else hhmm) % 12 + (12 if hdr.group(2) == "PM" else 0)
            sm = re.search(r"Surf Height\.+(\d+)(?: to (\d+))? feet", blk.group(0))
            if sm and (date not in first or hour < first[date][0]):
                first[date] = (hour, int(sm.group(1)), int(sm.group(2) or sm.group(1)))
    return {d: (v[1], v[2]) for d, v in first.items()}


def buoy_days(cache, buoy, first_year, last_year):
    """{date: (swell ft, period s)}: the daytime average of the swell height the site would show."""
    waves = bb.load_waves(cache, buoy, first_year, last_year)
    per_day = collections.defaultdict(list)
    for t, (hs, dpd, _mwd) in waves.items():
        if 8 <= t.hour <= 15:
            per_day[t.date()].append((hs * M_TO_FT * climate.swell_fraction(dpd), dpd))
    return {d: (st.mean(x[0] for x in v), st.mean(x[1] for x in v)) for d, v in per_day.items() if len(v) >= 5}


def komar_gaughan(h_ft, t_s):
    """Breaker height (ft) from offshore wave height and period: 0.39 g^0.2 (T H^2)^0.4."""
    h = h_ft * 0.3048
    return 0.39 * 9.81 ** 0.2 * (t_s * h * h) ** 0.4 / 0.3048


def lstsq(rows, cols):
    """Ordinary least squares y ~ 1 + cols, by normal equations; rows are (x tuple, y)."""
    n = len(cols) + 1
    A = [[0.0] * n for _ in range(n)]
    b = [0.0] * n
    for x, y in rows:
        v = [1.0] + [f(*x) for f in cols]
        for i in range(n):
            b[i] += v[i] * y
            for j in range(n):
                A[i][j] += v[i] * v[j]
    for i in range(n):                                   # Gauss-Jordan
        p = max(range(i, n), key=lambda r: abs(A[r][i]))
        A[i], A[p], b[i], b[p] = A[p], A[i], b[p], b[i]
        d = A[i][i]
        A[i] = [a / d for a in A[i]]
        b[i] /= d
        for r in range(n):
            if r != i:
                k = A[r][i]
                A[r] = [a - k * c for a, c in zip(A[r], A[i])]
                b[r] -= k * b[i]
    return b


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--srf", required=True, help="folder of NWS SRFSGX yearly text files")
    ap.add_argument("--buoy", default="46225")
    ap.add_argument("--cache", default=os.path.join(ROOT, ".climate-cache"))
    args = ap.parse_args(argv)

    nws = nws_days(args.srf)
    this_year = datetime.date.today().year
    nws = {d: v for d, v in nws.items() if d.year < this_year}     # NOAA publishes a buoy's yearly record after the year ends
    years = sorted({d.year for d in nws})
    buoy = buoy_days(args.cache, args.buoy, years[0], years[-1])
    rows = [(d, buoy[d], (lo + hi) / 2.0, hi - lo) for d, (lo, hi) in sorted(nws.items()) if d in buoy and hi >= lo]
    # a forecast of 1-2 ft on a day the buoy shows a long-period swell is the forecaster's call, not noise to chase
    print("%d days with both an NWS surf height and a %s reading, %s to %s" % (len(rows), args.buoy, rows[0][0], rows[-1][0]))
    last = max(r[0].year for r in rows)
    train = [((r[1][0], r[1][1]), r[2]) for r in rows if r[0].year != last]
    test = [((r[1][0], r[1][1]), r[2]) for r in rows if r[0].year == last]
    print("fit on %d days (before %d), tested on %d days of %d\n" % (len(train), last, len(test), last))

    models = {
        "swell x ratio": (lambda c: (lambda h, t: c[0] * h), None),
        "swell, linear": ([lambda h, t: h], None),
        "swell + period": ([lambda h, t: h, lambda h, t: t], None),
        "swell + swell x period": ([lambda h, t: h, lambda h, t: h * t], None),
    }
    results = {}
    for name in ("swell x ratio", "swell, linear", "swell + period", "swell + swell x period"):
        if name == "swell x ratio":
            ratio = st.median(y / x[0] for x, y in train if x[0] > 0.5)
            predict = lambda h, t, r=ratio: r * h
            label = "surf = %.2f x swell" % ratio
        else:
            cols = models[name][0]
            coef = lstsq(train, cols)
            predict = lambda h, t, c=coef, cs=cols: c[0] + sum(ci * f(h, t) for ci, f in zip(c[1:], cs))
            label = "surf = " + " + ".join(["%.2f" % coef[0]] + ["%.3f x %s" % (c, n) for c, n in zip(coef[1:], {
                "swell, linear": ["swell"], "swell + period": ["swell", "period"],
                "swell + swell x period": ["swell", "swell*period"]}[name])])
        err = [y - predict(*x) for x, y in test]
        results[name] = (label, st.mean(abs(e) for e in err), st.mean(err))
        print("%-26s test MAE %.2f ft, bias %+.2f ft   %s" % (name, results[name][1], results[name][2], label))
    kg = [(y - komar_gaughan(x[0], x[1])) for x, y in test]
    print("%-26s test MAE %.2f ft, bias %+.2f ft   (the textbook formula, unscaled)" % ("Komar-Gaughan", st.mean(abs(e) for e in kg), st.mean(kg)))
    flat = st.mean(y for _x, y in train)
    print("%-26s test MAE %.2f ft   (always guess %.1f ft: the bar any formula has to beat)\n" % (
        "no model", st.mean(abs(y - flat) for _x, y in test), flat))

    everything = [((r[1][0], r[1][1]), r[2]) for r in rows]
    cols = models["swell + period"][0]
    coef = lstsq(everything, cols)
    pred = lambda h, t: coef[0] + coef[1] * h + coef[2] * t
    resid = sorted(y - pred(*x) for x, y in everything)
    q = lambda p: resid[min(len(resid) - 1, int(p * len(resid)))]
    print("swell + period fitted on all %d days: surf = %.3f + %.3f x swell + %.3f x period" % (len(everything), *coef))
    print("residual spread (ft): 10%% %+.2f, 25%% %+.2f, 75%% %+.2f, 90%% %+.2f" % (q(.10), q(.25), q(.75), q(.90)))
    print("\nswell ft by period s -> surf ft")
    print("        " + "".join("%7d s" % t for t in (8, 10, 12, 14, 16, 18)))
    for h in (1, 2, 3, 4, 5, 6, 8):
        print("%5.0f ft " % h + "".join("%9.1f" % pred(h, t) for t in (8, 10, 12, 14, 16, 18)))


if __name__ == "__main__":
    main()
