Shared tooling handover (10 October 2026): read `AGENTS.md` and `TOOLING-HANDOVER.md` for Claude Code, Cursor and n8n use. `PROJECT-STATE.json` records dated evidence. Lovable cannot import this existing repository through its current Git sync. No external account connection is implied.

Recovery update (10 October 2026): read `RECOVERY-STATUS.md` and `SERVICE-VERIFICATION.json` first. Expo identity is verified; its latest listed Android build is 3.9.4 (26), while the recovered source is 3.9.6. Restore the existing source with `python3 RESTORE_SOURCE.py` before development.

# Snugglee Live — complete Claude handover

The complete recovered source and assets are preserved in the snapshot archive in this private repository. The readable source is also in [Snugglee-Claude-Handover.txt](Snugglee-Claude-Handover.txt) for Claude chat or project knowledge.

## Continue with Claude Code

Clone this repository, then run from its root:

```bash
python3 RESTORE_SOURCE.py
```

The script verifies every archive part and every source/backend/reference file before restoring `source/` and, where present, `backend/` and `references/`. It preserves any existing modified file instead of overwriting it. Read `CLAUDE.md`, `HANDOVER.md`, `ENVIRONMENT.md`, and `VERIFICATION.md` before development.

The snapshot contains 927 files, including 919 source/backend files. `SOURCE-ARCHIVE.json` records every source file and archive hash. Large archives use parts below GitHub's browser file-size limit; the restore script assembles them automatically. `HANDOVER-FILES.json` describes the original snapshot; `GITHUB-HANDOVER-FILES.json` verifies the repository's delivery files.

## Continue with Claude chat

Upload `Snugglee-Claude-Handover.txt` into the corresponding Claude project, then ask Claude to read its project status, requirements, source, and documented gaps before proposing changes. The binary artwork remains in the complete snapshot archive.

## Backend access

See `CLAUDE-BACKEND-CONNECTION.md`. GitHub source access and backend authorization are separate. Credentials, production customer records, private signing keys, database rows, and storage objects were not exported. Source integrity is verified; a fresh build and real-device acceptance are not claimed.
