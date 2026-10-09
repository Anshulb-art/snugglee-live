#!/usr/bin/env python3
"""Restore the verified application source from the repository's snapshot archive."""
from pathlib import Path, PurePosixPath
import argparse
import hashlib
import json
import tempfile
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--verify-only', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parent
manifest = json.loads((root / 'SOURCE-ARCHIVE.json').read_text())
digest = hashlib.sha256()
with tempfile.TemporaryFile() as assembled:
    for part in manifest['parts']:
        part_path = root / part['name']
        if part_path.name != part['name']:
            raise SystemExit('Invalid archive part path')
        part_digest = hashlib.sha256()
        count = 0
        with part_path.open('rb') as handle:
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
    restored = 0
    with zipfile.ZipFile(assembled) as archive:
        for info in archive.infolist():
            rel = PurePosixPath(info.filename)
            if rel.is_absolute() or '..' in rel.parts or not rel.parts:
                raise SystemExit('Unsafe path in source archive')
            if rel.parts[0] != manifest['archive_prefix']:
                raise SystemExit('Unexpected source archive prefix')
            inner = PurePosixPath(*rel.parts[1:])
            if info.is_dir():
                continue
            content = archive.read(info)
            if not inner.parts or inner.parts[0] not in ('source', 'backend', 'references'):
                continue
            expected = manifest['source_files'].get(str(inner))
            if expected is None or hashlib.sha256(content).hexdigest() != expected['sha256']:
                raise SystemExit('Source file failed verification: ' + str(inner))
            if not args.verify_only:
                target = root.joinpath(*inner.parts)
                if not target.resolve().is_relative_to(root):
                    raise SystemExit('Unsafe extraction target')
                if target.exists() and target.read_bytes() != content:
                    raise SystemExit('Existing modified file was preserved: ' + str(inner))
                target.parent.mkdir(parents=True, exist_ok=True)
                if not target.exists():
                    target.write_bytes(content)
                    mode = (info.external_attr >> 16) & 0o777
                    if mode:
                        target.chmod(mode)
            restored += 1
    if restored != len(manifest['source_files']):
        raise SystemExit('Source file count did not match the manifest')
print(('Verified' if args.verify_only else 'Restored') + f' {restored} source/backend files; all SHA-256 checks passed.')
