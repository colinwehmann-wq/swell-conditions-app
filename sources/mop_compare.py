"""Compare the CDIP MOP nearshore forecast with the wave model the app scores breaks with.

Reads the "mp" records `sources.verify` logs (see its docstring) and answers, break by break:
  - how do the two differ in size, period and direction? (they forecast the same hours)
  - how far was each from what the MOP nowcast later said the waves actually were?

The nowcast is MOP's own best reconstruction of the waves at that point, fed by the buoys, so it is a
fair stand-in for the truth but leans toward MOP. The real tie-breaker is a surfer's own sessions.
"""
import datetime
import statistics

from .skill import angle_diff
from .timeutil import UTC

M_TO_FT = 3.28084
TRUTH_TOLERANCE_MIN = 90       # a nowcast reading this close to a forecast hour counts as that hour
MIN_N = 8                      # fewer matched rows than this are shown but flagged as thin


def _t(text):
    return datetime.datetime.fromisoformat(text)


def _signed(a, b):
    """b - a around the circle, in (-180, 180]: positive means b is clockwise of a."""
    return angle_diff(b, a)


def rows(records):
    """Flat [{"slug", "site", "t", "lead", ...}] from the log's MOP records."""
    out = []
    for r in records:
        if r.get("k") != "mp":
            continue
        for row in r["rows"]:
            out.append(dict(row, slug=r["slug"], site=r["site"], issued=r["issued"]))
    return out


def _median(vals):
    return statistics.median(vals) if vals else None


def _mean(vals):
    return sum(vals) / len(vals) if vals else None


def difference(row_list, prefix="m"):
    """How a MOP file differs from the app's model over `row_list`: {n, size_ratio, period_diff_s, dir_diff_deg, dir_abs_deg}.
    `prefix` picks the file: "m" is CDIP's default forecast, "e" its ECMWF-driven one."""
    ratios = [r[prefix + "hs"] / r["ohs"] for r in row_list if r.get(prefix + "hs") is not None and (r.get("ohs") or 0) >= 0.2]
    periods = [r[prefix + "tp"] - r["osp"] for r in row_list if r.get(prefix + "tp") is not None and r.get("osp") is not None]
    dirs = [_signed(r["osd"], r[prefix + "dp"]) for r in row_list if r.get(prefix + "dp") is not None and r.get("osd") is not None]
    return {"n": sum(1 for r in row_list if r.get(prefix + "hs") is not None), "size_ratio": _median(ratios),
            "period_diff_s": _mean(periods), "dir_diff_deg": _mean(dirs),
            "dir_abs_deg": _mean([abs(d) for d in dirs]) if dirs else None}


def _nearest(truth, t):
    best = None
    for tr in truth:
        gap = abs((tr["time"] - t).total_seconds()) / 60.0
        if gap <= TRUTH_TOLERANCE_MIN and (best is None or gap < best[0]):
            best = (gap, tr)
    return best[1] if best else None


def errors(row_list, truth, now, keys=("mhs", "ohs")):
    """Mean absolute wave-height error of each of `keys` against the nowcast, over the rows already in the past
    that have every one of the keys (so the models are judged on the same hours): {"n": rows, "mae": {key: metres}}.
    `mae` is empty when there are no such rows."""
    errs = {k: [] for k in keys}
    n = 0
    for r in row_list:
        t = _t(r["t"]).astimezone(UTC)
        if t > now.astimezone(UTC) or any(r.get(k) is None for k in keys):
            continue
        tr = _nearest(truth, t)
        if tr is None or tr.get("hs") is None:
            continue
        n += 1
        for k in keys:
            errs[k].append(abs(r[k] - tr["hs"]))
    return {"n": n, "mae": {k: _mean(v) for k, v in errs.items()} if n else {}}


def by_break(records):
    out = {}
    for r in rows(records):
        out.setdefault(r["slug"], []).append(r)
    return out


def _f(v, fmt):
    return "–" if v is None else fmt % v


def _ft(m):
    return "–" if m is None else "%.1f ft" % (m * M_TO_FT)


NOTE = ("Same hours, daylight only. Size is the MOP's wave height divided by the app model's (1.00 = same); "
        "period and direction are MOP minus the app model (direction: + is clockwise). "
        "Error is mean absolute wave-height error against the MOP nowcast, in feet (the nowcast leans toward MOP). "
        "Two differences are expected and are not errors: MOP gives the *peak* period where the app model gives the "
        "swell's mean period (so MOP reads longer), and MOP's direction is measured nearshore, after the swell has "
        "bent toward the beach.")


def format_report(records, truth_by_site=None, now=None):
    """Markdown. The first table is CDIP's default forecast against the app's model for every logged break; the
    second, once the ECMWF-driven forecast has been logged, puts both CDIP forecasts and the app model side by
    side on the same hours. `truth_by_site` is {site: nowcast rows}; without it the error columns are blank."""
    groups = by_break(records)
    if not groups:
        return "## CDIP MOP vs the app's model\n\nNo MOP records logged yet.\n"
    now = now or datetime.datetime.now(UTC)
    truth = truth_by_site or {}
    lines = ["## CDIP MOP vs the app's model", "", NOTE, "",
             "### CDIP default forecast", "",
             "| Break | Rows | Size ratio | Period diff | Dir diff | Dir off by | Error: MOP | Error: app | Past rows |",
             "|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for slug in sorted(groups):
        rl = groups[slug]
        d = difference(rl)
        err = errors(rl, truth.get(rl[0]["site"], []), now)
        flag = " (thin)" if d["n"] < MIN_N else ""
        lines.append("| %s%s | %d | %s | %s | %s | %s | %s | %s | %d |" % (
            slug, flag, d["n"], _f(d["size_ratio"], "%.2f"), _f(d["period_diff_s"], "%+.1f s"),
            _f(d["dir_diff_deg"], "%+.0f°"), _f(d["dir_abs_deg"], "%.0f°"),
            _ft(err["mae"].get("mhs")), _ft(err["mae"].get("ohs")), err["n"]))

    with_e = {slug: [r for r in rl if r.get("ehs") is not None] for slug, rl in groups.items()}
    with_e = {slug: rl for slug, rl in with_e.items() if rl}
    if with_e:
        lines += ["", "### CDIP default vs ECMWF-driven forecast vs the app, on the hours all three exist", "",
                  "| Break | Rows | Size: default | Size: ECMWF | Error: default | Error: ECMWF | Error: app | Past rows |",
                  "|---|---:|---:|---:|---:|---:|---:|---:|"]
        for slug in sorted(with_e):
            rl = with_e[slug]
            both = [r for r in rl if r.get("mhs") is not None]
            err = errors(rl, truth.get(rl[0]["site"], []), now, keys=("mhs", "ehs", "ohs"))
            flag = " (thin)" if len(rl) < MIN_N else ""
            lines.append("| %s%s | %d | %s | %s | %s | %s | %s | %d |" % (
                slug, flag, len(rl), _f(difference(both)["size_ratio"], "%.2f"), _f(difference(rl, "e")["size_ratio"], "%.2f"),
                _ft(err["mae"].get("mhs")), _ft(err["mae"].get("ehs")), _ft(err["mae"].get("ohs")), err["n"]))
    return "\n".join(lines) + "\n"
