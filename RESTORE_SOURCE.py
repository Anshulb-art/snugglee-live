#!/usr/bin/env python3
"""Verify original source archives and restore reviewed files without replacing user edits."""
from pathlib import Path, PurePosixPath
import argparse
import hashlib
import json
import stat
import tempfile
import zipfile

def sha(data):
    return hashlib.sha256(data).hexdigest()

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--verify-only', action='store_true')
parser.add_argument('--original-only', action='store_true', help='Verify/restore the archival source without reviewed overrides.')
args = parser.parse_args()
root = Path(__file__).resolve().parent
manifest = json.loads((root / 'SOURCE-ARCHIVE.json').read_text())
files = {}
modes = {}
digest = hashlib.sha256()
with tempfile.TemporaryFile() as assembled:
    for part in manifest['parts']:
        if Path(part['name']).name != part['name']:
            raise SystemExit('Invalid archive part path')
        part_digest = hashlib.sha256()
        count = 0
        with (root / part['name']).open('rb') as handle:
            while chunk := handle.read(1024 * 1024):
                assembled.write(chunk)
                digest.update(chunk)
                part_digest.update(chunk)
                count += len(chunk)
        if count != part['bytes'] or part_digest.hexdigest() != part['sha256']:
            raise SystemExit('Archive part failed verification: ' + part['name'])
    if digest.hexdigest() != manifest['archive_sha256']:
        raise SystemExit('Complete archive failed verification')
    assembled.seek(0)
    with zipfile.ZipFile(assembled) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise SystemExit('Duplicate source archive path')
        for info in archive.infolist():
            rel = PurePosixPath(info.filename)
            if rel.is_absolute() or '..' in rel.parts or '\\' in info.filename or not rel.parts:
                raise SystemExit('Unsafe source archive path')
            if rel.parts[0] != manifest['archive_prefix']:
                raise SystemExit('Unexpected source archive prefix')
            if info.is_dir():
                continue
            inner = PurePosixPath(*rel.parts[1:])
            if not inner.parts or inner.parts[0] not in ('source', 'backend', 'references'):
                continue
            if stat.S_ISLNK(info.external_attr >> 16):
                raise SystemExit('Unexpected source symlink')
            content = archive.read(info)
            expected = manifest['source_files'].get(str(inner))
            if expected is None or len(content) != expected['bytes'] or sha(content) != expected['sha256']:
                raise SystemExit('Source file failed verification: ' + str(inner))
            files[str(inner)] = content
            modes[str(inner)] = (info.external_attr >> 16) & 0o777
if set(files) != set(manifest['source_files']):
    raise SystemExit('Source inventory did not match the manifest')

overrides = {}
override_manifest = root / 'SOURCE-OVERRIDES.json'
if not args.original_only and override_manifest.exists():
    metadata = json.loads(override_manifest.read_text())
    if metadata['original_archive_sha256'] != manifest['archive_sha256']:
        raise SystemExit('Overrides are for a different source snapshot')
    name = metadata['archive']
    if Path(name).name != name:
        raise SystemExit('Invalid override archive path')
    data = (root / name).read_bytes()
    if len(data) != metadata['archive_bytes'] or sha(data) != metadata['archive_sha256']:
        raise SystemExit('Override archive failed verification')
    with zipfile.ZipFile(root / name) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)) or set(names) != set(metadata['files']):
            raise SystemExit('Override inventory mismatch')
        for info in archive.infolist():
            name = info.filename
            expected = metadata['files'][name]
            if name not in files or info.is_dir() or stat.S_ISLNK(info.external_attr >> 16):
                raise SystemExit('Unexpected override path')
            if sha(files[name]) != expected['original_sha256']:
                raise SystemExit('Override baseline mismatch: ' + name)
            content = archive.read(info)
            if len(content) != expected['bytes'] or sha(content) != expected['sha256']:
                raise SystemExit('Override file failed verification: ' + name)
            overrides[name] = content

if not args.verify_only:
    # Preflight the entire destination before writing any file.
    for name, original in files.items():
        target = root / name
        if not target.resolve().is_relative_to(root):
            raise SystemExit('Unsafe extraction target: ' + name)
        if any(p.is_symlink() for p in [target, *target.parents] if p != root and root in p.parents):
            raise SystemExit('Existing symlink preserved: ' + name)
        if target.exists():
            if not target.is_file() or target.read_bytes() not in (original, overrides.get(name, original)):
                raise SystemExit('Existing modified file preserved; nothing restored: ' + name)
    for name, original in files.items():
        target = root / name
        content = overrides.get(name, original)
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists() or target.read_bytes() != content:
            target.write_bytes(content)
            if modes[name]:
                target.chmod(modes[name])
print(('Verified' if args.verify_only else 'Restored') + f' {len(files)} original source/backend files and {len(overrides)} reviewed overrides; all SHA-256 checks passed.')
