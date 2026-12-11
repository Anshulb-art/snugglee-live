# Snugglee 3.8.10 — Google-only Android launch

This download contains the updated app source. It is not an APK. The signed APK still requires your Expo login and existing Android signing key.

## Version heading and launcher icon correction

The old build helper printed 3.8.9 as fixed text even though app.json and package.json were already 3.8.10. BUILD-ANDROID.cmd now reads the current app version and checks that the package version agrees before submitting a build.

This archive adds square Snugglee panda launcher artwork in assets/app-icon.png and a padded Android adaptive foreground in assets/adaptive-icon.png. Expo is configured to generate Android launcher icons and the iOS app icon. The original assets/snugglee-logo.png is retained.

Your previously uploaded EAS build b44e2d89-6245-4cf9-8b5b-995fa873e034 uses the earlier source upload. It cannot receive these icon changes. Extract this updated ZIP into a fresh folder and run BUILD-FRIENDS-APK.cmd to submit a new build. The existing Expo project ID, Android package and remote signing key are retained; EAS will increment the Android versionCode. Install the newly completed APK over the existing Snugglee app.

Android prebuild completed with versionName 3.8.10, both requested ARM architectures, and the generated legacy/adaptive launcher resources referenced by AndroidManifest.xml. All five existing Android release tests passed. This checks native generation; a signed APK still needs to be built in your Expo account and checked on a phone.

## What is already live

- Public homepage: https://snugglee-live.a30260296.chatgpt.site
- Privacy Policy: https://snugglee-live.a30260296.chatgpt.site/privacy
- Terms: https://snugglee-live.a30260296.chatgpt.site/terms
- Support and account deletion: https://snugglee-live.a30260296.chatgpt.site/support
- The existing Supabase project is online in Ireland. The room, moderation, membership, support and deletion database updates were applied on 15 September 2026.
- All 14 matching Edge Functions were deployed and report ACTIVE.
- Room cleanup, support diagnostics expiry and event reminders are scheduled in the database. Each completed a successful run.
- Billing and payouts remain disabled. No SMS was sent or provider balance purchased.

## Build and install the APK on Windows

1. Extract this ZIP into a new folder. Open the folder containing package.json.
2. Double-click BUILD-FRIENDS-APK.cmd. It reuses your existing **snugglee** Expo login; sign in only if the session has expired. Keep the existing EAS project and Android signing key.
3. Leave that window open until it says **APK READY TO INSTALL AND SHARE**. The script submits a standalone release APK, waits for the cloud build, downloads it and checks its embedded JavaScript and CPU libraries.
4. Open the FRIENDS-APK folder. Install the resulting Snugglee-3.8.10-...apk on your Android phone. Friends can install that same APK; they do not need Expo Go, Metro, your computer or your Wi-Fi.
5. If only the download fails, run DOWNLOAD-FRIENDS-APK.cmd to retry the same completed build. Do not start another build unnecessarily.
6. Open Snugglee on mobile data, accept the terms/18+ declaration and choose **Continue with Google**. Test returning from Google, closing/reopening the app, profile setup, and a room with a second phone.

There was no authenticated Expo session in the build environment, so no signed APK or EAS build job was produced here. A successful JavaScript export is not an APK or a real-device launch test.

The server update has already been applied. You do not need to rerun OPEN-BACKEND-UPDATE.cmd or UPDATE-SERVER.cmd for this handoff. They remain in the archive for recovery/redeployment. The newer policy/job migration is under supabase/migrations; it was also applied live.

## Google settings to confirm

The app uses Google sign-in through Supabase's browser PKCE flow. Phone login is hidden and blocked before any SMS request, regardless of the server's current SMS setting. Existing accounts, balances and signing identity are retained; signing in with a new Google identity does not automatically merge an older phone account.

The live Google setting could not be read from this environment because the Auth endpoint timed out. Run CHECK-LAUNCH.cmd on your computer; it makes a read-only check and sends no SMS.

- In Supabase → Authentication → Sign In / Providers → Google, enable Google and save the Web OAuth client ID and secret you created. Enter the secret only in the dashboard, never in app source.
- In the Google Web client, the authorized redirect URI must be: https://fzpokiuqrnqqlrgryfat.supabase.co/auth/v1/callback
- In Supabase → Authentication → URL Configuration, add: snugglee://auth/callback
- In Google Auth Platform → Audience, use External and In production for public login. This release does not request Gmail, Drive, contacts or calendar access.
- Use the custom-domain review URLs below after DNS and HTTPS are active. Keep the same homepage/privacy/terms URLs in Google Branding and the website.

## Connect snuggleeliveapp.com

The hostname has been added to the website host and is awaiting DNS verification. Add these records where the domain's DNS is managed:

| Type | Name | Value |
| --- | --- | --- |
| A | @ | 162.159.143.30 |
| A | @ | 172.66.3.26 |
| TXT | _openai-site-verification | openai-site-verification=OTJIriNczZSgGqc7f1-ByxEMhtCIuIC47F4QJM8sVY4 |
| TXT | _cf-custom-hostname | 7ecf4b21-f1dd-452b-9126-eef4ff13ac1d |

Both A records belong to the root domain. Some DNS dashboards require the full hostname instead of @ or a short name. Preserve Google Workspace MX records and existing SPF, DKIM and DMARC records. If an old A/AAAA/CNAME record already serves the root website, review it before replacing it; do not edit mail records. DNS and TLS activation are not immediate.

Once the domain shows active, use:

| Google Branding field | Value |
| --- | --- |
| Application home page | https://snuggleeliveapp.com |
| Privacy policy link | https://snuggleeliveapp.com/privacy |
| Terms of service link | https://snuggleeliveapp.com/terms |
| Authorized domain | snuggleeliveapp.com |
| Support email | support@snuggleeliveapp.com |
| App logo | The supplied Snugglee panda logo in assets/snugglee-logo.png |

Your Supabase callback remains unchanged. Keep the existing authorized callback domain in Google when adding the website domain. The current supplied logo is 189×230 pixels; no Viya logo or replacement branding was used.

## Remaining launch requirements

- Supply the operator's **public postal contact address** to complete the German legal notice (Impressum). The pages identify Anshul Bidwai in Germany and the support email. No registered company or postal address has been invented. Google review preparation is not a guarantee of Google approval or complete legal compliance.
- For live voice, confirm that Agora **co-host authentication** is enabled in the existing Agora project. Then set the Supabase Edge Function secret AGORA_COHOST_AUTH_ENABLED=true. Keep the existing AGORA_APP_ID and AGORA_APP_CERTIFICATE. The deployed token function deliberately refuses voice publishing until the co-host setting is confirmed; do not set the flag without enabling the Agora feature.
- Google sign-in and a two-phone voice session still need a real-device test. Publishing a website and deploying functions do not prove those external integrations are configured.
- Push delivery and optional AI tools still need their provider configuration. Database reminders work in-app; external push delivery requires Expo/device push credentials and the authenticated push-worker schedule.
- Android APK distribution is prepared. There is no iOS build or store submission in this handoff.

## Verification

109 existing tests passed, including database upgrade idempotence, moderation hierarchy/timers, Google PKCE recovery and prevention of SMS requests. TypeScript and Android Hermes bundle export passed. Website routes, local links, assets and parity with the in-app policy copy were checked. Supabase confirms the database additions, 14 ACTIVE functions and successful runs of all three database jobs. No 24/7 zero-crash guarantee or completed device test is claimed.

Detailed release notes: docs/RELEASE-3.8.10.md.
