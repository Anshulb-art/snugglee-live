# Snugglee Live artwork

The approved logo is the user's uploaded panda with microphone, gold/purple trim and Snugglee LIVE wordmark.

| File | Purpose |
| --- | --- |
| snugglee-logo.png | Exact uploaded PNG, 1146 × 1372, original alpha preserved; shared by BrandLogo |
| app-icon.png | 1024 × 1024 opaque square for iOS and legacy Android |
| adaptive-icon.png | 1024 × 1024 transparent foreground, artwork inside Android's circular safe region |
| splash-icon.png | 1024 × 1024 transparent canvas for native launch screens |
| favicon.png | 64 × 64 web favicon derived from the app icon |

The square platform assets are deterministic proportional resizes with centered padding. The opaque launcher background is #100B18. No generative redraw, letter replacement, crop or distortion was applied to the source artwork.

Original SHA256: a8b37ca35492660e47d952a107a8f17338252b6b22bf82e78174ffdcdace15e6

src/components/BrandLogo.tsx is the shared in-app component. Its image remains local and bundled, so displaying the logo does not depend on a network request. Future logo replacements should update all five assets and app.json together.
