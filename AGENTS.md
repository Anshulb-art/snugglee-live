Completion audit (10 October 2026): read `COMPLETION-VERIFICATION.json` and `ENVIRONMENT.md` for checks actually run, current backend identities and remaining access limits. Original archives and history are preserved.

# Snugglee Live — shared agent instructions

This is an existing application. Continue the recovered code and the current user task.

## Read first

Read RECOVERY-STATUS.md, CLAUDE.md, TOOLING-HANDOVER.md and PROJECT-STATE.json. Read SERVICE-VERIFICATION.json when present, then the dated HANDOVER.md, ENVIRONMENT.md and VERIFICATION.md. Current recovery evidence supersedes stale access/deployment claims in historical notes.

## Source and restoration

Repository: Anshulb-art/snugglee-live. Application: source/ — Expo 3.9.6; source/flutter/ is an incomplete alternative.

This repository initially stores the app in SOURCE.zip or split SOURCE.zip.part-* archives. Missing source/ is not an instruction to scaffold a replacement app. From the repository root, inspect RESTORE_SOURCE.py, run `python3 RESTORE_SOURCE.py --verify-only`, then `python3 RESTORE_SOURCE.py`. Keep original archive hashes and history. Use Python 3.9+.

Preserve Expo owner/slug snugglee, project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82 and com.snugglee.app. Supabase ref fzpokiuqrnqqlrgryfat is Snugglee only. Latest listed Expo build is Android 3.9.4 (26); this does not verify the recovered 3.9.6 source. Keep the website bundle separate from the mobile app. Reconcile the 59 source SQL files with 60 applied records before changing database history.

## Working agreement

- Inspect the current branch, status and recent commits before editing. Preserve newer user changes. Work on a new task branch; avoid force pushes or resets of shared history.
- Keep the existing framework, app/service identifiers, product behavior and assets unless the user’s task explicitly changes them.
- Keep API keys, live environment files, signing material, database rows and stored customer files outside Git. Provider authorization is separate from source access.
- Treat source recovery, dependency installation, builds, deployment and end-to-end acceptance as separate states. Report checks actually run and any blocked checks.
- The n8n workflow here is a prepared read-only import, not a connected integration. PROJECT-STATE.json is dated evidence, not live monitoring. Lovable does not support importing this repository through its current Git sync.
- Record the task result, commit and tests in a reviewable diff. Update the state record only from fresh evidence.

## Baseline to establish

Run relevant checks from the selected application directory after reviewing its README and environment requirements:

```sh
npm ci
npm run typecheck
npm run check:server
node --test --test-concurrency=1 tests/*.test.cjs
```

Baseline checks now have dated results in COMPLETION-VERIFICATION.json. Report the exact snapshot, command and remaining limits; successful compilation does not imply runtime acceptance. No production change is necessary to read or restore this project.

RESTORE_SOURCE.py now verifies a separate SOURCE-OVERRIDES.json/zip and safely applies one existing test-harness correction after original archive checks. Review SOURCE-OVERRIDES.patch. The original source archive stays unchanged. Use --original-only to inspect the unmodified archival source.
