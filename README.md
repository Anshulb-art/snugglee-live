> **Current source — Snugglee 3.9.10 (7 November 2026).** Restore the cinematic motion update for all nine Classic Entrances and Motorcycle. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.10` in a fresh folder. See [the 3.9.10 handover](CINEMATIC-ENTRANCES-3.9.10.md). Older notes below describe earlier releases.

> **Current source — Snugglee 3.9.9 (7 November 2026).** Restore the nine new vehicle entrances and the previous Nobility update. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.9` in a fresh folder. See [the 3.9.9 handover](CLASSIC-ENTRANCES-3.9.9.md). The notes below describe earlier releases.

> **Current source — Snugglee 3.9.8 (7 November 2026).** The existing restore command now includes the verified Nobility and live-room update. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.8` in a fresh folder. Start with [the 3.9.8 handover](NOBILITY-3.9.8.md). The text below records earlier snapshots.

**Current handover (2026-10-26): read [CURRENT-HANDOVER.md](CURRENT-HANDOVER.md) first. It supersedes the dated instructions below for source selection, restore commands and Lovable imports.**

The following text is preserved as historical context; its service observations and tests retain their original dates.

---

Completion audit (10 October 2026): read `COMPLETION-VERIFICATION.json` and `ENVIRONMENT.md` for checks actually run, current backend identities and remaining access limits. Original archives and history are preserved.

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

See `CLAUDE-BACKEND-CONNECTION.md`. GitHub source access and backend authorization are separate. Credentials, production customer records, private signing keys, database rows, and storage objects were not exported. Archive integrity and the dated compilation checks are verified in COMPLETION-VERIFICATION.json. Runtime acceptance and native device checks remain separate and unverified.

Token-free Claude Code and Cursor Supabase configuration is supplied in `.mcp.json` and `.cursor/mcp.json`. Review it and complete separate OAuth authorization; see CLAUDE-BACKEND-CONNECTION.md. No account connection is implied.

The restored Snugglee code includes one reviewed test-harness correction from `SOURCE-OVERRIDES.zip`, verified against its original and updated hashes. Review `SOURCE-OVERRIDES.patch`. Runtime application source and original archives remain unchanged. `RESTORE_SOURCE.py --original-only --verify-only` verifies the unmodified archival baseline.
