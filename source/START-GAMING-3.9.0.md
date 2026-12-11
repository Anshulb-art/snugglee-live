# Snugglee Play 3.9.0

This source update expands the six-game engine to **24 playable multiplayer games** inside Snugglee voice rooms. It adds 18 complete game modules with native controls, authoritative rules, result handling and private information. The game centre opens a selected game in a live room. Joining, starting, playing and rematching use the existing account and wallet services.

It is not the complete Plato catalogue, a proprietary Plato integration, a deployed backend or a signed Android application. The included boards are original implementations; Chess uses licensed chess.js. Rules variants are shown in the app and listed below.

## Playable catalogue

Every row supports Free, Coins and Crystals entry. Two-player games require two signed-in room members; four-player games require four. There are no simulated users or bot opponents.

| Game | Players | Shipped gameplay |
|---|---:|---|
| Carrom | 2 | Aim, striker position, shot power, server physics, pocketing, fouls, next-shot queen cover, replay and board victory |
| Chess | 2 | Legal moves, check, castling, en passant, promotion, checkmate and draws |
| Jackaroo | 4 | Team card-and-marble game, private hands, captures, protected starts, split seven, swaps and partner control; documented house variant |
| Draw & Guess | 4 | Touch canvas, colours, line widths, private words, guesses, timers and eight scored rounds |
| Who's the Spy? | 4 | Private roles/location, discussion through room voice, sealed voting, spy guesses and team results |
| Ludo | 4 | Four tokens each, six to launch, safe squares, captures, home lanes and exact finish; no blockade rule |
| Fruit Party | 2 | Actual match-three swaps, cascades and fifteen turns each |
| Greedy Wheel | 2 | Animated wheel, bank-or-risk decisions, busts and five rounds each |
| Snugglee Roulette | 2 | Private number/colour predictions, server outcomes and ten rounds; score points only |
| Dominoes | 2 | Double-six draw dominoes, private hands, left/right placement, boneyard and blocked-game results |
| Checkers | 2 | English draughts, forced captures, multi-jumps, crowning and draws |
| Mancala | 2 | Kalah sowing, captures, bonus turns, store scoring and final sweep |
| Sea Battle | 2 | Manual private fleet placement on an 8×8 board, hits/misses and fleet victory |
| Crazy Eights | 2 | Private cards, matching rank/suit, wild eights, draw/recycle and empty-hand victory |
| Hearts | 4 | One thirteen-trick deal, follow suit, broken hearts, point scoring and shooting the moon; no passing |
| Spades | 4 | Partner bids, nil, trump, follow suit and team scoring; one deal |
| Dice Party | 2 | Five dice, holds, three rolls, thirteen score categories and upper bonus |
| Snakes & Ladders | 2 | Hundred-square race, ladders, snakes and exact finish |
| Memory Match | 2 | Hidden pairs, reveal/continue, extra turns and scoring |
| Mine Duel | 2 | Hidden 8×8 mine field, numbered reveals and alternating scored turns; house variant |
| Four in a Row | 2 | Gravity, legal columns and horizontal/vertical/diagonal wins |
| Reversi | 2 | Legal placements, flips, automatic passes and final disc scoring |
| Dots & Boxes | 2 | Edges, box ownership, bonus turns and final score |
| Tic-tac-toe | 2 | Turns, occupied-cell protection, wins and draws |

The existing free Quick Quiz and Truth or Dare remain under Room activities. They are not counted in the 24-game catalogue. The old reward-only cards are not used as game implementations.

## Install this update

The connected production project was inspected read-only on 18 September 2026. Its required wallet/room/account columns and private role helpers exist, but **neither the game tables nor the game-hub Edge Function had been installed**. This source update has not changed production.

1. Preserve the existing environment/signing configuration and back up the database. Test against a staging copy first. Do not replay the old full starter schema.
2. Run `npm ci`, then `npm ci --prefix supabase/functions --ignore-scripts`.
3. If the six-game engine has not previously been installed, run `OPEN-GAMING-UPDATE.cmd` and review/run the copied `20260918161603_multiplayer_game_hub.sql` once in the SQL editor. Skip this base migration if it is already installed.
4. Run `OPEN-GAMING-CATALOG-UPDATE.cmd`, then review/run `20260918170527_expanded_game_catalog.sql` once. **This extends the allowed games and enables Coin/Crystal entry at the existing configured prices**: fresh defaults are 10 Coins or 1 Crystal per player. It does not immediately debit anyone.
5. Run `UPDATE-GAMING-SERVER.cmd`. It deploys only `game-hub` and the updated `presence-worker` to the existing project. The pinned chess.js import is included in the function's import map. Existing secrets are reused; no service key belongs in the app.
6. Keep the existing authenticated presence-worker schedule running at least once per minute for abandoned-match cleanup. Without it, timeout cancellation is available through the game controls but unattended refunds do not have a guaranteed background schedule.
7. Build using `BUILD-FRIENDS-APK.cmd` with the existing EAS account/project and signing setup. Source changes do not update installed phones automatically. This package contains no signing credentials or built APK.
8. On two/four signed-in phones, join the same live room. Open Games. A room host opens a table, each player joins, and the table host starts. The Games tab also opens a chosen game's room picker. Rules, music, cancellation, resignation and rematch controls are on the game screen. Rematches require fresh participation and price consent.

Both Windows SQL helpers only copy text and open the editor. They do not execute database changes. `UPDATE-SERVER.cmd` is retained for broader existing-app function updates; use the gaming-specific script for this release.

The release workspace is not logged into Expo/EAS (`whoami` returned `Not logged in`). The Android export passed, but a signed APK still requires the existing EAS account/build configuration. `BUILD-FRIENDS-APK.cmd` invokes the sign-in flow on your machine when needed; do not send account passwords in chat.

## Coins and Crystals

These are **entry tickets**, not wager pools or win-based currency rewards. Each player sees the currency and price before joining. Lobby creation/joining does not charge a wallet. Starting a filled table captures all entries in one transaction. If any player has insufficient funds or is no longer eligible, nobody is charged.

Completed matches consume their entry tickets; winners receive match scores/results, not wallet Coins or Crystals. Resigning completes a loss without a refund. Cancellation, room closure, account deletion during a match and ten minutes of match inactivity refund captured entries exactly once. Debits and refunds use the existing wallet ledger. Clients never submit a winner, balance, fee or payout.

The catalogue migration enables paid entry. To keep only Free available during rollout, set this immediately in the same release transaction instead of enabling paid starts:

```sql
update private.game_hub_settings set paid_enabled = false where singleton;
```

To activate reviewed prices later:

```sql
update private.game_hub_settings
set coin_entry = 10, crystal_entry = 1, paid_enabled = true
where singleton;
```

Disabling paid entry blocks new paid tables/joins/starts; it does not confiscate existing tickets or prevent running games from finishing/cancelling. Prices are snapshotted per table, so existing lobbies keep their displayed price.

## Voice, music and interaction

All 24 games have different bundled original music loops. The two legacy activities have their own loops too, for 26 tracks. Music is optional, quiet, saved per device and paused when backgrounded or closed. It does not broadcast to the room or reconfigure Agora's global audio session. Test Bluetooth, calls and microphone mixing on physical phones before a public release.

The visual direction uses muted green tables, restrained gold accents, compact controls and a metallic Snugglee coin. Carrom and wheels replay server outcomes; reduced-motion settings skip those animations. The game drawer adjusts for the keyboard, with tap handling on guess inputs. All game state survives reconnects on the server. Screen updates use foreground polling every 2.5 seconds, including drawing; this is not low-latency frame streaming.

## Remaining product scope

This completes the 18 newly implemented modules, not the entire earlier request. Hakam/Baloot, OKEY101, ONO/UNO variants, No.Bomb, Bomb Cat, Jumping Ball and the rest of Plato's catalogue are not implemented. They are not advertised as playable. There is no licensed Plato SDK/content feed in this source.

Bots/offline solo play, global matchmaking, invitations/push, tournaments, persistent game rankings, win-based wallet rewards and production-scale observability/load testing remain outside this release. Existing profile, cosmetics and moderation features are preserved; this release does not claim new verification of all earlier design requests.

## Verification and release

See `docs/GAMING-VERIFICATION-3.9.0.md` for exact observed results. Before a live paid launch, complete four-phone play/reconnect/music tests and native PostgreSQL concurrent-wallet tests. A JavaScript export and component tests do not substitute for installed app testing.

```sh
npm run test:games
npm test
npm run typecheck
npm run check:server
npx expo export --platform android
```
