"""
Surf-check configuration.

Edit SPOTS to add/remove breaks or tune what "ideal" means for each one.
  - Heights are in FEET, periods in SECONDS.
  - Directions are COMPASS DEGREES the swell/wind comes FROM
    (0 = N, 90 = E, 180 = S, 270 = W).
  - A direction window [lo, hi] is an arc and may wrap past 360
    (e.g. [340, 20] spans NNW through N to NNE).

Any key in DEFAULTS can be overridden per spot.
"""

import json
import os

TIMEZONE = "America/Los_Angeles"

# Local wall-clock times the checker runs. Used only to answer "is a good window
# coming before the next check?" — it doesn't have to line up exactly with the
# GitHub Actions cron, a rough picture of the gaps is enough.
CHECK_TIMES = ["05:00", "06:00", "07:00", "10:30", "15:00", "16:00"]

# Days of forecast to pull. One more than the 7-day outlook shows, so there are still
# seven full days to show when today has already gone dark.
FORECAST_DAYS = 8
OUTLOOK_DAYS = 7

# --- public website + opt-in notifications ----------------------------------------
# Visitors subscribe to a public ntfy topic per spot. ntfy topics are not
# password-protected, so anyone who knows the name can read *and post* — the random
# suffix just keeps names from colliding with other people's topics.
# No trailing slash and no sub-folder: the site is served from the root of its own domain.
SITE_URL = "https://swellpeak.app"
# Where the profile service (worker/) lives. The address is public; reading every profile needs a key.
PROFILES_API = "https://swell-profiles.swellcheck.workers.dev"

# Cloudflare Web Analytics site token (32 hex characters; a public ID, not a secret). It counts page
# views with no cookies and no personal data; empty means the site loads no analytics at all.
ANALYTICS_TOKEN = "a86efbb2343645cbae6badb3b62262b5"
PUBLIC_TOPIC_BASE = "swellcheck-nc"
PUBLIC_TOPIC_SUFFIX = "ed10f8"


def public_topic(slug):
    """Public ntfy topic for a spot slug (or "daily" for the morning digest)."""
    return "%s-%s-%s" % (PUBLIC_TOPIC_BASE, slug, PUBLIC_TOPIC_SUFFIX)

DEFAULTS = {
    # Significant wave height (ft). Outside `ok` = no-go; inside `ideal` = full marks.
    "height_ok_ft":     [2.5, 9.0],
    "height_ideal_ft":  [3.5, 6.5],

    # Primary swell period (s).
    "period_min_s":     8.0,
    "period_ideal_s":   13.0,

    # Swell direction arc the break actually receives.
    "swell_dir_deg":    [190, 315],

    # Wind. Coming FROM `offshore_dir_deg` grooms the face regardless of speed.
    # Otherwise light is best; at/above `wind_max_kn` it's blown out.
    "offshore_dir_deg": [40, 110],   # E / NE
    "wind_ideal_kn":    6.0,
    "wind_max_kn":      12.0,

    # Tide (ft, MLLW). `ok` = surfable, `ideal` = prime.
    "tide_ok_ft":       [0.5, 5.0],
    "tide_ideal_ft":    [1.5, 4.0],

    # Score 0-100 at/above which the spot is a GO and worth a push.
    "alert_score_min":  70,

    # NOAA CO-OPS tide station (9410230 = La Jolla; tide is ~identical up the
    # North County coast, offsets of only a couple of minutes).
    "tide_station":     "9410230",

    # NDBC buoys, best first. The evaluator uses the first one returning fresh data.
    "buoys":            ["46224"],   # Oceanside Offshore

    # "mine" = one of the owner's own breaks: only these send to the private phone topic and
    # appear in the private digest. Every break still gets its own public opt-in topic.
    "mine":             False,

    # Other names people search by ("15th street", "swamis"). Lower-case, no punctuation needed.
    "aliases":          [],
}

# How many breaks the home page shows, ranked best-first across the whole county.
HOME_COUNT = 5

# Offshore buoys, one per stretch of coast. Nearshore buoys (Leucadia, Del Mar, Scripps...) read
# lower and from a different angle because the swell has already bent on its way in, and the
# thresholds in DEFAULTS assume an offshore reading, so they are deliberately not used.
BUOY_NORTH = ["46224", "46225"]      # Oceanside Offshore, then Torrey Pines Outer
BUOY_CENTRAL = ["46225", "46224"]    # Torrey Pines Outer (Encinitas to La Jolla)
BUOY_SOUTH = ["46258", "46225"]      # Mission Bay West (Pacific Beach to Point Loma)
BUOY_BORDER = ["46232", "46258"]     # Point Loma South (Coronado to the border)

SPOTS = [
    {
        "name": "Swami's",
        "slug": "swamis",
        "mine": True,
        "aliases": ["swamis", "swami", "self realization"],
        "area": "Encinitas",
        "lat": 33.0361, "lon": -117.2925,
        "buoys": ["46224", "46225"],
        "swell_dir_deg": [190, 315],
        "tide_ideal_ft": [1.5, 4.5],     # reef holds shape better on the push
        "tide_ok_ft":    [0.5, 5.5],
        "notes": "Right-hand reef point with a long wall on west to northwest swell; south and southwest are softer. Best with light east wind, and it holds its shape as it gets bigger. Crowded when it's good, and the lot fills early.",
    },
    {
        "name": "Grandview",
        "slug": "grandview",
        "mine": True,
        "aliases": ["grandview surf beach"],
        "area": "Leucadia",
        "lat": 33.0581, "lon": -117.3012,
        "buoys": ["46224", "46225"],
        "swell_dir_deg": [185, 315],
        "tide_ideal_ft": [1.5, 3.5],
        "notes": "Reefy peaks that favor southwest swell, though south and west work too. Light on weekdays and busy on weekends. Gets shifty when it's overhead.",
    },
    {
        "name": "Beacon's",
        "slug": "beacons",
        "mine": True,
        "aliases": ["beacons", "beacon"],
        "area": "Leucadia",
        "lat": 33.0518, "lon": -117.2991,
        "buoys": ["46224", "46225"],
        "swell_dir_deg": [195, 315],
        "tide_ideal_ft": [1.5, 4.0],
        "notes": "Beach break with a reef section, best on a west or northwest swell from about 3 ft up to a foot or two overhead. The bluff trail is steep, and the lineup stays busy.",
    },
    {
        "name": "Blacks",
        "slug": "blacks",
        "mine": True,
        "aliases": ["black's", "blacks beach", "torrey pines glider port"],
        "area": "La Jolla",
        "lat": 32.8887, "lon": -117.2523,
        "buoys": ["46225", "46224"],
        "swell_dir_deg": [180, 320],     # canyon focuses nearly everything
        "tide_ideal_ft": [1.0, 3.0],
        "tide_ok_ft":    [-0.5, 4.5],
        "period_ideal_s": 14.0,
        "height_ok_ft": [2.5, 15],     # the canyon makes it work well past 9 ft
        "height_ideal_ft": [3.5, 8],     # bigger than the default; the canyon adds size
        "notes": "Powerful, hollow beach break shaped by the offshore canyon, best on west swell and able to handle very large days. Competitive lineup, and the walk in is cut off at high tide.",
    },
    {
        "name": "Oceanside Harbor",
        "slug": "oceanside",
        "mine": True,
        "aliases": ["oside", "harbor", "oceanside harbor"],
        "area": "Oceanside",
        "lat": 33.2049, "lon": -117.3936,
        "buoys": ["46224"],
        "swell_dir_deg": [200, 290],     # jetty favors more W in the swell
        "tide_ideal_ft": [0.5, 4],
        "tide_ok_ft":    [-0.5, 5],
        "notes": "Sandbar waves on both sides of the south jetty, best on west to northwest swell with northeast wind. The jetty shades some northwest wind and swell. Skip the water for a few days after heavy rain.",
    },

    # ---- the rest of the county, north to south --------------------------------------------
    # Coordinates are the beach (OpenStreetMap) so the forecast is for the right stretch of
    # coast; the wave model's grid is 8-25 km, so a few hundred metres never changes the answer.
    # Anything not overridden below takes DEFAULTS. These are starting points, not gospel:
    # tune height / tide / swell window here as you learn each break.
    {
        "name": "Oceanside Pier", "slug": "oceanside-pier", "area": "Oceanside",
        "aliases": ["oside pier", "oceanside city beach"],
        "lat": 33.1942, "lon": -117.3846, "buoys": BUOY_NORTH,
        "swell_dir_deg": [200, 300],
        "tide_ideal_ft": [0.5, 3.0], "tide_ok_ft": [-0.5, 4.5],
        "notes": "Sandbar peaks on both sides of the pier that shift with the sand. Best on west-southwest swell with northeast wind, and it works at most tides. The biggest crowd in town, with rips near the pilings.",
    },
    {
        "name": "Buccaneer Beach", "slug": "buccaneer", "area": "Oceanside",
        "aliases": ["buc", "south oceanside"],
        "lat": 33.1814, "lon": -117.3733, "buoys": BUOY_NORTH,
        "swell_dir_deg": [195, 300],
        "tide_ideal_ft": [0.5, 3.0], "tide_ok_ft": [-0.5, 4.5],
        "notes": "Small beach just south of the pier, with a lifeguard tower and a mellow, learner-friendly feel; usually quieter than the pier. Surf-specific information is thin for this spot, so treat its ratings as a rough guide.",
    },
    {
        "name": "Tamarack", "slug": "tamarack", "area": "Carlsbad",
        "aliases": ["tamarack beach", "carlsbad"],
        "lat": 33.1507, "lon": -117.3483, "buoys": BUOY_NORTH,
        "swell_dir_deg": [190, 310],
        "tide_ideal_ft": [1.0, 3.5],
        "notes": "Sand and boulder beach break with lefts and rights, plus a decent right sandbar by the warm-water jetty. Best on west or southwest swell with northeast wind. Rips and rocks are the hazards; parking, a lifeguard and showers are close by.",
    },
    {
        "name": "Ponto", "slug": "ponto", "area": "Carlsbad",
        "aliases": ["south ponto", "south carlsbad", "ponto jetty"],
        "lat": 33.0844, "lon": -117.3123, "buoys": BUOY_NORTH,
        "swell_dir_deg": [195, 310],
        "notes": "Exposed sand beach break with lefts and rights, fairly consistent but often small. West to southwest swell and east or northeast wind are best, usually at low to mid tide. Crowded, and the water is poor after big rain.",
    },
    {
        "name": "Moonlight Beach", "slug": "moonlight", "area": "Encinitas",
        "aliases": ["moonlight", "d street"],
        "lat": 33.0483, "lon": -117.2951, "buoys": BUOY_CENTRAL,
        "height_ideal_ft": [2.5, 5.5],
        "notes": "Mellow beach break that is gentle when small and more demanding as the swell builds, so it's popular with learners. Best on southwest swell and a rising mid tide: too low it closes out, too high it goes soft. Very crowded.",
    },
    {
        "name": "D Street", "slug": "d-street", "area": "Encinitas",
        "aliases": ["d st", "boneyard", "boneyards"],
        "lat": 33.0456, "lon": -117.2974, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [195, 310],
        "notes": "Short sand beach break with lefts and rights that sometimes holds waves when nearby breaks are flat. Best on a rising mid tide with southwest swell and east wind. Crowded on weekends, with rips and shallow bars at low tide.",
    },
    {
        "name": "Cardiff Reef", "slug": "cardiff", "area": "Cardiff",
        "aliases": ["cardiff", "cardiff by the sea", "seaside", "seaside reef"],
        "lat": 33.0105, "lon": -117.2796, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [200, 310],
        "tide_ideal_ft": [1.5, 4.5], "tide_ok_ft": [0.5, 5.5],
        "notes": "Reef break that is almost always surfable and always crowded. Best on west-northwest swell with east wind, and it works across most tides, usually better rising. Pay lot right in front.",
    },
    {
        # In front of the San Elijo State Beach campground, between Swami's and Cardiff Reef. Position and conditions are from
        # the spot guides at mondo.surf and surfnerd.com (swell window 182-303 degrees, NE-E offshore, low to mid tide).
        "name": "Pipes", "slug": "pipes", "area": "Cardiff",
        "aliases": ["pipes", "san elijo", "san elijo state beach", "san elijo campground", "campgrounds", "pipes cardiff"],
        "lat": 33.0246, "lon": -117.2888, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [190, 305],
        "height_ok_ft": [2.5, 8.0], "height_ideal_ft": [3.0, 6.0],
        "tide_ideal_ft": [0.5, 3.5], "tide_ok_ft": [-0.5, 4.5],
        "notes": "Reef and rock between Swami's and Cardiff. A dependable left with a wall, and rights on bigger days. Best on west to northwest swell with an east-northeast wind, usually on a rising low-to-mid tide. Moderate crowd and a reserved lineup.",
    },
    {
        "name": "Fletcher Cove", "slug": "fletcher-cove", "area": "Solana Beach",
        "aliases": ["fletchers", "tabletops", "solana beach", "solana"],
        "lat": 32.9914, "lon": -117.2739, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [200, 310],
        "notes": "Reef and sand around Fletcher Cove, with Tabletops just to the north. It only works some of the time: best on southwest swell and a mid tide with east wind, and often crowded when it's on.",
    },
    {
        "name": "Del Mar", "slug": "del-mar", "area": "Del Mar",
        "aliases": ["15th street", "dog beach", "del mar dog beach"],
        "lat": 32.9735, "lon": -117.2699, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [200, 315],
        "tide_ideal_ft": [0.5, 4], "tide_ok_ft": [-0.5, 5.0],
        "notes": "Beach break up and down the shore, with the left reef at 15th Street the main draw. Best on southwest to west-southwest swell with east wind. Any tide works and rising is usually better; the reef holds when the beaches close out.",
    },
    {
        "name": "Torrey Pines", "slug": "torrey-pines", "area": "Torrey Pines",
        "aliases": ["torrey pines state beach", "torrey pines state reserve", "flat rock"],
        "lat": 32.9314, "lon": -117.2621, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [220, 320],
        "height_ideal_ft": [3.0, 6.0], "tide_ideal_ft": [1, 4], "tide_ok_ft": [-0.5, 5],
        "notes": "Long open beach break, best in winter on west-northwest swell with east wind. It starts working under 3 ft and holds past 6 ft. Tide advice varies from mid to high. Quiet on weekdays.",
    },
    {
        "name": "Scripps Pier", "slug": "scripps-pier", "area": "La Jolla",
        "aliases": ["scripps", "la jolla scripps", "the canyon"],
        "lat": 32.8667, "lon": -117.2543, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [215, 320],
        "tide_ideal_ft": [0.5, 3.5], "tide_ok_ft": [-0.5, 5.0],
        "notes": "Sits at the head of Scripps Canyon, which pulls in almost any swell with some west in it and is best on northwest swell. South of the pier is usually better, with rights along the pilings. Mid tide is best, but it works on most tides. Heavy crowds in summer.",
    },
    {
        "name": "La Jolla Shores", "slug": "la-jolla-shores", "area": "La Jolla",
        "aliases": ["shores", "the shores"],
        "lat": 32.8614, "lon": -117.2553, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [170, 270],
        "height_ok_ft": [1.5, 7.0], "height_ideal_ft": [2.0, 4.0],
        "period_ideal_s": 12.0,
        "notes": "Soft, gentle waves over sand: the mellowest water in San Diego in summer and a good place to learn. Works best on small south and southwest swell. Busy with learners and families in summer.",
    },
    {
        "name": "Windansea", "slug": "windansea", "area": "La Jolla",
        "aliases": ["windansea beach", "wind and sea", "wind n sea"],
        "lat": 32.8315, "lon": -117.2809, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [180, 275],
        "height_ok_ft": [2.5, 12.0], "height_ideal_ft": [3.0, 6.5],
        "tide_ideal_ft": [1.5, 4.5], "tide_ok_ft": [0.5, 6],
        "notes": "Reef with a thick peak, a long right and a shorter, hollower left, and both can hold real size. Best on southwest swell, with a secondary west swell, east wind and a mid tide, though it works at most tides.",
    },
    {
        "name": "Bird Rock", "slug": "bird-rock", "area": "La Jolla",
        "aliases": ["birdrock", "bird rock reef"],
        "lat": 32.8140, "lon": -117.2745, "buoys": BUOY_CENTRAL,
        "swell_dir_deg": [200, 300],
        "tide_ideal_ft": [0.5, 3],
        "height_ok_ft": [2.5, 12],     # holds to about 12 ft
        "tide_ok_ft": [-0.5, 4.5],
        "notes": "Rocky reef that works only now and then. It needs a bit of size, around 3 to 5 ft, and holds up to about 12 ft. Best at low to mid tide with northeast wind. Watch the rocks, and expect a crowd.",
    },
    {
        "name": "Tourmaline", "slug": "tourmaline", "area": "Pacific Beach",
        "aliases": ["tourmaline surfing park", "tourmaline surf park", "law street"],
        "lat": 32.8041, "lon": -117.2615, "buoys": BUOY_SOUTH,
        "swell_dir_deg": [200, 310],
        "height_ok_ft": [1.5, 7.0], "height_ideal_ft": [2.0, 4.5],
        "tide_ideal_ft": [1.5, 4.5], "tide_ok_ft": [0.5, 5.5],
        "notes": "Long, forgiving walls that suit longboards, though it is often small. Best on southwest swell with northeast wind; even a light onshore wind spoils it. Busy when it's on.",
    },
    {
        "name": "Pacific Beach", "slug": "pacific-beach", "area": "Pacific Beach",
        "aliases": ["pb", "crystal pier", "garnet", "pb pier"],
        "lat": 32.7961, "lon": -117.2575, "buoys": BUOY_SOUTH,
        "swell_dir_deg": [200, 310],
        "height_ideal_ft": [2.5, 5.0], "tide_ideal_ft": [1, 4], "tide_ok_ft": [-0.5, 5],
        "notes": "Wide beach break around Crystal Pier that almost always has something to ride but is rarely truly good. Southwest swell and east to northeast wind are best, usually at mid to high tide.",
    },
    {
        "name": "Mission Beach", "slug": "mission-beach", "area": "Mission Beach",
        "aliases": ["mb", "belmont park", "south mission"],
        "lat": 32.7826, "lon": -117.2525, "buoys": BUOY_SOUTH,
        "swell_dir_deg": [200, 310],
        "height_ideal_ft": [2.5, 5.0], "tide_ideal_ft": [0.5, 3.5], "tide_ok_ft": [-0.5, 5.0],
        "notes": "Long stretch of sand-bottom peaks, with a left sand wedge off the south jetty (experts only) and punchy sandbars up toward Belmont. Best at mid tide on a 3 to 6 ft swell. Crowded in nice weather, with stingrays in summer.",
    },
    {
        "name": "Ocean Beach", "slug": "ocean-beach", "area": "Ocean Beach",
        "aliases": ["ob", "ob pier", "ocean beach pier"],
        "lat": 32.7470, "lon": -117.2534, "buoys": BUOY_SOUTH,
        "swell_dir_deg": [200, 310],
        "tide_ideal_ft": [1.0, 4.5], "tide_ok_ft": [0.0, 5.5],
        "notes": "Consistent, relaxed town surf around the pier, with a hollow right at Big Jetty by the Mission Bay entrance. Best on west swell with east wind, mostly at mid tide, and it closes out when it gets big. Crowded on weekends.",
    },
    {
        "name": "Sunset Cliffs", "slug": "sunset-cliffs", "area": "Point Loma",
        "aliases": ["the cliffs", "luscombes", "garbage", "pepper park", "point loma"],
        "lat": 32.7245, "lon": -117.2575, "buoys": BUOY_SOUTH,
        "swell_dir_deg": [200, 300],
        "height_ok_ft": [2.0, 14.0], "height_ideal_ft": [3.0, 7.0],
        "tide_ideal_ft": [1, 3.5], "tide_ok_ft": [0, 5],
        "notes": "A string of reef and point breaks under the cliffs, from Luscomb's and Garbage to AB's, that can handle real size. Best on west-leaning swell and a low to mid tide with east wind. Needs experience: a cliff climb in, sharp reef, and protective locals.",
    },
    {
        "name": "Coronado", "slug": "coronado", "area": "Coronado",
        "aliases": ["coronado beach", "hotel del", "central beach"],
        "lat": 32.6832, "lon": -117.1880, "buoys": BUOY_BORDER,
        "swell_dir_deg": [190, 260],
        "height_ideal_ft": [2.5, 5.0], "tide_ideal_ft": [1, 4], "tide_ok_ft": [-0.5, 5],
        "notes": "Gentle, forgiving beach break that is rarely crowded and works best on south and southwest swell. Point Loma shelters it from northwest swell. Outlet near the Navy base is a punchy shorebreak that picks up summer south swell.",
    },
    {
        "name": "Imperial Beach", "slug": "imperial-beach", "area": "Imperial Beach",
        "aliases": ["ib", "ib pier", "imperial beach pier"],
        "lat": 32.5797, "lon": -117.1350, "buoys": BUOY_BORDER,
        "swell_dir_deg": [180, 260],
        "tide_ideal_ft": [1.0, 3.5], "tide_ok_ft": [-0.5, 5.0],
        "notes": "Exposed beach break around the pier, with some of the best sandbars in the county on a good south or west-southwest swell. Best at mid tide with light east wind, and sheltered from the northwest. Watch for rips, and for pollution after rain.",
    },
    {
        "name": "Tijuana Sloughs", "slug": "tijuana-sloughs", "area": "Imperial Beach",
        "aliases": ["the sloughs", "sloughs", "border field", "border"],
        "lat": 32.5545, "lon": -117.1235, "buoys": BUOY_BORDER,
        "swell_dir_deg": [180, 280],
        "height_ok_ft": [2.5, 12.0], "height_ideal_ft": [3.0, 7.0],
        "tide_ideal_ft": [1.0, 3.5], "tide_ok_ft": [-0.5, 5.0],
        "notes": "Powerful, exposed break at the border for experienced surfers, with big lefts and rights on west-southwest swell and heavy waves on large northwest swells. Light on crowds. Runoff from the Tijuana River reaches the lineup, so check water-quality advisories.",
    },
]


_BENCHMARKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "benchmarks.json")
_anchor_cache = {}


def _anchors():
    """{slug: anchors} from benchmarks.json (see tools/build_benchmarks.py). Missing file means
    every break falls back to the plain 0-100 score, so a fresh checkout still works."""
    if "anchors" not in _anchor_cache:
        try:
            with open(_BENCHMARKS) as f:
                data = json.load(f)
            _anchor_cache["anchors"] = {slug: b["anchors"] for slug, b in data["breaks"].items()}
            _anchor_cache["benchmarks"] = {slug: {"typical": b["typical"], "days_per_year": b["days_per_year"],
                                                  "history": b["history"]} for slug, b in data["breaks"].items()}
        except (OSError, ValueError, KeyError):
            _anchor_cache["anchors"] = {}
            _anchor_cache["benchmarks"] = {}
    return _anchor_cache["anchors"]


def spot_config(spot):
    """Merge a SPOTS entry over DEFAULTS and attach its public ntfy topic."""
    cfg = dict(DEFAULTS)
    cfg.update(spot)
    anchors = _anchors().get(cfg["slug"])
    if anchors:
        cfg["rating_anchors"] = anchors
        cfg["benchmark"] = _anchor_cache["benchmarks"][cfg["slug"]]
    cfg["ntfy_topic"] = public_topic(cfg["slug"])
    return cfg
