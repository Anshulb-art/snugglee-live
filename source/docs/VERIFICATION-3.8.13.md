# Verification — Snugglee 3.8.13

## Checked

- Uploaded logo copied byte-for-byte into assets/snugglee-logo.png; SHA256 recorded in assets/BRANDING.md.
- App icon is 1024 × 1024 and opaque; adaptive icon and splash assets preserve transparency. All variants keep the artwork's proportions.
- Launcher preview visually inspected under circular and rounded-square masks. Panda, ears and complete wordmark remain visible.
- Android native prebuild completed. Generated manifest references launcher resources and native splash theme; generated adaptive foreground and splash assets use the new source. Native configuration check passed.
- TypeScript no-emit compilation passed.
- 13 existing release and sign-in/device-gate tests passed; no failures. Existing React test-renderer warnings do not indicate phone testing.
- Android production Hermes export completed, including the exact new logo, version 3.8.13, Google login, microphone management and three-account device check.
- Shared logo component uses an accessible image label, local asset, proportional sizing and contain mode. Small decorative repeats are hidden from the accessibility tree.

## Scope and remaining checks

This release changes local branding, native splash configuration and release documentation. No authentication, microphone, moderation or backend behavior was changed. A compatible expo-splash-screen dependency was added.

A signed APK was not produced or submitted from this workspace. Android launcher appearance on a physical phone, actual Google browser return and live voice still need verification after building and installing the new APK. iOS icon configuration is included; an iOS binary was not built.

The separate public website and Google OAuth console branding were not changed. Prior release documents describe prior checks and must not be read as new deployment results.
