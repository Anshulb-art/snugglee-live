#!/usr/bin/env python3
"""Verify the current Snugglee snapshot and restore it without replacing local edits."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import stat
import tempfile
import zipfile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-only', action='store_true')
    parser.add_argument('--output', type=Path, help='Optional separate restoration directory.')
    args = parser.parse_args()
    here = Path(__file__).resolve().parent
    target_root = args.output.absolute() if args.output is not None else here
    if target_root.is_symlink():
        raise SystemExit('Refusing a symlink output directory; nothing restored.')
    target_root = target_root.resolve()
    metadata = json.loads((here / 'CURRENT-SOURCE-ARCHIVE.json').read_text())
    expected = metadata['files']
    allowed = {'source', 'backend', 'references', 'historical-native', 'website', 'history'}
    for name in expected:
        rel = PurePosixPath(name)
        if not rel.parts or rel.is_absolute() or '..' in rel.parts or '\\' in name or rel.parts[0] not in allowed or str(rel) != name:
            raise SystemExit('Unsafe manifest path; nothing restored: ' + name)
    content = {}
    archive_hash = hashlib.sha256()
    with tempfile.TemporaryFile() as combined:
        for part in metadata['parts']:
            name = part['name']
            if Path(name).name != name:
                raise SystemExit('Unsafe archive part path; nothing restored.')
            data = (here / name).read_bytes()
            if len(data) != part['bytes'] or digest(data) != part['sha256']:
                raise SystemExit('Archive part verification failed; nothing restored: ' + name)
            archive_hash.update(data)
            combined.write(data)
        if archive_hash.hexdigest() != metadata['archive_sha256']:
            raise SystemExit('Complete archive hash mismatch; nothing restored.')
        combined.seek(0)
        with zipfile.ZipFile(combined) as archive:
            names = archive.namelist()
            if len(names) != len(set(names)) or set(names) != set(expected):
                raise SystemExit('Archive inventory mismatch; nothing restored.')
            for item in archive.infolist():
                if item.is_dir() or stat.S_ISLNK(item.external_attr >> 16):
                    raise SystemExit('Unexpected archive entry; nothing restored.')
                data = archive.read(item)
                entry = expected[item.filename]
                if len(data) != entry['bytes'] or digest(data) != entry['sha256']:
                    raise SystemExit('Source hash mismatch; nothing restored: ' + item.filename)
                content[item.filename] = data
    if not args.verify_only:
        # Complete the conflict/symlink preflight before creating any destination file.
        for name, data in content.items():
            target = target_root / name
            if not target.resolve().is_relative_to(target_root):
                raise SystemExit('Unsafe destination; nothing restored: ' + name)
            for ancestor in [target, *target.parents]:
                if ancestor == target_root:
                    break
                if ancestor.is_symlink() or (ancestor != target and ancestor.exists() and not ancestor.is_dir()):
                    raise SystemExit('Destination conflict preserved; nothing restored: ' + name)
            if target.exists() and (not target.is_file() or target.read_bytes() != data):
                raise SystemExit('Existing modified file preserved; nothing restored: ' + name)
        for name, data in content.items():
            target = target_root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                with target.open('xb') as handle:
                    handle.write(data)
                target.chmod(expected[name]['mode'])
    print(json.dumps({'snapshot': metadata['source_commit'], 'verified_files': len(content), 'restored': not args.verify_only, 'output': str(target_root) if not args.verify_only else None}))


if __name__ == '__main__':
    main()
