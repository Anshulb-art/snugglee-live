# Coin and Crystal private beta

This branch builds on the Expo app and existing Supabase schema. The separate web console lives in [staff-console](../../staff-console/README.md). [Message Assist](GEMINI-ASSIST.md) has its own server switch. The branch does not enable purchases, change provider ownership, provision secrets or deploy anything.

## Member experience

| Activity | Result |
| --- | --- |
| Check in | 50 Crystals and 50 User points once per UTC day. No free Coins or VIP changes. |
| Spend time in a live room | Collect 50 Crystals per complete 15 verified minutes. Return to Crystal Center after a session. |
| Invite a new member | The inviter collects 50 Crystals after a verified friend qualifies and submits a code. Uncollected referrals carry forward. |
| Send a Coin gift | Sender earns 10 Gifter XP and recipient earns 10 Host XP per Coin. |
| Send a Crystal gift | Sender earns 1 Gifter XP and recipient earns 1 Host XP per 10 Crystals. Each account keeps its own remainder on each track. |
| Use the shop | Active, deliverable Orbit Frame and Electric Entrance trials can be redeemed. Existing active or permanent items cannot be charged again. |

Check-in, room time and invitations share a 500 Crystal limit per UTC day. The example of one check-in, two 15-minute room periods and one qualified friend yields 200 Crystals. Neither currency is withdrawable. There is no conversion between currencies, gift payout, direct peer transfer, paid random draw or automatic expiry in this change. Trial cosmetics have a separate duration.

The inviter must be a verified older account that has checked in. A new friend must check in and log 15 verified minutes on the day they apply the code within their first seven days. The two accounts must use distinct registered devices. Historical referral records never authorize fresh credits. One device and one account can collect a check-in each day. There are database request limits for both. The device identifier is client-derived, can be spoofed, and can affect households sharing phones. Room heartbeats measure presence, not listening. Review shared-device exceptions, retention, privacy notice and abuse telemetry before public launch. No new fingerprinting SDK or Redis service is included.

## Store and rankings

Existing Coin balances, paid packs, historic XP and Diamond balances stay intact. The legacy wallet view is read-only for members. The owner can reject an eligible historic reservation with a reason, restoring the reserved Diamonds. Reconcile any pre-existing obligations before installing the payout block. Do not quietly discard balances or promise a conversion.

Staff and system sends earn zero gift XP and have no paid leaderboard value. Staff who pay still spend the displayed currency. New staff sends are excluded from live and final PK results. Old completed scores remain frozen. No new owner-issued currencies or level awards are accepted. Legacy award reversals require the existing owner check. This console has no manual mint tool.

Keep free game entry available. Paid game entry has its own setting independent of store billing. Check both flags in staging and leave paid entry off for the first playtest. No new game engine, real-money reseller channel, ad rewards, referral cash, or pricing changes ship here. Use sandbox purchase, refund and duplicate receipt tests before accepting payments. Confirm the store rules, third-party payment restrictions, chargeback handling and German regulatory treatment with qualified reviewers.

## Staging sequence

1. Use a disposable project matching the installed baseline through 20261211013000. Back up the database, function versions and settings. Compare any unpublished schema changes with this branch. Historical starter scripts are not an installation path.
2. Check active gift prices, real pack mappings, existing payout commitments, current reward campaigns, device registration and the two cosmetic SKU pairs. Review profile roles and the public catalogue. Test the reduced shop if neither SKU exists.
3. Apply the five new incremental migrations in timestamp order. Check that the generated gift currency, daily check-in, room heartbeat, referral, gift ledger, private grants, shop and PK tests pass. Verify the event promotion trigger stays outside the console. Check other database automation for side effects before rollout.
4. Deploy the staging Assist function with paid access off. Update the app after the schema and Edge Function. Require a compatible client during rollout because older screens can still display retired reward language.
5. Exercise two real phones, a shared device, two simultaneous sign-ins, expired sessions, a dropped connection, a UTC rollover, retrying a gift and a report. Confirm blocked accounts remain blocked. Make sure a trial actually appears in the inventory and can be equipped.
6. Verify real voice recovery after network loss, consent on mic changes, report handling and enforcement with an independent listener before inviting users. Review both stores' sandbox receipts and chargebacks separately. Do not infer native playback or store readiness from a JS bundle.
7. For rollback, disable paid Assist, stop affected flows, preserve receipts and audit history and reconcile transactions before rolling forward or restoring a tested backup. Never replay a payout or a wallet credit blindly.

## Local checks

From the source directory run `npm run typecheck` and `node --test --test-concurrency=3 tests/*.test.cjs`. Set `SNUGGLEE_TEST_DATABASE_URL` only for an isolated loopback PostgreSQL instance with a disposable admin role and pgcrypto. The test harness creates temporary databases. Native mode adds six-way reward races and concurrent matchmaking tests. For the iOS generated configuration use an isolated copy with `EAS_BUILD_PROFILE=ios-testflight`, run `npx expo prebuild --platform ios --no-install` and then `node --test tests/ios-release.test.cjs`. These checks do not sign a release or contact Gemini.
