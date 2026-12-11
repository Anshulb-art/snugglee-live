# Snugglee 3.9.10 — Cinematic vehicle entrances

See [the Cinematic Entrances update](docs/CINEMATIC-ENTRANCES.md) for the
updated Shop and live-room motion. This update changes bundled app artwork
and playback. It adds no new database migration. If the 3.9.9 Shop catalog was
never installed, apply that existing catalog migration in the release order
described below.

## Included: 3.9.9 Classic Entrances

This version adds nine vehicle arrivals. See [the Classic Entrances update](docs/CLASSIC-ENTRANCES-UPDATE.md) for the names, previews, and catalog migration. Build and verify a 3.9.9 phone build against a staging database before adding the new catalog rows to production.

## Included: the 3.9.8 room and Nobility update

This is the complete Android and iPhone source update for your existing Snugglee project. It includes the room artwork, gift effects, Nobility ranks, frames, and entrance playback.

1. **Extract the entire ZIP** into a new folder. The app folder should contain `package.json` and `BUILD-FRIENDS-APK.cmd`. Keep your existing Expo project, app ID `com.snugglee.app`, signing credentials and Supabase project.
2. **Update the existing Supabase database.** If it is already on the October 20, 2026 Snugglee source release, use `OPEN-NOBILITY-MIGRATION.cmd` to open the new migration, then apply it once in the existing project's SQL Editor or normal migration workflow. If your backend is older, apply outstanding migrations in order in a test environment first. See [NOBILITY-ROOM-UPDATE.md](docs/NOBILITY-ROOM-UPDATE.md).
3. **Build on your signed-in computer.** For Android, double-click **BUILD-FRIENDS-APK.cmd**. When it finishes, open `FRIENDS-APK` and install the APK over the existing app. For iPhone, use **BUILD-IOS-FRIENDS.cmd** with your existing Apple Developer team and registered devices, or **BUILD-IOS-TESTFLIGHT.cmd** for TestFlight.

This ZIP is source, not an APK or IPA. There is no published update or remote database change in this package. Expo export creates app bundles for verification; signing and phone installation are separate.

If a completed build's download fails, run **DOWNLOAD-FRIENDS-APK.cmd** or **DOWNLOAD-IOS-BUILD.cmd** with the saved build JSON. There is no need to submit another build just to download it again. See [IOS-BUILD.md](IOS-BUILD.md) for iPhone setup.
