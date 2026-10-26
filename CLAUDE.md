**Current handover (2026-10-26): read [CURRENT-HANDOVER.md](CURRENT-HANDOVER.md) first. It supersedes the dated instructions below for source selection, restore commands and Lovable imports.**

The following text is preserved as historical context; its service observations and tests retain their original dates.

---

Completion audit (10 October 2026): read `COMPLETION-VERIFICATION.json` and `ENVIRONMENT.md` for checks actually run, current backend identities and remaining access limits. Original archives and history are preserved.

Shared tooling handover (10 October 2026): read `AGENTS.md` and `TOOLING-HANDOVER.md` for Claude Code, Cursor and n8n use. `PROJECT-STATE.json` records dated evidence. Lovable cannot import this existing repository through its current Git sync. No external account connection is implied.

Recovery update (10 October 2026): read `RECOVERY-STATUS.md` and `SERVICE-VERIFICATION.json` first. Expo identity is verified; its latest listed Android build is 3.9.4 (26), while the recovered source is 3.9.6. Restore the existing source with `python3 RESTORE_SOURCE.py` before development.

Repository delivery: first run `python3 RESTORE_SOURCE.py` from the repository root to restore all verified source and assets. Do not start a replacement app because `source/` has not yet been extracted. The archive contains the original complete handover; HANDOVER-FILES.json describes that original snapshot.

# Snugglee Live — development handover

Read HANDOVER.md, ENVIRONMENT.md and VERIFICATION.md before changing code. The primary app is in source/. The optional Flutter port is in source/flutter/ and remains incomplete.

## Required working approach
- Continue the existing app. Preserve its identifiers, Expo/EAS project, signing lineage, backend accounts, roles, balances, stable item identifiers, and artwork unless the owner explicitly requests a change.
- Treat source existence, historical test results, current backend deployment, signed builds and real-device acceptance as separate evidence.
- The latest login/sign-out recording patch is already merged into source/. Its six migrations are recorded as applied in the captured production history. Do not replay them against that database.
- Read backend/live-schema-snapshot.json and backend/live-backend-metadata.json as a dated read-only observation, not a complete restore script or user-data backup.
- Preserve each backend/deployed-edge-functions/<slug>/source/ bundle independently. Some deployments contain different helper revisions; never combine those bundles by overwriting a shared path.
- The Flutter checkpoint does not establish parity with the latest Expo login/sign-out patch. Do not publish it as a replacement until its release/parity gates and actual device acceptance pass.
- Keep credentials server-side or in local environment settings. Never commit private keys, signing credentials, access tokens or service-role keys. Frontend public settings are listed separately in ENVIRONMENT.md.
- Explain changes to the owner in simple language. Make one defined change per branch and record the checks actually completed.

## Commands for the primary app
From source/ after installing the pinned dependency tree:
- npm ci
- npm run typecheck
- npm run check:server
- node --test --test-concurrency=1 tests/*.test.cjs
- npm run test:games

Check the package scripts and READ-ME-FIRST.md for the installed tooling before running a command. Native Agora and native login/billing need a development/native build; do not assume Expo Go is sufficient. Android and iOS build scripts are retained in source/. Preserve existing signing credentials.

## First task
Inspect the source and handover, establish a build/test baseline, compare backend contracts with the dated production snapshot, and list unresolved gaps. Start with the integrated 3.9.6 authentication activity flows, friendship-consent migration status, and two-device room/audio acceptance. Do not change production merely to make a local test pass.

Token-free Claude Code and Cursor Supabase configuration in `.mcp.json` and `.cursor/mcp.json` requests read/write mode for this application's project only, as requested on 10 October 2026. Review it and complete separate Supabase OAuth with Database read-write permission; see CLAUDE-BACKEND-CONNECTION.md and SUPABASE-CONNECTION-MODE.json. The files do not connect an account; Claude/Cursor writes have not been tested.

The restored Snugglee code includes one reviewed test-harness correction from `SOURCE-OVERRIDES.zip`, verified against its original and updated hashes. Review `SOURCE-OVERRIDES.patch`. Runtime application source and original archives remain unchanged. `RESTORE_SOURCE.py --original-only --verify-only` verifies the unmodified archival baseline.
