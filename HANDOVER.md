# Snugglee Live — Claude handover
Prepared 9 October 2026 for Anshul Bidwai / Intrevant.

## What has been recovered
- Full Snugglee 3.9.6 iOS/Android source.
- The latest Snugglee 3.9.6 login-recording patch, merged over the full source using the patch's own installation instructions.
- The Flutter migration from the v66 archive, preserved in source/flutter/. The retained Expo files in that archive match the iOS/Android archive except for the original release-content manifest.
- A fresh read-only production schema observation, migration history, storage-bucket metadata and exact source bundles for all 18 deployed Edge Functions.
- Original scope and quality-reference documents in references/.

The package is an engineering handover. It is not a signed APK/IPA or certification that all requested features pass device testing. No live app, database record, balance, permission or deployment was changed by this handover task.

## Source map
| Path | Purpose |
| --- | --- |
| source/ | Primary Expo / React Native app, with the latest authentication patch applied |
| source/src/ | Screens, components, services, state and application behavior |
| source/shared/ | Shared game and application contracts |
| source/assets/ | Existing brand, gifts, entrances and cosmetic artwork |
| source/supabase/ | Client release's migrations and server-function source |
| source/tests/ | Existing automated tests |
| source/ios/ | Retained iOS configuration |
| source/flutter/ | Incomplete alternate Flutter client |
| source/web/room-links/ | Room-link web companion |
| backend/live-schema-snapshot.json | Current catalog definitions, policies, functions and triggers |
| backend/live-backend-metadata.json | Applied migration versions, views, buckets and extensions |
| backend/deployed-functions.json | Deployed function versions and status |
| backend/deployed-edge-functions/ | Exact independent deployed function bundles |
| references/ | Original scope, benchmark and historical iOS guide |
| HANDOVER-FILES.json | New handover file hashes; the old release manifest predates the merged patch |

## Technology actually present
The primary package declares version 3.9.6, Expo ~57.0.22, React 19.2.3, React Native 0.86.3, Supabase JS 2.116.0, native Agora ^4.6.4 and RevenueCat native purchases 10.3.0. Keep the existing lockfile. Confirm actual installed versions after npm ci.

The Flutter client has its own pubspec.yaml and pubspec.lock, Supabase Flutter, Google Sign-In, Agora, native media selection and purchases. Its setup scripts generate the native host. Retained notes report an earlier Flutter analysis/test checkpoint; this handover did not rerun it.

## Product requirements to preserve
This is a premium social/live-voice app. Earlier requests include:
- Android and iPhone support, persistent room mini-player, room editing, room shares and deep links.
- Clearly distinguished mic-seat and reconnect states, speaking animation, self-mute versus moderator mute, queues, seat locks and hierarchical moderation.
- Persistent moderation durations/history, compact room chat, arrivals and reactions.
- Friends/followers, presence, unread counts, translation, profile visits and staff analytics.
- Rich profiles with real gifts, top gifters, achievements, earned badges, equipped frames, entrance effects and levels.
- Owner and Super Admin protection; privileged actions must remain authenticated and server-authorized.
- Currency, reward, entitlement, membership and staff controls must preserve their existing server rules.
- A separate Games area, real playable multiplayer rules and voice. The broader wish to add every Plato game is not evidence that all such games exist.
- Premium original artwork, readable layouts and stable room controls while effects animate.

Use the original scope PDF, the live-room requirements in source/docs/specs/, current release notes and actual code to determine exact acceptance criteria. Historical public-ID/reward requests must not be used to rewrite live ownership or balances without verifying the current authorized record.

## Backend observed in this handover
Existing production project: fzpokiuqrnqqlrgryfat, named snugglee-production, ACTIVE_HEALTHY when inspected.

The catalog observation contains 131 tables, 4 views, 210 function definitions, 191 policies and 71 application triggers across the selected schemas. The supplemental metadata contains 60 applied migrations and 6 storage buckets. It includes schema/authorization definitions; it does not contain users, messages, IP history, wallet balances, refresh tokens or storage objects.

All 18 listed Edge Functions were ACTIVE when inspected: agora-token, room-mic-control, send-room-gift, redeem-crystal-item, equip-style, billing-status, billing-webhook, push-worker, moderation-worker, translate-message, assist-message, delete-account, presence-worker, event-reminders, game-hub, game-voice-token, record-login and record-logout. ACTIVE means deployed; it does not prove all configuration or journeys work.

The six authentication-activity migrations from 20261008223722 through 20261008235125 match the applied history. The current snapshot does not contain private.guard_friendship_consent. The retained friendship-consent migration therefore remains an item for staging review and authorized deployment; do not assume its old read-only-connection explanation still describes today's access.

The last-30-days authentication view is owner-only and audited. Explicit global sign-out recording is distinct from closing/backgrounding the app. Device fields are app-reported; absent historical device details cannot be reconstructed. Existing installations must receive rebuilt updated client code before reporting the new fields/actions.

## Remaining work and first priorities
1. Establish a baseline for the combined full app plus latest patch. The patch's historical report explicitly did not rerun the full app after the final incremental change.
2. Build with the existing EAS/Apple/Android signing configuration; test a real iPhone and Android sign-in, foreground restore and explicit sign-out.
3. Compare local RPC/function contracts to the current snapshots. Use staging to resolve migration gaps.
4. Test two-phone join/speak/mute/moderation/reconnect/leave, friends/DM privacy, deep links and media.
5. Verify billing receipts, entitlement reconciliation, notifications, account deletion and owner isolation on the actual installed builds.
6. Continue premium asset/layout work against the supplied benchmark.
7. Continue Flutter only as a separate development client. Its own MIGRATION.md and parity.json retain unfinished screens, media, lifecycle, billing, push, signing and update-delivery acceptance. Expo OTA updates cannot deliver a Flutter rewrite.

The original release notes remain historical evidence. Prefer this handover's assembly details, current snapshot and new file manifest when they conflict with earlier packaging descriptions.
