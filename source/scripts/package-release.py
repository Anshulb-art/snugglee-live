"""Create and verify complete and iOS/Android source archives. Requires Python 3."""
import hashlib
import json
import os
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT.parent / "deliverables"
if OUT == ROOT or ROOT in OUT.parents:
    raise SystemExit("Choose an output folder outside the source project.")
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
OMIT_DIRS = {"node_modules", ".git", ".expo", ".dart_tool", ".gradle", "__pycache__", "build", "dist", "coverage", "FRIENDS-APK", "IOS-BUILDS", "Pods", "DerivedData"}
OMIT_FILES = {"RELEASE-CONTENTS.json", "friends-build.json", "eas-build.log", ".DS_Store", "ios-simulator-build.json", "ios-friends-build.json", "ios-testflight-build.json"}


def collect():
    result = []
    for directory, subdirs, filenames in os.walk(ROOT):
        subdirs[:] = sorted(d for d in subdirs if d not in OMIT_DIRS and not (Path(directory) / d).is_symlink())
        for name in sorted(filenames):
            path = Path(directory) / name
            if name in OMIT_FILES or path.is_symlink():
                continue
            if name.startswith(".env") and name not in {".env.example", ".env.sample", ".xcode.env"}:
                raise SystemExit(f"Private environment file found: {path.relative_to(ROOT)}")
            if path.suffix.lower() in {".jks", ".keystore", ".p12", ".pem", ".p8", ".mobileprovision"} or name == "credentials.json":
                raise SystemExit(f"Private credential file found: {path.relative_to(ROOT)}")
            result.append(path)
    return sorted(result)


def manifest(files, kind):
    return {
        "version": VERSION,
        "archive_version": 65,
        "baseline": "3.9.4 / source v64",
        "archive_kind": kind,
        "runtime": "React Native / Expo",
        "mobile_app_distributed": False,
        "backend_release_status": "See RELEASE-3.9.5.md and docs/verification-3.9.5.json",
        "signed_apk_built": False,
        "signed_ipa_built": False,
        "files": {str(p.relative_to(ROOT)).replace(os.sep, "/"): hashlib.sha256(p.read_bytes()).hexdigest() for p in files},
    }


def archive(name, files, kind):
    contents = manifest(files, kind)
    target = OUT / name
    prefix = f"Snugglee-{VERSION}/"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in files:
            z.write(path, prefix + path.relative_to(ROOT).as_posix())
        z.writestr(prefix + "RELEASE-CONTENTS.json", json.dumps(contents, indent=2) + "\n")
    with zipfile.ZipFile(target) as z:
        bad = z.testzip()
        if bad:
            raise RuntimeError(f"Archive CRC check failed: {bad}")
        for name, digest in contents["files"].items():
            if hashlib.sha256(z.read(prefix + name)).hexdigest() != digest:
                raise RuntimeError(f"Archive content mismatch: {name}")
        for name in ["package.json", "package-lock.json", "App.tsx", "app.json", "eas.json", "BUILD-FRIENDS-APK.cmd", "BUILD-ANDROID.cmd", "scripts/download-friends-apk.cjs", "assets/games/pool-cover-v1.png", "BUILD-IOS-FRIENDS.cmd", "BUILD-IOS-TESTFLIGHT.cmd", "BUILD-IOS-SIMULATOR.cmd", "scripts/check-native-build.cjs", "ios/Snugglee/Info.plist"]:
            if prefix + name not in z.namelist():
                raise RuntimeError(f"Required file missing: {name}")
    return {"filename": target.name, "bytes": target.stat().st_size, "sha256": hashlib.sha256(target.read_bytes()).hexdigest(), "files": len(files) + 1, "verified": True}


OUT.mkdir(parents=True, exist_ok=True)
files = collect()
(ROOT / "RELEASE-CONTENTS.json").write_text(json.dumps(manifest(files, "complete; historical Flutter project preserved"), indent=2) + "\n")
results = [
    archive("Snugglee-Flutter-migration-source-v65.zip", files, "complete; historical Flutter project preserved"),
    archive(f"Snugglee-{VERSION}-iOS-Android-Source.zip", [p for p in files if p.relative_to(ROOT).parts[0] != "flutter"], "iOS and Android / Expo; historical Flutter project omitted"),
]
(OUT / "archive-verification.json").write_text(json.dumps(results, indent=2) + "\n")
print(json.dumps(results, indent=2))
