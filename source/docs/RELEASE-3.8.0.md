# Snugglee 3.8.0 — remaining-feature implementation

September 14, 2026. This is an updated source release candidate. The production database connection is still read-only; none of these migrations or functions were deployed. There is no signed APK in this ZIP. September 16 remains a target that requires the deployment, provider and device gates below.

## Added since 3.7.0

| Feature | Implemented behavior | Where to use it |
| --- | --- | --- |
| Private-room admission | Server-enforced passwords or recipient-specific invitations. Password hashes live in a private table. Password verification uses the existing PostgreSQL pgcrypto bcrypt implementation, work factor 10. Failed attempts are limited to 10 per account per minute. Locks and bans still apply. | Create room; Room → Host controls → Room access & activity |
| Invitations | Host/cohost/authorized admin invites a Snugglee ID for 24 hours; recipient enters through Notifications. Revocation stops future entry. Current listeners remain until removed or disconnected. | Room access; Notifications |
| Join by ID | A public numeric room ID opens the admission screen. Private rooms are excluded from the discovery listing. Room metadata is still readable to signed-in users; private chat requires admission. | Explore → Join by room ID |
| Room sessions | Server-created membership and listener/host roles; client cannot insert a forged host membership. One room visit per account. Visit-specific cleanup prevents an old phone from deleting a new session. Removed sessions do not silently rejoin. | Automatic |
| Presence expiry | 20-second heartbeat, 90-second lease, bounded reconnect. Expired users lose membership visibility and chat/game access. A worker removes expired rows and closes rooms that have been empty for over two minutes. The worker must be scheduled. | Automatic; presence-worker |
| Room activity | Visit count, unique visitors, and server-confirmed listener minutes over 30 days. Each heartbeat credits at most 30 seconds; disconnected time is excluded. No rewards are calculated from this data. | Room access & activity |
| Withdrawal quotes | Configurable currency/rate/fees/limits/terms; server calculates the quote, shows net amount, and requires explicit acceptance. Quotes expire in 10 minutes or when policy changes. Reservation is idempotent by request key and quote. No commercial rate is prefilled. | Wallet earnings → Withdrawals; Admin review |
| Event editor | Native date/time selection, title/description/language, optional own-room link, edit, cancel, version conflict checks, and retry-safe creation. Starts 5 minutes–180 days ahead; maximum duration 24 hours. | Events |
| Event reminders | Subscribe/unsubscribe, changes/cancellation notices, and an idempotent scheduled reminder worker. Notifications link to Events. Room links still require room admission. | Events; Notifications; event-reminders |

The existing photo-save, profile layout, 16 distinct transparent entrance sequences, store/VIP, wallet, gifting, games, safety, deletion and billing work from 3.7.0 is retained. Own-room entrances remain independent of Agora connection success. Other-user entrance discovery still uses the four-second room poll; this update does not claim instant Realtime fan-out or professional SVGA/VAP rendering.

The date/time picker adds a native module. Rebuild the development client. Changing Metro alone cannot add it. [Expo date/time picker](https://docs.expo.dev/versions/latest/sdk/date-time-picker/) · [PostgreSQL password hashing](https://www.postgresql.org/docs/current/pgcrypto.html#PGCRYPTO-PASSWORD-HASHING-FUNCS).

## Deployment order — required before using this client

1. Back up the current database and restore a staging copy. This code was verified against tests/fixtures/live-schema.json. The earliest bundled 0001_core.sql is an obsolete starter schema; do not blindly replay the entire migrations directory or run db push against production.
2. On a matching staging database, apply these incremental files exactly once, in order:
   - supabase/migrations/20260914123515_launch_candidate.sql
   - supabase/migrations/20260914195626_room_access_presence_quotes.sql
   - supabase/migrations/20260914201115_event_editor_reminders.sql
3. If the first migration has already been applied, apply only the latter two. Check the database and migration history first. These files contain BEGIN/COMMIT and are not empty-project installers.
4. Run ops/check-release.sql. Review access policies and test with ordinary accounts, a host and an administrator. Run the regular-user PostgreSQL integration suite and staging race tests before production deployment.
5. Deploy all 14 functions using ops/deploy-functions.ps1 with the exact staging reference. Keep the existing private provider secrets; add any missing values from ops/server.env.example. Do not put private keys in the mobile app.
6. Schedule authenticated POST requests about once per minute to presence-worker and event-reminders. They use the same exact Authorization value as WORKER_AUTH. Also schedule the existing push-worker and, when configured/enabled, moderation-worker. Event reminders create notification rows; push-worker sends the device alert. Scheduling is not enabled by this source package.
7. Build a new native Android client, point it at staging, install it on two physical phones, and complete docs/DEVICE-ACCEPTANCE.md plus the additional checks below. Test the iOS client separately if it is in scope for launch.
8. With an authorized writable connection, repeat the reviewed deployment to production during a release window. Require the updated client: old clients that insert room_members directly will be rejected. Do not mix new client code with an old database.

The live project inspected here remains fzpokiuqrnqqlrgryfat. No write route was used to work around the read-only connection. No provider payment, push delivery, account deletion, or production migration was performed.

## Configure withdrawals only after commercial review

Keep release_settings.payouts_enabled=false until identity verification, payout-provider integration, account mapping, reconciliation and published terms are ready. The new payout_policy table contains no row by default.

A trusted database operator must supply all of:

| Column | Meaning |
| --- | --- |
| currency / currency_decimals | ISO currency code and number of minor-unit decimal places |
| diamonds_per_unit / gross_minor_per_unit | Exact approved conversion; gross = floor(diamonds × gross_minor_per_unit ÷ diamonds_per_unit) |
| fee_basis_points / fixed_fee_minor | Fee = ceil(gross × basis points ÷ 10,000) + fixed fee, in minor units |
| minimum_diamonds / maximum_diamonds | Allowed range; the effective minimum also respects release_settings.minimum_payout_diamonds |
| terms_version / terms_url | Reviewed terms version and public HTTPS terms page |
| eligibility_text | Clear reviewed eligibility information shown before acceptance |
| enabled | Opens quoting only when release_settings.payouts_enabled is also true |

Policy changes automatically change revision and invalidate unaccepted quotes. Saved requests retain their financial snapshot. Test fixtures use explicitly fictional rates and example.test URLs; these are never seeded into production. Neither a profile verification badge nor an approved request is a substitute for payment-provider KYC. The app still does not automatically transfer money.

## Additional device and staging acceptance

- Enter own/public/private rooms on two phones. Confirm four-second entrance playback, unchanged chat position, correct cosmetic and voice admission.
- Invite a normal account by Snugglee ID; enter from Notifications. Try wrong passwords, expired/revoked invitations, lock and ban. Check that listeners cannot self-assign host roles using the API.
- Kill the app, wait beyond the 90-second lease, and confirm the listener disappears on another phone. Reopen and reconnect. Rejoin from a second phone and then close the first: the second session must remain. Test flight mode, background/foreground and Bluetooth. Mobile operating systems can suspend JavaScript heartbeats in the background; background voice continuity needs device validation.
- Remove a listener and verify the session stops automatically; it must not immediately reinsert itself. Issued Agora tokens can remain valid for up to five minutes on a hostile modified client; server-side Agora channel controls remain an operations gap.
- Confirm room activity uses real visits and excludes long offline intervals. These are server-confirmed presence measurements, not proof of human attention or fraud-resistant reward eligibility.
- Configure fictional payout policy in staging only. Review net amount and fee; change input, let a quote expire, change rates, double-submit and retry after a lost response. Confirm one reservation and one refund on rejection. Review the snapshot in Admin.
- Create an event in a non-UTC device timezone, including a daylight-saving transition if relevant. Edit from another device and verify stale edits fail. Test cancellation, reminders, unsubscribe/resubscribe, duplicate worker runs, worker downtime, and room access from an event.
- Verify scheduler health: reminders cannot arrive on time if workers are not running. The reminder scan covers 15 minutes before until 5 minutes after the start. Larger outages require operator recovery; this release does not backfill very late reminders.

## Still remaining

This pass completes the four areas above. It does not complete every item in the original scope.

- Authorized production deployment, scheduled workers, new signed native builds and real-phone acceptance.
- Store/RevenueCat product setup and lifecycle testing; payout provider, KYC, real transfers, reconciliation and reviewed commercial terms.
- Approved SMS setup and removal of test OTP access; EAS/FCM/APNs; AI credentials, budgets and provider tests.
- Professional SVGA/VAP assets and native renderer, licensed final graphics and a proper launcher/splash/store asset set.
- Complete localization/RTL and theme coverage; advanced game engines; separate web administration; referral anti-fraud/reward qualification.
- Sustained voice/load tests, crash reporting/alerts, backups/recovery rehearsal, reviewed legal/retention/public help and deletion pages, store submission/review and support staffing.

Do not describe any of these as production-ready based on unit tests or the local source ZIP. docs/RELEASE-3.7.0.md remains the detailed previous-release record; this document supersedes its private-room, presence, quote and event gaps.
