# Snugglee 3.8.12 — premium room and account update

This ZIP contains the complete app source. A new APK must be built and installed; your installed 3.8.10 APK will not change automatically.

## Install this update on Windows

1. Extract this ZIP into a NEW folder.
2. Open **BUILD-FRIENDS-APK.cmd** in that folder. Check that the heading says **Snugglee 3.8.12**.
3. Use your existing **snugglee** Expo account. Keep the same project, Android package and remote signing key.
4. After EAS finishes, install the new **FRIENDS-APK/Snugglee-3.8.12-…apk** over your current app.
5. If the download fails, run **DOWNLOAD-FRIENDS-APK.cmd** to download that same completed build.

No local Metro server or Expo Go is needed to use the completed standalone APK. This workspace has no authenticated Expo session, so it has not submitted a new signed APK build.

## Where to find the controls

- **Your own host microphone:** tap **Mic off / Mic on** beside the separate host avatar. The bottom microphone button also controls your mic.
- **A guest microphone:** tap their avatar, then use **Mute / Unmute** or **Mic seat**. The seat panel includes lock/unlock. Long-press a seat for its mic panel, or tap **Manage mics** above the stage.
- **Admin controls:** tap a profile. Hosts can grant/revoke room admin. Admins can manage normal guests; host and peer/higher admins stay protected.
- **Timed kicks:** tap a profile → **Kick** → choose duration → confirm. The choices include **30 days**. Further actions and personal blocking remain under the three dots.
- **Google login:** sign out or choose **Settings → Switch Google account**. The login page shows **Continue with Google** and **3.8.12**. Accept the age/terms checkbox to activate the button. Older phone-login routes also open this page.
- **Device accounts:** the supported app allows three distinct accounts linked to the device identifier. The fourth is stopped before the main app. Signing out does not release a slot; existing accounts can sign back in. The device limit is separate from optional support diagnostics.

Unmuting another person releases their room restriction. They choose when to turn their microphone on. Their microphone is never started remotely without their action.

## Included

Separate centered host position, eight default guest seats, numbered seats, speaking indicators, Snugglee room themes and equipped decorations, independently scrolling chat, keyboard-aware composer, compact member actions, admin/join notices, room gift value and your wallet coins beside hearts. Equipped entrances remain automatic and do not move the room. Manual entrance replay is removed.

Your original Snugglee panda launcher/adaptive icons, Google OAuth configuration, VIP/Aristocracy, gifts, existing project ID, package ID and build signing flow are retained. Phone/SMS sign-in remains paused.

## Server and verification

The 3.8.12 database migration is already deployed, including the host mute fix, role management, 30-day limits and device registration. The update includes privacy/terms explanations for device account checks in the app and server policy records.

The Agora co-host setting was enabled and saved earlier. This update does not ask you to repeat it. Real Google sign-in return, Android launcher appearance and two-phone live audio still need testing on the newly installed APK. See `docs/VERIFICATION-3.8.12.md` for exactly what was checked.

Device identifiers can change after a factory reset, separate OS user profile, signing-key change or removal of all vendor apps on iOS. The limit is enforced for the identifier supplied by the supported app; it is not hardware attestation against modified clients. Contact support for legitimate limit issues.
