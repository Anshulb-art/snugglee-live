# A simpler, more welcoming Snugglee

## Product direction

The room should feel comfortable and easy to understand. Conversation, the people present and one clear microphone control take priority. Gifts, games and room management remain available through secondary controls. Decorative motion must stay within its reserved space and leave the conversation usable. Comfort and voluntary return visits are the goal; the design should not pressure people to stay continuously.

The current source changes simplify the home screen and live-room presentation. They preserve the existing app identity, member accounts, room permissions and voice-provider rollout. Final appearance, accessibility, keyboard behavior and audio still require an installed phone build.

## Implemented changes

- Home has a restrained Snugglee header, a short welcome and a clear create-room action. Actual live rooms appear before game recommendations, rankings and promotions. The empty/loading/error states remain explicit.
- Moments, My Bag and Events remain visible; additional shortcuts expand under More. Search, notifications, room filters and the dedicated Games tab remain available.
- The room uses one compact header with its name, host and audience. Room ID, language and category remain under information. A healthy connection stays quiet; connection warnings still offer retry.
- Four labelled controls expose Mic, Gift, Games and More. Empty seats say Join, while their accessibility labels retain seat numbers and locked, invited and requested states. Centered rows still adapt to narrow widths.
- Hearts stay beside the composer and remain mounted through menu/game changes so pending state is not discarded. Chat keeps visit-scoped history and gains a quieter warm palette.
- Advanced host controls are grouped under Manage room. Report, leave, audience, sharing and microphone requests retain their permission checks. Disabled room games cannot open through the new control or a game deep link.
- Entrance and chat components now have distinct React keys; their room/member/visit identity is preserved.

## Verification

After artwork recovery and the final cosmetic-sizing fixes, the full serial suite contains **542 tests: 541 passed, zero failed and one skipped**. Both Android and iOS Hermes bundle exports succeed with the original artwork and corrected geometry. Client TypeScript passes. Milestone-frame and vehicle-composition changes are described in `COSMETIC-SIZING-UPDATE.md`. This supersedes the missing-artwork failure below. Bundle export is not a signed APK/IPA, publication or native-phone acceptance. See `original-artwork-release-verification.json`.

Before original-artwork recovery, the prescribed serial full regression completed with **523 tests: 521 passed, one failed and one skipped**. That run's failure was the then-absent `assets/entrances/atlases/celestial-sovereign-v1.png` original-artwork assertion; the file has since been restored. The skipped check requires real PostgreSQL concurrency. The initial parallel run had an additional `database-game-hub.test.cjs` file failure; that file passed in the prescribed serial run. These historical logs are retained; they are not the post-recovery result.

A final focused run contains **24 passing checks**, including the new 11 live-room integration cases, the seven primary-control cases and six chat/visit cases. It verifies games and disabled game deep links, report/leave, five management roles, end-room confirmation, persistent hearts, distinct React keys, mic restrictions and visit-scoped messages. Some focused cases also appear in the full regression; these counts must not be added as unique tests.

Client TypeScript, server Deno checks and `git diff --check` pass. A source-derived desktop layout reference at 320 and 390 dp was inspected with demo content. It uses real room-cover vectors and source style values but approximate text composition and portrait/logo stand-ins; it is not a native app screenshot or device acceptance result.

## Expo access and original artwork

On 18 October 2026 (Europe/Berlin), the browser successfully accessed the existing Expo account `snugglee`. The completed Android build page was visible:

https://expo.dev/accounts/snugglee/projects/snugglee/builds/26da2361-0d97-49e1-be4d-76bead927390

That page identifies version **3.9.6 (27)**, built on 12 October, with Android fingerprint `154e824f9950b1b4b9d87291923924a4912756df`. This verifies account/project access and the existence of a completed build. It does not verify a newly published update or recovery of that build's bundled artwork.

The APK download did not complete. The subsequent browser operation was blocked by the browser's protocol security policy, which explicitly prohibits using another route to circumvent the block. No alternate artifact-download request was made. No original artwork was recovered from that Expo build. Recovery subsequently succeeded from a separate, existing source archive already owned by the user, as described below.

The local CLI remains a separate authentication environment. Browser sign-in alone is not a claim that Expo/EAS CLI authentication, signing access or update publication is ready. Earlier notes that described the browser account as unavailable are superseded by this observation. The missing-artwork limitation is resolved by the independent source-archive recovery below.

## Original artwork recovered from the existing source archive

The existing `Snugglee-3.9.6-iOS-Android-Source.zip` owner-provided archive was located and materialized independently of Expo. It is 89,785,351 bytes with SHA-256 `69f77a4266565294c3da1d357fc13db61dc4d5ff58b15ff2460cf2d958909791`. All 773 archive entries passed ZIP CRC verification. All 91 original asset entries were identified by their original manifest hashes.

Only the 60 absent artwork paths were copied into the current project. Each restored file matches its original byte length and SHA-256, including all 30 previously missing assets required by source/app configuration. No existing file, newer game music or source code was overwritten. All 35 restored PNG and 25 restored JPEG images fully decode. There are now zero missing original artwork files. The original logo, gift/frame/badge sheets, 17 entrance atlases and motorcycle artwork are available again.

`original-artwork-recovery.json` records the archive provenance and restored file hashes. `missing-original-assets.json` now records zero missing files. This recovery did not access or bypass the blocked Expo artifact route and did not require the user to download a source update package.

A recovery helper is included under `recovery/` in the cumulative source backup. It:

- Validates ZIP paths, rejects symlinks, encrypted/duplicate entries and excessive archive sizes, then streams every member through CRC verification.
- Identifies images even when Expo/Android renames them or removes their extensions.
- Matches image bytes to the original SHA-256 and byte-length manifest before assigning an original source path.
- Stages verified originals separately and never overwrites an existing source file.
- Inventories unmatched images with their hashes and dimensions. They are not silently mapped to original filenames.

The helper first staged matches separately. Unmatched archive images were inventoried rather than assigned original filenames. Original asset hashes came from the earlier CRC-verified handover manifest; the recovered files are byte-identical originals, rather than an inferred mapping from an Android-processed PNG.

The helper also passed synthetic checks for exact recovery of an extensionless asset, dimension reporting, preservation of existing files, unknown-image staging, traversal rejection, symlink rejection and detection of corrupted ZIP members. Real source-archive recovery was verified separately as recorded above. These checks do not certify a native app build or final entrance appearance.

## Delivery status

The room/home changes in this update are source changes until a compatible EAS Update or signed app build is published. Existing backend repairs remain separately deployed. Preserve `com.snugglee.app`, Expo project `2ae6dba3-70fc-46b1-af67-de0ad6d71d82`, the existing channels and signing lineage.

Native additions from earlier updates, including photo-capture protection and optional RTC modules, require a compatible installed build. Do not override the fingerprint to send incompatible JavaScript to the older binary. A compatible JavaScript/artwork-only update can be delivered automatically once its runtime, assets and deployment environment are verified.

Original artwork is restored. The installed app must still be checked before describing the premium entrances or complete app as visually accepted. No new app build, update publication, channel mutation or signing operation is claimed by this document.

## References

- [Expo account types and project access](https://docs.expo.dev/accounts/account-types/)
- [Expo update deployment](https://docs.expo.dev/eas-update/deployment/)
- [Expo runtime compatibility](https://docs.expo.dev/eas-update/runtime-versions/)
- [Google Workspace organization deletion](https://knowledge.workspace.google.com/admin/billing/delete-your-organizations-google-account): third-party app data is not automatically deleted with the Google organization. Loss of the Google sign-in method can still affect access.
