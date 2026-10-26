# Snugglee Live — completion checks and remaining acceptance

Updated 26 October 2026. Current native source remains Expo/React Native 3.9.7.

## Completed source corrections and checks

- Preserve the complete 1,063-file current payload, original archive parts, recovered artwork, historical iOS files, official website and history.
- Declare jose 6.2.12 and @types/node 26.5.1 in the server-function package so a standalone functions installation resolves its imports and type references. Preserve the existing dependency pins and add these to its lockfile.
- Correct the app README's entry point to the current 3.9.7 source while retaining historical release notes.
- Application TypeScript check passed during this task. The existing suite reported 685 total: 683 passed, zero failed, two skipped. Android JavaScript export passed. Those app checks were measured before the session interruption; runtime app source is unchanged by these dependency/documentation corrections.
- All 20 server entry points passed Deno 2.9.6 checking with the corrected functions dependencies. No production function was deployed by this task.
- Database metadata and a read-only SQL check reported snugglee-production ACTIVE_HEALTHY, 88 public tables, all with RLS enabled. This is a point-in-time observation, not a full permission/security or runtime acceptance certificate. Security advisors still reported the existing authenticated RPC review items and disabled leaked-password protection; private service tables intentionally have no client policies.

## Remaining release work

- Reconcile the current Expo dashboard and installed native build before publishing. The retained 20 October record named a 3.9.7 (29) compatible base and a pending OTA; its current publication state was not independently rechecked.
- Test real-device sign-in, microphone consent/revocation, room join/leave/reconnect, moderation enforcement, headset/background transitions, profile visitors, entrance/frame presentation, heart bursts and gameplay.
- Test paid transactions and restore flows in provider test environments, then obtain release acceptance. No real purchase or payout was made.
- Keep Agora as the production provider and LiveKit as a gated pilot. Provider enforcement/dispatch workers, regional latency and concurrent-user acceptance remain distinct checks.
- Preserve Supabase fzpokiuqrnqqlrgryfat, Expo project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82 and com.snugglee.app. The optional Flutter port remains incomplete and must not replace the native app implicitly.

## Work that still needs live acceptance

Source preservation and the checks below are complete. This is not a certification that every roadmap feature is finished or every live service works. Credentials, provider accounts, production rows and stored user files are separate from source and were not copied into Git.

Claude Code and Cursor must be signed into separately and authorized for these private repositories and the relevant services. Use this repository's CONTINUE-PROMPT.txt. Keep secrets in ignored local settings or provider secret controls. The code is archived; restore before editing. Lovable imports rebuild the stack/backend and require a separate migration review. Keep native Snugglee development in Claude Code or Cursor.

## Current restoration and continuation

From a fresh repository root:

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py
```

The default selects WORKING-SOURCE-ARCHIVE.json and includes the reviewed corrections. It validates complete archive/file hashes and preflights every conflict before writing. If an older snapshot is already expanded, use a fresh clone or `python3 RESTORE_WORKING_SOURCE.py --output ../separate-working-copy`; it refuses to overwrite modified or conflicting source. Use `python3 RESTORE_SOURCE.py --original-only --verify-only` only to inspect the preserved archival baseline. FunnLov's separate deployment helper remains a historical baseline and does not include the new corrections.

Open the repository root in Claude Code or Cursor, then paste CONTINUE-PROMPT.txt. Verify/install the pinned dependencies, run the recorded checks and choose one bounded task on a new branch. Save code, results and updated state back to GitHub. No Claude, Cursor or Lovable account was connected by this source work.
