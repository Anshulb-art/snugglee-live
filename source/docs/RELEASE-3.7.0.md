# Release candidate — September 14, 2026

## Decision

Target date: September 16, 2026. This candidate is ready for the next validation stage, not a claim of production readiness. The connected production database is read-only, so no live migration, function deployment, payment, push, or account deletion was performed. A release with every originally requested feature is not complete.

## Implemented in this package

| Area | Concrete behavior |
| --- | --- |
| Photos and layout | Retains the reproduced React Native positioning fix, verified binary photo uploads, saved URLs, immediate profile updates and protection against older refresh responses. Profile and bottom navigation overlap fixes are retained. |
| Room entrances | Sixteen distinct transparent PNG atlases play for four seconds. Own-room entry remains independent of voice connection. A bounded queue plays simultaneous newcomers sequentially; expiry filtering, visit cleanup and stale completion protection are included. Other-member detection currently polls, so it can take approximately four seconds. |
| Store and VIP | Native RevenueCat checkout with localized store prices, subscription period/renewal text, restore and server-verified VIP synchronization. Mapped store events credit coins once per transaction; duplicate events and refund-before-purchase are handled. Refund deficits restrict access without negative wallets. Cosmetic ownership checks and charges are serialized without changing the existing purchase/VIP rules. |
| Gifts | Signed-in room admission and recipient checks; durable request keys make retries idempotent. Moment gifts also use an atomic server request. Ordinary clients cannot call functions with a forged sender. Owner system gifts create no withdrawable diamonds. |
| Creator withdrawals | Verified-account request/review/reserve/reject/record-paid workflow. Diamonds are reserved once and returned once on rejection. Staff system balances cannot withdraw; administrators cannot approve their own requests. This does not send money. |
| Admin and safety | Real account lookup, suspend/restore, live-room closure, reports, support replies, verification review, payout review, moderation flags and audit records. Sensitive actions require an authorized role and a recorded reason. |
| Social and messaging | Moments feed, images/video, likes, comments, deletion, filters, gifts and reporting. Private/friends access, blocks and messaging preferences are enforced by database policies. DM photos/video/audio have in-app players. |
| Translation and assistance | Authenticated DeepL adapter for visible room/DM messages, translation caches and daily quotas. Room messages can translate automatically when enabled or by long press. OpenAI reply/rewrite/summary produces a draft for user review; it never sends automatically. |
| Text moderation | Optional queued moderation for Moment and room-message text, bounded retries, revision checks, atomic flag completion and human review. No automatic bans from model output. |
| Games | Synchronized Quick Quiz, Truth or Dare and Tic-tac-toe in a room modal that keeps the room mounted. Server membership/turn/version checks and private answer storage. No coin stakes. |
| Notifications | Permission/registration/settings, persistent opt-out, authenticated notification-center navigation, durable outbox, retries, delivery receipt handling and invalid-token removal. |
| Account deletion | Typed confirmation, recent sign-in, protected platform accounts and pending-payout checks. Removes own media, prepares financial retention records, revokes sessions and deletes the Auth user. Nonfinancial data follows existing cascade rules. |
| Build reliability | App error boundary; native dependencies pinned through lockfiles; Android billing return-mode/deep-link configuration; Android and iOS prebuild configuration. |

Dependency hardening: overrides select upstream decode-uri-component 0.5.0 and uuid 11.1.1. scripts/prepare-dependencies.cjs adds a CommonJS entry for the patched decoder so the existing React Navigation/query-string interface continues to work; the upstream ESM source and license remain intact. npm ci runs this adapter. Do not use --ignore-scripts for the mobile project. The separate server dependency install does not require this adapter.

## Still required before a quality launch

| Gate | Remaining work |
| --- | --- |
| Live deployment | Back up and review the actual production schema; apply the incremental migration and deploy all listed functions with authorized write access. These changes are currently local only. |
| Native app | Build/sign a fresh Android app and test on real phones. There is no APK in this ZIP. iOS needs its own build, device testing and store preparation. |
| Photo and entrance acceptance | Confirm on the user's actual phone after saving both images and entering own/other rooms. Prior screenshots alone do not prove this version works on-device. |
| Production billing | RevenueCat/store accounts, exact product mappings, merchant setup, sandbox lifecycle tests, webhook delivery monitoring and production reconciliation. Account alias/transfer migrations are not implemented; retain original app-user ownership for restore until a reviewed transfer workflow exists. Sandbox and production balances must use separate Supabase/RevenueCat app environments. |
| Payout launch | Payout provider, identity verification where required, published conversion/fee/eligibility terms, a server-generated fiat quote and payment reconciliation are unfinished. Keep payouts_enabled=false. This candidate only supplies the reviewed diamond-reservation workflow. |
| Voice and scale | Two-phone and sustained-room testing: mic roles/mutes, music mixing, headphones, Bluetooth, network changes, background/foreground, disconnect recovery, battery and load. No 10,000-user/concurrency claim. Presence is polled; crashed-client expiry and authoritative room-duration analytics need more work. |
| Professional animation | Renderer interface exists, but professional .svga/VAP assets, their native renderer and device performance validation are not supplied. PNG sequences remain the active renderer. Licensed/approved artwork and app icon/splash/store graphics are still needed; the existing logo is low resolution. |
| SMS and push | Live SMS provider approval/configuration and removal of public test OTP access. EAS project, FCM/APNs credentials, real device push registration, worker scheduling and receipt checks. No remote push was sent here. |
| AI services | Provider credentials, enabled model, data-handling review, budget limits and scheduled moderation worker. Media, live voice, and all private messages are not automatically moderated by this implementation. |
| Complete original scope | Full localization/RTL and theme coverage; private-room invitation/password admission; advanced game engines; a separate web admin portal; referral anti-fraud/reward qualification; complete event editing/reminders; accurate session analytics and stronger automated abuse controls. These are not all finished in this release. |
| Release operations | Reviewed legal/retention documents and deletion retention policy, public account-deletion/help pages where required, crash reporting/alerts, production backups/recovery rehearsal, app store metadata/review and support staffing. No compliance certification or store approval is claimed. |

The September 16 date cannot be treated as a guaranteed full launch until these gates are closed. Shipping disabled features or placeholders as if complete would contradict the quality requirement.

## Deployment order

1. Create a backup and a staging copy of the actual current database. The earliest bundled 0001_core.sql is a historical starter schema that differs from production. Do not run the whole migrations directory or use db push against production blindly.
   Point the device build's public Supabase configuration at that staging project before testing. The retained .env uses the existing project; local automated tests use an isolated database fixture and never contact it.
2. Review and apply ONLY supabase/migrations/20260914123515_launch_candidate.sql to the matching staging schema, then verify the flows. The file includes BEGIN/COMMIT and is a one-time incremental migration, not an idempotent installer for empty projects.
3. With an authorized writable production connection and a maintenance/release window, apply the same reviewed migration. The migration does not overwrite existing balances or profiles. New economic/provider switches default off.
4. Set the private secrets locally from ops/server.env.example and use the Supabase dashboard or secrets CLI. Do not put secrets in chat, source control or the mobile app. Existing Supabase-generated service credentials are supplied by the platform.
5. Deploy all twelve functions in supabase/functions, not only the new ones. Updated room-gift clients require the request-key API, and Agora/equip/mic functions require the account-status migration. Old clients may need an update notice during this rollout.
6. Set the public EAS/RevenueCat values in the local and cloud build environments; configure Firebase/APNs through your own accounts. Build the new native app.
7. Run docs/DEVICE-ACCEPTANCE.md and the provider tests. Keep charges and withdrawals closed until their gate passes.

From the extracted project, after Supabase CLI login, the deployment helper takes your exact target project reference:

```powershell
.\ops\deploy-functions.ps1 -ProjectRef YOUR_PROJECT_REFERENCE
```

Replace YOUR_PROJECT_REFERENCE with your staging or production project reference. Do not paste that placeholder unchanged. Existing production reference inspected during this task: fzpokiuqrnqqlrgryfat.

Function JWT gateway verification is disabled in config.toml because user functions explicitly validate the bearer token using auth.getUser and account status; workers/webhooks require a separate exact secret Authorization header. Do not remove those checks. See [Supabase function configuration](https://supabase.com/docs/guides/functions/function-configuration).

## Provider configuration

**RevenueCat:** use the Supabase user UUID as appUserID. Map actual Apple/Google product IDs to billing_products, including store, kind, coin/bonus amount or VIP tier, and active status. Prices shown to users come from the native store, not a hardcoded dollar amount. Do not change the meaning of a product ID after sale. Add your exact webhook Authorization value to both RevenueCat and REVENUECAT_WEBHOOK_AUTH. Set REVENUECAT_SECRET_API_KEY for subscriber reconciliation. Check the test webhook, an actual sandbox purchase, duplicate notifications, canceled checkout, subscription expiry/refund/restore and provider outage before opening billing. Environment mismatches are rejected, and unsupported transfers require manual investigation. [RevenueCat installation](https://www.revenuecat.com/docs/getting-started/installation/reactnative) · [webhook events](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).

**Push:** configure EAS project ID and FCM/APNs, then schedule POST requests to push-worker about once per minute with Authorization exactly matching WORKER_AUTH. Configure EXPO_ACCESS_TOKEN if Expo enhanced push security is enabled. The worker processes notification rows, retries and checks later receipts. Scheduling is an operator setup step; it is not active in production. [Expo push delivery](https://docs.expo.dev/push-notifications/sending-notifications/).

**Moderation:** configure OPENAI_API_KEY, schedule moderation-worker with WORKER_AUTH, and only then set ai_moderation_enabled=true after review. Five jobs are leased per invocation. Review flags in Admin; monitor failed jobs and schedule capacity. This is text triage, not comprehensive protection against all content.

**Translation/assist:** configure DEEPL_API_KEY and, independently, OPENAI_API_KEY plus OPENAI_ASSIST_MODEL. The provider adapters check message access and impose daily quotas. Missing providers produce an unavailable state. [DeepL API](https://developers.deepl.com/api-reference/translate/request-translation) · [OpenAI Responses guide](https://developers.openai.com/api/docs/guides/text) · [moderation guide](https://developers.openai.com/api/docs/guides/moderation).

## Rollback and monitoring

Keep the previous native build and source ZIP. Turn billing_enabled and ai_moderation_enabled off if their flows fail; keep payouts_enabled off until the remaining payout work is complete. Disabling new purchases does not cancel already-paid deliveries: valid delayed webhook events still reconcile existing purchases. Do not delete transaction history or blindly reverse wallet ledger entries. Roll back client/functions only with a reviewed compatibility plan; the migration changes authorization boundaries and old gift clients.

Review failed provider jobs, billing webhook errors, pending receipts, support tickets and audit logs daily. Suspended/deleted users cannot request new Agora tokens; already issued media tokens may remain valid for up to five minutes. Hard real-time removal of hostile modified clients requires Agora server-side channel controls beyond this candidate.

Financial records are copied into a private deletion archive without direct user IDs and some personal fields. References may still be linkable; this is not a claim of irreversible anonymization. Set a reviewed retention schedule and purge process. Automatic archival expiry is not implemented.
