> Historical first warm-room pass. The current layout and preview are documented in `premium-room-v2-preview.md` and `premium-room-v2-verification.json`.

# Warm room source preview

The preview illustrates the room's warmer pearl and rose styling, circular **+** microphone slots, shared room photo, compact chat and prominent gift and heart controls. Tap hearts fan across the measured room behind people and controls. Particle paths are finite and bounded; the app caps particles and respects reduced motion and app backgrounding.

The illustrated **Sakura Night** theme is a selectable sample fixture. The preview does not change a room's default or saved theme. Maya, Noor and Leo, their initial portraits, messages and the heart count are controlled sample data.

## Evidence

`warm-room-source-preview.png` combines a 390 × 844 room at rest, the same room with hearts, and a 320 × 690 compact layout. It is explicitly labelled **SOURCE APPROXIMATION — NOT A PHONE SCREENSHOT**. The heart still combines two sample bursts at different progress points.

The harness executes the actual Header, Stage, Chat, ActionBar, Backdrop and reaction-control components through React test renderer. It resolves Pressable style callbacks, approximates flex layout in SVG, measures text with Canvas / DejaVu Sans and rasterizes through Sharp. Heart positions use the exported `makeRoomHeartParticle` function. Native views, services, avatars and icon rendering are mocked or approximated.

`warm-room-preview-manifest.json` records the ten app-relative source SHA256 hashes, bundled scene hash, generated image hashes, sample safe areas and heart origins. These hashes identify the reviewed source; later source changes require a fresh render and manifest.

## Regeneration

The delivery ZIP includes the external harness at `preview/render.cjs`. Install the app's locked dependencies first. The harness also needs `sharp` and `@napi-rs/canvas` from the runtime dependency directory; it does not add them to the mobile app.

```bash
SNUGGLEE_SOURCE_ROOT=/absolute/path/to/source \
SNUGGLEE_PREVIEW_OUTPUT=/absolute/path/to/preview-output \
CODEX_PRIMARY_RUNTIME_NODE_MODULES=/absolute/path/to/runtime/node_modules \
node preview/render.cjs
```

The command writes the combined preview, separate rest/heart captures, SVGs, extracted component trees and `source-preview-manifest.json`. Inspect the images, verify source hashes still match, and copy the fresh manifest into this documentation after a change.

## Limits

This evidence does not establish native Yoga layout, device font shaping, keyboard behavior, gestures, audio quality, entrance/frame animation performance, network behavior or low-end device performance. The safe areas are sample values. Real-phone testing remains necessary. The preview does not establish current Cuddle parity, successful publication or installation on a phone.
