# Snugglee 3.9.6 — iOS and Android login security records

This update records each authenticated session once, including a restored session on the first launch of the updated app. The sign-in timestamp comes from the authentication session creation time, so reopening the app does not create a new sign-in time or inflate the count. It runs after authentication without holding up account loading. Failed recording requests retry in the background and when the app returns to the foreground; token refreshes do not create extra login rows.

## What the owner can see

Open **Owner account security**, enter a support or safety reason, then open the account. **Recorded sign-ins** now includes:

- Sign-in time, confirmed sign-out time when recorded, and connection IP with its source.
- Counts of recorded sign-ins and explicit sign-out actions in the last 30 days, plus the latest sign-in and sign-out times.
- A readable Snugglee app user agent and the HTTP user agent received by the server.
- iOS/Android platform, manufacturer, brand, model name and model identifier when the OS supplies them.
- OS name/version, native app version/build, application identifier, device type, and physical-device/simulator status.

This is device information reported by the app, not a verified hardware identity. Unavailable values remain labelled as unavailable. IPs may be shared or belong to a VPN. No personal device name, IMEI, hardware serial number, advertising ID, contacts or GPS location is collected by this feature.

## Security and retention

The server validates the access token and its live authentication session. The app does not send the account ID, session ID or IP in its request body. Direct client writes to the login table are denied; the authenticated server endpoint writes to the existing `user_logins` table. A unique session constraint prevents duplicate entries on retries. Reading login records remains owner-only, requires a reason, and creates an audit event. Records expire from this view after 30 days and the server cleanup removes expired login and sign-out records. A sign-out is recorded only after Supabase Auth confirms the explicit all-device sign-out action. That action counts once, even when several sessions are ended; each captured session receives its sign-out timestamp. Closing the app, backgrounding it, token refresh and session expiry are not sign-out actions. An unavailable recording endpoint falls back to ordinary Auth sign-out, so that event can be absent from history.

Optional device details deliberately shared with support remain a separate feature. The updated privacy notice describes automatic login security recording.

## Install the mobile update

Keep your existing public environment settings, Expo project, signing credentials and application identifiers. Use this source folder for the build.

- **Android:** run `BUILD-FRIENDS-APK.cmd` for the friends APK, or `BUILD-PLAY-AAB.cmd` for the Play build.
- **iPhone:** run `BUILD-IOS-FRIENDS.cmd` for registered test iPhones, or `BUILD-IOS-TESTFLIGHT.cmd` for TestFlight. An Apple Developer account and the existing signing setup are required.

This patch includes shared iOS/Android code and must be applied to your complete existing source folder before rebuilding. A ZIP of source code is not an APK or IPA. Existing installations begin recording new device details and sign-outs only after they receive the updated app code. The production database backfilled the six retained Auth sessions across three accounts, using their genuine creation times and available IP/user-agent values. Earlier sign-outs, deleted sessions and missing historical device model details cannot be reconstructed. Counts describe available recorded events in the last 30 days, not lifetime totals or online presence.

## Backend deployment from this source

The production backend was updated: `record-login` and `record-logout` are deployed. The original `login_activity_device_recording` migration and the five new `login_signout_activity_*` migrations are already applied; their source filenames match production migration history. Do not reapply them to that database. For a separate environment, apply the original migration after the existing owner account security migration, then apply the five new migrations in filename order. Deploy both functions with their relative dependencies. Both handlers authenticate each request explicitly. The app and active backend privacy notice use version `2026-10-09.2`, while policy acceptance remains compatible with earlier app versions.

The release verification report records which checks were actually run. Physical iPhone and Android sign-in checks must use the final installed builds.

## View the totals in Supabase SQL Editor

Run the read-only query below. `AUTH-ACTIVITY-QUERIES.sql` also contains a detailed timestamp/device query. These queries are for the database administrator; ordinary app users cannot read the underlying security records.

```sql
SELECT *
FROM private.user_login_activity_summary
ORDER BY last_sign_in_at DESC NULLS LAST;
```

Open **Owner account security → Authentication activity · last 30 days** in the rebuilt app for the audited account view. A missing sign-out timestamp is labelled **Not recorded** and does not imply that the user is still online.
