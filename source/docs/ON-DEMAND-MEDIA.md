# Media packs for Snugglee

The Android and iOS apps keep the five original JPEG rooms, including Jade Pavilion, Peach FM and Slipstream, in the installation. Eleven older PNG scenes have embedded 400-pixel-wide versions. When a full room opens, its corresponding original PNG can replace the preview. Room pickers keep using the previews.

Four entrances can use 78 original animation sheets. A preview or arrival waits up to 180 ms for the local files, then runs the lightweight animation for that visit. The next visit can use completed files. A cancelled or interrupted download restarts on a future request. For guaranteed immediate playback of a particular cached film, use **Settings & privacy → Graphics & storage** to finish saving it ahead of time. The OS may reclaim cached files under storage pressure. Standard quality uses lighter entrance motion.

All 27 soundtracks load individually when game music is enabled in the foreground. An unavailable track leaves the game playable and voice controls available. This change does not change item ownership, awards, server permissions, audio routing or billing.

## Controls

- Wi-Fi only starts on. It applies to these packs, independently of room voice, messages and user photos. A native route watcher cancels requests when Wi-Fi is lost. During a network handover, a small amount of data could still pass before cancellation.
- Data saver stops new pack downloads and keeps previously saved media usable. The cache uses a decimal 250 MB limit. Clearing the cache preserves account purchases. In-use files stay until their last consumer releases them.
- Auto initially selects Standard below 3.8 billion bytes of reported device memory or when memory is unavailable. It selects High below 7.5 billion bytes and Ultra above that threshold. These tiers tune decorative motion. They do not measure actual frame rate. System Reduce Motion overrides the chosen tier.
- Separate switches control arrival effects, gift playback and room animations. Room and host restrictions continue to apply.

## Shipping

A new native build is needed for the local SnuggleeWifi module. Expo Go and older runtimes without that module cannot confirm Wi-Fi, so Wi-Fi-only downloads remain off there. The native module needs no location access.

The default public origin is [Snugglee media v1](https://snugglee-media-25b534ef.vercel.app/v1/status.json). The Vercel project `snugglee-media-25b534ef` serves only the public catalog of images and game music plus release metadata. No app, database, user photos or credentials are deployed there. The source of this exact release is the public GitHub commit `25b534ef5681da7b16d6234acb50a6217997d689`.

The isolated static project takes three build inputs. Copy `media-cdn/build.cjs`, `media-cdn/vercel.json` and `source/src/cosmetics/packs.json` side by side into an empty deployment directory. The script downloads the allowed images and audio from the pinned revision, checks each file and publishes the contents of `dist`. Keep the v1 assets immutable. A future release must preserve the older prefixes or use a new host to keep installed versions working.

Run these commands from the source directory to check the catalog, stage a local copy if needed, and verify all live files without credentials.

```sh
node scripts/cosmetic-packs.cjs
node scripts/cosmetic-packs.cjs --stage ../media-v1
EXPO_PUBLIC_COSMETIC_BASE_URL=https://snugglee-media-25b534ef.vercel.app/v1/assets node scripts/verify-cosmetic-origin.cjs
```

This verification downloads the full catalog once. The app only downloads requested packs. Every downloaded file must match its expected byte count and SHA-256 before the pack is published in the local cache. Files in the catalog are media only. There is no downloaded executable code. Adding or changing the catalog currently requires a matching app or compatible JS update. To rebuild the index from revised artwork, run `node scripts/cosmetic-packs.cjs --write`, check the offline previews and publish a fresh prefix.

## Verification

Run the following checks on a source checkout with installed dependencies.

```sh
npm run typecheck
node --test tests/cosmetic-*.test.cjs tests/arrival-film.test.cjs tests/game-music.test.cjs tests/room-background-picker-native.test.cjs
npx expo export --platform android --platform ios --output-dir dist
node scripts/check-cosmetic-export.cjs dist
```

Before releasing, use a physical lower-memory Android phone, a recent Android phone and an iPhone. Check first entry on airplane mode with previously cached artwork, first entry on Wi-Fi, loss of Wi-Fi during a download, muted game music and a gift during voice chat. Verify that cached films play on a second visit, Reduce Motion wins, active speakers stay clear and clearing temporary files preserves owned items. Compare release sizes in Play Console and App Store Connect. An Expo export measures assets and compiled JS separately from the native libraries and store compression.
