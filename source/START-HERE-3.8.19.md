# Snugglee 3.8.19 — startup, smaller downloads and automatic updates

This is updated source, not a signed APK. No Expo build or over-the-air update has been published from this workspace.

## Install this release once

1. Extract this source ZIP into a new folder on E:.
2. Open Command Prompt in that folder. Run:
   set "npm_config_cache=E:\npm-cache"
   BUILD-FRIENDS-APK.cmd
3. Keep the existing Expo project and remote signing key. Do not create a replacement project or keystore.
4. When Expo succeeds, install its new APK over your existing app. Do not uninstall first.

The existing Expo project ID, Android package and signing configuration are preserved. Use the same development environment and complete Google Web OAuth client ID that successfully built version 3.8.18 build 13. This update does not require another database migration. If the 3.8.18 backend update was already applied, do not rerun it.

## What changed

- A restored session now explicitly opens Main. Previously MemberProfile was first, but it required a selected user ID. Missing profile IDs now show a safe recovery message instead of crashing.
- Production startup recovery no longer displays developer filenames or missing-native-module details. Shared error notices and selected chat/settings alerts hide technical backend errors.
- Build configuration rejects recognized private credentials placed in EXPO_PUBLIC variables. Public client IDs and publishable backend keys remain public by design.
- Release builds enable Android code shrinking/obfuscation, resource shrinking and lossless native-library compression. App backups and cleartext HTTP are disabled.
- Artwork, animations, audio settings and both ARM phone architectures are retained. Existing owner analytics, staff awards and help features are retained.

## Size evidence and limits

The supplied 3.8.18 APK was 232,102,011 bytes. Its ARM native libraries occupied 169,924,544 bytes and were stored uncompressed. Compressing those same bytes at ZIP level 6 estimated 91,819,389 bytes: roughly 78 MB potential download savings. Final APK size must be measured after the cloud build; this is not a promised final size.

Compression changes download packaging, not media quality. Android may extract compressed libraries on installation, so installed storage can exceed the APK size. No Agora native library has been blindly removed. Play Store AAB delivery is already configured and can further avoid downloading the other CPU architecture.

## Automatic updates

After installing this release, compatible published JavaScript and asset updates are downloaded at launch and when returning to the app, at most hourly for foreground checks. They apply on the next cold launch. An active voice room is never deliberately restarted by the update component.

To publish a tested compatible update later, run PUBLISH-FRIENDS-UPDATE.cmd from the source folder, signed in to the existing Expo account. The script checks types and startup regressions before publishing to the friends channel using the development environment.

Automatic downloading does not create fixes automatically: the developer must publish each tested update. Native dependencies, permissions, signing and other native configuration changes still require a new APK or a Play Store update. Runtime fingerprint checks remain enabled; do not force incompatible updates into old builds. This release changes native packaging, so install a new APK once before relying on its update stream.

## Security boundaries

An installed app cannot make all client code, public keys or server addresses invisible. Obfuscation increases inspection effort; it is not an authorization boundary. Private service keys and privileged operations must stay on trusted servers with database permissions enforced there. Never send this source ZIP to normal users; distribute only the signed APK or Play Store listing.

The supplied APK had no loose source-map, SQL, environment or TSX files. Pattern checks found no confirmed private credential leak. This is not a full penetration test or proof that every backend policy is correct. No production database permissions were weakened or changed by this release.

## Verification completed here

- TypeScript type check: passed.
- 17 targeted Android build, native bootstrap, startup, credential and update tests: passed.
- Android prebuild: passed; generated release flags and manifest settings checked.
- Android JavaScript/Hermes export: passed.

A signed native APK has not been built here. Before sharing widely, test the resulting release APK on a phone: restored login opens Home; Google login works; join a room and test both sides of voice; open profiles and chats; verify purchases if enabled. Native shrinking requires these phone checks. Then publish one harmless compatible update and verify that it downloads and appears after closing and reopening the app.
