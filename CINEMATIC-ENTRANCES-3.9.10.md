# Snugglee 3.9.10 — Cinematic vehicle entrances

The nine Classic Entrances and the standard Motorcycle now use a shared native
player built around the one-pass Blazing Motorcycle animation. Blazing
Motorcycle is the comparison effect and keeps its original artwork and timing.

| Entrance | What moves |
| --- | --- |
| Motor Trike | Banked approach, turning rear wheel, hot exhaust and trailing sparks |
| Gilded Hypercar | Low approach, gold light sweep, spinning rims and a powered exit |
| Flight Supercar | Front approach, side pass, rear departure and aircraft flyover |
| Red Sports Car | Countersteer, wheel rotation, tire glow and ember wake |
| Rosso Wings | Rolling approach, two hinged doors that open and close, then departure |
| Obsidian Supercar | Blue wheel and headlamp pulses with a long electric trail |
| Pearl Roadster | Rolling coast, reflected light and vapor wake |
| Gold Convertible | Gold exhaust light, wheel rotation and a sweeping exit |
| Midnight Motorcycle | Lean into the room, moving chrome spokes and electric wake |
| Motorcycle | Braking, weight shift, rotating front wheel and smoke |

Each effect continues to change position and depth through its reveal. The
vehicle, its wheels and attached lights follow the camera path; emitted sparks
drift in room space. The Shop preview loops until it is closed. A room arrival
plays once in a transparent overlay that leaves the room layout and controls
in place. Reduce Motion displays the same still as the Shop card.

These are original Snugglee assets with motion authored using the supplied
Cuddle recordings as reference. The APK reference did not contain the original
vehicle animations. No captured Cuddle pixels, room screenshots or APK assets
are included in the release. See `source/docs/CINEMATIC-ENTRANCES-ART.md` in the restored app.

## Restore this source

From a clone of this repository, run:

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py --output ../snugglee-3.9.10
```

The app is in `../snugglee-3.9.10/source/`. Add `--pre-cinematic-entrances`
to select the preserved 3.9.9 snapshot, `--pre-classic-entrances` for 3.9.8,
or `--pre-nobility` for 3.9.7. Use a separate folder for each.

## Try on a phone

1. Build Snugglee 3.9.10 with the existing signing and app identifiers.
2. In **Style Shop → Entrances**, open the full preview. Select an owned entrance
   in **My Bag → Entrances** and equip it. Join a room with another test account
   listening to confirm it plays on both screens.
3. Repeat for Flight Supercar and Rosso Wings. Check a small Android device and
   an iPhone, and verify that the mic and chat still respond while an effect plays.

No new database migration is needed for this release. If the nine Classic
Entrances were never activated, the existing 3.9.9 catalog migration still has
to be applied as described in [the 3.9.9 notes](CLASSIC-ENTRANCES-3.9.9.md).
Ownership, pricing, expiry and equipped SKUs use the existing catalog.
This source release does not update the version installed on phones.

## Verification

The playback harness mounts the real entrance selector and components to check
readiness, all ten equipped entries, one-pass completion, failed artwork, Shop
looping and background cleanup. A rendered room preview samples the same
component transforms over a test room, without requiring a signed app or
voice-room connection.

- TypeScript passed; 701 tests passed, 2 skipped.
- The Android and iOS exports contain all 28 new motion layers and the original
  entrance artwork they use.
- The restore was run against the prior archives and verified 1,157 source
  paths. The three earlier versions still verify. A conflicting local file
  stops the restore before it writes anything.
