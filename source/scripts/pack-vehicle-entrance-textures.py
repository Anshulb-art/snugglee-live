"""Pack original Snugglee entrance art into registered, transparent layers."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "assets" / "entrances"
OUT = BASE / "motion"
OUT.mkdir(exist_ok=True)
CANVAS = (720, 360)

# Centre, horizontal and vertical radius, and tilt, in pixels on CANVAS.
WHEELS = {
    "flight-front": [(171, 232, 13, 61, -5)],
    "flight-side": [(331, 249, 33, 59, -4), (650, 227, 25, 50, 4)],
    "flight-rear": [(476, 253, 19, 58, 12)],
    "gilded-hypercar": [(400, 248, 33, 63, 7), (669, 214, 16, 47, 8)],
    "gold-convertible": [(360, 253, 33, 62, 7), (662, 212, 18, 48, 8)],
    "motor-trike": [(602, 230, 23, 48, 6)],
    "obsidian-supercar": [(350, 256, 31, 55, -4), (60, 220, 23, 51, -3)],
    "pearl-roadster": [(375, 257, 31, 49, 1), (103, 229, 20, 41, -6)],
    "red-sports-car": [(365, 253, 34, 57, -5), (61, 218, 21, 49, -4)],
    "rosso-wings": [(333, 278, 24, 43, -2), (139, 255, 14, 35, -4)],
    "midnight-motorcycle": [(182, 234, 33, 46, 6)],
    "street-motorcycle": [(523, 228, 33, 44, -6)],
}

def read(p):
    with Image.open(p) as im:
        return im.convert("RGBA")

def save(im, name):
    im.save(OUT / (name + ".png"), optimize=True)

def street():
    im = read(BASE / "motorcycles" / "motorcycle-v1.png")
    body = im.crop(im.getchannel("A").getbbox())
    body.thumbnail((684, 332), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", CANVAS)
    canvas.alpha_composite(body, ((720 - body.width) // 2, 341 - body.height))
    save(canvas, "street-motorcycle")

def atlas(path):
    sheet = read(path)
    names = ("fire", "ion", "gold", "vapor")
    for i, name in enumerate(names):
        row = sheet.crop((0, round(i * sheet.height / 4), sheet.width, round((i + 1) * sheet.height / 4)))
        row.thumbnail((690, 118), Image.Resampling.LANCZOS)
        # Edge padding keeps fractional filtering in the compositor from
        # sampling the next atlas cell or leaving a hard horizontal seam.
        fade = Image.new("L", row.size)
        fade.putdata([
            round(255 * min(1, x / 9, (row.width - 1 - x) / 9, y / 10, (row.height - 1 - y) / 10))
            for y in range(row.height) for x in range(row.width)
        ])
        row.putalpha(ImageChops.multiply(row.getchannel("A"), fade))
        save(row, "trail-" + name)

def doors(path):
    closed = read(path).resize(CANVAS, Image.Resampling.LANCZOS)
    save(closed, "rosso-closed")
    open_pose = read(BASE / "classic" / "rosso-wings.png")
    base = open_pose.copy()
    # Split the hinge sprites while preserving their registration to the body.
    cuts = {
        "near": [(171, 55), (205, 14), (253, 3), (273, 33), (295, 110), (323, 109),
                 (323, 163), (307, 194), (296, 216), (231, 223), (210, 156), (181, 102)],
        "far": [(412, 61), (438, 36), (462, 27), (487, 35), (503, 58), (514, 110),
                (530, 193), (503, 206), (468, 189), (444, 153), (424, 101)],
    }
    door_specs = []
    for name, path in cuts.items():
        mask = Image.new("L", CANVAS)
        ImageDraw.Draw(mask).polygon(path, fill=255)
        part = open_pose.copy()
        part.putalpha(ImageChops.multiply(open_pose.getchannel("A"), mask))
        box = part.getbbox()
        save(part.crop(box), "rosso-door-" + name)
        door_specs.append((name, box))
        base.putalpha(ImageChops.subtract(base.getchannel("A"), mask))
    save(base, "rosso-cabin")
    return door_specs

def wheel(im, x, y, rx, ry, tilt):
    # Invert the wheel's photographed projection, so the rotor spins as a
    # circle before the renderer projects it back into the original ellipse.
    size = 112
    angle = math.radians(tilt)
    c, s = math.cos(angle), math.sin(angle)
    a, b = c * rx / (size / 2), -s * ry / (size / 2)
    d, e = s * rx / (size / 2), c * ry / (size / 2)
    result = im.transform((size, size), Image.Transform.AFFINE,
                          (a, b, x - (a + b) * size / 2, d, e, y - (d + e) * size / 2),
                          Image.Resampling.BICUBIC)
    mask = Image.new("L", result.size)
    mask.putdata([round(255 * max(0, min(1, (54 - math.hypot(i - 55.5, j - 55.5)) / 6)))
                  for j in range(size) for i in range(size)])
    result.putalpha(ImageChops.multiply(result.getchannel("A"), mask))
    return result

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fx-atlas", type=Path, required=True)
    parser.add_argument("--closed-pose", type=Path, required=True)
    args = parser.parse_args()
    street()
    atlas(args.fx_atlas)
    print("Door crops:", doors(args.closed_pose))
    for name, wheels in WHEELS.items():
        source = (OUT / "street-motorcycle.png" if name == "street-motorcycle" else
                  OUT / "rosso-closed.png" if name == "rosso-wings" else
                  BASE / "classic" / (name + ".png"))
        for i, spec in enumerate(wheels):
            save(wheel(read(source), *spec), name + "-rotor-" + str(i))
    print("Motion assets:", len(list(OUT.glob("*.png"))))
