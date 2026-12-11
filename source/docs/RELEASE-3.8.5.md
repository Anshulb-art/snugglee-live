# Snugglee 3.8.5 — friend testing, crystal catalog and registration IDs

## Build problem and resolution

The supplied screenshots show an Expo development build unable to obtain JavaScript. They do not prove that a standalone APK was built, downloaded or installed. Earlier terminal output also showed the EAS upload failing before an APK could be compiled.

The new `friends` build profile inherits the existing public service configuration, sets developmentClient=false, explicitly runs `:app:assembleRelease`, and builds an APK with armeabi-v7a and arm64-v8a. The EAS environment is named `development` because that is where the three existing public service settings were confirmed; it does not make this profile a debug build. Cloud hooks check native configuration and the compiled artifact's embedded bundle and CPU libraries.

BUILD-FRIENDS-APK.cmd delegates to BUILD-ANDROID.cmd. The latter scopes EAS_NO_VCS/EAS_PROJECT_ROOT to the extracted project, retains the existing project/signing credentials, captures the exact completed build result and downloads its APK. The downloader refuses a failed build, wrong profile, wrong project, wrong package identifier or wrong source version. It checks the embedded JavaScript and both requested CPU libraries before placing the file in FRIENDS-APK. A SHA-256 verification report sits alongside it. It does not certify Android signature validity or runtime correctness; installation and device testing are still required.

The small `preview` ARM64 profile and `production` AAB profile remain available. No signing keys, private service keys, generated native trees or APKs are included in the source ZIP. FRIENDS-APK and friends-build.json are excluded from future cloud source uploads.

## Catalog and economy

| Item | Currency | Price | Ownership / recipient reward |
|---|---|---:|---|
| Crystal Spark | Crystals | 5 | Gift; no diamonds |
| Crystal Rose | Crystals | 20 | Gift; no diamonds |
| Crystal Butterfly | Crystals | 50 | Gift; no diamonds |
| Crystal Galaxy | Crystals | 150 | Gift; no diamonds |
| Crystal Frost frame | Crystals | 350 | Permanent |
| Crystal Blossom frame | Crystals | 700 | Permanent |

The existing sixteen coin gifts and existing coin frames keep their IDs and operator prices. New SKUs are inserted without overwriting existing rows. The four new crystal gifts use existing vector artwork; the two crystal frames have new faceted/petal decorations and a shared renderer used by the bag, profile and room. No new native dependencies or large animation files were added.

A gift's currency comes from the server catalog, never from the request body. Crystal gifts have coin_price=0, positive crystal_price and diamond_yield=0, enforced by a check constraint. Receipts record crystal_value separately from coin_value. Only crystals are debited. Counts still record the social gift; coin-valued stats, gifter/host points, aristocracy points and diamonds do not increase. Existing official system gifts remain non-withdrawable. The existing persisted request-key flow prevents repeat charges and room playback is still keyed by confirmed receipt ID.

Cosmetic acquisition uses the shared private purchase function through current and legacy public RPC wrappers. It checks active account, catalog, existing ownership and expiry, official/VIP eligibility, wallet balance and a per-user lock. Purchases debit the correct balance and create ledger/ownership records in one transaction. Already-owned items are not charged again. Two positive prices on one cosmetic produce an error instead of silently choosing a currency. Equipping remains a separate operation through the existing equip service. My Bag asks for purchase confirmation with the currency, amount, duration and remaining balance; expired items can be acquired again.

No starting balances or paid currency are fabricated for new accounts. Existing earning/recharge rules remain in effect.

## Member IDs

The incremental migration creates a private allocator starting at 10501 and replaces the existing auth-user trigger function. The existing auth trigger continues to call it. Public sign-up metadata cannot set role, public ID or unlimited spending. Each new account receives its profile, wallet, preferences, private profile and progress rows in the auth transaction.

Existing IDs are retained. Occupied IDs or username collisions are skipped safely. A sequence can leave gaps after a failed transaction; IDs are unique and increasing, not a gapless count of accounts. They remain five digits until the range reaches 100000, after which the numeric ID grows naturally.

Official accounts are server-managed in 1000–9999; owner=1000 and super_admin=1001 retain their original constraints. The live read found no official IDs in the new member range, and 10501 was unused. The migration does not create or promote official users.

## Required server activation

The connected project was verified as read-only during this work. **No live migration or server deployment was performed.** Live inspection found only the older five Edge Functions. The source therefore includes UPDATE-SERVER.cmd to deploy the reviewed fourteen functions after the database upgrade.

Run UPDATE-BACKEND-3.8.5.sql on the existing Snugglee database, then UPDATE-SERVER.cmd. The SQL bundle runs all six release stages in one transaction, skips complete stages and rejects partially present stages. It is not a fresh-database installer. It does not write Supabase migration-history rows; reconcile those before using `supabase db push`. The historical migration files are retained for review.

Target: fzpokiuqrnqqlrgryfat. Existing Expo project: 2ae6dba3-70fc-46b1-af67-de0ad6d71d82. Keep the existing Android package com.snugglee.app and remote signing key.

Server functions verify user tokens explicitly with auth.getUser; source config.toml disables the older gateway JWT check for these functions. Workers and webhooks validate their own secrets. Keep existing Agora server secrets; add any missing provider secrets from ops/server.env.example through Supabase Secrets, never through the app. Follow the preceding release's worker schedules, especially room presence cleanup. Payments, translation, moderation, push delivery and reminders require their own providers/secrets/schedules; merely deploying functions does not configure those services. Do not enable real-money flows until the provider acceptance checks pass.

## Verification and remaining acceptance

- TypeScript checks and automated regression suite; see VERIFICATION-3.8.5.md for the final result.
- Isolated PostgreSQL-compatible database tests cover crystal gift charging, retry idempotency, zero paid earnings, confirmed room events, failed-charge rollback, frame currency/ownership, sign-up allocation, metadata spoofing, ID preservation and official-range protection.
- Browser fixtures exercise the actual gift tray and bag components: independent balances, exact crystal totals, disabled overspending, currency filters and the Send button inside a 320×568 viewport. Screenshots are UI fixtures, not phone test evidence.
- Native generation and Android JavaScript export are checked locally. This environment has no Expo login or Android build toolchain for producing the signed APK. No compiled APK size, signed installation or physical-device launch is claimed.

Before distributing beyond friends: install the exact generated APK, open it with Metro stopped and phone Wi-Fi disabled, sign in, upload both photos and restart, create/join a room on two different networks, check voice, host/listener entrance playback, crystal/coin gifts, heart totals and equipped frames after reconnecting. A source update does not certify these previously reported phone issues as fixed.

References: [Expo APK distribution](https://docs.expo.dev/build-reference/apk/), [PostgreSQL sequence allocation](https://www.postgresql.org/docs/current/functions-sequence.html).
