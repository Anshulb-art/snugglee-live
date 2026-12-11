# Snugglee 3.9.8 — Room artwork and Nobility

Updated the production React Native room route from the Snugglee 3.9.7 Profile Collections source export. Android and iOS share these changes.

- **Room scenes:** Snugglee Night, Velvet/Rose Lounge and Royal/Obsidian Gold use new portrait artwork. The background picker and live room render the same bundled images even if a room has an older preset upload. Custom room photos continue to work, with a readable dark overlay and a matching fallback if the photo fails to load. The 20 selectable moods remain.
- **Gifts:** All 16 existing gift art keys now resolve to original transparent sprites shared by the tray, received-gift collection, and gift animation. The live effect leaves the stage visible. The catalog, balances, send operation, prices and official gift rules are unchanged.
- **Frames and ranks:** Knight, Baron, Viscount, Count and Marquis now lead the earned Aristocracy collection. Each has a distinct crest, circular portrait frame, accent and join ribbon. Duke, Prince and Sovereign follow them. The membership screen, profiles and room use the same identity. Existing claim, expiry and equip rules still apply.
- **Room entrances:** Each equipped entrance plays one pass in a separate stage layer. Blazing Motorcycle plays for 2.1 seconds, Hypercar and Royal Limo 4.2, Thunder Hypercar and Private Jet 4.9. Other effects keep their existing 4-second default. A Nobility ribbon travels in for 0.5 seconds, holds for 1 second and exits in 0.5 seconds. Reduce Motion uses a static position and fade. All 20 existing entrance variants remain available through their original ownership rules.

The visual timing and rank sequence were informed by the Cuddle reference. The included artwork is original Snugglee artwork. No Cuddle APK art or recordings are shipped. New generated art was compiled into portrait scenes and separate alpha sprites; the Nobility frames combine the original crests with authored metal and gemstone geometry. Names, identifiers and times refer to Snugglee's own catalog.

## Database rollout

Apply `supabase/migrations/20261107125320_nobility_collection_presentation.sql` after the existing 3.9.7 migration history. It updates only existing rank titles, accents and the matching cosmetic/decorative display names. It creates no tables, grants no privileges, and changes no reward UUIDs, points, thresholds, expiry times or purchased balances. Test a backup/staging copy before the production migration if the live schema has been customized.

## Validation

- TypeScript and the automated suite passed (686 passed; two existing environment-dependent checks skipped).
- Both Expo platforms exported locally. A signed Android/iPhone build and a production room were not tested in this workspace.
- The preview uses the actual room and effect component trees mapped to a browser with sample names and portraits. It is not a recording from the native Android or iPhone app.

On a test phone, open an existing room, select each new theme, equip a claimed Nobility frame and join a room from a second account. Confirm the frame surrounds the portrait, the equipped entrance makes one pass, a Nobility ribbon appears once, and the microphone/chat controls remain accessible. Send a small gift between the two test accounts and verify the tray, effect and received collection show the same artwork.
