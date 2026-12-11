# Entrance presentation and direct app delivery

This update improves motion and composition in the existing Snugglee app while preserving its original raster artwork. The artwork was absent during the initial checks below and has since been restored byte-for-byte from an existing owner-provided source archive. See [WELCOMING-HOME-UPDATE.md](WELCOMING-HOME-UPDATE.md) and `original-artwork-recovery.json` for the current recovery evidence. Recovery does not certify final device appearance.

- Arrivals use a smoother approach, a centered 2.24-second hero hold and a clean departure inside the existing four-second duration. Tall artwork and motorcycle source proportions remain fitted to the measured parent.
- A few transparent light planes use the entrance's palette. They add no timer, particle emitter or animation-frame loop. Extra Sovereign orbit rings are removed.
- The atlas's native interpolation graph is memoized rather than rebuilt for every bitmap-frame update. Reduced-motion mode is static and uses the same middle-frame poster as collection thumbnails.
- A compact arrival strip shows the actual member name and entrance title. Its space is reserved below the artwork. The overlay cannot intercept microphone or chat controls or move the room layout.
- Cosmetics lookup, artwork loading and playback have separate bounded deadlines. The room allows three seconds for the lookup and five seconds for artwork readiness. Once playback reports its start, a fresh 4.75-second watchdog permits the complete four-second effect. Duplicate/stale callbacks cannot extend or skip the next entrance. Native renderer adapters must report their actual onStart event.
- Backgrounding ends an ephemeral room entrance, and minimized visits do not replay consumed arrivals. Preview playback pauses/resumes according to its existing lifecycle.

## Checks

Initial pre-recovery checks: client TypeScript and diff checks passed. The combined entrance, geometry, lifecycle, queue, room trigger, motorcycle and native-layout run contained 57 tests: 56 passed and one failed because the original celestial-sovereign-v1.png atlas was then absent. No test was skipped in that focused run. The earlier full regression at commit 2048c18 had 505 passes, one missing-artwork failure and one skipped native PostgreSQL concurrency check. These are historical results; current post-recovery checks are recorded in [WELCOMING-HOME-UPDATE.md](WELCOMING-HOME-UPDATE.md).

The original bitmap effects are now restored with exact byte-length and SHA-256 verification. Final entrance appearance still requires installed Android/iPhone acceptance. Restoring original images and improving the motion code are not evidence of a newly rendered or upgraded hero asset.

## Direct delivery does not require a source ZIP download

The app already points to the existing Expo project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82, uses fingerprint runtime compatibility, and checks for updates on launch. Once a compatible EAS Update is published, the installed app can receive JavaScript, style and artwork changes automatically. The ZIP is only a source backup/transfer option.

New native modules require a compatible signed build first. The preceding updates add screenshot protection and optional native RTC dependencies; do not override the fingerprint to force them into an older installed app. Preserve com.snugglee.app, the existing EAS project and signing lineage.

Earlier CLI-only access checks reported Not logged in, no configured Expo/EAS environment variables, no installed/cached EAS CLI, no repositories returned by the GitHub connection for Anshulb-art and no Expo/EAS connector. Subsequent browser access successfully located the original Expo account and Android build. That APK download did not complete, and the blocked browser route was not bypassed. Artwork was instead restored from an existing owner-provided source archive through a separate file workflow. The existing backend repairs are separately deployed; no new app publication is claimed here. See [WELCOMING-HOME-UPDATE.md](WELCOMING-HOME-UPDATE.md) for current recovery and delivery status.

To publish directly, use the existing project's authenticated Expo build/deployment environment and verify runtime compatibility with the intended installed app. The original required assets are available locally again. Inspect the actual build runtimes and channel configuration before selecting friends/preview versus production. Existing friends/preview profiles use the development environment; production uses production. Follow the [Expo update deployment guide](https://docs.expo.dev/eas-update/deployment/) and [runtime compatibility guide](https://docs.expo.dev/eas-update/runtime-versions/).
