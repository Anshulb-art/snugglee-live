# Snugglee Flutter migration

The full migration is IN PROGRESS. This is an updated source package, not a ready-to-install APK.

- Existing Expo 3.8.19 source is retained at the archive root, with the requested profile/chat changes.
- Flutter source is in flutter/. Start with flutter/README.md and flutter/MIGRATION.md.
- Chat now offers friend-request, pending and acceptance states before opening the composer.
- Profiles now include covers, identity, bio, languages, social statistics, levels and follow actions.
- Cover-photo changes are inside Edit profile; the Edit cover overlay is removed.
- Flutter now supports avatar/cover selection and validated uploads.

Dependency download succeeded. Flutter analysis has no issues and 13 Flutter tests pass. Expo TypeScript and 13 photo/layout tests pass. The lockfile is included.

No APK was built, no automatic update was published, and no production backend was changed. Do not replace the installed app with this incomplete port. The remaining migration work is listed in flutter/MIGRATION.md; native Android, Google login, voice, purchases and update behavior still need real-device verification.

On Windows, flutter/SETUP-FLUTTER.cmd creates the native shell and runs checks. The production release script remains blocked until feature parity is verified. Keep your existing signing key; a Flutter migration requires a native update and cannot be delivered through Expo OTA.

A tested friendship-consent database migration is included but has not been applied to production. See flutter/MIGRATION.md before deploying.

Latest additions: private image/video/audio chat attachments; host/staff room-photo editing; Moments posts, likes and comments; support tickets and unblock controls; in-app notifications; readable profile collections; and a deduplicated room-entrance queue. These are source implementations, not verified live features. Android compilation is blocked by the Gradle download network failure; the connected database is read-only. Full remaining scope is tracked in flutter/parity.json.

Owner-security source update: account device registrations, recorded sign-in IPs/times and shared diagnostics are owner-only. New backend guards protect the owner from staff account changes. This requires the included 20260917125054_owner_account_security.sql migration, which has NOT been deployed. Location lookup is unavailable until a geolocation source is configured; no GPS tracking was added.
