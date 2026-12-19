# Snugglee for Flutter

This branch continues the existing Flutter app and leaves the Expo app in place. The Android preview runs as **Snugglee Flutter** with the separate package ID `com.snugglee.app.flutterdev`. It targets Android 7 or later on ARM64. The production package and signing key are unchanged.

## Try the room offline

Open the preview, tap the palette to switch scenes, tap a member to try another gifter level, select an open mic to move your seat, or send a local message. These are sample accounts. The preview has no sign-in, voice connection, cash value or backend writes. Closing the process clears the messages and ranks. The live client shares the stage, bubble and crest widgets. It never imports the preview.

## Android build

Use Flutter 3.47.4, Dart 3.13, Node.js 22 or later, JDK 17 and a compatible Android SDK. Run the following in `source/flutter` from the checked-out branch.

```sh
node tool/contract-check.cjs
node tool/verify-android-setup.cjs
node --test tool/android-preview.test.cjs
node tool/android-preview.cjs
```

The last command generates a missing Android host in a temporary directory, checks the separate debug ID, installs dependencies using the lockfile, analyzes the client, runs the Flutter tests and compiles the offline APK in `build/app/outputs/flutter-apk/app-debug.apk`. It isolates the sample room, Flutter SDK and its artwork from native voice and purchase plugins. The branch workflow also compiles the full Android client without production settings or signing credentials. Only the offline APK is uploaded.

For connected development, use a test environment. Copy `config/public.example.json` to the ignored `config/public.json` and supply the public Supabase URL, publishable key and Google web client ID. The Android OAuth client must match the development package and test signing certificate. Use only a public sandbox RevenueCat SDK key for billing tests. Never add private keys or service credentials. Run `node tool/android-preview.cjs --connected`. This compiles `lib/main.dart` with Google login, Supabase accounts and Agora voice. It uses the same debug app ID as the offline preview.

## Before replacing Expo

The release checklist in `parity.json` still blocks production. Its baseline is older than the current Expo room preview. The migration notes contain historical checks, not a release sign-off. Verify the current backend, authentication, role changes, mic permissions, recovery after network loss, moderation, store purchases and balances on real test devices. Keep the existing release keystore, app ID and account IDs. A Flutter release requires a native install. The Expo login session does not migrate automatically.

The stage watches the room version signal with periodic checks. Message subscriptions fall back to periodic authorized reads. Rooms use up to 40 visible members per badge request. If `room_member_levels` is missing, denied or empty, room gifter badges stay hidden. The profile uses the existing profile-level query. Validate both with two accounts in staging.

The planned destination is Firebase. The connected development client still uses Supabase until the replacement services pass staging tests. The existing push sender targets Expo. A future Firebase Cloud Messaging rollout needs a Flutter app registration, user permission, token rotation and removal on sign-out, plus server delivery to FCM tokens. Keep the existing Expo channel available during overlap. No Firebase project, billing or data migration is part of this preview.
