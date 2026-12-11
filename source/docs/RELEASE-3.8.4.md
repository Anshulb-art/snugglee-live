# Snugglee 3.8.4 — gifts, memberships and room hearts

This package implements the missing gift tray, tier identities, membership reward claims and free room-heart control. It retains the standalone Android build workflow from 3.8.3. It is source code, not a compiled or phone-tested APK.

## What changed

- Six existing gifts keep their identifiers and prices. Ten new catalog gifts bring the inspected six-item catalog to sixteen: Morning Brew, Cuddle Bear, Confetti Wish, Violet Wings, Ice Diamond, Moon Rocket, Forever Ring, Angel Wings, Golden Phoenix and Ocean Royale.
- All sixteen gifts have original vector artwork. Artwork follows the stable artwork_key rather than the item's position in a list. Future catalog items with unknown artwork show a gift box rather than another item's illustration.
- The gift tray has collection filters, a recipient selector, free previews, quantities 1/10/99, coin balance, exact total, recharge access and an explicit Send button. Insufficient funds, missing recipients and paused gifting disable sending. The server still validates all spending.
- Successful receipts produce a 3.2-second gift celebration. Active participants receive the same receipt through the room snapshot API. IDs prevent duplicate playback; the bounded queue waits for entrance effects. Opening a room does not replay its old gift history. The room screen remains stationary.
- VIP I–VIII and Patron–Sovereign have distinct tier emblems, a tier selector, progress, identity previews, inherited reward lists and per-reward Claim/Equip actions. Badges appear on the profile, member cards and room messages; stage/chat name accents reflect the server-confirmed tier.
- Membership rewards are mapped to real active catalog cosmetics. Claims use a separate server-validated, zero-coin path and then the existing user_cosmetics and equip-style flow. A claim does not automatically equip an item. Active owned items are preserved, expired membership claims are rejected and time-limited VIP claims cannot exceed the current membership expiry. Paid acquisition behavior is unchanged.
- Earned aristocracy now recalculates its tier when eligible gift spending adds points. Ordinary mic seats no longer display an unearned premium frame. Equipped frames and mic skins control their treatment.
- The room has a visible + Heart button with floating hearts and a persistent shared counter. Hosts can use it in their own rooms. Hearts never spend coins, create diamonds or award prestige. The server checks fresh room membership, account status, room bans, the host's reaction setting and live-room status.
- Heart limits: one accepted heart per 500 ms, 60 per minute and 500 per UTC day per user/room. The latest 512 request keys are retained for duplicate protection, including interleaved requests from another device. Limits and totals cannot be edited by the app client.
- The gift wall now includes received history, a full collection preview, loading, empty and retry states.

## Supported benefits

The membership screens list implemented identity and cosmetic benefits. Previous descriptive claims about priority support, recharge bonuses, daily crystal boosts and event boosts are not treated as delivered features by this release. They are not presented as purchase promises on these new pages. Moderation authority is independent of membership.

VIP reward eligibility follows the catalog's existing vip_required values. The aristocracy cosmetic collection is cumulative:

| Tier | Newly claimable items |
| --- | --- |
| Patron | Tier identity and name accent; no cosmetic claim |
| Noble | Aurora Pulse frame |
| Baron | Neon Hypercar entrance |
| Count | Royal Glass chat bubble |
| Marquis | Royal Orbit frame and Aurora Private Jet entrance |
| Duke | Royal Throne mic skin |
| Prince | Star Cruiser entrance |
| Sovereign | Sovereign Crown frame and Sovereign Limousine entrance |

Official free-access rules are still enforced by the server. The owner retains full access. No real-money price, existing coin price or existing user balance is changed by the gift additions.

## Activate the backend before testing

The connected Supabase session is read-only; no live migration or function deployment was performed here. Installing only the APK will not activate new server functions.

1. In the existing Snugglee Supabase project, take a database backup and open the SQL editor. Confirm project reference fzpokiuqrnqqlrgryfat.
2. Paste the entire root file UPDATE-BACKEND-3.8.4.sql and run it as the project administrator. It checks for the existing Snugglee foundation, applies the five incremental release stages in one transaction, skips completed stages, and stops on an incomplete stage. It does not replay historical 0001–0020 scripts or initialize a new database.
3. Confirm the final row says `Snugglee 3.8.4 database ready`, with room_hearts_ready true. The inspected original catalog had six gifts, so a default upgraded catalog has sixteen active gifts. Operator-added or disabled gifts may change the count.
4. If the 3.8.2 server functions have not yet been deployed, deploy the fourteen functions using ops/deploy-functions.ps1. See docs/RELEASE-3.8.2.md and docs/RELEASE-3.8.0.md for provider secrets and worker schedules. No Edge Function source changed in 3.8.4.
5. Run ops/check-release.sql to inspect required functions and permissions. Migration SQL run through the editor does not register Supabase CLI migration-history rows; continue using these guarded upgrades or reconcile that history before using db push. Do not replay all migration files blindly.
6. Build/install the new standalone APK and complete the phone checks below.

The upgrade generator is scripts/prepare-backend-upgrade.cjs. The individual new migration is supabase/migrations/20260914230040_gifts_memberships_room_hearts.sql. Both are included for review.

## Phone acceptance

Use two real accounts and phones against the upgraded backend.

1. Open the standalone app with Metro closed. Open VIP and Aristocracy; select every tier, inspect the badge and reward list. Use an ordinary eligible account to claim, equip, leave/reopen and verify persistence. Try a locked tier and an expired VIP account.
2. Join a room as host and as listener. Tap + Heart on both devices, check shared totals and no wallet change. Toggle host reactions off, leave/rejoin, close/reopen the room and test a poor connection.
3. Open gifts. Select and preview without spending, change recipient/quantity, and inspect total before Send. Verify insufficient balance, self-gifting prevention, paused gifting and network retry behavior. Confirm one receipt, correct balances and one celebration on each phone.
4. Check received gifts after restart. Compare all sixteen illustrations and their names. Confirm the room stays stationary during gifts and entrances, and that interruptions do not leave an overlay stuck.
5. Exercise paid recharge, VIP subscriptions, restores and voice against configured test providers. This release does not verify store configuration or deploy scheduled workers.

## Component previews

These are browser renders of the actual React components with isolated fixture data, not screenshots from an installed Android app. Native entrance rendering and real purchases were excluded from these visual fixtures.

![Gift tray with explicit total](previews/gifts-3.8.4.png)
![VIP tier identity](previews/vip-3.8.4.png)
![Aristocracy reward controls](previews/rewards-3.8.4.png)

See docs/VALIDATION-3.8.4.md for checks and remaining limits. Professional motion-asset production, wider visual polish and public-launch readiness remain separate work.
