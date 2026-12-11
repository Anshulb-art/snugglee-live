# Snugglee 3.8.16 — chat repair source

This is source code, not an APK or a deployed update.

Changes:
- Chat composer and attachment sheets respect Android bottom safe-area insets.
- Chat names and inbox avatars open a public member profile, subject to backend visibility rules.
- Friends is the default inbox tab; other conversations remain in Other chats.
- New message lists accepted friends only and shows actual profile photos.
- Message-permission failures use readable explanations. Privacy/block rules remain enforced.
- Removed implementation wording from the empty conversation view.
- Added expo-updates, fingerprint runtime compatibility and separate friends/preview/production channels.

Existing 3.8.15 APKs have no update runtime: one replacement installation is required. Retain the existing Expo project, application ID and signing key. Use BUILD-FRIENDS-APK.cmd from this folder to build the replacement; install over the old app. Do not uninstall first.

After that replacement build is installed, compatible JavaScript/assets updates can be published from this exact project using:

    npx eas-cli update --channel friends --environment development --message "Chat fixes"

Use the production channel and production environment only for the production build. A fingerprint change requires a new native build. Do not change the runtime to force an incompatible update. Existing signing/project settings are preserved. Update publication requires your Expo login and was not performed here.

Validation: TypeScript and 8 existing auth/moderation tests passed. Android Hermes export passed (3,358 modules). No physical device test or APK build was performed here.

Device checks before release: Android three-button and gesture navigation; open/close keyboard; attachment and assist sheets; open profile from inbox and chat; private/unavailable profile; empty friend list; accepted friend vs other chat; blocked messages; force-close/reopen after a compatible remote update.

This focused repair does not certify launch readiness or resolve the earlier unconfirmed policy-check failure. Full app design and device QA remain outstanding.
