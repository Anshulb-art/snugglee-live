# Snugglee 3.8.18 — targeted quality and staff update

## What changed

- Original vector crests for VIP/prestige tiers 1–7 and earned badges: layered metal, enamel, faceted gems and tier-dependent ornamentation. Tier 8 Sovereign artwork is retained.
- More detailed avatar frame wings, highlights, pearl edging and tier-dependent crowns. Portrait openings stay transparent. The room layout and panda branding are preserved.
- Existing entrance assets retain their identities, with staged scale/depth and an arrival halo. Reduced-motion users see a static entrance rather than moving frames. The four-second, non-interactive room overlay remains in place.
- Tap a regular room member → **Help** or **Award**. These are available to the owner and super admins. The same entry points appear on a member profile.
- Help sends guidance to the member's in-app Notifications, with a staff audit record. It does not require friendship and does not expose private chats. The separate account-support view still requires a specific support reason. Up to 50 guidance messages per staff account daily.
- Award lets staff find a cosmetic or recognition badge, enter an event reason, review and deliver it immediately. Recipients get a notification and choose whether to equip it in My Bag / Badges. Retry uses the same request ID to avoid duplicate delivery.
- Owner: cosmetic awards for 1–30 days. Super admin: 1–7 days, at most 20 awards per day. Event Champion / Rising Host recognition badges are permanent. Existing longer/permanent ownership is preserved. Awards give no currency, money or staff role.
- Owner analytics is visible only to the owner. Backend role checks protect the aggregate RPC and room analytics, with restrictive policies on activity/visit tables. Hosts retain room access/invitation controls. Ordinary users and super admins do not get analytics.

## 1. Apply the server update once

Open snugglee-production → SQL Editor → New query. Paste the **entire** contents of `UPDATE-BACKEND-3.8.18.sql`, then Run as the project administrator (postgres).

The SQL is transactional: any error rolls back the file. Do not run owner-recovery SQL again. This update does not change existing roles, IDs, balances or membership prices.

The database connection available during preparation was read-only. **This migration has not been applied to production.** If it reports an existing object, stop and check whether it was already applied rather than deleting anything. Keep the exact error if a prerequisite is missing.

## 2. Resolve the existing Google build blocker

Your last EAS build stopped in app.config.js because EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID failed validation. The variable appearing in the build log does not mean its value is valid.

In Google Cloud, copy the complete OAuth client ID for the **Web application** client. It ends in `.apps.googleusercontent.com`. In Expo → snugglee project → Environment variables, edit **EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID** for **development** (the friends profile's environment). Paste only the full client ID, without quotes, spaces or a client secret. Save.

Keep the Android OAuth package/signing SHA-1 setup from START-HERE-3.8.17.md. This release preserves its device Google account picker and browser fallback. Do not replace your Expo project ID or signing key. No valid client ID was supplied during this update, so successful Google sign-in or cloud APK compilation is not claimed.

## 3. Build and install

Extract this archive into a fresh folder, for example `E:\Snugglee-3.8.18-quality-source`. In Windows Command Prompt:

```bat
cd /d E:\Snugglee-3.8.18-quality-source
set "npm_config_cache=E:\npm-cache"
BUILD-FRIENDS-APK.cmd
```

Use the existing Expo account/project and existing Android signing key. Wait for a successful EAS build, then install that APK over your existing app. This archive itself does not change installed phones.

No OTA update was published. Devices without the compatible expo-updates runtime require a new APK. A future OTA must match the installed runtime/channel; do not assume compatibility simply because the app name is the same.

## 4. Verify on two phones before wider release

- Owner sees analytics; Sia and regular users do not.
- Owner or Sia taps a regular host → Help, sends guidance, and the recipient reads Notifications.
- Award a frame and an Event Champion badge. Recipient opens the collection, equips them and sees them in a room. Do not announce a prize before the confirmation receipt appears.
- Try a retry after a network interruption: the same request must not duplicate the notification or grant.
- Check badges at chat size, frame transparency, entrance overlay, Google account selection and return into the app.

## Reference and validation

Cuddle Live 3.9.9's bundled frame/badge imagery and SVGA inventory were inspected as a visual benchmark. The new SVG geometry is original Snugglee artwork; Cuddle's proprietary artwork/animations were not extracted into this release. Its native SVGA effects have not been ported. This is a targeted visual improvement, not a claim of full Cuddle feature or animation parity.

Validation: TypeScript checking; isolated PostgreSQL-compatible tests for staff authority, idempotency, entitlement equipping, owner analytics, host access and notifications; existing entrance/Google tests; Android JavaScript bundle export. This does not replace native APK/device QA, Google credential validation or production database deployment.
