# Snugglee 3.9.8 — Nobility and live rooms

The Android and iPhone source is restored under `source/` as before. The
verified update contains 68 app files (36 additions and
32 replacements). The previous archive parts, backend
snapshot, website and working-source corrections are retained.

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py --output ../snugglee-3.9.8
```

Open `../snugglee-3.9.8/source/READ-ME-FIRST.md` for the migration and signed
build steps. Use a new output folder if you already restored 3.9.7. The restore
command checks for conflicts before it writes. To verify the previous working
source, run `python3 RESTORE_SOURCE.py --pre-nobility --verify-only`.

- Three room backgrounds and 16 transparent gift sprites.
- All 20 existing Snugglee entrance variants are included. Equipped effects play
  one pass; Blazing Motorcycle plays for 2.1 seconds. This is Snugglee's catalog,
  with original artwork, not a full import of Cuddle's catalog.
- Five Nobility arrival banners, crests, and frames use the existing Aristocracy
  system. The app update retains existing points, unlock thresholds and equipped
  item IDs.
- The source passed TypeScript checking, 686 automated tests (two skipped), and
  Android and iOS bundle exports. No signed app, Expo update, or database
  migration was published as part of this handover.

[View the room and Nobility preview](Snugglee-Nobility-Preview.jpg).
