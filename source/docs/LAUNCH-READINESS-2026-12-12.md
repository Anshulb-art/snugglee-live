# Snugglee: launch and company handover review

Reviewed on 12 December 2026. Working launch target: **15 January 2027**, subject to the remaining product, account and store checks.

## Source selected for this work

This review uses the regular source on the repository's **`app` branch**, starting at commit `85cf1cc60cafd6debbeb8070d6630187a923c045` (11 December). The app identifies itself as **Snugglee 3.9.10**. This branch includes the recent age-confirmation and room-supporter changes.

The `main` branch at `6f0583a71da6660c82ce9359a925f39092c4f8cd` contains the older archived handover. Its selected restore was independently verified and extracted successfully, but the newer `app` branch is the base for the corrections described here. Subsequent work should preserve the December changes. No archive reconstruction is needed on `app`.

The code implements hosted/group voice rooms, room discovery, profiles, messages, gifts and games. Agora is the default voice provider; LiveKit remains conditional. RevenueCat is part of the purchase integration. This describes the source; it does not certify the currently deployed services or installed phone build.

## Corrections prepared in this branch

### Support and deletion remain available to restricted accounts

The existing release-action wrapper rejected restricted accounts before reaching its original support and deletion exceptions. An interrupted deletion could set `deletion_pending` and then prevent a retry. This was reproduced in an isolated database with the cumulative migration sequence, including the December 11 migrations.

The new forward migration, [20261212120000_restricted_account_recovery.sql](../supabase/migrations/20261212120000_restricted_account_recovery.sql), allows only authenticated support creation/listing, account-status lookup, and deletion requests through the recovery path. It keeps actor ownership, request validation, existing support quotas, typed deletion confirmation, protected-account rules and pending-payout checks. Account status includes global restrictions, so normal Edge Function access remains restricted. Other actions retain their existing account and staff checks.

The cumulative [database regression test](../tests/database-restricted-account-recovery.test.cjs) failed before the correction and passes with it. Its cases cover restricted accounts, retries, spoofed target IDs, anonymous and malformed requests, revoked legacy entry points, normal-action restrictions, payout authority and the existing age rules.

### The age screen exposes account help and legal information

Both pending age confirmation and a refused age decision now offer support, deletion, privacy, terms and community information. The age-gate navigator exposes only these destinations and the gate itself; ordinary app and profile-setup routes remain gated. The existing date-of-birth submission and decision behavior are preserved.

The changes are in [AgeGateScreen.tsx](../src/screens/AgeGateScreen.tsx) and [RootNavigator.tsx](../src/navigation/RootNavigator.tsx), with behavioral coverage in [age-gate-access-native.test.cjs](../tests/age-gate-access-native.test.cjs) and the existing startup tests.

## Verification

Final checks below were completed on the combined correction. This workspace used Node 24.24.0, the existing dependency lockfiles, and Deno 2.9.6 for server TypeScript. An isolated workspace temporary directory was required because the default `/tmp` path was unavailable to the test process.

| Check | Result |
| --- | --- |
| Archived source integrity | All 1,157 selected files verified before the newer branch was located |
| Current branch baseline suite | 703 passed, 0 failed, 2 skipped |
| Restricted-account regression | 8 passed, 0 failed; independently reviewed and rerun |
| Age-gate and startup checks | 10 passed, 0 failed |
| Final app TypeScript | Passed |
| Server TypeScript | All 20 current Edge Function entry points passed; these source files are unchanged from the audited snapshot |
| Final complete suite | 716 total: 714 passed, 0 failed, 2 skipped; approximately 209 seconds |
| Final Android JavaScript export | Passed; this is a JavaScript/assets export, not a signed APK or phone test |

These are source and isolated-test results. They do not establish native call quality, successful store purchases, completed production deletion, signed-build availability, or store approval. The two skipped cases require native PostgreSQL concurrency and generated iOS native configuration, respectively; they remain separate acceptance work.

## Applying the correction

This branch does **not** apply SQL to the live Supabase project or publish an app update.

1. Compare the live migration history and function definitions with the intended source. Apply the new recovery migration to a staging environment with the matching schema, then verify ordinary and restricted test accounts.
2. Keep the existing age rollout order: its table/RPC precedes the age-screen release; the onboarding-enforcement migration follows availability of the compatible client. Do not blindly run every outstanding migration together or replay migrations already applied.
3. Apply the reviewed recovery migration through the established production process, then verify support and a disposable account's deletion, including an interrupted-operation retry.
4. Ship the frontend correction through a compatible release. Check support/deletion navigation on real devices, including a refused age decision.

The new migration changes the release-action dispatcher. Review it against any production-only changes before deployment. No signing credentials, provider secrets, customer rows or balances were changed by this work.

## Rebranding change map

The new name, colors, logo decision, domain and company/support email have not yet been supplied. These inputs are required before applying the brand changes.

| Area | Files to update or inspect |
| --- | --- |
| Home-screen name, icons, splash and permission wording | [app.json](../app.json), [app.config.js](../app.config.js), `assets/app-icon.png`, `assets/adaptive-icon.png`, `assets/splash-icon.png` |
| Shared logo and accessibility wording | [BrandLogo.tsx](../src/components/BrandLogo.tsx), `assets/snugglee-logo.png` |
| Dark and light brand colors | [tokens.ts](../src/theme/tokens.ts), [clean.ts](../src/theme/clean.ts), `src/screens/SplashScreen.tsx` |
| Other visual palettes | `src/components/ProfilePresentation.tsx`, `src/room/roomThemes.ts`, `src/gaming/gamePresentation.ts` |
| Visible name and support links | Login, onboarding, home, age, legal, deletion and notification screens; room-share and device-account controls |
| Authentication and shared room links | [signIn.ts](../src/services/signIn.ts), [roomLinks.js](../src/services/roomLinks.js), Supabase redirect configuration, website handlers |
| App policies | [legalPolicies.json](../src/content/legalPolicies.json) |
| Website and public policies | [website generator](../../website/build_site.py), [website policies](../../website/policy-content.json), `website/dist/assets/site.css` |

Current observed brand values include dark-theme primary `#8E78B8`, light-screen purple `#6846F5`, the `snuggleeliveapp.com` domain and `support@snuggleeliveapp.com`. The color systems are separate, so changing one token will not update every surface. Review status indicators, games and purchased cosmetics separately from the main brand palette.

A cosmetic rebrand should preserve the current `com.snugglee.app` application identity, existing EAS project, signing lineage, Supabase project, catalog/product identifiers and durable device/storage keys. The current callback scheme is `snugglee://auth/callback`; changing it or the domain requires coordinated redirect and installed-client handling. A global text replacement is unsuitable.

## Company and service inventory

The founder intends to retain their rights and license the company to operate the app. Record that permission using the exact registered company name. Technical account access, billing identity, public operator information and the licence are separate work items.

| Service | Evidence from this review | Remaining company task |
| --- | --- | --- |
| GitHub | Repository access works; current working source is on `app` | Decide whether to use a company organization and confirm collaborator/deployment permissions |
| Supabase | Existing project reference is retained in source; live dashboard not examined | Verify company administration, billing, auth providers, email delivery, migration history and deployed functions |
| Expo / EAS | Existing project and build profiles are present | Verify company organization/access, billing, signing and store submission setup |
| Agora | Default voice provider and enforcement code are present | Verify company control, billing and required production enforcement configuration |
| RevenueCat and stores | Purchase integration and billing gates are present | Verify company identity, product binding, webhook configuration, test purchases and restore behavior |
| Google / Apple sign-in and push | Integration/configuration references are present | Verify authorized domains, redirects, project access and signing-related configuration |
| Website | The included copy has OpenAI Sites metadata; its policy mentions OpenAI Sites/Cloudflare | Verify the actual live project, domain and owner before a hosting or identity change |
| Vercel | No Vercel project configuration was identified in the reviewed app or website | Obtain the exact Vercel project URL/name and establish its role |

The EAS friends/preview profiles use the development environment; production Android and TestFlight use production. An email change in one account does not verify that production variables, senders and provider access have been updated.

## Remaining launch work

### Policies and company identity

The app's policy content is dated 9 October; the website's is dated 15 September. Both identify the operator as Snugglee Live. They should be reconciled with the actual company/operator and current behavior. The website also lacks some of the app's later login/security-event disclosures.

The December age-confirmation migration stores an adult's exact date of birth. The retained policies describe an adult declaration and have not yet been updated for that collection. Confirm the purpose and retention approach, then update both the app and public policies consistently. The current implementation is self-reported age confirmation; the onboarding trigger is not universal server-side age enforcement for every existing account and API.

### Live voice, moderation and billing

The October readiness file records unresolved Agora enforcement credentials and dispatcher setup. Those entries are historical findings, not observations of today's production settings. The current token and moderation code depends on those facilities, so compare deployed versions and settings with this source.

Use the intended signed build on two real devices to verify joining/leaving, microphone consent, headset/background transitions, reconnecting, mute/kick/ban enforcement, room access, reports and deletion. Test purchases and restoration in the provider test environments. Confirm who handles moderation and support requests.

### Store and release setup

Verify Apple/Google company enrollment, applicable testing eligibility, actual store records and compatible signed builds now. The 15 January target depends on those external steps as well as the code. Review old build/acceptance documents for scenarios while using the selected current version and real dashboard state.

### Smaller deferred issue

The existing report wrapper accepts public or self-authored Moments, while the visibility helper also supports friends-only content. A friend reporting a visible friends-only Moment merits a separate regression and correction if that audience is in use. The current composer creates public Moments; this branch leaves that separate behavior unchanged.

## Inputs needed next

- New app name and preferred main/accent colors.
- Whether to retain or replace the current logo.
- Company administration email and public support email; these may differ.
- Whether the current domain remains or a new domain is planned.
- Exact Vercel project URL/name.
- Android, iPhone and web launch scope, plus existing store-account verification status.

Keep the current source, scoped branches and test results shared between Claude and ChatGPT. Confirm the actual working branch at the start of each subsequent task.
