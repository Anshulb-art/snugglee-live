# Snugglee 3.8.9 — membership collection and sign-in

This is a source release for the existing Snugglee project. It is not an installed APK or a live backend deployment.

- Added Google sign-in through Supabase using native-browser PKCE S256, exact callback checks, cold-start completion, duplicate callback protection and cancellation recovery.
- Retained existing phone-account identities. Added a Vonage provider setup helper, prevented new-app OTP requests from using Twilio, and hardened resend/verification failure handling.
- Added 16 tier frames and 64 membership-decoration rewards: arrival ribbons, profile borders/covers, room auras, custom IDs, image/colour themes and exclusive identity banners. Claims, customization, expiry and equip state are server-controlled; actual profile/live-room rendering is connected.
- Added style-category filters and earlier-tier browsing. Added owned signature rewards to My Bag.
- Replaced multi-request equip writes with an atomic server operation, including the legacy Edge Function endpoint used by earlier clients.
- Preserved the 3.8.8 host/admin moderation rules, personal blocking, timed restrictions, voice controls, all entrance atlases, Sovereign art, prices and balances.

## Activate

1. Follow **docs/LOGIN-LAUNCH-3.8.9.md**. Google can be activated first; phone remains unavailable in this build until a supported replacement provider is configured.
2. Run **OPEN-BACKEND-UPDATE.cmd** and apply **UPDATE-BACKEND-3.8.9.sql** in the correct Supabase project's SQL editor after a backup. It applies eight incremental stages atomically and can be run again; it is not a fresh-database installer.
3. Run **UPDATE-SERVER.cmd** to deploy the functions, including `equip-style` and the previous moderation/voice changes. Complete the existing Agora co-host authentication requirement before enabling publishing.
4. Build/install using **BUILD-FRIENDS-APK.cmd**, keeping the existing app signing identity. Run **CHECK-LAUNCH.cmd** and perform real Google, SMS and voice tests.

Read **MEMBERSHIP-COVERAGE-3.8.9.md** for the exact screenshot mapping, durations and limits. The current session has no Google/Vonage credentials or EAS token, and the database connection is read-only. The live settings observed on 15 September 2026 still have Google disabled and Twilio Verify selected. No SMS, paid provider account, APK build job or live database write was initiated.
