# Backend connections for the recovered applications

Verified 10 October 2026. GitHub source, runtime credentials and tool authorization are separate.

| Application | Existing backend | Verified state |
| --- | --- | --- |
| Snugglee Live | Supabase snugglee-production, fzpokiuqrnqqlrgryfat | ACTIVE_HEALTHY; read-only SQL passed; 88 public tables have RLS; 60 applied migration records; 18 active deployed functions. |
| FunnLov | Supabase video-public-product-deploy-ready, zcqsvtojibumbvjpupus, funnlov organization | ACTIVE_HEALTHY after the authorized resume; read-only SQL passed; 18 public tables have RLS; 7 applied records; backend is Next.js API routes. |
| Career OS | Sites appgprj_6aad0371a1fc8191a85b088f2a86695f; D1 DB, R2 BUCKET, Sites authentication | Active version 5; D1 applications, documents and profiles table names verified. This app does not use Supabase. |

## Claude Code and Cursor

Snugglee and FunnLov have a token-free .mcp.json at the repository root for Claude Code and .cursor/mcp.json for Cursor. Each config names only that application's Supabase project, with read_only=true and features=database,functions,docs. Open the repository ROOT, review the config and complete the provider's OAuth flow in your chosen tool. Claude Code exposes connection/authentication through /mcp. Verify the project ref before querying. The configs do not contain tokens or authorize an account automatically. Read-only database access can still expose rows; inspect required schema metadata only for the handover.

For a custom remote connector in Claude web, use the endpoint belonging to the intended app:

```text
Snugglee: https://mcp.supabase.com/mcp?project_ref=fzpokiuqrnqqlrgryfat&read_only=true&features=database,functions,docs
FunnLov: https://mcp.supabase.com/mcp?project_ref=zcqsvtojibumbvjpupus&read_only=true&features=database,functions,docs
```

Use the existing Supabase account and matching organization. Changes require a separate development environment and deliberately granted access. Never apply one application's migrations to the other. Reconcile source SQL against live migration history first; different grouping/numbering is not proof that individual migrations are missing.

Career OS has no Supabase connector config because its actual backend is D1/R2. Continue its existing Sites workflow. Moving hosts requires binding/data migration and server-verified authentication; a visitor-supplied oai-authenticated-user-id header is not authentication outside the Sites gateway.

## Runtime and other services

The ENVIRONMENT.md files list public frontend configuration and server-only settings separately. Keep actual values in the local/provider environment. Public publishable configuration was used only in an ignored audit environment for the FunnLov build; no key values are included in this handover. Source files are not provider accounts. Expo signing, Agora, RevenueCat, Apple/Google, LiveKit, Stripe, Vercel settings, D1 rows and R2 files are not transferred by GitHub or MCP configuration.

Snugglee retains Expo owner/slug snugglee, EAS project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82 and app identifier com.snugglee.app. The last observed EAS build is Android 3.9.4 (26), while recovered source is 3.9.6. A successful JavaScript export does not verify a native binary, login, room audio or store billing.

FunnLov's existing Vercel CLI deployment serves funnlov.com from funnlov-coomeet-style-redesign. It was observed as not Git-connected. Its public LiveKit URL is wss://funnlov-vcq895nm.livekit.cloud. No Stripe variables were listed in the inspected Vercel settings; payment setup and two-user calls remain unverified.

## Official configuration references checked 10 October 2026

- https://code.claude.com/docs/en/mcp
- https://cursor.com/docs/mcp
- https://supabase.com/docs/guides/ai-tools/mcp

Claude, Cursor and n8n account authorization has not been completed here. Lovable's current Git sync does not import an existing GitHub repository.
