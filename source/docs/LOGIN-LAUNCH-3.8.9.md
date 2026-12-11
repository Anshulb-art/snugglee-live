# Activate Snugglee login

The 3.8.9 Android source includes Google sign-in and phone OTP without Twilio. These are provider-backed sign-ins into the existing Supabase project, not local/demo accounts. **The live provider settings still need activation.** The read-only check on 15 September 2026 found Google disabled and `twilio_verify` selected. No credentials, SMS, Google account consent or live configuration was changed in this session.

## Fastest path: Google first

1. In Google Cloud, configure the OAuth consent screen for Snugglee and create an **OAuth Web application** client. In testing mode, add the Google accounts that will test the app. Before general launch, make the consent configuration available to your intended audience.
2. Add this exact authorized redirect URI to that Web client:
   `https://fzpokiuqrnqqlrgryfat.supabase.co/auth/v1/callback`
3. Run **SETUP-LOGIN.cmd**, choose **1 — Google only**, and enter your Supabase personal access token with permission to update this project's authentication configuration, the Google Web client ID and client secret. Enter them into the local prompt, never in chat. The helper sends them directly to the Supabase Management API, keeps the existing redirect allowlist and adds `snugglee://auth/callback`. It does not write credential files or put secrets in the app.
4. Apply the backend update with **OPEN-BACKEND-UPDATE.cmd**, then run **UPDATE-SERVER.cmd**. The current connection here is read-only, so these updates have not been applied to your live project.
5. Run **BUILD-FRIENDS-APK.cmd**, sign in to your Expo/EAS account when requested, and wait for the standalone Android APK. Install it with the existing signing key. The JavaScript export in this package is not itself an APK.
6. Open Snugglee → agree to the terms after reading them → **Continue with Google**. Complete Google's sign-in and return to Snugglee. Finish profile setup. Close/reopen the app, verify the same public ID and wallet, then sign out and sign back in.

You can use Google after it passes a real-device test even if SMS is still being configured. No Google client secret, Vonage secret or Supabase service-role key belongs in `.env` or any `EXPO_PUBLIC_*` variable.

Google uses the operating-system browser with PKCE S256, exact callback validation and a saved 15-minute pending-flow marker. Native cryptography is supplied by the already-installed `expo-crypto` package. The callback handles cold starts and duplicate browser/deep-link delivery. Existing phone users should continue using phone until account linking is explicitly performed: signing in with Google does **not** automatically merge a separate phone account or transfer its wallet. Google users can complete onboarding without a phone number.

## Replace Twilio with Vonage

1. Prepare a Vonage API account, funded SMS service, API key/secret and a sender approved for the destination countries. Switching provider alone does not guarantee delivery or eliminate sender/template registration requirements.
2. Run **SETUP-LOGIN.cmd**, choose **2 — Phone only** (or **3 — Both**). Enter the Vonage API key, API secret and approved sender ID/number.
3. The helper selects `vonage`, enables phone verification, keeps auto-confirm **off**, requires six digits, sets a five-minute code lifetime and a 60-second resend interval, clears fixed test OTPs, and removes the stored Twilio/Twilio Verify credentials from this Supabase project's SMS configuration. It does not close your separate Twilio account or cancel unrelated Twilio services.
4. Run **CHECK-LAUNCH.cmd**. This read-only check reports configured providers; it sends no SMS. Then test an actual phone number in each country you intend to launch in. Confirm delivery, correct code, wrong code, expired code and resend behaviour.

The new app refuses to send an OTP through Twilio or Twilio Verify. Until a replacement is configured, phone sign-in displays an update notice. There is no hard-coded test OTP or verification bypass. Provider SMS charges and sender approval remain external requirements; they cannot be completed by a source update.

## If setup cannot write settings

Use a project administrator account in the Supabase dashboard. Authentication → Sign In / Providers → Google: enable and enter the Web client ID/secret. Authentication → URL Configuration: add `snugglee://auth/callback` without a broad wildcard. Authentication → Phone: choose Vonage and enter its API credentials/sender, remove test OTPs, keep verification enabled. A custom SMS hook must be reviewed before switching built-in providers; the helper refuses to silently replace one.

The setup helper verifies the settings by reading them back. A connection failure after a write can leave settings applied even if verification fails; check the dashboard before retrying. Do not paste credential values into support messages.

## Remaining release evidence

An Android JavaScript/Hermes export and automated tests are included in the release verification. They do not prove Google consent, SMS delivery, native browser return, signing, device microphone access or continuous operation. Complete the existing voice/Agora and billing gates in RELEASE-3.8.8.md as well. Test foreground/background recovery, a poor connection and long-running rooms on actual supported phones before a public launch. No zero-crash or uninterrupted-uptime guarantee is made.

References: [Google with Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google), [native deep linking](https://supabase.com/docs/guides/auth/native-mobile-deep-linking), [phone providers](https://supabase.com/docs/guides/auth/phone-login), [Management API configuration](https://supabase.com/docs/reference/api/v1-update-auth-service-config).
