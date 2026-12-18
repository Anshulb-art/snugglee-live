# Snugglee multiplayer game audit

**Keep the existing game hub.** Its 25 games each completed a local rules test with state recovery. Fourteen cover requested game types. Quick Quiz and Truth or Dare cover two more through the voice room. That leaves **10 of 26 game types** to add. Tournaments, team battles and seasonal championships are separate competition formats.

The review covers [`design/lantern-room-and-reactions`](https://github.com/Anshulb-art/snugglee-live/tree/d78be2dcb4f5f6c8a3e1d5354f0f26fa682883ba/source) at `d78be2dcb4f5f6c8a3e1d5354f0f26fa682883ba` and the game changes in [draft PR #15](https://github.com/Anshulb-art/snugglee-live/pull/15), `claude/review-2026-12-17` at `c48090ca96de4b28a4e69f3c96f818056b64357c`. Paths below start in `source/`. This review changed no game code or production data.

## What players can play

Numbers in parentheses are seats at a hub table. The count includes matching mechanics under Snugglee’s own titles. House rules and limits are called out where they affect the comparison.

| Category | In the reviewed build | Missing as a distinct game |
|---|---|---|
| Sports | 8-Ball Pool (2), with called pockets and house rules | Bowling, mini golf, table football |
| Board | Ludo (4), Carrom (2), Chess (2), Checkers (2) | Backgammon |
| Cards | Hearts (4) and team Spades (4) use single deals. Crazy Eights (2) is head-to-head. | Rummy |
| Strategy | Four in a Row (2), Reversi (2), Sea Battle (2) with hidden fleets, Dots & Boxes (2) | All four covered |
| Party | Draw & Guess (4), plus five-round trivia in the room’s Quick Quiz | Word guessing without a drawing round |
| Social | Who’s the Spy? (4) uses a secret location and voting. Truth or Dare runs in the room. | Werewolf-style day and night deduction |
| Bonding | No dedicated mode identified | Compatibility quizzes, cooperative puzzles, couple challenges |

**Preserve the other 11 games.** Jackaroo seats four. Snakes & Ladders, Dominoes, Mancala, Tic-tac-toe, Memory Match, Dice Party, Fruit Party, Greedy Wheel, Snugglee Roulette and Mine Duel each seat two. Tic-tac-toe is also accessible through the older room panel. Count it once and check saved matches before combining the entry points.

The client list in `src/gaming/catalog.ts` agrees with the 25 server keys and seat counts in `supabase/functions/_shared/game-rules.ts`. The two additional room activities are in `src/components/RoomGamePanel.tsx` and the `room_game_action` function in `supabase/migrations/20260915232037_staff_rooms_chat_security.sql`.

## What to keep and what to verify

| Experience | Existing behavior | Next requirement or check |
|---|---|---|
| Talk while playing | In-room games reuse room audio. Standalone matches offer opt-in voice, match chat and music that quiets during voice. | On Android and iPhone, enter and leave a game during speech. Check mute state, Bluetooth routing and interruptions. |
| Start a match | Hosts can open a table in a room with that room’s admission rules. The public queue matches two or four players by game and entry terms. | Add direct-message challenges and invite-only tables. Measure wait times by region before promising instant matches. |
| Watch and react | Eligible room viewers can watch without seeing private hands, roles or fleets. Global tables are restricted to participants. | Add spectator permissions and reactions for public matches. Test each role against hidden information. |
| Resume and replay | Active tables reload persisted state. Room hosts can offer a rematch with renewed entry consent. Global replay queues again. | Test app suspension and dropped connections across expiry boundaries. Add a same-opponent offer for global rematches. |
| Play fairly | The server validates moves, versions, entry prices and retries. Pool and Carrom clients replay server-computed shots. Lantern polls active matches roughly every 2.5 seconds. | Test latency before adding continuous-action sports. Review collusion, abuse and suspicious play separately. |
| Personalize games | Existing covers, board materials, music and shot animations give each game a starting point. PR #15 adds cosmetic cues. | Review dice, cards, tables, balls, lobby motion, sound effects and victories against the selected room art. |
| Build friendships and compete | Profile friend requests, team play in Spades and Jackaroo, and room gift battles already exist. | Connect friend actions to games. Add game records, achievements, rankings, leagues, tournaments, team events and seasons. |

In `src/gaming/`, trace the client flow through `BoardGameHub.tsx`, `useGameVoice.ts`, `MatchChat.tsx`, `GameArtwork.tsx` and `useGameMusic.ts`. Match enforcement lives in `supabase/functions/game-hub/index.ts`, `supabase/functions/_shared/game-match.ts` and `supabase/migrations/20260920221454_global_game_matchmaking.sql`.

## Branch differences and checks

The branches have diverged. Review PR #15’s move highlights, compact Pool and Carrom controls, polling changes, stalled party rounds and cue migrations together before integration. Keep the existing game keys and paid-entry safeguards. The cue shop uses one house cue and nine cosmetic options without changing shot physics. See `src/gaming/boardFit.ts`, `src/gaming/refreshPace.ts`, `src/gaming/poolCues.ts`, `supabase/functions/_shared/game-party.ts` and `docs/POOL-CUES.md` on the draft branch.

| Local check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Lantern game and room activity tests | 241 | 0 | 0 |
| Isolated copy with PR #15’s relevant game files, migrations and additional tests | 287 | 0 | 0 |

Both runs used disposable PostgreSQL 17.12. The second includes overlapping tests and covers selected files from the draft. Neither run constitutes a full merge test. `tests/game-all-playthroughs.test.cjs` completed all 25 games by reloading serialized state between moves. The database suites covered simultaneous matchmaking, private information, fresh consent after price changes and single-charge or refund behavior. No live voice, real-device rendering, production load or international latency measurements were taken.

<details>
<summary>Reproduce the game checks</summary>

Run from `source/` with dependencies installed and `SNUGGLEE_TEST_DATABASE_URL` pointing to a disposable local PostgreSQL instance. For the draft game changes, append `tests/chess-*.test.cjs tests/board-fit.test.cjs tests/classic-boards.test.cjs tests/*pool-cues.test.cjs` to this command.

```sh
node --test --test-concurrency=2 tests/game-*.test.cjs \
  tests/party-game-music.test.cjs tests/table-materials-native.test.cjs \
  tests/room-activity-*.test.cjs tests/database-game-hub.test.cjs \
  tests/database-global-matchmaking.test.cjs tests/database-room-activities.test.cjs
```

</details>

**After the room design is selected**, use an existing 8-Ball Pool match as the first end-to-end check. A host should open the table without losing voice, a guest should join and return after a connection drop, and a spectator should follow the result. Verify the same journey on an affordable Android phone and an iPhone before applying the design to more games.
