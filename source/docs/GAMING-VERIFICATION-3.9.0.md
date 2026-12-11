# Gaming verification — source update 3.9.0

Observed 18 September 2026. This report distinguishes source verification from a production release.

## Results

The full application suite passed **218 tests, zero failures, zero skips** with `npm test`. Of these, **79 gaming tests** cover the engine, native controls, Edge handler and database transactions:

| Layer | Tests | Coverage |
|---|---:|---|
| Original engine/lifecycle | 18 | Six original boards, Chess special moves/draws, Jackaroo rules, hidden hands, price consent, stale requests and results |
| Expanded rules | 24 | All 24 projections, 18 new engines, full matches, Carrom physics and queen cover, private words/roles/fleets, simultaneous round actions |
| React Native interaction harness | 27 | Every board emits accepted moves, spectators, two-client Chess lifecycle, music pause/persistence, game-centre-to-room navigation |
| Edge handler | 1 | Actual handler with mocked auth/RPC: concurrent drawing guesses rebase safely, retry deduplication and hidden-word protection |
| Database integration | 9 | PGlite migrations, access control, CAS, paid-start atomicity, insufficient-funds rollback, refunds and all 24 games × 3 modes |

The eight previously failing profile/layout/startup tests now pass. Test harnesses were updated for the actual RPC/hooks and formatting. Source fixes include the missing-member-ID recovery path and the Live navigation icon overflow. The failures were not hidden by skipping tests.

`npm run typecheck` passed. Deno 2.5.4 checked `game-hub` with its explicit chess.js import map and the changed `presence-worker`. An Android Hermes/assets export passed. These are not signed APK/AAB builds.

## What was exercised

- **Carrom:** A deterministic 33-shot fixture plays from the unmodified opening rack through a valid 6–9 result with the queen covered. No score/position injection is used in this complete-match test. Separate fixtures check failed/successful next-shot cover, illegal shot inputs, deterministic physics and bounded replay payloads.
- **Other games:** Deterministic full-game play tests cover Checkers, Ludo, Snakes & Ladders, Dominoes, Crazy Eights, Hearts, Spades, Fruit Party, Mines, Mancala, Memory, Sea Battle, Dice Party, Draw & Guess, Greedy Wheel and Roulette. Spy roles/votes resolve through authoritative transitions. Existing six-game tests cover wins/draws and special rules.
- **Private state:** Hidden card hands, drawing words, spy identities, fleets, unrevealed memory faces, mines and sealed predictions stay out of other viewers' projections. Spectators receive no private hand/role/fleet.
- **Currency lifecycle:** All 72 game/mode combinations create, fill the correct two/four seats, start, capture the configured fee atomically and cancel/refund once. Duplicate starts/cancellations, insufficient funds, room closure, inactive games and account deletion are covered. This verifies entry tickets, not winner payouts.
- **Concurrency:** Stale turn actions reject. Explicitly same-round simultaneous drawing guesses/strokes, spy votes, fleet locks and Roulette choices can rebase up to three CAS attempts. The Edge handler test simulates a collision. Database tests use one PGlite instance; they do not establish behaviour under multiple native PostgreSQL connections or real network contention.

## Rendered browser check

Actual React Native board components were bundled through React Native Web into a local test harness and exercised in Chromium 138 through Playwright. All 24 boards were checked at **320 px and 390 px**: no horizontal overflow and no page errors. A Carrom shot and a complete Tic-tac-toe match were played through rendered controls. Selected board screenshots were visually inspected.

The standard agent-browser daemon could not start in this environment; direct Playwright with an available Chromium binary was used instead. These were browser component renders with local hot-seat state, not screenshots from an installed Android app or a live four-phone voice session.

Review samples are included under `docs/previews/`: Carrom, Ludo, Fruit Party and Roulette at 390 px. Their harness labels identify the test environment.

## Backend release status

Read-only inspection of `snugglee-production` found no `private.game_hub_matches`, no `public.game_hub_load(uuid,uuid,uuid)` and no deployed `game-hub` function. Existing required wallet/room/account columns and role helpers were present. **No live migration, function deployment or wallet mutation was performed for this source update.**

Two incremental migrations and two function deployments are prepared in `START-GAMING-3.9.0.md`. The second migration enables paid entry at the configured prices (fresh defaults: 10 Coins / 1 Crystal). Applying it is a real economy configuration change, though charges only occur when consenting players start a filled paid table.

`eas-cli@24.4.0 whoami` returned `Not logged in` in this workspace. No signed cloud build was started. The existing Windows build script prompts the account owner to sign in and uses the existing EAS project; credentials are not included in the source archive.

## Not yet verified or included

- Real Supabase HTTP traffic, native PostgreSQL contention/load tests, scheduled live cleanup and production monitoring.
- Signed APK/AAB, four physical devices, sustained Agora/microphone/music coexistence, Bluetooth/call interruptions, real-device keyboards/safe areas and screen-reader output.
- Bots, global matchmaking, invitations, persistent rankings, tournaments, win-based wallet prizes or the remainder of the requested/Plato catalogue.
- A guarantee of app-store acceptance, professional game physics tuning or exact rules parity with another product.

## Reproduce

```sh
npm ci
npm ci --prefix supabase/functions --ignore-scripts
npm test
npm run test:games
npm run typecheck
npm run check:server
npx expo export --platform android
```

`check:server` requires Deno 2 in PATH. Its gaming-specific equivalent is:

```sh
deno check --config supabase/functions/game-hub/deno.json --node-modules-dir=manual supabase/functions/game-hub/index.ts
deno check --node-modules-dir=manual supabase/functions/presence-worker/index.ts
```

The default database fixtures use isolated in-memory PGlite. `npm run test:postgres` accepts only a loopback `SNUGGLEE_TEST_DATABASE_URL`; never point destructive test fixtures at production. Test four-device play, reconnects and wallet ledgers before enabling paid play for the public.
