# Authentication activity update verification

Verified on 8 October 2026 UTC (9 October in Berlin). This section covers the new sign-out/timestamp/count changes. The original login-only verification report is retained below for its earlier source revision.

- Focused login, logout, Edge-handler and database tests: **30 passed, 0 failed**.
- Deno type check for the current `record-login` and `record-logout` entrypoints and handlers: **passed**, using the installed Supabase JS 2.116.0 types.
- The combined migration request expired before applying anything. Five smaller migrations were tested and applied through the migration connector, then local filenames were aligned with the authoritative production migration versions.
- `record-logout` version 1: **ACTIVE**. The function performs its own `auth.getUser` and live-session checks before invoking Auth sign-out.
- Unauthenticated deployed endpoint request: **HTTP 401**, `AUTH_REQUIRED`.
- Live SQL fixture: session creation timestamp, retry uniqueness, single global sign-out count, per-session sign-out times, a later session left untouched, owner response confidentiality and audited access **passed**. The fixture transaction was rolled back. An initial fixture check incorrectly looked for account status on `profiles`; that check was corrected before the successful verification.
- Post-fixture database: **0 test accounts**, **6 genuine recorded sign-ins across 3 accounts**, **0 recorded sign-out actions**. The six rows came from retained Auth sessions.
- Live permissions: authenticated clients cannot call either sign-out RPC or select the raw summary; the service role can call the RPCs. Sign-out table RLS is enabled. The existing hourly 30-day cleanup job remains active and now also removes old sign-out events.
- New-object advisor findings are informational: [RLS enabled with no policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) is intentional for the server-only private table; its new [unused index](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) has no production sign-out data yet. No warning/error finding names the new objects.

The focused tests cover authentication, server-derived ownership, invalid payloads, revoked/foreign sessions, per-session uniqueness, global scope, duplicate completion, request failure, local-session cleanup, owner reason checks and audit, raw-table restrictions, policy compatibility and 30-day retention. Closing the app and token refresh do not count as explicit sign-outs.

A full application TypeScript check, complete existing suite and platform bundles were **not rerun for this incremental patch**: this workspace contains the patch files, not the complete current app source. No signed APK/IPA or physical-device test was produced here. Apply this patch to the complete source, run the application checks, build/install it on iOS and Android, and verify one sign-in and explicit sign-out in the owner view. Older installed builds cannot report the newly added sign-out actions.

---

## Earlier login-only source revision

# Snugglee 3.9.6 login recording verification

Completed on 9 October 2026 for the shared iOS and Android source.

- TypeScript application check: passed.
- Deno type check for `record-login`: passed.
- Complete automated suite: 388 passed, 1 skipped. The skipped test needs a local PostgreSQL server for its concurrent transaction check.
- Focused final backend tests: 5 passed after tightening the existing INSERT policy to deny client writes.
- Production iOS Hermes export: passed.
- Production Android Hermes export: passed.

The initial parallel verification run exhausted the workspace memory while bundling and running database tests together. The full tests were rerun with one test worker and the platform exports ran individually; all checks above completed successfully.

## Live backend verification

`record-login` was deployed as version 1. The database change was applied in bounded transactions after the connector failed on the complete migration request. Its exact source version, `20261008223722`, is recorded as applied in the database migration history.

A rolled-back live database fixture confirmed two platform records (iOS and Android), correct model/user-agent storage, precedence of the authentication service IP, the gateway-IP fallback, and one row per session on retries. The fixture left no test accounts, sessions or login records behind.

Live permissions confirm that authenticated clients cannot read or write `user_logins` or call the server recording RPC. The service role can call the recording RPC, RLS remains enabled, and the hourly 30-day cleanup job is active. An unauthenticated request to the deployed endpoint returned HTTP 401 with `AUTH_REQUIRED`.

Focused tests cover revoked/expired/other-user sessions, invalid metadata, forged request fields, untrusted forwarded IP prefixes, bounded retries, account switching, owner-only access, audit events, retention and account deletion. The owner response does not expose session IDs, refresh secrets or tokens.

## Checks requiring installed builds

A signed APK/IPA was not generated in this workspace: Expo CLI reports no authenticated account here. Expo sign-in on a different computer does not sign this workspace in. Existing build scripts are included for Android and iPhone.

No physical iPhone/Android sign-in was performed here. Verify one fresh sign-in on each installed build and inspect **Owner account security → Recorded sign-ins**. Missing OS-provided values are shown as unavailable. Earlier empty records cannot be backfilled with historical device details.
