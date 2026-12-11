import type { GameKey, GameState, Move } from "./game-rules.ts";
import type { ExtraView } from "../../../shared/game-types.ts";
import { extraState } from "./game-common.ts";
import { tableInitial, tableApply, tableLegal } from "./game-tables.ts";
import { partyInitial, partyApply, fruitLegal } from "./game-party.ts";
import { carromInitial, carromApply } from "./game-carrom.ts";
import { poolInitial, poolApply } from "./game-pool.ts";
export const EXTRA_KEYS = [
  "pool",
  "carrom",
  "draw",
  "spy",
  "ludo",
  "snakes",
  "dominoes",
  "checkers",
  "mancala",
  "memory",
  "seabattle",
  "crazy8",
  "hearts",
  "spades",
  "dice",
  "fruit",
  "greedy",
  "roulette",
  "mines",
] as const;
const TABLES = new Set<string>([
  "ludo",
  "snakes",
  "dominoes",
  "checkers",
  "mancala",
  "seabattle",
  "crazy8",
  "hearts",
  "spades",
]);
export const extraSeats = (key: string) =>
  ["draw", "spy", "ludo", "hearts", "spades"].includes(key) ? 4 : 2;
export function extraInitial(
  key: GameKey,
  s: GameState,
  random: () => number,
  now = Date.now(),
) {
  s.extra = extraState(extraSeats(key));
  if (key === "pool") poolInitial(s);
  else if (key === "carrom") carromInitial(s);
  else if (TABLES.has(key)) tableInitial(key, s, random);
  else partyInitial(key, s, random, now);
}
export function extraApply(
  key: GameKey,
  s: GameState,
  p: number,
  m: Move,
  random: () => number,
  now: number,
) {
  if (key === "pool") poolApply(s, p, m);
  else if (key === "carrom") carromApply(s, p, m);
  else if (TABLES.has(key)) tableApply(key, s, p, m, random);
  else partyApply(key, s, p, m, random, now);
}
export function extraPublic(
  key: GameKey,
  s: GameState,
  player: number,
  running: boolean,
) {
  // Full state is never spread into a response. These are the public fields.
  const x = s.extra!,
    { secret, ...visible } = structuredClone(x),
    extra: ExtraView = visible;
  const seated = player >= 0 && player < extraSeats(key),
    finished = !!s.result;
  if (key === "draw") {
    extra.word =
      finished || x.phase === "reveal" || (running && player === s.turn)
        ? secret.word
        : undefined;
    extra.mask = running ? secret.word.replace(/[a-z]/g, "_") : "";
  }
  if (key === "spy") {
    extra.word =
      finished || (running && seated && player !== secret.spy)
        ? secret.word
        : undefined;
    extra.role =
      running && seated
        ? player === secret.spy
          ? "Spy"
          : "Citizen"
        : undefined;
    extra.myVote = seated ? secret.votes[player] : undefined;
    if (finished) {
      extra.spy = secret.spy;
      extra.voteResults = secret.votes;
    }
  }
  if (key === "seabattle") extra.myFleet = seated ? secret.layout[player] : [];
  if (key === "roulette" && !finished)
    extra.choices = x.choices.map((n, i) =>
      i === player ? n : n >= 0 ? -2 : -1,
    );
  const board =
    key === "memory"
      ? secret.layout[0].map((v, i) =>
          finished || x.owners[i] >= 0 || x.revealed.includes(i) ? v : -1,
        )
      : s.board;
  return {
    turn: s.turn,
    board,
    result: s.result,
    winners: s.winners,
    moves: [],
    edges: [],
    boxes: [],
    marbles: [],
    hand: seated ? s.hands[player] || [] : [],
    handCounts: s.hands.map((h) => h.length),
    deckCount: s.deck.length,
    lastCard: s.discarded.at(-1) ?? null,
    legal:
      running && player === s.turn
        ? TABLES.has(key)
          ? tableLegal(key, s, player)
          : key === "fruit"
            ? fruitLegal(s)
            : []
        : [],
    chessBoard: [],
    check: false,
    extra,
  };
}

