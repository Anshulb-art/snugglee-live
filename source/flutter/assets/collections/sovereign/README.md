# Sovereign artwork v1

Two original assets generated for Snugglee with the built-in image-generation tool, then copied into the app without altering their alpha channels. Both are 1254 × 1254 RGBA PNGs. These are production artwork files, not screenshot crops or competitor assets.

- `crest-v1.png`: membership tier VIII, Sovereign Crown gift, Royal Glass detail and Sovereign Gate animation.
- `frame-v1.png`: equipped Sovereign portrait frame.

The frame opening is centered slightly below the canvas midpoint. `SovereignPortrait` offsets only the decorative image by 2.3% of its size and clips the portrait to a centered 64% circle. UI text remains native, so it can wrap and scale independently of the artwork.

Generation used the built-in tool, not the CLI/API fallback. The generated originals were copied from the workspace generation output into this folder. No image generator is required at app runtime.

## Crest prompt (verbatim)

Use case: stylized-concept. Asset type: original production collectible crest PNG for Snugglee, a premium social app. Create ONE exceptionally polished 3D jewelled coronet, isolated on a genuinely transparent background with preserved alpha, square 1024 by 1024. Front-facing symmetric floating sculptural crown with a large precision-cut violet amethyst heart at the center, five elegant champagne-gold points, fine gold filigree, ivory pearl accents and a small curved gold ribbon foundation. Short elegant feather-like metallic flourishes on either side; distinctive warm affectionate identity, refined and regal. Cohesive champagne gold, deep amethyst and soft ivory materials. Strong dimensional bevels, realistic polished metal reflections, cut gemstone depth, restrained pinpoint highlights, crisp silhouette readable at 64px. Crown occupies the central 84% of canvas with 8% fully transparent padding on all sides. Beauty-render quality, jewelry product photography lighting. No characters, no text, no letters, no number, no watermark, no background, no ground plane, no checkered pattern, no large ambient glow. This is a single transparent application asset, not a screen or presentation. Original design; do not reproduce any reference app's badge.

## Frame prompt (verbatim)

The crest was supplied as the material and design reference.

Use case: stylized-concept. Input image 1 is MATERIAL AND DESIGN LANGUAGE REFERENCE ONLY, not an edit target. Create ONE matching original premium circular avatar frame for Snugglee. Production transparent PNG, square composition. The ring MUST have a perfectly circular, fully transparent portrait opening at exactly center (50% x, 50% y), diameter exactly 64% of canvas. Outer decorative diameter maximum 92%. Leave clean transparent margin all around. Ring fits around that opening without any elements crossing into portrait. Fine polished champagne-gold double ring, restrained sculptural gold feather flourishes around left and right lower edges, small amethyst heart jewel centered at six o'clock, miniature five-point gold-and-violet coronet at twelve o'clock, ivory pearl insets, echoing reference jewel materials. Exquisite dimensional gold bevels and faceted violet gemstones, high-end jewelry render with crisp edges. Carefully balanced silhouette readable at 80px; most of ring thin so face dominates. ABSOLUTELY no portrait, no face, no letters, no text, no number, no watermark, no opaque or checkered background, no shadow filling hole, no ambient glow. BOTH central circular opening AND exterior background must be genuinely transparent alpha. Straight-on symmetric front view, no perspective. Single application frame asset.
