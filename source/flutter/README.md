# Snugglee Flutter migration — development source, NOT a release

This folder begins the requested migration from Expo/React Native to Flutter. It is NOT a complete feature-equivalent replacement. The working 3.8.19 source is preserved in the parent directory.

Do not install this over the existing app or publish it to users yet. See MIGRATION.md and parity.json for the exact outstanding work.

## Run on Windows

Install the current stable Flutter SDK, Git and Android Studio with the Android SDK. Official instructions: https://docs.flutter.dev/install

This source targets the stable Flutter 3.47 generation; the inspected SDK repository identified itself as 3.47.4. Packages are pinned in pubspec.yaml and the resolved pubspec.lock is included. Flutter analysis and 13 tests pass with Flutter 3.47.4 / Dart 3.13.3.

1. Open the flutter folder, then run SETUP-FLUTTER.cmd.
2. This generates the Android host project, configures Snugglee's app identity, adds the existing Android device-ID hashing bridge, installs dependencies, and runs analysis/tests.
3. Copy config/public.example.json to config/public.json. Fill in your existing Supabase project URL, publishable key, and Google Web client ID. Do not enter a Supabase secret/service key, Google client secret, Agora certificate or signing password.
4. Connect an Android test phone with USB debugging enabled. Run RUN-FLUTTER-DEV.cmd.
5. Send the full output of the first failed check if setup does not finish.

The debug package is com.snugglee.app.flutterdev, deliberately separate from the existing installed app. Google native login in this debug package needs an Android OAuth client registered for that debug package and debug signing certificate, using the existing Web client ID and Supabase project. Production identity remains com.snugglee.app.

## Signing and release

Use the EXISTING release keystore from Expo for direct APK updates. Do not generate a substitute. Configure android/key.properties using the existing keystore's storeFile, storePassword, keyAlias and keyPassword. Never commit this file.

An upgrade from Expo to Flutter requires a new native installation. Existing cloud accounts, public IDs, wallets and roles remain in the same backend. The Expo session storage is not migrated: users sign in again using the same Google account.

The release script intentionally blocks until every entry in parity.json is verified. It does not turn an incomplete rewrite into a production app. Resolve and review pubspec.lock, complete phone testing, preserve signing, and choose a version code higher than all distributed APK/AAB builds before release.

Automatic Expo Updates do not run Flutter code. See MIGRATION.md for the update path.

## Checks actually completed in this workspace

- Dependency resolution completed and the lockfile is included.
- Flutter analysis passes with no issues; 13 Flutter tests pass.
- Static backend contract and Android configuration fixture checks pass.
- The Android SDK was installed and the configured native host was generated.
- The debug APK build stopped while Gradle downloaded its distribution: Network is unreachable. Native compilation did not complete; no APK was produced.
- Physical-device login, voice, billing, notification and update testing remain outstanding.
- The connected Supabase session is read-only. The included friendship-consent migration has not been deployed.

## Existing services preserved

Supabase remains responsible for accounts, stored data and authorization. Agora tokens come from the existing agora-token server function. Staff actions use existing authenticated RPCs; no client can set its own owner/super-admin role or balance. No production database schema or policies were changed.

The original artwork was copied at its existing quality. Flutter's vector borders, layout and sprite drawing are a new rendering implementation, not newly created high-resolution artwork.
