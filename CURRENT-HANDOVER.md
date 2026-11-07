> **Current source — Snugglee 3.9.10 (7 November 2026).** Restore the cinematic motion update for all nine Classic Entrances and Motorcycle. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.10` in a fresh folder. See [the 3.9.10 handover](CINEMATIC-ENTRANCES-3.9.10.md). Older notes below describe earlier releases.

> **Current source — Snugglee 3.9.9 (7 November 2026).** Restore the nine new vehicle entrances and the previous Nobility update. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.9` in a fresh folder. See [the 3.9.9 handover](CLASSIC-ENTRANCES-3.9.9.md). The notes below describe earlier releases.

> **Current source — Snugglee 3.9.8 (7 November 2026).** The existing restore command now includes the verified Nobility and live-room update. Run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py --output ../snugglee-3.9.8` in a fresh folder. Start with [the 3.9.8 handover](NOBILITY-3.9.8.md). The text below records earlier snapshots.

> **Current working-source update — 26 October 2026:** read [COMPLETION-STATUS.md](COMPLETION-STATUS.md) before the historical snapshot details below. `RESTORE_SOURCE.py` now selects the verified working snapshot and reviewed corrections described by `WORKING-SOURCE-ARCHIVE.json`. Use a fresh clone or a separate output folder if an older snapshot is already expanded. Original archives remain unchanged. Live release/account/device acceptance is recorded separately.

# Snugglee Live — current development handover

Updated 2026-10-26. This file supersedes older source-selection and tool-compatibility instructions. Existing archives and historical records remain preserved.

## Selected source

The current primary app is Expo/React Native **3.9.7**, recovered from the complete 20 October source snapshot at `0d9bc0207ff45182cd98fc749c9b575544bee2cc`. All 1,009 files in that snapshot passed their recorded lengths and SHA-256 checks. Earlier LiveKit-pilot and quality-fix paths are already present; do not reapply older patches over this cumulative source.

`CURRENT-SOURCE-ARCHIVE.json` describes the complete current app/backend/reference/website payload and its split parts. The original 3.9.6 archive and reviewed historical test override remain unchanged. The default restore command now selects current source. `RESTORE_ARCHIVED_SOURCE.py` preserves the original helper; `RESTORE_SOURCE.py --original-only --verify-only` verifies the original archival baseline.

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py
```

If existing local files differ, the entire restoration is refused before writing. Use a fresh clone or `python3 RESTORE_CURRENT_SOURCE.py --output ../snugglee-current` after reviewing the destination. Do not run original-only restoration into current source. The primary app is `source/`; `source/flutter/` remains incomplete.

Twenty-one original Flutter artwork files and the original scope PDF omitted by the newer snapshot were preserved. Twenty-two older iOS native files are retained under `historical-native/ios-3.9.6/`, outside the active 3.9.7 app pending compatibility review. Their exact provenance is in `PRESERVED-ORIGINAL-FILES.json`. The official website is under `website/`, with its original history bundle retained separately. `CURRENT-SOURCE-TEXT.txt` is a readable text export; binary assets remain in the split archive.

## Recorded release state and next work

`LATEST-SOURCE-VERIFICATION.json` is the 20 October record: client checks passed, 683 tests passed, zero failed, two skipped, and Android JavaScript export passed. It records the room-activities migration as applied, while the latest OTA was pending Expo authentication. Its compatible Android base is 3.9.7 (29); compatibility does not publish an update. These application checks were not rerun on 26 October.

Keep Supabase `fzpokiuqrnqqlrgryfat`, Expo project `2ae6dba3-70fc-46b1-af67-de0ad6d71d82`, owner/slug `snugglee` and app ID `com.snugglee.app`. Agora remains the production voice provider; LiveKit remains a gated pilot. Read `source/SELF-HOSTED-PILOT.md`, `source/docs/backend-release-readiness.json`, `source/docs/ROOM-ACTIVITIES-2026-10-20.md` and `source/docs/DEVICE-ACCEPTANCE.md`. Recorded provider-enforcement/dispatcher readiness, native voice, billing, login, phone performance and regional concurrency still need acceptance. Reconcile actual database history before applying SQL; do not replay recorded migrations.

From `source/`, inspect scripts, then use the existing lockfile with `npm ci`, `npm run typecheck`, `npm run check:server` and `node --test --test-concurrency=1 tests/*.test.cjs`. Native voice/login/billing require the correct native build and device tests, not just a web preview.

## How to continue

Open an authenticated clone of this existing private repository in Claude Code or Cursor. Read `AGENTS.md`, `CLAUDE.md`, this file, `PROJECT-STATE.json` and `ENVIRONMENT.md` before changing code. Use a new task branch. Source is deliberately stored in verified archives; an absent `source/` directory is not an instruction to recreate the application. Inspect the restore helper and run the documented verification before restoration. Keep a clean clone for a different snapshot; helpers refuse to overwrite modified files.

Preserve current app IDs, service projects, signing lineage, roles, balances, item identifiers, source archives and Git history. Keep private keys, tokens, real environment values, database rows and stored customer files outside Git. Existing token-free MCP configurations remain separate from client authorization. Sign into and authorize each development tool and backend separately; no Claude, Cursor or Lovable account connection is claimed.

Run the selected app's pinned installation and relevant checks before feature work. Record actual commands, results, source version and remaining gaps. Historical tests, source presence, deployment and real-device acceptance are separate evidence. This preservation task did not rerun full application builds, native calls, payments or live service acceptance, and did not alter production services or data.

## Lovable

Official documentation checked on 25 October 2026 now describes a gradually rolled out **Upload code** ZIP import, up to 250 MB, if that option is available in the account. This rebuilds an app using Lovable's stack and migrates backend/authentication. Git sync after an import creates a new repository. It does not connect an existing canonical repository for unchanged continuation. No Lovable account, import, service migration or production cutover has been tested or performed by this handover.

For Snugglee's native Expo app, continue with Claude Code or Cursor; a Lovable web version is a separate migration. For the web apps, import a clean ZIP of the deliberately selected application directory, excluding live environment files, dependencies and generated outputs. Preserve actual source under Career OS's `build/` directory. Review authentication, data ownership, storage and provider contracts before any cutover. A source ZIP contains no live customer data or provider authorizations.

References: https://docs.lovable.dev/features/projects/import-project and https://docs.lovable.dev/integrations/github.
