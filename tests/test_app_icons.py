"""The phone app's icon, Android layers, splash image and favicon: right sizes, no transparency where the App Store
forbids it, the same picture as the site's icon, and app.json pointing at the files that exist."""
import json
import os
import struct
import sys
import unittest
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import make_icons

APP = os.path.join(ROOT, "app")
IMAGES = os.path.join(APP, "assets", "images")
RGB, RGBA = 2, 6

EXPECTED = {            # name: (size, colour type)
    "icon.png": (1024, RGB),
    "android-icon-background.png": (1024, RGB),
    "android-icon-foreground.png": (1024, RGBA),
    "android-icon-monochrome.png": (1024, RGBA),
    "splash-icon.png": (512, RGBA),
    "favicon.png": (48, RGB),
}


def read_png(name):
    """(width, height, colour type, scanlines) for one of our own PNGs, which use filter 0 and 8 bits."""
    with open(os.path.join(IMAGES, name), "rb") as f:
        data = f.read()
    width, height, depth, colour = struct.unpack(">IIBB", data[16:26])
    pos, idat = 8, b""
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        if kind == b"IDAT":
            idat += data[pos + 8:pos + 8 + n]
        pos += 12 + n
    assert depth == 8
    raw = zlib.decompress(idat)
    channels = 3 if colour == RGB else 4
    stride = width * channels
    rows = []
    for y in range(height):
        line = raw[y * (stride + 1):(y + 1) * (stride + 1)]
        assert line[0] == 0, "unexpected PNG filter"
        rows.append(line[1:])
    return width, height, colour, rows


def px(rows, colour, x, y):
    n = 3 if colour == RGB else 4
    return tuple(rows[y][x * n:(x + 1) * n])


class Sizes(unittest.TestCase):
    def test_every_image_exists_with_the_right_size_and_colour_type(self):
        for name, (size, colour) in EXPECTED.items():
            w, h, c, _ = read_png(name)
            self.assertEqual((w, h), (size, size), name)
            self.assertEqual(c, colour, name)

    def test_the_iphone_icon_has_no_transparency(self):
        # The App Store rejects an icon with an alpha channel.
        self.assertEqual(read_png("icon.png")[2], RGB)


class Pictures(unittest.TestCase):
    def test_icon_is_the_sites_picture(self):
        _, _, c, rows = read_png("icon.png")
        size = 1024
        for x, y in ((5, 5), (1018, 5), (5, 1018), (1018, 1018), (512, 700), (200, 900)):
            expect = make_icons.pixel(x + 0.5, y + 0.5, size)
            got = px(rows, c, x, y)
            for i in range(3):
                self.assertAlmostEqual(got[i], expect[i], delta=2, msg=(x, y))
        # and a point on the bright swell is white
        self.assertEqual(px(rows, c, 616, 320), (255, 255, 255))

    def test_background_is_only_the_water(self):
        # no swells in it, and it is exactly what the generator draws
        with open(os.path.join(IMAGES, "android-icon-background.png"), "rb") as f:
            self.assertEqual(f.read(), make_icons.encode(1024, 1024, make_icons.gradient_only(1024), RGB))

    def test_favicon_matches_the_generator(self):
        with open(os.path.join(IMAGES, "favicon.png"), "rb") as f:
            self.assertEqual(f.read(), make_icons.png(48))

    def test_foreground_is_swells_on_transparency_inside_the_safe_zone(self):
        w, h, c, rows = read_png("android-icon-foreground.png")
        alpha = lambda x, y: rows[y][x * 4 + 3]
        self.assertEqual(alpha(3, 3), 0, "corners are transparent")
        self.assertEqual(alpha(1020, 1020), 0)
        opaque = [(x, y) for y in range(0, h, 4) for x in range(0, w, 4) if alpha(x, y) > 0]
        self.assertTrue(opaque, "the swells are drawn")
        xs, ys = [p[0] for p in opaque], [p[1] for p in opaque]
        # Android's safe zone is a circle of about 61% of the canvas: nothing may sit outside it.
        radius = 0.305 * w
        far = max(((x - w / 2) ** 2 + (y - h / 2) ** 2) ** 0.5 for x, y in opaque)
        self.assertLess(far, radius, "the swells stay inside Android's safe zone")
        self.assertGreater(max(xs) - min(xs), 0.4 * w, "and are still a good size")

    def test_monochrome_is_the_same_shape_as_the_foreground(self):
        a = read_png("android-icon-foreground.png")[3]
        b = read_png("android-icon-monochrome.png")[3]
        self.assertEqual(a, b)

    def test_splash_mark_is_centred_and_transparent_around_it(self):
        w, h, c, rows = read_png("splash-icon.png")
        self.assertEqual(rows[2][2 * 4 + 3], 0)
        lit = [(x, y) for y in range(0, h, 4) for x in range(0, w, 4) if rows[y][x * 4 + 3] > 0]
        self.assertTrue(lit)
        self.assertAlmostEqual((min(p[0] for p in lit) + max(p[0] for p in lit)) / 2, w / 2, delta=12)


class AppConfig(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(APP, "app.json"), encoding="utf-8") as f:
            self.expo = json.load(f)["expo"]

    def path(self, rel):
        return os.path.join(APP, rel)

    def test_app_json_points_at_files_that_exist(self):
        self.assertTrue(os.path.exists(self.path(self.expo["icon"])))
        adaptive = self.expo["android"]["adaptiveIcon"]
        for key in ("foregroundImage", "backgroundImage", "monochromeImage"):
            self.assertTrue(os.path.exists(self.path(adaptive[key])), key)
        self.assertTrue(os.path.exists(self.path(self.expo["web"]["favicon"])))
        for plugin in self.expo["plugins"]:
            if isinstance(plugin, list) and plugin[0] == "expo-splash-screen":
                self.assertTrue(os.path.exists(self.path(plugin[1]["image"])))

    def test_the_template_placeholder_icon_is_gone(self):
        self.assertNotIn("icon", self.expo.get("ios", {}), "iOS uses the top-level icon")
        self.assertFalse(os.path.exists(os.path.join(APP, "assets", "expo.icon")))

    def test_splash_and_android_backgrounds_match_the_generator(self):
        for plugin in self.expo["plugins"]:
            if isinstance(plugin, list) and plugin[0] == "expo-splash-screen":
                self.assertEqual(plugin[1]["backgroundColor"], make_icons.SPLASH_BACKGROUND)
        self.assertEqual(self.expo["android"]["adaptiveIcon"]["backgroundColor"], make_icons.SPLASH_BACKGROUND)


if __name__ == "__main__":
    unittest.main()
