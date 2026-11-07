#!/usr/bin/env python3
"""Verify and restore Snugglee's working source without overwriting local edits."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import stat
import tempfile
import zipfile


def digest(value):
    return hashlib.sha256(value).hexdigest()


def safe_path(name):
    path = PurePosixPath(name)
    allowed = {"source", "backend", "references", "website", "history", "historical-native"}
    if (not path.parts or path.is_absolute() or ".." in path.parts or
            "\\" in name or ":" in name or "\x00" in name or
            path.parts[0] not in allowed or str(path) != name):
        raise SystemExit("Unsafe source path; nothing restored: " + name)


def checked_zip(handle, inventory):
    contents = {}
    with zipfile.ZipFile(handle) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or set(names) != set(inventory):
            raise SystemExit("Archive inventory mismatch; nothing restored.")
        for item in archive.infolist():
            safe_path(item.filename)
            if item.is_dir() or stat.S_ISLNK(item.external_attr >> 16):
                raise SystemExit("Unexpected archive entry; nothing restored.")
            value = archive.read(item)
            expected = inventory[item.filename]
            if len(value) != expected["bytes"] or digest(value) != expected["sha256"]:
                raise SystemExit("Source verification failed; nothing restored: " + item.filename)
            contents[item.filename] = value
    return contents


def apply_update(here, metadata, name, base_manifest):
    update_bytes = (here / (name + ".json")).read_bytes()
    update = json.loads(update_bytes)
    if (update["schema_version"] != 1 or
            metadata["app_version"] != update["base_app_version"] or
            digest(base_manifest) != update["base_manifest_sha256"]):
        raise SystemExit("Source update baseline mismatch; nothing restored: " + name)
    patch = update["override"]
    if patch["name"] != name + ".zip":
        raise SystemExit("Unexpected source update archive name; nothing restored: " + name)

    baseline = metadata["files"]
    for path, expected in patch["files"].items():
        safe_path(path)
        if (not path.startswith("source/") or
                baseline.get(path, {}).get("sha256") != expected["base_sha256"]):
            raise SystemExit("Unexpected update path; nothing restored: " + path)

    metadata["base_files"] = metadata.get("base_files", baseline)
    metadata["files"] = {**baseline, **patch["files"]}
    metadata["overrides"] = [*metadata.get("overrides", []), patch]
    metadata["app_version"] = update["app_version"]
    return update_bytes


def load_metadata(here, pre_nobility, pre_classic_entrances, pre_cinematic_entrances):
    original = (here / "WORKING-SOURCE-ARCHIVE.json").read_bytes()
    metadata = json.loads(original)
    if not pre_nobility:
        nobility = apply_update(here, metadata, "NOBILITY-SOURCE-UPDATE", original)
        if not pre_classic_entrances:
            classic = apply_update(here, metadata, "CLASSIC-ENTRANCES-SOURCE-UPDATE", nobility)
            if not pre_cinematic_entrances:
                apply_update(here, metadata, "CINEMATIC-ENTRANCES-SOURCE-UPDATE", classic)
    return metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--output", type=Path)
    version = parser.add_mutually_exclusive_group()
    version.add_argument("--pre-nobility", action="store_true",
                        help="Restore or verify the preserved working 3.9.7 snapshot.")
    version.add_argument("--pre-classic-entrances", action="store_true",
                         help="Restore or verify the preserved 3.9.8 Nobility update.")
    version.add_argument("--pre-cinematic-entrances", action="store_true",
                         help="Restore or verify the preserved 3.9.9 Classic Entrances release.")
    args = parser.parse_args()
    here = Path(__file__).resolve().parent
    destination = args.output.absolute() if args.output is not None else here
    if destination.is_symlink():
        raise SystemExit("Refusing a symlink output directory; nothing restored.")
    destination = destination.resolve()
    metadata = load_metadata(here, args.pre_nobility, args.pre_classic_entrances, args.pre_cinematic_entrances)
    final_files = metadata["files"]
    baseline = metadata.get("base_files", final_files)
    for name in set(baseline) | set(final_files):
        safe_path(name)
    archive_hash = hashlib.sha256()
    with tempfile.TemporaryFile() as combined:
        for part in metadata["parts"]:
            name = part["name"]
            if Path(name).name != name:
                raise SystemExit("Unsafe archive part path; nothing restored.")
            value = (here / name).read_bytes()
            if len(value) != part["bytes"] or digest(value) != part["sha256"]:
                raise SystemExit("Archive part verification failed; nothing restored: " + name)
            archive_hash.update(value)
            combined.write(value)
        if archive_hash.hexdigest() != metadata["archive_sha256"]:
            raise SystemExit("Complete archive verification failed; nothing restored.")
        combined.seek(0)
        contents = checked_zip(combined, baseline)
    for patch in metadata.get("overrides", []):
        name = patch["name"]
        if Path(name).name != name:
            raise SystemExit("Unsafe correction archive path; nothing restored.")
        value = (here / name).read_bytes()
        if len(value) != patch["bytes"] or digest(value) != patch["sha256"]:
            raise SystemExit("Correction archive verification failed; nothing restored.")
        for path, expected in patch["files"].items():
            before = expected["base_sha256"]
            matches = path not in contents if before is None else (
                path in contents and digest(contents[path]) == before)
            if not matches:
                raise SystemExit("Correction baseline mismatch; nothing restored: " + path)
        contents.update(checked_zip(io.BytesIO(value), patch["files"]))
    if set(contents) != set(final_files):
        raise SystemExit("Final source inventory mismatch; nothing restored.")
    for name, value in contents.items():
        expected = final_files[name]
        if len(value) != expected["bytes"] or digest(value) != expected["sha256"]:
            raise SystemExit("Final source hash mismatch; nothing restored: " + name)
    if not args.verify_only:
        # Check all conflicts before creating even the first source file.
        for name, value in contents.items():
            target = destination / name
            if not target.resolve().is_relative_to(destination):
                raise SystemExit("Unsafe destination; nothing restored: " + name)
            for ancestor in [target, *target.parents]:
                if ancestor == destination:
                    break
                if ancestor.is_symlink() or (ancestor != target and ancestor.exists() and not ancestor.is_dir()):
                    raise SystemExit("Destination conflict preserved; nothing restored: " + name)
            if target.exists() and (not target.is_file() or target.read_bytes() != value):
                raise SystemExit("Existing modified file preserved; nothing restored: " + name)
        for name, value in contents.items():
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                with target.open("xb") as output:
                    output.write(value)
                target.chmod(int(final_files[name]["mode"]) & 0o777)
    print(json.dumps({
        "project": metadata["project"], "app_version": metadata["app_version"],
        "verified_files": len(contents), "restored": not args.verify_only,
        "output": str(destination) if not args.verify_only else None,
    }))


if __name__ == "__main__":
    main()
