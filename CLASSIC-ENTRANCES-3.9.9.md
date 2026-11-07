# Snugglee 3.9.9 — Classic Entrances

Nine original arrivals cover the remaining entries in the 11-item Cuddle reference
collection. Snugglee still includes the 20 existing entrances and the five separate
Nobility banners. All nine additions have a Shop poster, an animated preview, and
one-pass live-room playback when equipped.

| Reference | Snugglee entrance | Motion |
| --- | --- | --- |
| Motorcycle | Motorcycle (existing) | 4 s |
| Blazing Motorcycle | Blazing Motorcycle (existing) | 2.1 s |
| Motor Trike | Motor Trike | 2.2 s ruby ember sweep |
| Bugatti Veyron | Gilded Hypercar | 4.2 s gold arrival and exit |
| Flight Lamborghini | Flight Supercar | 4.9 s front, side, rear and jet flyover |
| Red Sports Car | Red Sports Car | 2.4 s crimson sweep |
| Ferrari Enzo | Rosso Wings | 2.4 s centered raised-door arrival |
| Black Lamborghini | Obsidian Supercar | 2.2 s electric-blue sweep |
| Porsche 911 Carrera | Pearl Roadster | 2.2 s pearl and teal sweep |
| Gold Convertible (profile mount) | Gold Convertible | 2.4 s warm gold sweep |
| Midnight Motorcycle (profile mount) | Midnight Motorcycle | 2.4 s violet headlight sweep |

The last two reference names describe artwork shown in the profile mounts row.
The effects are original interpretations of the supplied footage and media pack.
The inspected APK did not bundle Cuddle's complete server catalog or the original
vehicle animation files. The Gilded Hypercar and Flight Supercar times follow the
visible spans in the recordings. The Motor Trike recording begins after the
effect starts; its Snugglee duration is an authored choice.

## Restore this source

From a clone of this repository, run:

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py --output ../snugglee-3.9.9
```

The updated app is at `../snugglee-3.9.9/source/`. To restore the previous
working source, add `--pre-classic-entrances` (3.9.8) or `--pre-nobility`
(3.9.7) and use a separate folder.

## Preview and use

1. Open **Style Shop → Entrances** and tap an item to preview its motion.
2. Use the existing purchase or eligible VIP unlock flow, or select an owned item
   under **My Bag → Entrances** and equip it.
3. Join a live room. The effect plays once in the room overlay. A reduced-motion
   device shows the same still image as the Shop poster.

## Database and build

Use a fresh 3.9.9 build. Apply
**20261107174800_classic_vehicle_entrances.sql** to staging and verify preview,
ownership, equip, and join. The Windows shortcut
**OPEN-CLASSIC-ENTRANCES-MIGRATION.cmd** opens that SQL. If the 3.9.8 Nobility
migration is still pending, apply it first. Schedule production catalog
activation after the supported clients have the new artwork; an earlier
version cannot render these entries.

The migration adds nine rows to the existing catalog and refreshes the older
Blazing Motorcycle description. Existing purchases, ledger rules, balances,
expiry, and equipment remain on the existing server flow. The new vehicles
use bundled transparent artwork and do not require an SVGA player or a CDN.

See `source/READ-ME-FIRST.md` in the restored app for Android and iPhone signing/build.
This source update does not publish a phone build or modify production data.

## Verification

- TypeScript passed; 689 tests passed, 2 skipped.
- Android and iOS bundle exports include all twelve Classic Entrances textures.
- The repository restore verified all 1,118 paths for 3.9.9, and still verifies
  the 3.9.8 and 3.9.7 snapshots. A conflicting local file stops restoration
  before any files are written.
