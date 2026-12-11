# Snugglee 3.8.1 — native startup recovery

The reported Android screenshot says: `[runtime not ready]: Error: Cannot find native module 'ExpoCrypto'`.

## Diagnosis and changes

expo-crypto 57.0.3 is already installed and declared in the source lockfile. Its JavaScript requires ExpoCrypto while the module is imported. App.tsx previously imported the entire navigator and its screens before the existing React error boundary could mount, so a development client lacking native crypto failed before rendering any app UI.

App.tsx now checks the required native modules before importing AppContent.tsx. The previous application root is preserved in AppContent.tsx. Missing components result in a readable update screen; unrelated import failures get a separate startup-error message. No insecure random-number fallback or replacement financial UUID implementation was added.

BUILD-ANDROID.cmd installs the locked dependencies, checks the user's Expo login and runs the existing development build profile. FIX-EXPOCRYPTO.md explains project linking, retaining signing credentials, installation and Metro startup. A script completion or source update is not proof that an APK was compiled and installed.

## Verification

- 59 automated tests passed, with no failures/skips. Six new tests cover native probing, incomplete crypto API, platform-specific checks, late import failure, the actual root's recovery rendering and loading the real root only after successful checks.
- TypeScript check passed.
- Android and iOS JavaScript/Hermes exports passed.
- Android Expo autolinking explicitly resolves expo-crypto 57.0.3 with both expo.modules.crypto.CryptoModule and expo.modules.crypto.aes.AesCryptoModule.
- Existing photo, entrance, session, event and economic regression tests continue to pass.

Native rendering is mocked in the startup component tests. These tests reproduce missing-module conditions at the JavaScript boundary, not on the user's physical phone. Core React Native/Expo startup must itself be compatible enough to reach App.tsx; the guard cannot repair an incompatible JavaScript engine or a failure before Expo's root entry loads.

No Android SDK, EAS credentials or connected phone were available. No APK was compiled/submitted/installed here. The required remedy on the user's device remains a newly built and installed native development client. The backend deployment gates from 3.8.0 are unchanged; this patch adds no database migration or server behavior change.
