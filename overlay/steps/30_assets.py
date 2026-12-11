"""Assets: repair images that were archived incomplete, then verify every image."""
import glob

from overlaylib import loads_completely, pillow


def repair_truncated_background(path, dark):
    """Rebuilds the missing bottom rows of a cut-off room background.

    The rows above the cut are mirrored, blurred and faded into the theme's dark
    tone, which is what the lower part of every room scene already looks like.
    """
    Image, ImageFile, ImageFilter, ImageOps = pillow()
    if loads_completely(path):
        return False
    ImageFile.LOAD_TRUNCATED_IMAGES = True
    with Image.open(path) as im:
        im.load()
        src = im.convert("RGB")
    ImageFile.LOAD_TRUNCATED_IMAGES = False
    width, height = src.size
    good = src.getbbox()[3] - 2
    missing = height - good
    if missing <= 0 or missing > good:
        raise SystemExit(f"{path}: cannot repair ({missing} of {height} rows missing)")
    mirror = ImageOps.flip(src.crop((0, good - missing, width, good))).filter(ImageFilter.GaussianBlur(18))
    mask = Image.new("L", (1, missing))
    mask.putdata([int(255 * ((i / max(missing - 1, 1)) ** 0.7)) for i in range(missing)])
    fill = Image.composite(Image.new("RGB", (width, missing), dark), mirror, mask.resize((width, missing)))
    out = src.copy()
    out.paste(fill, (0, good))
    out.save(path, optimize=True)
    if not loads_completely(path):
        raise SystemExit(f"{path}: repair did not produce a valid image")
    return True


if repair_truncated_background("assets/room-scenes/velvet-salon.png", (0x16, 0x09, 0x1E)):
    print("repaired assets/room-scenes/velvet-salon.png")
broken = [p for p in sorted(glob.glob("assets/**/*.png", recursive=True) + glob.glob("assets/**/*.jpg", recursive=True))
          if not loads_completely(p)]
if broken:
    raise SystemExit("incomplete image files: " + ", ".join(broken))
print("all image assets load completely")
