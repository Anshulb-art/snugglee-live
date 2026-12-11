# Validation record — Snugglee 3.8.0

Performed September 14, 2026 in the development workspace.

| Check | Result |
| --- | --- |
| Automated regression suite | 53 tests passed; 0 failed/skipped |
| TypeScript | Passed |
| Expo Doctor | 21/21 checks passed |
| Android and iOS JavaScript/Hermes export | Passed; both bundles generated |
| Android and iOS native configuration generation | Expo prebuild passed; native compilation/signing not performed |
| Android billing return and deep links | Generated manifest retains singleTop plus snugglee and exp+snugglee schemes |
| Edge Functions | All 14 entry points passed Deno type checking |
| Production dependency audit | 0 known advisories reported by npm audit --omit=dev |
| Database migration execution | All three current incremental migrations executed against the isolated PGlite fixture, which restores actual schema metadata and row policies |
| Actual PostgreSQL crypto API | Read-only SELECT verified bcrypt work factor 10, 60-character hash length, correct-password match and wrong-password rejection; no data was written |

## What the new tests cover

- Private invitations, denial, password boundary, lock, ban, host-only controls and membership-role spoofing.
- Failed-attempt counter persistence, expiring presence, access loss, maximum credited heartbeat interval, removed-session behavior, worker authorization, and empty-room closure.
- Visit-specific cleanup, single in-flight join, unmount during admission, explicit password retry, expired-lease reconnect, and prolonged network loss.
- Withdrawal configuration required, server amount/fee arithmetic, ownership, explicit terms acceptance, expiry, revised rates, forged legacy API attempts, quote/request deduplication, and one wallet reservation.
- Event host-only editing, creation retries, version conflicts, scheduling validation, subscribe/unsubscribe, duplicate reminder runs, edits and cancellation notifications.
- Earlier photo bytes/upload/save/layout, stale profile response, room entrance timing/queue/expiry, wallet/store, games, social access, moderation/push/deletion and dependency adapter regressions remain in the suite.

## Limits of this evidence

PGlite does not include OpenSSL pgcrypto. Room tests replace only crypt/gen_salt with clearly labeled test functions; application SQL is unchanged. The real crypto API was checked separately through a read-only PostgreSQL query. This is not a full native PostgreSQL integration or concurrency pass.

An attempt to run a native PostgreSQL test server here was blocked by the environment's single-UID namespace (PostgreSQL cannot run as root and no regular UID is mapped). No production connection was used as a workaround. The optional test:postgres command now targets an explicitly supplied isolated local server via SNUGGLEE_TEST_DATABASE_URL. It needs pgcrypto and test database/role creation privileges. Run that gate on a normal development/CI machine and run staging concurrency tests before production. No native database server is bundled with the mobile dependencies.

No production migrations/functions/cron schedules were deployed. No native APK/IPA was compiled, signed or installed. No physical-phone tests, actual push, SMS, store purchase/refund, money transfer or third-party provider test was performed. An exported JavaScript bundle is not an APK. No load capacity, background voice reliability, professional animation performance, compliance or app-store approval is claimed.

The optional native test harness creates a separate temporary test database for each database test and drops it on close. Its fixture roles are created on the explicitly selected local test server if absent. Use a disposable test server, never a port-forward to production.
