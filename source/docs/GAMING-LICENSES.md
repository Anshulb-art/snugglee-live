# Snugglee Play dependencies and rules

## Chess

Rules dependency: [jhlywa/chess.js](https://github.com/jhlywa/chess.js), pinned to npm version **1.4.0**, BSD-2-Clause. Used for legal moves and game termination, not copied game artwork or a chess AI opponent. The distributed package's notice follows.

Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.

## Jackaroo

The implementation is original code for Snugglee's documented house variant. The [Jawaker rules overview](https://blog.jawaker.com/en/jackaroo-rules-en/) was consulted to verify general game mechanics. It is not a source of copied code or artwork. Variants differ; the exact shipped rules are in `src/gaming/catalog.ts` and exposed by the Rules button. In particular this variant omits blocking pairs and card exchange, uses four-card deals, and defines its own split-seven and swap targeting rules. No affiliation or compatibility with another app is claimed.

## Other new games and music

Four in a Row, Reversi, Dots & Boxes, Tic-tac-toe and Jackaroo are original implementations in `supabase/functions/_shared/game-rules.ts`. New game UI is in `src/gaming`. The original music synthesis source is `scripts/generate-game-music.cjs`; generated `.m4a` loops contain no third-party recordings or samples. FFmpeg is a development encoder, not shipped as an app dependency.

The 18 additional games in version 3.9.0 are original implementations in `game-expanded.ts`, `game-common.ts`, `game-carrom.ts`, `game-tables.ts` and `game-party.ts`. Carrom uses an original fixed-step solver; Matter.js was inspected but is not a dependency and no code from it is shipped. The game boards use native/SVG graphics. All 26 music loops are generated from the included synthesis source.

The official Plato rules pages for [Carrom](https://platoapp.com/en/games/carrom), [Checkers](https://platoapp.com/en/games/checkers) and [Mancala](https://platoapp.com/en/games/mancala) were consulted to check general mechanics. No source code, branding, recordings or game art was extracted from them. The precise shipped variants are described in `src/gaming/catalog.ts`; they do not promise compatibility with another app's implementation.

All other pre-existing application dependencies retain their own licences. No Plato or Cuddle proprietary assets, code, soundtrack or service endpoints are included in this change.

## 3.9.3 original game art

Twenty new individual game covers and one maple surface texture were generated with the built-in image-generation tool for Snugglee. Four original rendered covers already present in the source are reused. The app bundles optimized JPEGs; prompts are retained in `docs/game-art-prompts.json`. Chess silhouettes, marble materials, pips and interactive game shapes are original React Native/SVG components. Reference app screenshots informed quality and layout only.


## Original scores refresh

The game soundtrack now contains 27 original stereo scores, including Pool. `scripts/compose-game-music.py` is the reproducible composition and synthesis source; `scripts/generate-game-music.cjs` is its cross-platform developer entry point. Every score has an individual title, tempo, voicing, melodic phrase and arrangement, with sixteen bars of piano, Rhodes-style synthesis, plucked strings, mallets or soft pads. No recordings, samples, compositions or music were copied from Cuddle, WePlay, Plato or other third parties.

The bundled `assets/game-music/manifest.json` lists durations, formats, instruments and SHA-256 hashes. `python scripts/verify-game-music.py` checks every complete AAC decode, stereo format, duration, signal level, clipping and hash. Python, NumPy, SciPy and FFmpeg are developer tools only; the app uses the bundled `.m4a` files through Expo Audio. On-device codec loop timing and concurrent Agora playback still require device verification.
