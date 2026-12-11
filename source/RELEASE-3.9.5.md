# Snugglee 3.9.5 — profiles and the iPhone target

## Profile, identity and gifts

Self and public profiles now share a restrained slate/ivory/champagne/teal presentation. Compact levels, fitted avatars, online state, smaller membership indicators, readable social counts and a three-dot action sheet replace the oversized identity cards. Public profiles expose permitted public information and preserve gender visibility and relationship privacy. Visitors, follow/friend/message actions, public Moments, gifts and supporter profiles remain connected to the existing backend.

The self-profile shows a wallet, equipped signature items, recent gift receipts and top supporters. Recent-gift quantities summarize only the fetched recent receipts; the full gift wall remains available separately. The supporter list uses recipient-scoped totals and actual sender profile links, with retry and empty states. Account switches and late responses cannot overwrite another profile's displayed data.

My Bag and the Style Shop show ownership, expiry, prices and equipped state. Purchase and equip are separate acknowledged operations: an equip failure does not hide a completed purchase. Existing detailed Sovereign and milestone art is retained, frames fit the portrait, and constant idle rotation is removed. Other standard frame artwork and badge presentation were refined without copying a reference app's proprietary assets. Store entrance thumbnails come from their actual animation assets. Motorcycle and Blazing Motorcycle remain selectable and previewable through the real inventory flow.

Gift sheets virtualize the catalogue and keep recipient, quantity and Send controls together. Sending freezes the chosen values; stale callbacks after reopening cannot update a different sheet. Entrance playback is bounded, completes once, respects reduced motion, stops inactive room events and resumes store previews appropriately. The previous release's original motorcycle assets are retained; this release does not claim to regenerate every gift or badge.

## iPhone implementation

The shared app has native iOS configuration, Apple sign-in, microphone consent, keyboard-safe conversation spacing, background audio declarations and release-build verification. The existing bundle identifier is `com.snugglee.app`; the generated target requires iOS 16.4 or later. Simulator, registered-iPhone and TestFlight build/download scripts are included, with separate artifact validation. They preserve the existing Expo project and reject wrong-project, wrong-version and wrong-distribution artifacts.

Apple login obtains a native authorization grant, verifies the expected state and uses a nonce-bound Supabase sign-in. Apple-linked deletion obtains fresh confirmation without replacing the signed-in Supabase account. The server validates Apple signature, issuer, audience, expiry, nonce and linked subject, revokes authorization, and only then starts the existing erasure flow. Protected accounts, pending payouts, account-switch races and failed revocation stop before account erasure. Non-Apple deletion retains recent-sign-in checks. See `ops/APPLE-ACCOUNT-DELETION.md` for the required server secrets and support fallback.

iOS microphone permission is requested explicitly and shared concurrent prompts are deduplicated. A delayed permission response cannot start capture after leaving or losing speaking authority. Permission dialogs do not destroy an active connection; interruptions latch capture off until the user explicitly unmutes. Default routes preserve connected headphones. Keyboard-visible state uses iOS keyboard timing and avoids duplicate safe-area padding.

Game music and voice-note pause/completion preserve the shared Agora audio session. The installed Expo Video player cannot safely share microphone-session ownership on iOS, so message-video playback is deferred while room/game voice is active. The user can explicitly leave the room or turn off game voice, then play the video. No membership is changed automatically. Videos release on iOS screen blur or voice activation. This limitation is documented in `docs/AUDIO-COEXISTENCE.md`; simultaneous iOS message-video and voice is not certified or advertised.

## Production status

The existing 3.9.4 game/matchmaking, game-voice, presence and motorcycle catalogue deployment remains active. This release deployed **delete-account version 6** to the existing production project. The deployed source was read back and matched the three local source files; an unauthenticated request was rejected with `Sign in to continue`. No account was deleted for a smoke test, no invitations were sent and no balances were manually changed.

The production Apple Auth provider was **disabled** during verification, with no Apple identities present. It was not enabled without the actual Apple configuration. Native Apple login and token revocation still require that provider, the real native audience, provisioning and the documented server-only signing key. A working automated test with generated test keys is not a real Apple authorization test.

## Validation and release boundaries

Final regression results: **374 passed, 0 failed, 1 skipped** across 375 tests. TypeScript and both mobile JavaScript exports passed (iOS: 3,487 modules; Android: 3,504 modules; combined: 103 assets). Exact results are recorded in `docs/verification-3.9.5.json`. The gate includes the full Node regression suite, TypeScript, iOS/Android JavaScript exports, iOS prebuild/configuration and Deno checking of the deployed deletion function. Targeted tests cover profile queries and navigation, native permissions, audio lifecycle, gift sends, entrance completion, identity/cosmetics, native Apple sign-in and deletion security.

Actual React Native components were rendered through React Native Web using explicit test data and mocked service adapters. Phone widths of 320/390 and tablet width 768, nonzero iOS safe-area insets, long names and collection sheets were checked. Screenshots in `docs/previews/3.9.5` demonstrate this source's layout; they do not show verified production balances, an installed iPhone or an authenticated Apple session. Browser evidence is recorded in `docs/identity-cosmetics-validation-3.9.5.json` and `docs/previews/3.9.5/member-visual-results.json`.

No signed IPA/APK, Xcode compilation, CocoaPods installation or physical-device multiplayer session was produced in this workspace. Expo CLI and browser both showed a signed-out session; a login on the user's Windows computer does not authenticate this workspace. Apple team/signing access is also unavailable here. Use the build shortcuts on the signed-in computer, following `IOS-BUILD.md`. Native build logs, installation, Apple sign-in/deletion, Bluetooth/speaker routing, background recovery, APNs, universal links and StoreKit sandbox purchases still require the real configured accounts and devices. StoreKit products and RevenueCat mappings must be configured before purchase distribution. No App Store approval or production-quality certification is claimed.

The native PostgreSQL multi-connection concurrency test requires a separate PostgreSQL server and is skipped in this environment. Other database permissions, turn validation, currency capture/refund and retry tests remain in the full gate. Earlier release limitations, including the separately configured Agora server moderation service, remain documented in `RELEASE-3.9.4.md`.

## Deliverables

`Snugglee-3.9.5-iOS-Android-Source.zip` contains the complete active Expo project and generated iOS native source. `Snugglee-Flutter-migration-source-v65.zip` additionally retains the historical Flutter migration directory. Reproducible dependency/build folders and private credentials are excluded. Both ZIPs include a per-file SHA-256 manifest and are CRC/content-verified. Neither ZIP is an installable mobile binary.
