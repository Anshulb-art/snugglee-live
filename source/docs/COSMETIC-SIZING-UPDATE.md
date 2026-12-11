# Original artwork and cosmetic sizing

The original Snugglee artwork is restored from the existing owner-provided 3.9.6 source archive. All 60 previously absent images match their original byte lengths and SHA-256 hashes. None of the image files is regenerated or edited. Archive provenance and individual hashes are recorded in `original-artwork-recovery.json`.

## Circular milestone frames

The milestone sheet is 2172 × 724 pixels. Its five cells are portrait-shaped; scaling each cell into a square flattened the decorations and their circular openings. The renderer now uses a uniform scale, excludes only fully transparent outer rows, and positions a circular portrait at the measured opening in each frame. Original ornaments remain visible. Portraits follow the authored opening rather than the larger opening used by the separate vector frames.

## Vehicle entrance composition

Six vehicle atlases have substantial vertical padding around the visible hero: hypercar, royal limousine, thunder hypercar, private jet, star cruiser and royal yacht. One constant content rectangle per variant covers all 16 frames. The animated player and collection poster use the same uniformly scaled bitmap and clipped viewport. This makes vehicles larger within the reserved stage without squeezing them or adding per-frame scale changes.

The content bounds retain every pixel with alpha at least 8/255 across every frame. Outside those conservative bounds, the maximum alpha is only 2/255. Very faint outer padding is clipped; the PNG bytes remain unchanged. Other atlas variants keep their complete cells. Titan continues to fit the stage height. No additional timer or animation loop is introduced.

## Verification and release limits

Geometry, actual-image pixel bounds, native component props, portrait placement and preview consistency are checked by the relevant tests. The latest complete suite, client check and Android/iOS bundle export results are recorded in `original-artwork-release-verification.json`.

Static inspection sheets use the actual artwork and component-derived props with native drawing mocked. They do not verify Yoga layout, physical-device rendering, animation smoothness or voice latency. A bundle export is not a signed app build or publication. Preserve fingerprint compatibility and the existing Expo project/signing lineage when building the updated native app.
