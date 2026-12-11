# Snugglee 3.9.7 — current source continuation

Current working-source checks: 26 October 2026. Use the repository's CURRENT-HANDOVER.md and COMPLETION-STATUS.md before the historical notes below. The Expo/React Native app remains 3.9.7; Agora remains the production voice provider and LiveKit remains a gated pilot.

The application typecheck, Android JavaScript export and existing suite (683 passed, zero failed, two skipped) passed during this task. All 20 server entry points passed Deno 2.9.6 checking after declaring the function package's own jose and Node type dependencies. These are build/test results, not device, live-call, payment or deployment acceptance.

Install the app with npm ci. For standalone server checks, also run npm ci in supabase/functions and use Deno 2.9.6. Preserve the existing lockfiles, service IDs, signed-build lineage and source archives. Read the device-acceptance and backend-release-readiness records before a release.

## Historical release notes retained below

# Snugglee 3.9.5 — iPhone, Android and profile presentation

Start with [READ-ME-FIRST.md](READ-ME-FIRST.md) for the current source and Windows build shortcuts. [IOS-BUILD.md](IOS-BUILD.md) covers registered iPhones and TestFlight. [RELEASE-3.9.5.md](RELEASE-3.9.5.md) records changes, production service updates, verification and remaining signing/device checks.

This package contains source, not a signed IPA or APK. The game backend from 3.9.4 remains deployed; 3.9.5 adds the Apple deletion endpoint. New profile and native iOS changes require a rebuilt binary. Read the current release status before following any historical instructions below.

## Historical release notes

The following sections describe their original releases and are retained for context. Their old deployment status and catalogue counts are superseded by the current release notes; do not rerun historical production setup steps.

# Snugglee 3.9.3 — upgraded game graphics and playable tables

Start with [START-GAME-PRESENTATION-3.9.3.md](START-GAME-PRESENTATION-3.9.3.md) for what changed, build/install steps and verified checks. Build and install a new APK to see this update.

# Snugglee 3.9.2 — rebuilt live rooms

Start with [START-LIVE-ROOM-3.9.2.md](START-LIVE-ROOM-3.9.2.md) for the room architecture, sharing/deep links, server moderation, installation order and verified versus unverified release checks. This is a source release; installed apps and production services have not been updated.

# Snugglee 3.9.1 — Games on Home

Start with [START-HOME-GAMES-3.9.1.md](START-HOME-GAMES-3.9.1.md). Home now has separate Rooms and Games views, an illustrated game shelf, and a dedicated searchable 24-game centre. Selecting a game survives room selection and room creation. This is a source update; it has not been deployed to installed phones.

The supplied [live-room completion requirements](docs/specs/LIVE-ROOM-REQUIREMENTS-67-113.md) are preserved as release criteria. This Home update does not certify that every requirement in that checklist has passed production or physical-device testing.

## Multiplayer engine and backend installation

Start with [START-GAMING-3.9.0.md](START-GAMING-3.9.0.md) for the current source update, exact game catalogue, currency behaviour and backend/app installation. These are interactive multiplayer boards inside voice rooms, with private hands and roles, server rules, reconnect state, rematches and optional game music.

[Gaming verification](docs/GAMING-VERIFICATION-3.9.0.md) · [Rules and licences](docs/GAMING-LICENSES.md)

This package is source, not a deployed backend or signed APK. It does not contain every Plato game, a Plato SDK integration, bots, or wallet winnings. The incremental catalogue migration enables Coin/Crystal entry tickets at the configured prices; review that change before running it on a live database.

## Existing app and store setup

Start with [START-HERE-3.8.15.md](START-HERE-3.8.15.md). This is the existing application's source, preserving its features and brand. Distribute only a built APK to phone users; upload a tested AAB to Google Play.

[Launch checklist](docs/PLAY-LAUNCH-3.8.15.md) · [Verification](docs/VERIFICATION-3.8.15.md) · [Listing copy](docs/STORE-LISTING-3.8.15.md) · [Data Safety draft](docs/DATA-SAFETY-DRAFT-3.8.15.md) · [Moderation operations](docs/MODERATION-RUNBOOK-3.8.15.md) · [Future billing setup](docs/PAYMENTS-3.8.14.md)
