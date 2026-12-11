# Snugglee for iPhone — 3.9.5

The iOS target uses the existing `com.snugglee.app` bundle identifier and existing Snugglee Expo project. Keep that identity and its Apple signing credentials. All three profiles embed JavaScript and run without Metro or Expo Go.

| Build | Windows shortcut | macOS / terminal | Result |
| --- | --- | --- | --- |
| Simulator | `BUILD-IOS-SIMULATOR.cmd` | `node scripts/build-ios.cjs simulator` | `.tar.gz` containing a simulator `.app`; run on a Mac with Xcode Simulator |
| Registered iPhones | `BUILD-IOS-FRIENDS.cmd` | `node scripts/build-ios.cjs friends` | Ad hoc signed `.ipa`; only devices in the signing profile can install |
| TestFlight | `BUILD-IOS-TESTFLIGHT.cmd` | `node scripts/build-ios.cjs testflight` | Store signed `.ipa`; upload to App Store Connect separately |

You can request all three cloud builds from Windows. A simulator archive cannot run on Windows or install on an iPhone. An IPA is not an Android APK.

## First build

1. Install current Node.js LTS, extract the complete source folder, and run the matching shortcut. The script installs locked dependencies and uses your existing Expo sign-in, or opens Expo login if needed.
2. Simulator builds need no Apple Developer signing credentials. Device and TestFlight builds need paid Apple Developer Program membership and access to the existing app's Apple team. The script runs interactive credential setup before building so you can complete Apple login and 2FA yourself; never send passwords, certificates or private keys in chat.
3. For the friends build, register each iPhone with `REGISTER-IOS-DEVICE.cmd` (or `npx --yes eas-cli@24.4.0 device:create`) **before** configuring/building the signing profile. Include the desired registered devices in the profile. Registering a new phone does not change an IPA already built; rebuild or re-sign it.
4. Wait for EAS to finish. The exact build result is saved as `ios-simulator-build.json`, `ios-friends-build.json` or `ios-testflight-build.json`. The downloader checks the project, bundle ID, source version, build number, distribution type and embedded app bundle, then saves the artifact and SHA-256 report in `IOS-BUILDS`.

If downloading fails after a successful build, retry without building again:

```sh
node scripts/download-ios-build.cjs ios-friends-build.json
```

On Windows, pass that JSON filename to `DOWNLOAD-IOS-BUILD.cmd`. A failed or partial build JSON is rejected. For a friends IPA, open the EAS build page printed by the downloader **on the registered iPhone** and install through that page.

## TestFlight upload

After `ios-testflight` finishes, run `SUBMIT-IOS-TESTFLIGHT.cmd` or:

```sh
node scripts/submit-ios-testflight.cjs
```

This submits only the exact successful build recorded in `ios-testflight-build.json`. Choose the existing Snugglee App Store Connect record and complete Apple's credentials prompts. It uploads to TestFlight; it does not publish to the public App Store. Apple processing and external beta review may still be required before testers can install. Add a real `ascAppId` under `submit.ios-testflight.ios` in `eas.json` if you want to bind future uploads to your known App Store Connect app ID. No placeholder Apple ID is included.

## Required service configuration

Simulator and friends profiles use the EAS **development** environment, matching the existing Android friends setup. TestFlight uses **production**. Configure the following public build values in the selected EAS environment; local `.env` files are excluded from upload:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_AGORA_APP_ID`
- `EXPO_PUBLIC_REVENUECAT_IOS_KEY` when App Store purchases are enabled and configured.

Optional `APPLE_TEAM_ID` must be the real 10-character team ID. Leaving it unset allows interactive EAS team selection. Simulator builds do not need a team ID. `EXPO_PUBLIC_EAS_PROJECT_ID`, if used, must refer to the existing Snugglee project.

Apple sign-in also requires the Apple provider and matching native bundle audience in Supabase. Browser Google sign-in requires the existing Google provider and the `snugglee://auth/callback` redirect. Universal room links require the website to serve its existing AASA handler at `/.well-known/apple-app-site-association` using the actual Apple team ID on both configured domains. Custom scheme callbacks work independently of that website association.

Before enabling Apple login, configure the server-only Apple token-revocation credentials in [ops/APPLE-ACCOUNT-DELETION.md](ops/APPLE-ACCOUNT-DELETION.md), and verify the deletion/support flow. The updated `delete-account` endpoint is deployed; the live Apple login provider was still disabled during this release's checks. Expo sign-in, Apple signing, Supabase Apple login and deletion-key configuration are separate settings.

APNs push delivery requires the team's push key configured through EAS credentials. The app requests notification permission and registers its own token; permission alone does not configure Apple's push credentials. App Store purchases require real App Store Connect products, the matching RevenueCat iOS app/key and backend product mappings/webhooks. The scripts do not enable billing or change balances.

## Verification before distributing

Local prebuild checks verify microphone permission, background audio, Apple sign-in, push and universal-link entitlements, bundle identity and the embedded JavaScript build phase. The downloader checks archive structure and identity; it does **not** certify Apple signature trust, store approval or device behavior.

Test on real iPhones: cold launch without Metro, Google and Apple sign-in, return to a shared room after login, game matching, microphone permission denied/allowed, mute/unmute, wired/Bluetooth audio, background and return to voice, notifications, keyboard visibility and StoreKit sandbox purchases when billing is enabled. iOS can stop a session after force-quit or OS resource termination; an audio background entitlement is not a guarantee of an immortal process.

Official references: [Expo simulator builds](https://docs.expo.dev/build-reference/simulators/), [internal distribution and registered devices](https://docs.expo.dev/build/internal-distribution/), [iOS submission and TestFlight](https://docs.expo.dev/submit/ios/), [Apple background modes](https://developer.apple.com/documentation/bundleresources/information-property-list/uibackgroundmodes).
