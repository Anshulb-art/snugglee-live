# Snugglee 3.8.13 — updated Snugglee Live logo

This is the updated source package, not a signed APK. It includes the 3.8.12 premium room, host microphone controls, Google login and three-account device check.

## Build and install

1. Extract this ZIP into a new folder.
2. Run **BUILD-FRIENDS-APK.cmd**. Its heading must say **Snugglee 3.8.13**.
3. Use the existing Expo account, project ID and Android signing key. The helper builds a standalone APK with ARM32 and ARM64 support.
4. When the build finishes, use **DOWNLOAD-FRIENDS-APK.cmd** if needed and install the resulting APK over the existing app.

A previously submitted build cannot receive this source change. Your current installed app will keep its previous logo until the new APK is built and installed.

## Updated branding

Your uploaded panda, microphone, gold/purple outline and Snugglee LIVE lettering are preserved. The shared in-app logo is byte-for-byte identical to the supplied image.

- Android legacy and adaptive launcher icons; iOS icon configuration.
- Native launch splash plus the in-app splash and account loading screen.
- Google login page and legacy login route.
- Home header, home promotional branding and host-community card.
- Profile footer, policy pages, account checks and app recovery screens.
- Web favicon asset for this Expo project.

Launcher assets have platform padding and a dark background; the artwork is not redrawn or stretched. Function icons, member avatars, VIP badges and gift artwork retain their own meaning.

No Google Cloud branding page or separately hosted website was changed by this source release. The app continues to use the same existing services and project identity.

See docs/VERIFICATION-3.8.13.md for verification and docs/RELEASE-3.8.12.md for the preceding functionality changes.
