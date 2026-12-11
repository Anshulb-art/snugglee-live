"""Helpers shared by the overlay steps."""
import pathlib
import subprocess
import sys


def replace_once(path, old, new):
    p = pathlib.Path(path)
    s = p.read_text(encoding="utf-8")
    if s.count(old) != 1:
        raise SystemExit(f"{path}: expected exactly one match, found {s.count(old)}")
    p.write_text(s.replace(old, new), encoding="utf-8")


def pillow():
    try:
        import PIL  # noqa: F401
    except ImportError:
        for extra in ([], ["--user", "--break-system-packages"]):
            if subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", *extra, "pillow"]).returncode == 0:
                break
        import importlib
        import site
        importlib.invalidate_caches()
        if site.getusersitepackages() not in sys.path:
            sys.path.append(site.getusersitepackages())
    from PIL import Image, ImageFile, ImageFilter, ImageOps
    return Image, ImageFile, ImageFilter, ImageOps


def loads_completely(path):
    Image, ImageFile, _, _ = pillow()
    ImageFile.LOAD_TRUNCATED_IMAGES = False
    try:
        with Image.open(path) as im:
            im.load()
        return True
    except Exception:
        return False
