# Verification — Snugglee 3.8.5

Completed locally on 14–15 September 2026:

- `npm run typecheck`: passed.
- `npm test`: **83 passed, 0 failed, 0 skipped**. Includes existing entrance, photo, security, wallet and room regressions plus crystal gifts, crystal frame purchases, registration IDs and build-result validation.
- `expo prebuild --platform android --clean --no-install`: passed with both ARM phone architectures. Generated version, embedded-bundle configuration, billing activity launch mode and architecture checks passed.
- Android release JavaScript export: passed. This is a Hermes JavaScript bundle, not a compiled APK.
- Browser fixtures: coin gift selection, recipient/quantity, exact cost, balance update, insufficient balance, crystal balance isolation, coin/crystal frame filtering, membership claim/equip and 320×568 screen Send-button placement passed. No browser page errors.
- Backend upgrade: old-schema upgrade, safe repeat execution, existing operator prices, partial-upgrade rollback, currency/ledger behavior and auth ID allocation tested in isolated PGlite databases built from the captured live schema. These tests did not alter the live database.

Preview files in `docs/previews` show isolated UI fixtures. They are not Android device screenshots.

Not completed in this environment:

- Signed APK/AAB compilation, EAS submission, download of a real build, Android installation, artifact signature verification, actual APK-size measurement or physical-device launch.
- Live SQL migration and server function deployment: the connected project is read-only.
- Two-phone testing across mobile data/different Wi-Fi networks, voice provider acceptance, payment provider acceptance, or confirmation that photo persistence and entrance playback work in the installed build.

The included build workflow checks the exact APK after EAS finishes. Complete the phone test described in READ-ME-FIRST.md before treating this release as ready to share broadly.
