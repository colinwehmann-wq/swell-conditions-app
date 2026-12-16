#!/usr/bin/env python3
"""Draw the icons: a deep-water square with two white swells. One mark, used by the site and the phone app.

  python3 tools/make_icons.py          # the site's home-screen icons (sitegen/assets)
  python3 tools/make_icons.py --app    # the phone app's icon, Android layers, splash image and favicon (app/assets/images)

Pure standard library, so there is nothing to install, and re-running gives byte-identical files. The icons are
full-bleed squares: iPhones and Android both round or mask them themselves, so nothing important sits near an edge,
and the iPhone icon has no transparency (the App Store rejects one that does).

For the app:
  icon.png                     1024 px, the same picture as the site's icon
  android-icon-background.png  1024 px, the water gradient alone
  android-icon-foreground.png  1024 px, the swells alone on transparency, kept inside Android's safe zone
  android-icon-monochrome.png  1024 px, the same swells in one colour, which Android tints for themed icons
  splash-icon.png              512 px, the swells alone, shown on SPLASH_BACKGROUND while the app starts
  favicon.png                  48 px, for the web build
"""
import math
import os
import struct
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "sitegen", "assets")
APP_IMAGES = os.path.join(ROOT, "app", "assets", "images")
SIZES = {"apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512}

TOP = (31, 95, 140)        # #1f5f8c, the colour of a break's photo-less hero
BOTTOM = (10, 24, 38)      # #0a1826
WHITE = (255, 255, 255)
SAMPLES = 3                # supersampling per axis, for smooth edges

# The two swells: (height as a fraction of the icon, phase, brightness). Strokes are the same on every icon.
WAVES = ((0.40, 0.0, 1.0), (0.62, 1.6, 0.8))
AMPLITUDE = 0.085          # of the icon's size
CYCLES = 1.25              # across the icon's width
HALF_STROKE = 0.036        # of the icon's size

# The swells on their own (Android foreground, monochrome and splash) stop short of the edges with round ends.
MARK_LEFT, MARK_RIGHT = 0.07, 0.93
ANDROID_SAFE_FILL = 0.56   # Android crops adaptive icons; its safe zone is about 61% of the canvas, so stay inside with a margin
SPLASH_FILL = 0.90
SPLASH_SIZE = 512
APP_ICON_SIZE = 1024
FAVICON_SIZE = 48
# The splash screen's flat background: the water gradient's middle colour, as app.json's splash plugin wants it.
SPLASH_BACKGROUND = "#%02x%02x%02x" % tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * 0.5) for i in range(3))


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def wave_distance(x, y, size, centre, phase):
    """How far (in pixels) the point is from a sine swell crossing the icon at height `centre` (a fraction of size)."""
    amp = AMPLITUDE * size
    y_wave = centre * size + amp * math.sin((x / size) * 2 * math.pi * CYCLES + phase)
    return abs(y - y_wave)


def pixel(px, py, size):
    """Colour of one sample: the gradient, then each swell where it is within half a stroke."""
    colour = mix(TOP, BOTTOM, py / size)
    for centre, phase, strength in WAVES:
        half = HALF_STROKE * size
        d = wave_distance(px, py, size, centre, phase)
        if d < half:
            colour = mix(colour, WHITE, strength)
    return colour


def render(size):
    rows = []
    for y in range(size):
        row = bytearray([0])                                   # PNG filter type 0 for this scanline
        for x in range(size):
            r = g = b = 0.0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    c = pixel(x + (sx + 0.5) / SAMPLES, y + (sy + 0.5) / SAMPLES, size)
                    r, g, b = r + c[0], g + c[1], b + c[2]
            n = SAMPLES * SAMPLES
            row += bytes((round(r / n), round(g / n), round(b / n)))
        rows.append(bytes(row))
    return b"".join(rows)


def _chunk(kind, data):
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


def encode(width, height, scanlines, colour_type):
    """A PNG from ready-made scanlines. colour_type 2 is RGB (no transparency), 6 is RGBA."""
    header = struct.pack(">IIBBBBB", width, height, 8, colour_type, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header) + _chunk(b"IDAT", zlib.compress(scanlines, 9)) + _chunk(b"IEND", b"")


def png(size):
    return encode(size, size, render(size), 2)


# --- the app's layers ------------------------------------------------------------------------------------------------

def gradient_only(size):
    """The water on its own: the colour only changes from top to bottom, so each row is one colour repeated."""
    rows = []
    for y in range(size):
        c = mix(TOP, BOTTOM, (y + 0.5) / size)
        rows.append(b"\x00" + bytes((round(c[0]), round(c[1]), round(c[2]))) * size)
    return b"".join(rows)


def mark_strength(px, py, size, fill):
    """Brightness (0 to 1) of the swells at one point, drawn inside the centred square that is `fill` of the canvas.
    The same curves as the full icon, with round ends so they do not look cut off when the icon is masked."""
    inner = fill * size
    off = (size - inner) / 2
    u = (px - off) / inner
    v = (py - off) / inner
    strongest = 0.0
    for centre, phase, strength in WAVES:
        uc = min(max(u, MARK_LEFT), MARK_RIGHT)
        y_wave = centre + AMPLITUDE * math.sin(uc * 2 * math.pi * CYCLES + phase)
        if math.hypot(u - uc, v - y_wave) < HALF_STROKE:
            strongest = max(strongest, strength)
    return strongest


def mark_only(size, fill, colour=WHITE):
    """RGBA scanlines: the swells in one colour on a transparent canvas."""
    lo = int(size * (1 - fill) / 2) - 2
    hi = size - lo
    blank = b"\x00" * (4 * size)
    n = SAMPLES * SAMPLES
    rows = []
    for y in range(size):
        if y < lo or y > hi:
            rows.append(b"\x00" + blank)
            continue
        row = bytearray([0])
        for x in range(size):
            if x < lo or x > hi:
                row += b"\x00\x00\x00\x00"
                continue
            total = 0.0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    total += mark_strength(x + (sx + 0.5) / SAMPLES, y + (sy + 0.5) / SAMPLES, size, fill)
            row += bytes((colour[0], colour[1], colour[2], round(255 * total / n)))
        rows.append(bytes(row))
    return b"".join(rows)


def app_files():
    """name -> PNG bytes for everything the phone app needs."""
    big = APP_ICON_SIZE
    return {
        "icon.png": png(big),
        "android-icon-background.png": encode(big, big, gradient_only(big), 2),
        "android-icon-foreground.png": encode(big, big, mark_only(big, ANDROID_SAFE_FILL), 6),
        "android-icon-monochrome.png": encode(big, big, mark_only(big, ANDROID_SAFE_FILL), 6),
        "splash-icon.png": encode(SPLASH_SIZE, SPLASH_SIZE, mark_only(SPLASH_SIZE, SPLASH_FILL), 6),
        "favicon.png": png(FAVICON_SIZE),
    }


def write(directory, files):
    for name, data in files.items():
        path = os.path.join(directory, name)
        with open(path, "wb") as f:
            f.write(data)
        print("wrote %s (%d bytes)" % (os.path.relpath(path, ROOT), len(data)))


def main(argv):
    if "--app" in argv:
        write(APP_IMAGES, app_files())
        print("splash background colour for app.json: %s" % SPLASH_BACKGROUND)
    else:
        write(ASSETS, {name: png(size) for name, size in SIZES.items()})


if __name__ == "__main__":
    main(sys.argv[1:])
