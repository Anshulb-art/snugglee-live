# Snugglee 3.8.17 — Android Google account picker

Source update, not an APK. The Android native module is new: build and install
one replacement APK using the SAME Expo project and signing key. Do not publish
this native change as an OTA update to 3.8.16 or older runtimes.

## What changed
Continue with Google opens the Android Google account picker when configured.
First-time Google identities create a Supabase account; existing identities sign
back into the same account. The existing policy acceptance, profile onboarding,
and three-account device gate still run. No roles, wallets or profiles are
manually created or modified by this sign-in code. Selecting the owner's existing
Google account keeps its owner authority. Browser sign-in is also available.
Cancelling the picker leaves the user on the login screen.

## Required Google configuration before building
1. In Google Auth Platform → Clients, retain the existing Web OAuth client used
   by Supabase. Copy its full client ID (ends in .apps.googleusercontent.com).
   This client ID is public configuration; do NOT put its client secret in the app.
2. In the SAME Google Cloud project, create an Android OAuth client for package
   com.snugglee.app and the SHA-1 fingerprint of the existing EAS signing key.
   View the signing credentials for the existing Snugglee project using EAS's
   credentials interface. Keep the keystore; do not generate a replacement.
   For Play distribution, also register an Android client for the Play App Signing
   certificate SHA-1 shown in Play Console. Local/debug certificates are different.
3. In Expo's project environment settings, add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
   with the full WEB client ID. Add it to development for the friends profile,
   and the respective environment used by any other build profile.
4. Supabase's Google provider must accept that SAME Web client ID. Keep the
   existing browser callback and secret; do not disable nonce verification.
5. Install dependencies with npm ci and run BUILD-FRIENDS-APK.cmd. Retain the
   existing EAS project ID and signing key. Install the resulting APK.

Google Cloud and Expo account configuration was not changed by this source update.
If the env variable is missing, local development keeps browser sign-in; Android
EAS builds stop with a useful error to avoid shipping an unconfigured picker.
Android uses native autolinking without Firebase. No Firebase project or
Google services JSON is needed for this integration. The package's Firebase/iOS
Expo plugin is intentionally not added: iOS retains the existing browser flow.

## Verification before distribution
- New Google account: picker → consent → profile setup → app.
- Existing owner Google account: same UUID and owner role after login.
- Cancel picker: no session or error screen.
- Multiple device accounts: chooser allows account switching.
- Fourth distinct Snugglee account: existing device gate denies access.
- Play services unavailable: error directs user to explicit browser fallback.
- Sign out/sign in and repeat with a Play-signed build before store release.

TypeScript, 12 focused auth/device tests and Android JS export were checked.
A physical Android picker, Google credential configuration and signed APK build
still require verification. No APK or OTA update was published by this task.
The free Google Sign-In SDK wrapper currently uses Google's legacy Android SDK;
its docs mark that SDK deprecated but functional. Plan a Credential Manager
migration before the upstream SDK is retired.

References:
https://react-native-google-signin.github.io/docs/original
https://react-native-google-signin.github.io/docs/setting-up/android
https://supabase.com/docs/guides/auth/social-login/auth-google
