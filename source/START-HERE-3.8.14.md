# Snugglee 3.8.14

Snugglee is free to download. Optional coins and memberships use the in-app purchase system when billing is activated.

## Build and install

1. Extract this ZIP into a new folder. It contains developer source, not an installable APK.
2. Run `BUILD-FRIENDS-APK.cmd` on Windows and use the existing **snugglee** Expo account.
3. Keep project ID `2ae6dba3-70fc-46b1-af67-de0ad6d71d82`, package `com.snugglee.app`, and the existing remote Android keystore. The script increments the Android build number.
4. Install the completed APK over your old copy. Give users only the APK; keep this developer ZIP private.

The backend migration for this release has already been applied to the existing Snugglee project. Do not paste or reapply it in the SQL editor.

## What changed

- Owner control center: two vacant super-admin positions, assignable to existing regular accounts by public ID or exact username. Owner can replace or revoke either person. No shared accounts or passwords are created.
- Host can change the room name/photo, appoint room admins, start games and moderate lower roles. Room admins can manage normal users' microphones and start games. Server permissions protect higher roles even from modified apps.
- Profile block/report actions are unavailable for owner/super-admin accounts. Other profile safety actions remain available.
- Owner/super-admin invisible listener mode hides current membership and entrance notices. Become visible to speak, chat, react, play or send a room gift. The host of a room stays visible. Staff actions remain attributable in internal audit records.
- Host and mic seats remain on screen while typing. Only the chat feed scrolls; the extra bottom tools collapse while the keyboard is open.
- Chat displays each sender's avatar/name, level, equipped badges and memberships; accounts less than seven days old display NEW. Type @ for visible-member suggestions; tap a highlighted known username to open its profile.
- Frames now use crisp metallic vector rings, crowns, jewels and side ornaments. Only the speaking ring animates; reduced-motion preferences are respected.
- The approved panda Snugglee Live logo remains the app icon and in-app brand mark.

## What remains before public launch

- Build this APK, then test Google login on a real phone, including returning from Google's browser screen and a cancelled attempt. Google is enabled and the live authorization endpoint successfully redirects to accounts.google.com with the correct Supabase callback. That is not a completed real-user sign-in test.
- Test a room with host, room admin and normal accounts on separate devices. Verify voice, mute/release/lock, room photo upload and keyboard layout on a small screen.
- Purchases remain disabled. Complete store merchant setup, product identifiers and RevenueCat configuration; configure the public Android/iOS SDK keys in the corresponding EAS environment and server credentials through backend secrets. See `docs/PAYMENTS-3.8.14.md`.
- This environment has not produced a new signed APK or tested it on a phone. The Android production Hermes bundle and TypeScript checks passed.

Unmute releases a moderation restriction; a person must still choose to activate their own microphone. A compiled APK can be inspected. Private server code, signing material, payment secrets and role enforcement must stay outside the mobile client.
