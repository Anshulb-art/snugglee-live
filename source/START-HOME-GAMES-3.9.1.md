# Snugglee 3.9.1 — dedicated Games section on Home

## Changes

- **Home → Rooms / Games**: a persistent switch separates room discovery from the actual game catalogue. The existing bottom navigation remains available.
- **Play together shelf**: six illustrated game shortcuts and an All 24 control on the Rooms side of Home. Selecting a shortcut opens that game's room picker.
- **Game centre**: restrained charcoal colours, original miniature game illustrations, featured Carrom/Jackaroo, all 24 playable engines, search and Board/Cards/Party/Arcade filters. The list renders in two, three or four columns according to available screen width.
- **Actual balances**: Coins and Crystals come from the existing signed-in wallet, with working links to the wallet screen. No invented player counts, popularity statistics or leaderboard claims.
- **Recently opened**: local per-account history, recorded when a game is opened through room selection/creation. It is not presented as server match history or active-player counts.
- **Complete navigation**: a selected game is passed into an existing room or retained when creating a new one. Room creation pre-fills a descriptive name, keeps games enabled by default and opens the chosen game drawer. Duplicate create taps are guarded while the request is pending.
- **Room picker**: public live rooms with games enabled, loading/empty/error states, retry, rules, close and create controls. It does not reveal private rooms or charge for entering a room. Table entry still uses the server's separate confirmation and currency rules.

The live-room category previously labelled Games is now labelled Game rooms to distinguish room filtering from the new Games view.

## References inspected

The supplied WePlay XAPK and Cuddle/Viya APKs were inspected locally as reference packages. WePlay includes dedicated home-game tiles, recent-game layouts, a game-centre layout and a currency row. That separation informed this update. Earlier supplied screenshots also informed compact spacing and game presentation.

This was static package/resource inspection, not a signed-in runtime session in those applications. No proprietary app binaries, source, music or extracted artwork are bundled into Snugglee. `src/gaming/GameArtwork.tsx` contains the new original vector scenes. Installed APKs do not provide a supported backend integration for Snugglee.

Your attached `Pasted markdown(3).md` is preserved in `docs/specs/LIVE-ROOM-REQUIREMENTS-67-113.md`. Its role, moderation, moments, RTC, reconnection and physical-device requirements remain the acceptance checklist for that work. This release addresses Home/game discovery and launch continuity; it does not claim to complete or independently re-verify every live-room requirement in that file.

## Verification

- Full automated suite: **222 passed, zero failures or skips**, including the previous 24-game engine tests.
- New interaction tests cover Home switching, featured-game routing, category/search/reset, wallet navigation, recent-game persistence, empty/error/retry states, stale room response handling and duplicate room-creation protection.
- TypeScript checks passed.
- Browser rendering of the actual changed React Native components through React Native Web passed at **320, 390 and 768 px** with no horizontal overflow or page errors. Controls were exercised from Home through an existing-room route and a create-room route, verifying the correct game key in each navigation result.
- Android Hermes/assets export passed. This checks bundling, not signed APK installation.

The browser harness mocked account balances, room responses and navigation destinations. Other Home promotional sections were stubbed to isolate the changed components. Screenshots in `docs/previews/home-games-section.png`, `game-centre-390.png` and `choose-game-room.png` are review evidence from this harness, not production account screenshots. The agent-browser daemon failed to start; direct Playwright/Chromium was used for the render and interaction checks.

Physical Android/iOS, voice/music coexistence, production network conditions, real-account multiplayer and the full live-room QA matrix still require device/release verification. There is no claim of zero defects.

## Install

1. Use the complete contents of this source archive with your existing environment/signing configuration.
2. Run `npm ci` and build using `BUILD-FRIENDS-APK.cmd` with your existing Expo/EAS account. The source workspace was not logged into EAS during the preceding release; a signed APK is not included here.
3. If the 24-game backend is already installed, **this Home update needs no additional database migration or Edge Function change**.
4. If it is not installed, follow `START-GAMING-3.9.0.md` for the base/catalogue migrations and `UPDATE-GAMING-SERVER.cmd`. Those migrations must not be reapplied blindly. The catalogue migration enables Coin/Crystal entry tickets at the configured prices; the live activation decision remains separate from this UI update.

No backend deployment or live wallet changes were made for this update. The 24-game catalogue remains the same; unimplemented titles from the broader requested/Plato catalogue have not been added as placeholder cards.

## Source locations

| Area | File |
|---|---|
| Home switch and room view | `src/screens/HomeScreen.tsx` |
| Illustrated Home shelf | `src/components/HomeGamesSection.tsx` |
| Catalogue, filters, history and room picker | `src/gaming/GamingLounge.tsx` |
| Original vector game scenes | `src/gaming/GameArtwork.tsx` |
| Categories, search and history validation | `src/gaming/discovery.ts` |
| Selected-game room creation | `src/screens/CreateRoomScreen.tsx` |
| Typed navigation parameters | `src/navigation/RootNavigator.tsx` |
| Interaction regression tests | `tests/game-hub-native.test.cjs` |
