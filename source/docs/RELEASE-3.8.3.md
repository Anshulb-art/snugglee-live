# Snugglee 3.8.3 — standalone delivery and size audit

The reported screen is the Expo development launcher's native "Unable to load script" error. It occurs before Snugglee's React interface loads. The previous main build helper generated a developer client that needs Metro; that workflow did not deliver the standalone experience required for acceptance testing.

## Changes

- BUILD-ANDROID.cmd now builds the preview profile: release-mode APK, developmentClient=false, JavaScript bundled inside, auto-incremented Android version code. BUILD-DEVELOPMENT.cmd retains the optional Metro workflow.
- Preview uses the existing EAS development environment with the three public Supabase/Agora variables shown in the user's successful configuration logs. Production remains separately configured.
- Existing project owner/ID are retained in app.json. Both Windows build helpers set EAS_NO_VCS=1 and an absolute EAS_PROJECT_ROOT. .easignore narrows cloud uploads to mobile build inputs.
- Default preview targets ARM64 phones. preview-universal retains all template CPU architectures. Production uses AAB delivery, with no narrowed architecture override. No animation frames, image resolution or functionality is removed to achieve this native-library reduction.
- EAS hooks verify generated Android configuration and report whether the resulting release artifact contains JavaScript and the requested native architectures. They also report artifact size categories.
- Removed 18 unreferenced old frame images (9,423,437 bytes) from source. All 16 current entrance atlases remain byte-identical. This cleanup reduces source ZIP and upload size; those legacy files were already absent from the exported runtime assets, so their removal does not by itself shrink the installed app.
- Root recovery uses a scroll view with iOS inset adjustment and Android system-bar padding, avoiding the deprecated core SafeAreaView import. Its displayed source version now comes from package.json. The full-screen native error shown in the user's screenshot occurs before this React recovery screen can run.

## Size evidence and limits

Before cleanup, assets/ contained 35 files totaling 38,183,696 bytes. After cleanup it contains 17 files totaling 28,760,259 bytes. The 3.8.2 export contained 41 runtime assets totaling 28,770,568 bytes and an Android Hermes bundle of about 7.7 MB. These exported bytes are not the APK's store download size.

A lossless re-encoding trial of the existing PNG compression streams increased their combined size by 667,277 bytes. None of those trial results replaced the active images. Artwork and animation timing are unchanged. Professional custom entrance art is still a separate quality task; smaller files do not make that artwork more realistic.

No APK/AAB was supplied for this investigation, and no native build has been submitted from this workspace. Actual before/after APK size, startup performance and installed size remain unmeasured. The new build prints an artifact report, and scripts/check-android-build.cjs can inspect a downloaded artifact without uploading it. Its check reads directory metadata and does not validate signatures, render screens, or prove successful execution.

The universal APK, an ARM64-only test APK and Google Play's delivered split APK are different measurements. See [Expo's app-size guide](https://docs.expo.dev/distribution/app-size/). Further native-code/resource shrinking should be evaluated against the compiled release artifact and the voice/media/billing smoke tests; this patch does not enable untested R8 or replace the voice SDK.

## Still unfinished

The backend migrations and worker deployment in docs/RELEASE-3.8.2.md remain outstanding unless independently deployed. This update does not deploy them. Public launch also requires native phone acceptance, real-provider configuration/testing, privacy/legal completion and store preparation.

Visual design is not fully polished. This patch addresses build delivery, packaging and measurable source cleanup; it does not claim a complete visual redesign, a verified APK, or a professional native animation asset library. Review real app screens after the standalone build opens, and record startup, room-entry, photo persistence and animation behavior on devices rather than using JavaScript bundling as evidence of readiness.

## Acceptance

1. Install the new preview APK as an update, retaining the existing signing key. Close Metro and launch Snugglee from the phone's home screen.
2. Confirm startup reaches login/profile rather than the Expo development launcher. Confirm public configuration is present and account loading/error states work with slow/no network.
3. Select profile/cover photos, save, force-close/reopen and verify they remain visible.
4. Equip an entrance and join your own room and another user's room. Confirm the animation plays for four seconds above a stationary chat interface. Repeat with two accounts/devices.
5. Verify voice join, listening, speaking, mute, departure and reconnection. Exercise billing/VIP/ownership/equip and sign-out/session isolation against correctly configured test services.
6. Record the downloaded APK size and artifact report. Do not publish until the device checks and remaining backend/release gates pass.

References: [APK profiles](https://docs.expo.dev/build-reference/apk/), [EAS lifecycle hooks](https://docs.expo.dev/build-reference/npm-hooks/), [upload exclusions](https://docs.expo.dev/build-reference/easignore/).
