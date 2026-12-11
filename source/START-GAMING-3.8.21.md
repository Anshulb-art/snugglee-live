# Snugglee Play — first playable board-game release

Historical v59 report. For the current 24-game release, use `START-GAMING-3.9.0.md`; the unfinished-game list below describes the earlier six-game source only.

This source update implements six real multiplayer board games inside the existing voice room. It is **not the complete Plato catalogue**, a deployed server, or an APK. Do not advertise unfinished titles as playable.

## Included now

| Game | Actual gameplay | Players |
|---|---|---|
| Chess | Legal moves, check, castling, en passant, choice of promotion, checkmate, repetition and other draws | 2 |
| Jackaroo | Private cards, shared track, captures, protected starts, backward four, split seven, swaps, safe lanes, partner control and team victory | 4, teams 1+3 and 2+4 |
| Four in a Row | Gravity, full columns, four-direction wins, draws | 2 |
| Reversi | Legal placements, flips, automatic passes, final disc score | 2 |
| Dots & Boxes | Edge selection, box ownership, extra turns and final score | 2 |
| Tic-tac-toe | Legal turns, occupied-square protection, wins and draws | 2 |

Quick Quiz, Truth or Dare and the legacy free Tic-tac-toe remain under Room activities. The old Fruit Party, Greedy Wheel, Carrom and Roulette reward demonstrations are removed from the playable menu; they were not complete games. This does not delete prior rewards or player balances.

Chess uses pinned `chess.js` 1.4.0. Other new rules and the music are original code. No Plato application, server, artwork, audio or proprietary game code was downloaded. See `docs/GAMING-LICENSES.md`.

Jackaroo is explicitly **Snugglee house rules v1**, not a promise of exact Plato/Cuddle/Jawaker behaviour. All differences and card actions are available from the in-game Rules button. Validate this variant with your players before launching it commercially.

## Install into the existing app

1. Back up the existing database and keep the previous APK/source. Apply this first to a staging copy of the current schema. Do not replay old starter migrations on production.
2. Preserve your existing environment configuration and configured EAS project; credentials are not included in this source package. Run `npm ci`, then `npm ci --prefix supabase/functions --ignore-scripts`.
3. Run `OPEN-GAMING-UPDATE.cmd`. It copies `supabase/migrations/20260918161603_multiplayer_game_hub.sql` and opens the existing project's SQL editor. **You must review and run the SQL once.** The command does not execute SQL itself.
4. Run `UPDATE-SERVER.cmd`. It now includes `game-hub` and the updated `presence-worker`. Existing configured secrets are reused; do not put service-role keys in the app. For a different project, change the explicit project reference before running either command.
5. Ensure the existing authenticated presence-worker schedule runs at least once per minute. It now sweeps inactive game tables as well. The SQL trigger also refunds immediately when a room is closed/deleted or games are disabled. Without the worker schedule, an otherwise unattended inactive table is refunded when someone uses its timeout control, not at a guaranteed background time.
6. Build with the existing `BUILD-FRIENDS-APK.cmd`. This update changes source; it does not replace an already-installed APK automatically.
7. On two signed-in devices, enter the same live room. Tap Games. The host opens a **Free** table, the second user joins, and the host starts. Jackaroo needs four real participants. There are no bots, global matchmaking or offline opponents in this release.

## Free, Coins and Crystals

All six new games support the same three entry modes. **Paid entry is implemented but disabled by default.** Current draft prices are 10 Coins or 1 Crystal per player. Review these prices, your currency terms, app-store requirements and refund policy before activating them. This release implements an entry fee, **not wagering, pooled stakes, prize payouts or earning coins by winning**.

Each player sees and accepts the price before joining. No money is deducted in the lobby. Starting a filled table captures all entries in one database transaction. If any player is missing, restricted or cannot afford entry, nobody is charged. Prices are snapshotted for each table; users cannot submit their own balance, winner or fee.

After staging and device checks, an authorised database operator can explicitly enable reviewed prices:

```sql
update private.game_hub_settings
set coin_entry = 10, crystal_entry = 1, paid_enabled = true
where singleton;
```

To disable new paid starts and joins:

```sql
update private.game_hub_settings set paid_enabled = false where singleton;
```

No client/admin-screen toggle bypasses this release gate. Free play remains available. Existing running matches can finish or cancel after the gate is disabled.

Cancellation, room closure, account deletion during a match, or ten minutes without a match action refund each captured entry exactly once. Resignation is a completed loss and does not refund the resigning player or other players. An ordinary completed match consumes the entry ticket. Every debit and refund appears in the existing wallet ledger. Refunds do not mint prizes.

## Music and room voice

The six board games, Quiz and Truth or Dare each have a different, bundled original synthesized loop. Music is opt-in, plays quietly on the local device, and has a saved Music on/off control. It pauses in the background and when leaving the game; it does not publish music into the room or change the global voice audio mode. Microphone/speaker mixing, Bluetooth routing and interruptions still require physical-device validation with Agora.

## What remains unfinished

This is a foundation release, not the requested complete gaming product. Carrom physics, drawing/guessing, Who's the Spy, Fruit Party, Greedy Wheel, Roulette, Ludo and the other requested card/board games are **not implemented here**. Neither are bots, matchmaking, tournaments, new game leaderboards, prizes, game invitations/push notifications, anticheat telemetry or production load testing. They must be built and tested as separate complete game modules. No placeholder for them is shown as playable.

The new board games use short polling (2.5 seconds while the game screen is foregrounded), not frame-synchronised action-game networking. Chess history and hidden Jackaroo hands persist on the server for reconnects. Server-side version checks reject stale actions. Ten minutes is an inactivity limit, not a competition chess clock.

## Verification

Run `npm run test:games`, `npm run typecheck`, and `npm run check:server` (Deno 2 required). Use `npx expo export --platform android` to verify the native JavaScript/assets bundle. See `docs/GAMING-VERIFICATION-3.8.21.md` for observed results and remaining release checks.

Before enabling paid modes, test on at least four real phones: complete each game, background/reconnect, mute/unmute, Bluetooth, rapid duplicate taps, insufficient balances, suspended accounts, room closure, account deletion, scheduled timeouts and app restart. Confirm each wallet ledger entry against the displayed balance. Test the database on real PostgreSQL with two concurrent connections; PGlite tests do not substitute for contention/load tests.
