# Validation report — September 14, 2026

Version: 3.7.0 release candidate. All checks below apply to the packaged source. No production mutations, real purchases, remote pushes, SMS messages, or account deletions were performed.

| Check | Result |
| --- | --- |
| Clean locked install | npm ci succeeded, including the decoder compatibility adapter. |
| App TypeScript | npm run typecheck passed. |
| Regression suite | 43 tests passed; zero failures, skips or cancellations. |
| Server TypeScript | Deno 2.9.6 checked all twelve Edge Function entry points successfully. |
| Expo Doctor | 21 of 21 checks passed. |
| Native configuration | Expo generated Android and iOS projects successfully. Android manifest retains snugglee and exp+snugglee schemes with singleTop checkout behavior; required media/notification permissions are present. |
| Android JavaScript/Hermes | Export succeeded; final bundle approximately 7.7 MB. |
| iOS JavaScript/Hermes | Export succeeded; final bundle approximately 7.6 MB. |
| Entrance assets | All sixteen distinct RGBA atlases are bundled; timing and frame advancement tests passed. |
| Mobile production-dependency audit | npm audit --omit=dev reported zero known vulnerabilities at the time of this check. |
| Server production-dependency audit | Separate Edge Function dependency audit reported zero known vulnerabilities. |

## Tested behavior

- Photo byte validation, own-path uploads, canceled/failed picker recovery, readable-image verification, save guards and stale-refresh protection.
- Actual component positioning against the installed React Native implementation; profile cover and entrance fill their containers. The removed absoluteFillObject API is not used.
- Room visit/admission/equipment timing, owner-room trigger with voice offline, slow music independence, no stale-room playback, variant-name mapping, four-second sequences and ordered entrance queues.
- Local database migration against a schema fixture captured from the actual live catalog: 65 public tables, enum/constraint/function definitions and 116 baseline policies. The fixture contains schema metadata, not production user data.
- Admin authorization, protected profile fields, manual verification, support privacy, reserved/rejected payout idempotence, ordinary-client denial of forged financial function calls.
- Game membership, turns, stale versions, winning board, duplicate answers and private answer access.
- Store-event deduplication, duplicate transaction notifications, refund-before-purchase, refund debt restrictions, no client coin minting and environment mismatch rejection.
- Public/private/friends Moments and media visibility, block behavior, messaging preferences, room gift retry charging and recipient/member checks.
- Push worker permissions and leases; current-revision moderation, duplicate result handling, human review/audit; basic account erasure and retention preparation.
- Patched URI decoder query round trips and bounded malformed-input processing; the Xcode UUID integration API.

## Limits

PGlite is a local PostgreSQL engine used with real schema definitions and relevant triggers. It does not reproduce Supabase Auth, Storage HTTP, Realtime, Edge Runtime networking, production database extensions, all production triggers, or multi-connection/load behavior. Those integrations require staging acceptance.

Prebuild and JavaScript exports do not compile/sign an APK or an iOS app. No Android SDK/emulator, connected phone, EAS signing session, Apple/Google store account, configured RevenueCat/DeepL/OpenAI provider test, or production writable connection was available for end-to-end verification. Native library compatibility and real voice/media performance still require a build and real devices.

The dependency audit is a point-in-time advisory check, not a security certification. It covers the npm dependency sets, not all native/transitive binaries or application authorization paths.

The first audit identified two advisory roots: the URI decoder and the build-tool UUID package. The package now uses patched upstream versions and a documented CommonJS compatibility entry. [Decoder maintainer release](https://github.com/SamVerschueren/decode-uri-component/releases/tag/v0.5.0) · [UUID advisory](https://github.com/advisories/GHSA-w5hq-g745-h8pq).

## Reproduce locally

Use Node 24 and npm. Run these in the extracted project root:

```text
npm ci
npm run typecheck
npm test
npx expo-doctor
npm audit --omit=dev
npm ci --prefix supabase/functions --ignore-scripts
npm audit --prefix supabase/functions --omit=dev
```

With Deno 2 installed:

```text
npm run check:server
```

For native configuration and JavaScript validation in a fresh source checkout:

```text
npx expo prebuild --no-install --platform all
npx expo export --platform all
```

For the actual release decision, complete DEVICE-ACCEPTANCE.md and all gates in RELEASE-3.7.0.md.
