# Claude backend connection

## Snugglee Live

The verified existing Supabase project is `snugglee-production` (`fzpokiuqrnqqlrgryfat`). In Claude web, open Customize > Connectors > Add > Custom > Web, name the connection Snugglee Supabase, and use:

```
https://mcp.supabase.com/mcp?project_ref=fzpokiuqrnqqlrgryfat&read_only=true&features=database,functions,docs
```

Follow the OAuth sign-in prompts using the existing Supabase account and its organization. The connection is restricted to this project and starts read-only for schema/function inspection. Use a separate development environment for changes. This handover does not transfer account authorization automatically. Never put a service-role key, database password, signing key, or personal access token into Claude chat.

## FunnLov

The recovered source uses Supabase, LiveKit, and Stripe. Its environment example has no Supabase project URL or project ref. The accessible Supabase account lists only snugglee-production. FunnLov's live backend association has not been established: do not invent a project or connect the FunnLov migrations to Snugglee merely because both use Supabase. Identify the existing authorized provider configuration before connecting or applying migrations.

## Career OS

The existing application uses ChatGPT Sites hosting with Cloudflare D1 (`DB`), R2 (`BUCKET`), and Sites-owned authentication, rather than Supabase. The source export does not include D1 rows, R2 objects, or the Sites authentication gateway. Continue the existing hosting through its supported workflow; moving to another host requires actual bindings/data migration and server-verified authentication.

## Official setup references (checked 9 October 2026)

- https://supabase.com/docs/guides/ai-tools/mcp
- https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities

These notes prepare the connection; they do not claim that Claude authorization is already complete.
