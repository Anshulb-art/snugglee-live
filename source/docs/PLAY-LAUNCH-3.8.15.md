# Snugglee 3.8.15 — launch handoff

Prepared 16 September 2026. Target: 20 September 2026. **Release candidate, not an approved or device-verified Play release.** No existing feature has been removed. The application is free to download. Real-money purchases remain server-disabled with Coming soon messaging; virtual item collections, games, VIP, Aristocracy, gifts, frames and balances remain in the project.

## What has been completed

| Item | Evidence / status |
|---|---|
| Branding | Approved panda logo retained in launcher/adaptive icon, splash and shared BrandLogo. Final launcher appearance still requires device installation. |
| Google login | Google-only login retained. Live auth settings confirm enabled. PKCE callback handling tests pass. Final signed-build sign-in still required. |
| Room authority | Host/admin hierarchy, individual mic controls and protected platform staff remain. Existing hierarchy tests pass. |
| Personal safety | All accounts can be reported/personally blocked, including staff. This does not allow lower roles to kick, room-ban or mute staff. |
| Content reports | Moments and room messages carry server-validated content references; child-safety category added. Report details include bounded context for reviewers. |
| Terms acceptance | Signed-in users acknowledge the current terms/community rules and 18+ declaration before entering the app. Version/time saved per account, protected by RLS. This is self-declaration, not independently verified age. |
| Deletion | Existing authenticated delete-account function is ACTIVE. In-app confirmation/recent-login flow retained; duplicate requests guarded. External deletion instructions added. |
| Public policies | Privacy, terms, community, child safety and account-deletion pages published to the existing website; app policy content synchronized. |
| Android target | Explicit compile/target SDK floor 36, checked during native generation. Final AAB manifest must still be inspected by Play. |
| Source protection | Backend source/secrets excluded from EAS upload, release uses embedded Hermes code, Android account-data backups disabled. No client can guarantee prevention of decompilation. |
| Billing | Live billing_enabled=false. No real-money purchase checkout is activated. |
| Super admins | Two unassigned owner-controlled slots remain. Assign real user accounts when desired, never distribute staff passwords. |

## Exact website links for Google

- Home: https://snuggleeliveapp.com
- Privacy: https://snuggleeliveapp.com/privacy
- Terms: https://snuggleeliveapp.com/terms
- Delete account: https://snuggleeliveapp.com/delete-account
- Child Safety Standards: https://snuggleeliveapp.com/child-safety
- Community Guidelines: https://snuggleeliveapp.com/community
- Support: https://snuggleeliveapp.com/support
- Contact: support@snuggleeliveapp.com

The official domain is attached with active SSL. The site version has been deployed; this environment's direct public-domain fetch was not a reliable browser verification. Open the above routes from a signed-out phone before entering them into Play Console. They must be globally reachable without authentication. Never substitute an invented policy URL.

## Build the existing application

1. Extract the full source ZIP into a new folder; retain the existing Expo account/project/signing key. Do not initialize a new Expo project.
2. In Expo, open the existing project and its **production** environment. Ensure EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and EXPO_PUBLIC_AGORA_APP_ID match the working development environment. These are public client settings. Do not put Google secrets, service-role keys or private billing keys in EXPO_PUBLIC variables.
3. Run BUILD-FRIENDS-APK.cmd for the standalone phone APK and complete the device checks below.
4. Run BUILD-PLAY-AAB.cmd for the store bundle. It uses the existing production profile, remote signing credentials and incrementing versionCode. Download the completed .aab from Expo. Do not upload a source ZIP or a development-client build to Play.
5. Upload the AAB to Play Console **internal testing** first. Verify version 3.8.15, package com.snugglee.app, target API >=36 and no blocking native-library compatibility or signing errors. Review the pre-launch report, including crashes, ANRs, accessibility and 16 KB memory-page compatibility. A successful JavaScript export does not prove native compatibility.
6. Install the Play-distributed build and repeat the critical checks. Promote that tested artifact to the required next track; do not rebuild blindly or reset the signing key.

Identity preserved: Expo project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82, owner/slug snugglee, Android/iOS identifier com.snugglee.app, scheme snugglee. This package does not contain a newly signed APK or AAB.

## Mandatory device acceptance record

Record build ID/versionCode, phone/Android version, date, tester and PASS/FAIL with a screenshot or short recording for each item. Use disposable normal accounts for deletion; never delete the owner as a test.

- Fresh install and upgrade from the existing release: correct panda launcher icon, startup without Metro/Expo Go, no crash.
- Google login: cancel, successful sign-in, return from browser, cold-start callback, sign-out/sign-in and account switching. Google consent publishing/verification must allow a non-test Google account.
- Terms: app content remains unavailable until successful acknowledgement; offline/failed acknowledgement permits retry; acceptance persists for the correct account.
- Room: two physical phones hear each other; mic permission denial/retry, individual mute, request-to-unmute, locked seat, muted-host recovery, Bluetooth/headset, network interruption, screen lock and foreground/background transitions.
- Roles: host edits room name/photo, assigns/revokes room admin; admin cannot moderate peers/host/owner/super admins; normal user cannot call privileged RPCs successfully. Invisible staff must become visible to speak/post.
- Chat: mic/host area remains fixed as chat grows and keyboard opens; @mention, profile/name/level/badge, new-user marker and report-message action work.
- Report/block: ordinary user can report an account, room, Moment and room message; reports appear in the moderation queue; block prevents unwanted personal contact. Test with staff as well as normal users.
- Account deletion: recent reauthentication, confirmation, owned media cleanup, session invalidation and inability to access deleted data. Web email request works without reinstalling the app; support can receive and process it.
- Three accounts/device: fourth account is rejected; signing out does not bypass the limit; owner can review device support requests.
- Coins/VIP: purchases show Coming soon; no off-store real-money payment or external recharge is offered; existing items/features are still accessible.

## Play Console tasks requiring the actual account

These have not been submitted, attested or verified by this source update:

- Developer identity/contact/device verification; accurate individual/business account information. Do not invent a registered company.
- Production access. New personal accounts subject to the requirement need at least 12 testers continuously opted in for 14 days before applying for access. If not already in progress far enough, 20 September is not achievable as a public Play launch. Internal APK testing is a different milestone.
- Main store listing: use STORE-LISTING-3.8.15.md; supply accurate real screenshots, 512×512 icon and 1024×500 feature graphic. Do not use competitor screenshots or fabricated app screens.
- App access: give reviewers a legitimate way to exercise login and restricted features in Play's secure App access form. Google-only login must work with the review path; do not put private credentials in source or public listing text.
- Data Safety: review DATA-SAFETY-DRAFT-3.8.15.md against actual enabled providers and complete the declaration. Do not automatically mark all data uncollected or unshared.
- Content rating: answer the questionnaire for live user communication, uploaded UGC and every enabled game. Do not invent an IARC rating or conceal chance-based/reward features.
- Target audience: adults 18+. If the service falls within random/anonymous chat or another age-restricted category, enable Play's required minor-blocking tools; the in-app checkbox alone does not replace those controls.
- Child-safety declaration: published standards URL and a real designated individual who handles safety reports. Ensure the support mailbox is monitored and the operator can fulfill the published procedures.
- Ads declaration: no advertising SDK was identified in the reviewed direct dependencies; verify the final merged bundle and your actual practices before choosing No.
- Foreground service declaration: the generated app declares media-playback foreground service permissions. Inspect the final merged manifest and provide the appropriate use-case/video evidence if Play requests it; do not claim unused capabilities.
- Countries, free pricing, export/legal declarations and release rollout. Google review time and approval are outside this code release's control.

## Operations for launch day

Assign a human to monitor reports and support. Review child-safety reports urgently; never forward suspected illegal images in email or chat. Follow MODERATION-RUNBOOK-3.8.15.md. Check backend/provider quotas, spending limits and service health before inviting users. Monitor Play Android vitals/pre-launch reports and server errors. Keep the previous tested build and migration history for recovery; do not roll back safety data blindly. No software release can honestly promise zero outages or 24/7 failure-free operation.

## Official references checked

- Target API: https://support.google.com/googleplay/android-developer/answer/11926878
- User-generated content: https://support.google.com/googleplay/android-developer/answer/9876937
- Account deletion: https://support.google.com/googleplay/android-developer/answer/13327111
- Child safety: https://support.google.com/googleplay/android-developer/answer/14747720
- Closed testing: https://support.google.com/googleplay/android-developer/answer/14151465
- Age restrictions: https://support.google.com/googleplay/android-developer/answer/16302250
- Store graphics: https://support.google.com/googleplay/android-developer/answer/9866151

Policies and declarations must reflect the actual service. This handoff is not a guarantee of Google approval or a substitute for the operator's legal review.
