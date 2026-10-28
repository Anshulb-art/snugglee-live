# FlutterFlow continuation — 28 October 2026

Use this alongside `CURRENT-HANDOVER.md`, `COMPLETION-STATUS.md`, `AGENTS.md`, `PROJECT-STATE.json` and `ENVIRONMENT.md`. The verified 26 October working-source archives and restoration commands remain authoritative for the existing applications. This document adds a FlutterFlow path; it does not record a completed port, connected account or release.

## Choose the project deliberately

| Project | Existing implementation | FlutterFlow work |
| --- | --- | --- |
| Snugglee | Expo/React Native 3.9.7; Agora production, LiveKit pilot; an incomplete optional Flutter port | Rebuild selected screens and Dart integrations in a separate FlutterFlow project. Reuse recovered art and documented contracts; inspect the incomplete port before reusing pieces. Preserve app/signing identity and test voice, reconnect, moderation, games and billing on devices before considering a replacement. |
| FunnLov | Next.js web application; Supabase, LiveKit and Stripe | A FlutterFlow mobile client is a separate implementation. Reuse reviewed APIs and database contracts, preserving server-side wallet, consent, matching, moderation and payment checks. Its premium brief includes unfinished requirements. |
| Career OS | Vinext/React; D1 `DB`, R2 `BUCKET`, Sites authentication | Build a separate client only after designing authenticated server APIs. A FlutterFlow client does not carry the Sites identity gateway, D1 rows or R2 files. Do not accept a visitor-supplied identity header or silently move its backend to Supabase. |

These React/Expo/Vinext sources are reference inputs for a Flutter/Dart port. Connecting a GitHub repository does not translate their screens and runtime into an editable FlutterFlow project.

## Claude Code with FlutterFlow

The official FlutterFlow Claude Code plugin supports creating and editing projects in the visual builder. With Git, Dart/Flutter and Claude Code installed, run inside Claude Code:

```text
/plugin marketplace add FlutterFlow/flutterflow-claude
/plugin install flutterflow@flutterflow
```

Start a new local Claude Code session in a separate FlutterFlow workspace and use `/flutterflow:build`. Authenticate through the plugin's clipboard or masked terminal flow. Keep the API token out of chat and Git. Bind a verified existing FlutterFlow project ID when continuing one; a GitHub repository name is not that ID. Review changes in the builder and run the app before accepting them.

## Cursor and other MCP clients

FlutterFlow's official CLI provides a project-scoped AI workspace. After installing its current CLI, run `flutterflow ai init` in a separate parent folder and follow its masked authentication/setup wizard. Use the generated server definition with the chosen MCP client's documented configuration. The wizard lists supported coding CLIs; do not assume it registers Cursor automatically. Review the selected server and permissions in Cursor before use. FlutterFlow's cloud project remains the visual source of truth; ordinary local edits alone do not update it.

The official VS Code extension provides a narrower custom-code workflow for Dart actions, widgets, functions and dependencies. Its documented availability is Growth plan or higher; verify the account's current entitlement. Full code export is not the same as importing arbitrary external source into the visual builder.

## Keep generated and custom work reviewable

Use a separate repository for the FlutterFlow implementation so generated files cannot replace these original archives. Record its eventual project ID and repository link here after they actually exist. FlutterFlow exports to the `flutterflow` branch, which subsequent exports overwrite. Keep custom code on `develop` or a task branch, review `flutterflow` → `develop`, then promote tested changes to `main`. FlutterFlow's internal branches and GitHub branches are distinct.

Commit or back up custom-code changes before a pull/push; the VS Code extension can overwrite edited files. Keep project/token settings private. First prove a small signed-in, owner-scoped read/write flow, then test provider-specific features. No purchase, production migration, store publication or automatic replacement of an existing app is implied.

## Start prompt

Paste `FLUTTERFLOW-CONTINUE-PROMPT.txt` into the chosen coding agent. Keep `CONTINUE-PROMPT.txt` for work on the existing stack.

## Access check on 28 October

FunnLov's Vercel project access retry returned HTTP 403 for team `team_ar2yhgwi0jXp9Tif801d9U0A`; its Supabase project `zcqsvtojibumbvjpupus` also denied this connection. Team approval and project authorization remain necessary for live inspection. Expiring authorization links are intentionally kept out of repository documents. No live settings changed in this documentation update.

## Official references checked on 28 October 2026

- https://docs.flutterflow.io/flutterflow-cli/claude-code/
- https://docs.flutterflow.io/flutterflow-cli/build/
- https://docs.flutterflow.io/exporting/push-to-github/
- https://docs.flutterflow.io/collaboration/branching/
- https://docs.flutterflow.io/concepts/custom-code/vscode-extension/
