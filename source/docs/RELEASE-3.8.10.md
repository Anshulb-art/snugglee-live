# Snugglee 3.8.10 — Google-only launch

The login screen offers Google with an unchecked 18+ / terms declaration and Privacy Policy acknowledgement. Phone OTP is blocked at the service entry point, including if a phone screen is reached directly. Google uses the existing browser PKCE implementation and app identity. Existing accounts are not merged automatically.

Full policy text is bundled for offline viewing, with readable 16px paragraphs, version date and published links. The app, live policy records and website use the same policy text. Older remote placeholder policy content no longer overrides the app's published copy.

The public homepage, privacy, terms and support pages use the supplied panda logo. Domain DNS connection is pending. A public postal contact address is still needed for the German legal notice.

## Version heading and launcher icon correction

The old build helper printed 3.8.9 as fixed text even though app.json and package.json were already 3.8.10. BUILD-ANDROID.cmd now reads the current app version and checks that the package version agrees before submitting a build.

This archive adds square Snugglee panda launcher artwork in assets/app-icon.png and a padded Android adaptive foreground in assets/adaptive-icon.png. Expo is configured to generate Android launcher icons and the iOS app icon. The original assets/snugglee-logo.png is retained.

Your previously uploaded EAS build b44e2d89-6245-4cf9-8b5b-995fa873e034 uses the earlier source upload. It cannot receive these icon changes. Extract this updated ZIP into a fresh folder and run BUILD-FRIENDS-APK.cmd to submit a new build. The existing Expo project ID, Android package and remote signing key are retained; EAS will increment the Android versionCode. Install the newly completed APK over the existing Snugglee app.

Android prebuild completed with versionName 3.8.10, both requested ARM architectures, and the generated legacy/adaptive launcher resources referenced by AndroidManifest.xml. All five existing Android release tests passed. This checks native generation; a signed APK still needs to be built in your Expo account and checked on a phone.

## Live changes on 15 September 2026

Applied the existing 3.8.9 incremental database upgrade, then google_launch_policies_and_jobs. Verified membership_decorations, room_voice_state and account_controls. Billing/payouts remain disabled.

Deployed fourteen Edge Functions: agora-token, room-mic-control, equip-style, send-room-gift, redeem-crystal-item, billing-status, billing-webhook, push-worker, moderation-worker, translate-message, assist-message, delete-account, presence-worker and event-reminders. Each reports ACTIVE. User functions validate sessions with auth.getUser; workers/webhooks validate their secret headers. The Deno configuration now installs pinned npm imports automatically for cloud bundling.

Installed pg_cron and scheduled existing service-only database functions directly: room presence once per minute, event reminders once per minute, support diagnostics expiry every five minutes. No Edge worker secret is required for those three database jobs. They completed successful runs. Do not additionally schedule duplicate HTTP presence/event workers.

The migrations and deployed functions do not grant administrators additional room privileges beyond the existing host/admin/member hierarchy. No pricing or existing wallet balance was changed by this release's client edits. Prior membership, entrance artwork, personal blocking and timed moderation are retained.

## Remaining

An authenticated Expo account and the existing Android signing key are required for the signed APK. EAS whoami reported Not logged in; no EAS build was submitted. Android source typechecking, tests and Hermes export passed, but the APK/native integrations need real-device validation.

Confirm Google provider settings/callbacks and Agora co-host authentication. Set AGORA_COHOST_AUTH_ENABLED=true only after enabling it in Agora. Optional push/AI providers are not claimed configured. Complete DNS and the public operator address before treating the public legal setup as complete.

See ../START-HERE-3.8.10.md for exact steps. Historical release notes describe earlier snapshots and do not replace this release's live status.
