**Current handover (2026-10-26): read [CURRENT-HANDOVER.md](CURRENT-HANDOVER.md) first. It supersedes the dated instructions below for source selection, restore commands and Lovable imports.**

The following text is preserved as historical context; its service observations and tests retain their original dates.

---

Completion audit (10 October 2026): read `COMPLETION-VERIFICATION.json` and `ENVIRONMENT.md` for checks actually run, current backend identities and remaining access limits. Original archives and history are preserved.

# Snugglee Live — Claude, Cursor, n8n and Lovable handover

Prepared 10 October 2026. This configures repository instructions and provides an unconnected read-only n8n workflow; it does not claim account integrations are active.

## Existing project

- Repository: https://github.com/Anshulb-art/snugglee-live
- Source: source/ — Expo 3.9.6; source/flutter/ is an incomplete alternative.
- Stack: Expo, React Native, Supabase, Agora, RevenueCat.

Preserve Expo owner/slug snugglee, project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82 and com.snugglee.app. Supabase ref fzpokiuqrnqqlrgryfat is Snugglee only. Latest listed Expo build is Android 3.9.4 (26); this does not verify the recovered 3.9.6 source. Keep the website bundle separate from the mobile app. Reconcile the 59 source SQL files with 60 applied records before changing database history.

## How the tools work together

Keep this existing private GitHub repository as the shared source record. Use one branch per task and separate local workspaces when two agents work at once. Push work to a branch, review its diff and tests, then merge deliberately. Pull the merged changes before another tool starts. A shared repository does not share chat history; commit concise decisions and test evidence so the next tool can continue.

| Tool | Use for this existing project | Setup still needed |
| --- | --- | --- |
| Claude Code | Restore the archived source, inspect/edit/test the real app, commit on a task branch. | Sign in and authorize this private repository, or open an authenticated local clone. |
| Cursor | Open the same cloned repository root; its agent reads AGENTS.md. | Cursor installed/signed in and Git access on that computer. |
| n8n | Read project status, coordinate approved workflows and later call deliberately selected service APIs. It is not an Expo/Next.js IDE or an app-source importer. | An n8n instance and separately configured credentials. |
| Lovable | Optional new web companion/UI prototype, maintained separately and reviewed before code is incorporated here. | Its current Git sync cannot import this existing GitHub repository. |

Lovable’s documentation states that existing GitHub repository imports are unsupported. Its two-way sync starts with a Lovable-created project/repository. Do not replace this application, create a duplicate “canonical” repository, change its framework or assume Expo/D1 compatibility just to force an import. If an existing Lovable-origin project is later found, verify its repository and branch before using its sync.

## Open in Claude Code or Cursor

Clone this repository using your own authorized GitHub account. Open the repository ROOT so CLAUDE.md, AGENTS.md and recovery instructions remain visible. Use Python 3.9+ (on Windows, use `py -3` where `python3` is unavailable):

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py
```

The restored code is under source/. The existing helper verifies hashes and preserves modified files. The GitHub main branch currently stores source archives rather than normal expanded app paths. Restoring locally makes them editable; it does not by itself commit them back to GitHub. On the first development branch, review RECOVERED-SOURCE-PATHS.txt and the staged diff before importing expanded source. Never blanket-force-add environment files or dependency directories.

Use the existing project’s package manager and inspect scripts before dependency installation. Baseline commands below are proposed checks, not claims that a build has passed. Preserve lockfiles rather than silently regenerating a different dependency tree. Native builds and live service tests have their own requirements.

## n8n: read the repository’s dated status

N8N-READ-PROJECT-STATE.json is an INACTIVE workflow definition prepared for import. It contains a manual trigger and a single authenticated GET request for this repository’s PROJECT-STATE.json. It does not deploy, write GitHub files, send messages or access a database. No credential ID, token, account connection, schedule or webhook is embedded. It has been checked structurally, not executed in an n8n account.

1. Download N8N-READ-PROJECT-STATE.json from this private repository.
2. In your n8n editor, choose Import from File.
3. Open Read project state. Select or create a GitHub API credential in n8n’s credential store. For this GET endpoint, use a fine-grained token limited to the intended repository with Contents: read and an appropriate expiry. Never put the token in a workflow field, Git file or chat.
4. Run the workflow manually. It should return this project’s slug, observed date, source locations and documented gaps. A 404 can mean the credential cannot access this private repository; check its selected repositories before assuming the file is absent.
5. Confirm the project and observed date. The returned document is a maintained recovery record, not a live health check. A successful GET proves access to that record only.

The account authorization and first n8n run remain outstanding. Importing this definition does not automatically connect Supabase, Expo, Vercel, LiveKit, Stripe or Claude. Add future integrations only for a defined workflow, with separate development/production credentials. Do not give n8n production database administration or automatic merge/deployment privileges for this read-only task.

## Handoff after each development task

Record the branch and commit, changed files, exact checks/results, migration implications and remaining gaps in the pull request. Update PROJECT-STATE.json only when fresh evidence supports the change, including its observed date. Do not store credentials or customer records there. Keep proposed work, source present, built, deployed and functionally tested as separate facts.

## Official references checked 10 October 2026

- Claude Code cloud/repository access: https://code.claude.com/docs/en/claude-code-on-the-web
- Cursor AGENTS.md: https://cursor.com/docs/rules
- Lovable Git sync limitations: https://docs.lovable.dev/integrations/github
- n8n workflow import: https://docs.n8n.io/build/manage-workflows/export-and-import.md
- n8n HTTP Request: https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest
- n8n GitHub credentials: https://docs.n8n.io/integrations/builtin/credentials/github
- GitHub read-only file API: https://docs.github.com/en/rest/repos/contents

Token-free Claude Code and Cursor Supabase configuration in `.mcp.json` and `.cursor/mcp.json` requests read/write mode for this application's project only, as requested on 10 October 2026. Review it and complete separate Supabase OAuth with Database read-write permission; see CLAUDE-BACKEND-CONNECTION.md and SUPABASE-CONNECTION-MODE.json. The files do not connect an account; Claude/Cursor writes have not been tested.

The restored Snugglee code includes one reviewed test-harness correction from `SOURCE-OVERRIDES.zip`, verified against its original and updated hashes. Review `SOURCE-OVERRIDES.patch`. Runtime application source and original archives remain unchanged. `RESTORE_SOURCE.py --original-only --verify-only` verifies the unmodified archival baseline.
