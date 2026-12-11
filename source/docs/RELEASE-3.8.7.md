# Snugglee 3.8.7 — Sovereign collection

The first coordinated premium collection is implemented in the app. It replaces the simple Sovereign artwork with original champagne-gold and amethyst jewelry, and uses the same assets across membership, the shop, profiles and voice rooms.

## What changed

- Original transparent Sovereign crest and avatar-frame images are bundled locally. No image service, extra native dependency or network download is needed to display them.
- VIP VIII and Sovereign membership emblems use the crest. The existing Sovereign Crown gift uses the same jewelry design in its catalog card and gift animation.
- The existing `frame_sovereign` renders the same portrait treatment in the shop, membership preview, profile, room seat and room member card. The portrait remains still. Speaking animates only the outer indicator; reduced-motion mode keeps it steady.
- The existing `entrance_sovereign_gate` now has its own four-second transparent native-driven animation: crest reveal, gold and amethyst orbits, and small rising lights. It includes reduced-motion presentation, background pause, cleanup, image-load timeout and error handling. The other sixteen atlas entrances remain bundled and unchanged.
- Royal Glass messages use a shared violet-and-gold bubble and crest in the room, shop and membership preview. Long messages wrap normally; there is no repeated oversized status label.
- Membership opens its tier rail at the selected level. New rewards appear before inherited rewards, with real artwork thumbnails, readable durations and full-width claim/equip controls.
- Shop previews open on demand. Browsing entrances no longer starts every entrance animation at once. The same cosmetic preview is used by the shop and membership; loading failures expose a retry action.
- Light profiles have readable membership labels, larger supporting text and a two-column equipped-style summary including the bubble. Expired frames are filtered out, stale profile loads are ignored and a failed collection refresh has a retry control.
- Shared secondary text colors have stronger contrast. Shop and membership controls have larger touch targets.

## Catalog and ownership

This is a visual collection, not a new purchase bundle. Existing item IDs, SKUs, prices, currencies, tier requirements, reward durations, gifting yields and claim/equip operations continue to come from the existing server. The Crown gift remains a separate gift; it is not granted by the membership artwork. Styling does not grant membership or ownership.

There is no new migration or Edge Function change in 3.8.7. It uses the same six-stage `UPDATE-BACKEND-3.8.6.sql` bundle. If that update and the server functions are already installed, skip those steps. If they have not been installed, the room and reward services still require activation. This task did not deploy the live backend.

## Build and inspect

Start with `READ-ME-FIRST.md`. Keep the existing Expo project, Android package and signing key. `BUILD-FRIENDS-APK.cmd` builds the standalone release APK in the existing account. The source archive is not an APK.

The collection guide includes actual component screenshots using test profiles and balances: [SOVEREIGN-COLLECTION.md](SOVEREIGN-COLLECTION.md). Artwork sources and the exact generation prompts are in `assets/collections/sovereign/README.md`.

Verification and remaining phone checks are listed in [VERIFICATION-3.8.7.md](VERIFICATION-3.8.7.md). The earlier profile photo viewer, Moments, gifts, room hearts, account rules, billing safeguards and standalone build helpers remain included.
