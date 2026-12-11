# Snugglee 3.9.3 — game presentation rebuild

This source release updates the existing playable game system. Install a newly built APK to see the changes; opening an older installed app will still show its old screens.

## What changed

- All 24 catalogue entries now use individual bundled game illustrations. Twenty new original covers join four existing original rendered covers. The new assets and maple texture total approximately 3.5 MiB, with no remote-image dependency.
- Games on Home uses a coordinated dark header, navigation treatment, readable two-column phone catalogue, featured Jackaroo table, search, categories, real wallet balances and the existing room-selection flow. Wider devices get three/four columns.
- Home's game shelf, the game room picker, the in-room catalogue and the waiting lobby use the same cover set.
- Jackaroo has a carved maple board, recessed track, separate safe lanes and yards, glossy numbered marbles, team/player indicators, private card faces and tappable legal marbles. Choose a card, choose a marble, then confirm the server-provided move. Its existing house rules remain visible in Rules.
- Chess uses original shaded vector pieces, a framed board, readable coordinates and legal-move indicators. It retains chess.js legality, castling, en passant and promotion.
- Carrom adds a textured wooden surface, brass rails and shaded discs/striker while preserving aiming, power, collision simulation and authoritative shot replay.
- Shared card faces improve Jackaroo, Crazy Eights, Hearts and Spades. Dominoes and Dice Party use actual pips. Fruit Party has richer shaded pieces; wheels have metallic rims; Mancala pits show stones as well as counts.
- Music remains optional and per-game. Existing voice-room persistence, sharing, moderation and deep links from 3.9.2 are preserved.

## Build and install

1. Extract the complete source into a fresh folder. The active app is React Native / Expo; the archive retains its historical Flutter-migration filename.
2. Follow the existing `BUILD-FRIENDS-APK.cmd` workflow. Restore your local project configuration through the documented setup; credentials are not included in this source archive.
3. Install the resulting new APK. Confirm version **3.9.3** in the app/build metadata.
4. This release introduces no new database migration. If the server has not yet been upgraded for games or live rooms, complete `START-GAMING-3.9.0.md` and `START-LIVE-ROOM-3.9.2.md` before expecting those services to work.

## Verified

- 83 game tests passed: game rules, complete deterministic matches for each released game, native controls, two-client hub lifecycle, private hands, stale/duplicate requests, database entry checks and refunds.
- The final renderer changes also passed all 31 native game/control tests.
- TypeScript passed.
- Home/game catalogue rendered at 320, 390 and 768 px without horizontal overflow or page errors. Filters, wallet routes, room selection and creating a room preserved the selected game.
- All 24 game boards rendered at 320 and 390 px. Carrom replay and a complete tic-tac-toe game passed in the browser harness.
- The real BoardGameHub component rendered Jackaroo, Chess and Carrom. Selecting an Ace, selecting a Jackaroo marble and launching it produced an accepted rules-engine move.
- Android JavaScript/Hermes and asset export passed. This is not a signed APK or native-device test.

Browser checks use the actual React Native components through React Native Web, with fixture accounts and mocked network/audio boundaries. Screenshots in `docs/previews` are labelled inspection evidence, not production activity. Agent-browser could not start its daemon here; verification used Playwright Chromium directly.

Still required before production release: signed native build, physical-device touch/keyboard checks, simultaneous live clients against the deployed game/voice services, and the deployment/device gates already listed in the 3.9.2 guide. No production service or installed app was changed during this source update.

## Current currency behavior

Free games work with the deployed game backend. Coin and Crystal entry modes remain controlled by server configuration and require each player's consent before charging. They are entry tickets; this release does not introduce wallet winnings or pooled betting. UI changes do not bypass server permission or billing checks.

## Artwork and code

- Covers: `assets/games/covers/`
- Board texture: `assets/games/maple-surface.jpg`
- Generation prompts: `docs/game-art-prompts.json` (built-in image generation)
- Reusable game art/pieces: `src/gaming/GameArtwork.tsx`, `ChessPiece.tsx`, `PlayingCard.tsx`, `TablePieces.tsx`, `JackarooTable.tsx`

No graphics, characters, sounds, branding or code were extracted from WePlay, Cuddle, ViYa or Plato.
