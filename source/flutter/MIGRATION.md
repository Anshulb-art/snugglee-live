# Migration status

The full rewrite is not finished. This checkpoint preserves the existing release and adds Flutter source for the main account/room flow. Every feature below must be verified before replacing the installed application.

## Implemented as source, not tested on a device

- Google account picker and existing Supabase identity.
- Policy acceptance, active-account gate, Android three-account device registration.
- Display-name onboarding, main navigation, live public-room discovery and room creation.
- Room session join/leave/heartbeat, fixed-stage layout, text chat and profile links.
- Agora voice adapter with server-issued roles/tokens, permission request, local mute and fail-closed capture.
- Mic request/accept/reject, seat lock/unlock, room administration and moderation requests.
- Direct text conversations, profile visits, friendship requests, report/block.
- Owner-only analytics UI and existing server analytics RPC.
- Staff guidance and cosmetic/badge awards with confirmation and retry request IDs.
- Collection acquisition/equip requests and isolated sprite entrance previews.
- Panda branding, vector avatar borders, role badges, dark violet/gold visual system.
- Android setup helper, original production package, required existing release signing, shrink/obfuscation release commands.

## Important gaps before feature parity

- Room entrance playback now has a foreground queue using existing equipped, unexpired entitlements, deduplication and stale/departed-user removal. Multi-device timing and staff invisibility still need runtime verification.
- Room games and gift sending now have Flutter source. Store purchase/restore calls are wired to RevenueCat and existing server reconciliation. They remain unverified; store configuration, receipt credits and multi-device game/voice behavior must be tested before release.
- Room-photo editing, private image/video/audio messages, Moments media/likes/comments, support and blocked-user controls now have source. Music mixing, media search, complete membership decoration perks, financial reconciliation verification and payout flows still need porting. Moments gifts and the complete gifts gallery remain incomplete.
- Profile levels are now integrated. New-member markers, rich earned badge display and equipped frame selection still need full integration; current vector frames are visual decoration.
- Owner super-admin slot assignment and invisible staff presence now have source. Account moderation review, full safety workflows, room privacy/invites and external deep links still need completing.
- Push notifications need an FCM/APNs delivery plan. Existing Expo push tokens cannot simply be used by the Flutter client.
- The room and DM drafts currently poll while mounted. Replace this with scoped Realtime subscriptions and lifecycle-aware refresh; confirm RLS visibility and query costs.
- Room host audio, role transitions, forced moderation mute, reconnect, token expiry, navigation-away teardown, Bluetooth and background behavior require real-device tests.
- Inbox lists actual conversation membership. Chat now requires an accepted friendship in the UI and offers request/accept/pending states. Server privacy/block rules still determine whether a message can be sent. Inbox friend/request tab classification remains to be ported.
- Report/block is available for safety; room moderation privileges remain hierarchical. No database permissions were changed.
- Automatic updates need a Flutter-specific delivery path. Expo's friends channel only updates the old Expo client.

## Updates and size

Use Google Play delivery for normal signed releases. Flutter patch delivery can be implemented with Shorebird after selecting an account, testing compatibility and rollback, and reviewing its costs: https://docs.shorebird.dev/ . No Shorebird project has been created, no Flutter patch system is configured, and no paid service was enabled.

Moving from Expo to Flutter requires one new signed native app installation. A Dart update is not an Expo JavaScript update. Native/permission changes still need store/native releases. Do not add an arbitrary downloaded-code loader.

Do not assume Flutter makes the app smaller. Measure the signed build: Agora, assets and supported CPU architectures are still significant. Use Play AABs; test split-per-ABI APKs only with a deliberate version-code plan. Keep images/animations at their original resolution until measured.

## Screen-by-screen audit

“Implemented unverified” means source exists. It does not mean runtime functionality was demonstrated.

| Existing screen / gate | Flutter status |
|---|---|
| Achievements | implemented unverified |
| Admin | partial |
| AdminAccount | pending |
| Analytics | implemented unverified |
| Aristocracy | partial |
| Badges | implemented unverified |
| CommunityGuidelines | partial |
| Conversation | implemented unverified |
| Cosmetics | partial |
| CreateRoom | implemented unverified |
| CrystalCenter | pending |
| DeleteAccount | implemented unverified |
| EditProfile | implemented unverified |
| Events | implemented unverified |
| Games | implemented unverified |
| GiftsReceived | partial |
| HelpCenter | partial |
| JoinRoom | pending |
| Login | implemented unverified |
| Main | implemented unverified |
| MemberProfile | implemented unverified |
| Moments | partial |
| NewMessage | implemented unverified |
| Notifications | implemented unverified |
| OTP | pending |
| Payout | pending |
| PhoneLogin | pending |
| Privacy | partial |
| Progression | pending |
| Rankings | implemented unverified |
| Recharge | implemented unverified |
| Referral | implemented unverified |
| RestrictedAccount | partial |
| Room | partial |
| Safety | partial |
| Settings | partial |
| SetupProfile | implemented unverified |
| StaffAward | implemented unverified |
| StaffHelp | implemented unverified |
| Support | partial |
| Terms | partial |
| TopGifters | pending |
| Transactions | implemented unverified |
| VIP | partial |
| Verification | pending |
| Wallet | implemented unverified |
| Phone voice lifecycle and Bluetooth | pending |
| Realtime room entrance entitlement queue | implemented unverified |
| Push delivery and notification navigation | partial |
| Store billing and receipt reconciliation | partial |
| Flutter update delivery and rollback | pending |
| Signed APK upgrade with existing keystore | pending |
| Android 32-bit and 64-bit device QA | pending |
| Owner super-admin assignment | implemented unverified |
| Staff room invisibility | implemented unverified |
| Room gift sending | implemented unverified |
| Friend requests and acceptance | implemented unverified |


## Release acceptance

The full critical journey must pass on both supported ARM architectures: install/update → Google login → same identity and roles → policy/device gates → profile → room → voice on two phones → moderation → private messaging → account deletion. Also verify store receipts, entitlements, staff assignment, notification delivery, owner isolation, screen-reader/large-text behavior and update rollback. Use staging test data, not speculative live balance or role changes.

Official implementation references:
- https://docs.flutter.dev/deployment/android
- https://pub.dev/packages/supabase_flutter
- https://pub.dev/packages/google_sign_in
- https://pub.dev/packages/agora_rtc_engine

## Latest checkpoint — 17 September 2026

Additional Flutter source: two owner-managed super-admin slots with identity confirmation; invisible staff room observation; quiz/truth/tic-tac-toe with server turns and versioning; gift confirmation with actual coin/crystal pricing and persistent idempotency keys; native store purchase/restore with serialized account binding; friend requests/acceptance and ID search; privacy controls; wallet history; earned badge equipment; achievements; rankings; referrals; VIP/aristocracy cosmetic claims; event creation/edit/cancellation/reminders. Original Snugglee vector tier crests and tier-eight crown are ported, not newly commissioned artwork.

The interrupted download has now completed. The dependency lockfile is included. Flutter 3.47.4 / Dart 3.13.3 analysis passes with no issues. Thirteen Flutter tests pass, including request-before-chat, incoming acceptance, fail-closed lookup, large-text layout, image type/size validation and moderation hierarchy. The Expo source passes TypeScript; 13 existing photo/layout checks pass. Static backend contract checks and the Android configuration fixture pass. These are local tests, not live service or physical-device verification.

Requested profile/chat changes are included in both the retained Expo source and Flutter: cover/identity/bio/languages/real social and level counters, friend request/accept/pending states, Follow/Message actions, staff controls below identity. The Expo profile also shows permitted recent gift artwork. Flutter now has profile editing and validated avatar/cover uploads; cover controls live only inside Edit profile. Optional/profile data remains subject to existing RLS. Flutter now displays readable entrance entitlements, earned badges and recent gift records using the existing backend read policies. The live cosmetic SELECT policy already permits reading these records; no inventory policy was broadened. Complete matching gift/decoration artwork remains unfinished.

No signed APK, production deployment or OTA update was produced. The full Flutter port remains incomplete. Native Android compilation/device validation, existing signing key access, voice, billing, update delivery and the feature gaps above remain release blockers. The release gate remains closed.

Run SETUP-FLUTTER.cmd on the build computer to generate the native Android shell and check it. Android minimum API is 24 for the photo picker. Follow README.md for an isolated development install; preserve the original signing key for the eventual production update.

## Friendship consent migration

`supabase/migrations/20260917120000_friendship_consent.sql` is included but **not deployed**. It prevents callers accepting their own requests, forging an accepted relationship on insert, changing participants, and requesting users who have blocked them or disabled requests. Apply through the normal Supabase migration workflow on staging, verify the two-account flow, then production before releasing this client. No existing relationship rows are rewritten. One PGlite database integration test passed; live PostgreSQL/Supabase behavior is not verified here.

The friend-first composer is a product gate. Existing server message privacy/block policies remain authoritative and can still reject a send after acceptance. All reference-app decoration effects and full runtime media-message parity remain unfinished; no inventory policy was broadened for appearance.

## Additional implementation and build checkpoint

Private DM attachments now use bounded native file selection, content-type checks, temporary signed viewing links, image zoom and audio/video playback. A retained draft and stable message ID support retries without intentionally duplicating messages. Drafts are not persisted across process termination. Room name/photo editing uses the existing host/staff RPC. Moments supports visibility selection, text/image/video posts, likes, comments, own deletion and reporting. Support tickets, blocked-user management and in-app notification reads/navigation are wired; native push delivery remains pending.

Profiles show existing readable entrance entitlements, earned badges and recent gift records. Entrance previews reuse existing artwork; this is not a claim that all premium assets have been redesigned. Room entrances now queue on arrival with entitlement/expiry lookup, deduplication, stale-item removal and background cancellation. Playback and private storage policies still need two-device verification.

The Android SDK and configured native host were prepared locally. The debug build stopped before compilation because Gradle's distribution download failed with `Network is unreachable`, including through the configured network proxy. No signed or debug APK was created. Run the documented setup on a build machine with Android dependency access and the existing release signing key. Automatic Flutter updates are still not configured.

A live read-only database check confirmed `private.guard_friendship_consent` is absent. The connected session reports `transaction_read_only=on`; no attempt was made to override it. The migration therefore still requires an authorized writable deployment connection and staging verification.

## Owner account-security update

Owner-only account security source is included in Expo and Flutter. Flutter can browse accounts in pages of 25 or search by exact username/public ID; Expo opens details from owner account search. Details require an audit reason and show existing registered-device fingerprint prefixes, first/last-seen timestamps, optional unexpired user-shared model/OS/app diagnostics, and up to 20 recorded Auth sessions within 30 days (IP, user agent and timestamps only). Session tokens/IDs, secrets and raw Auth metadata are never returned. IPs may belong to proxies or authentication infrastructure and do not prove a person's location. Profile country is explicitly user-provided. IP geolocation is NOT implemented and returns unavailable; no GPS or new hidden collection was added.

`supabase/migrations/20260917125054_owner_account_security.sql` restricts the existing support-detail RPC to the owner, revokes direct access to its legacy implementation, adds the bounded/audited owner RPC and adds owner-account mutation guards on profile, account-control, room-ban/mute/membership, verification and support records. Existing role-ranked moderation remains enforced. A database integration test covers rejected super-admin and user reads, rejected legacy access, secret exclusion, owner audit access, super-admin mute/unmute/kick/block/unblock and suspend rejection, and owner profile/control protection even through privileged functions. Staff-award/owner-analytics regression tests also pass; Expo TypeScript and Flutter analysis pass.

This migration is NOT DEPLOYED: the available connection remains read-only. These changes do not alter the currently installed APK or grant anyone Supabase dashboard access. Deploy through an authorized writable connection and verify in staging before release. The full Flutter migration and automatic updates remain unfinished.


## 17 September — chat, social lists and gift artwork repair
Owner account security migration was deployed and verified after reconnection. Profile visitor migration is now also deployed. Neither deployment replaces the installed app.

Expo source: chat header and message avatars open profiles; suggestions no longer consume the chat viewport; scroll follows new messages only near the bottom; larger message text; Following/Followers/Friends/Visitors counters open paginated lists; profile and inbox use top safe-area insets; version label reads the installed native version.
Flutter source: social-list routes, visitor recording/list gate, received-message avatars and premium gift art in shop/profile collection.
Visitors: own list only, owner or VIP tier >=3 (unexpired) OR Aristocracy tier >=3. Locked replies contain no identities. Latest visit per person, updates at most hourly, lists last 30 days, blocked pairs excluded, 60 registration requests/minute limit. Counts describe distinct recorded visitors. Old apps do not record profile visits; no historical visitors are invented.
Original gift sprite atlas generated with built-in image generation: 16 ordered 3D material studies (rose, heart, crown, car, galaxy, castle, coffee, panda, butterfly, confetti, diamond, rocket, ring, wings, phoenix, yacht), 4x4 layout. Both renderers use the same index order. Catalog prices and currency mappings unchanged. The legacy teddy key now renders a panda; catalog name remains unchanged. This is static gift artwork, not new gift animations.

Validation: Expo TypeScript passes; Flutter analyzer passes; database test covers locked users, VIP expiry, Aristocracy III, own-list restriction and duplicate visit handling. Physical-phone rendering and Google sign-in still require validation.

Google native error is configuration code 10. See ../GOOGLE-DEVICE-SIGNIN-REPAIR.md for uploaded build 13 signing fingerprint and correct OAuth client configuration. Build 16 is pictured but its APK is not available here. Google Cloud was not modified. No APK or OTA was published. Flutter migration/build/phone QA remains incomplete.
