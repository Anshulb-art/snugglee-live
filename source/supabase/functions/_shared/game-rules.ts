import { Chess } from "chess.js";
import { EXTRA_KEYS, extraInitial, extraApply, extraPublic, extraSeats } from "./game-expanded.ts";
import type { ExtraState, ExtraMove } from "../../../shared/game-types.ts";

// Pure, authoritative rules. No wallet, network or UI dependencies.
export const GAME_KEYS = [
  "chess",
  "jackaroo",
  "connect4",
  "reversi",
  "dots",
  "tictactoe",
  ...EXTRA_KEYS,
] as const;
export type GameKey = (typeof GAME_KEYS)[number];
export type Currency = "free" | "coins" | "crystals";
export type Player = { id: string; name: string };
export type Move = ExtraMove & {
  cell?: number;
  from?: string;
  to?: string;
  promotion?: string;
  card?: number;
  marble?: number;
  steps?: number;
  second?: number;
  split?: number;
  target?: number;
  discard?: boolean;
};
export type GameState = {
  extra?: ExtraState;
  turn: number;
  board: number[];
  result: string | null;
  winners: number[];
  moves: string[];
  edges: number[];
  boxes: number[];
  marbles: number[];
  hands: number[][];
  deck: number[];
  discarded: number[];
  dealer: number;
  /** Chess: squares of the move just played, for the board to highlight. */
  lastMove?: { from: string; to: string };
  /**
   * Grid games: the cell (in Dots, the edge) just played, and what it changed:
   * the discs it flipped in Reversi, the boxes it closed in Dots.
   */
  last?: { cell: number; also?: number[] };
};
export const seatsFor = (key: GameKey) => (key === "jackaroo" ? 4 : extraSeats(key));
const demand = (ok: unknown, message: string): void => {
  if (!ok) throw new Error(message);
};
const integer = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
function win(s: GameState, winners: number[], result: string) {
  s.winners = winners;
  s.result = result;
}
function shuffle(items: number[], random: () => number) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}
function deal(s: GameState, random: () => number) {
  if (s.deck.length < 16) {
    s.deck = shuffle([...s.deck, ...s.discarded], random);
    s.discarded = [];
  }
  s.hands = Array.from({ length: 4 }, () => s.deck.splice(0, 4));
  s.turn = (s.dealer + 1) % 4;
  s.dealer = (s.dealer + 1) % 4;
}
export function initialState(key: GameKey, random = secureRandom, now = Date.now()): GameState {
  demand(GAME_KEYS.includes(key), "Unknown game");
  const s: GameState = {
    turn: 0,
    board: [],
    result: null,
    winners: [],
    moves: [],
    edges: [],
    boxes: [],
    marbles: [],
    hands: [],
    deck: [],
    discarded: [],
    dealer: 3,
  };
  if (key === "tictactoe") s.board = Array(9).fill(-1);
  if (key === "connect4") s.board = Array(42).fill(-1);
  if (key === "reversi") {
    s.board = Array(64).fill(-1);
    s.board[27] = s.board[36] = 1;
    s.board[28] = s.board[35] = 0;
  }
  if (key === "dots") {
    s.edges = Array(24).fill(-1);
    s.boxes = Array(9).fill(-1);
  }
  if (key === "jackaroo") {
    s.marbles = Array(16).fill(-1);
    s.deck = shuffle(
      Array.from({ length: 52 }, (_, i) => i),
      random,
    );
    deal(s, random);
  }
  if (EXTRA_KEYS.includes(key as typeof EXTRA_KEYS[number])) extraInitial(key, s, random, now);
  return s;
}
export function chessPosition(s: GameState): Chess {
  const c = new Chess();
  for (const move of s.moves) c.move(move);
  return c;
}
const directions = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
export function reversiFlips(
  board: number[],
  cell: number,
  player: number,
): number[] {
  if (!integer(cell, 0, 63) || board[cell] !== -1) return [];
  const result: number[] = [],
    row = Math.floor(cell / 8),
    col = cell % 8;
  for (const [dr, dc] of directions) {
    let r = row + dr,
      c = col + dc;
    const line: number[] = [];
    while (
      r >= 0 &&
      r < 8 &&
      c >= 0 &&
      c < 8 &&
      board[r * 8 + c] === 1 - player
    ) {
      line.push(r * 8 + c);
      r += dr;
      c += dc;
    }
    if (
      line.length &&
      r >= 0 &&
      r < 8 &&
      c >= 0 &&
      c < 8 &&
      board[r * 8 + c] === player
    )
      result.push(...line);
  }
  return result;
}
function lineWinner(
  board: number[],
  rows: number,
  cols: number,
  needed: number,
): number | null {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const p = board[r * cols + c];
      if (p < 0) continue;
      for (const [dr, dc] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        const endR = r + (needed - 1) * dr,
          endC = c + (needed - 1) * dc;
        if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
        if (
          Array.from(
            { length: needed },
            (_, i) => board[(r + i * dr) * cols + c + i * dc],
          ).every((x) => x === p)
        )
          return p;
      }
    }
  return null;
}
export const boxEdges = (box: number) => {
  const row = Math.floor(box / 3),
    col = box % 3;
  return [
    row * 3 + col,
    (row + 1) * 3 + col,
    12 + row * 4 + col,
    12 + row * 4 + col + 1,
  ];
};

// Snugglee Jackaroo house rules: 64 shared holes + 4 safe holes per seat.
// Marbles store relative progress: -1 yard; 0 protected start; 1..63 track; 64..67 safe.
// Four-card deals, A exit/1/11, K exit, Q12, J swap, 4 backwards, 7 split across two.
// No blocking pairs, no passing one's own marble, safe lane cannot be jumped.
export const cardRank = (card: number) => (card % 13) + 1;
export function cardLabel(card: number): string {
  return `${["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][card % 13]}${["♠", "♥", "♦", "♣"][Math.floor(card / 13)]}`;
}
export const trackCell = (marble: number, progress: number) =>
  (Math.floor(marble / 4) * 16 + progress) % 64;
function allHome(s: GameState, player: number) {
  return s.marbles.slice(player * 4, player * 4 + 4).every((p) => p >= 64);
}
function controlledSeat(s: GameState, player: number) {
  return allHome(s, player) ? (player + 2) % 4 : player;
}
function moveMarble(
  s: GameState,
  marble: number,
  steps: number,
  launch = false,
) {
  const p = s.marbles[marble],
    owner = Math.floor(marble / 4);
  demand(
    launch ? p === -1 : p >= 0,
    launch
      ? "Select a marble in your yard"
      : "This marble has not entered the track",
  );
  demand(!(steps < 0 && p >= 64), "Safe marbles cannot move backwards");
  let end = launch ? 0 : p + steps;
  if (end < 0) end = (end + 64) % 64;
  demand(end <= 67, "Exact count needed for the safe lane");
  const path = launch
    ? [0]
    : Array.from({ length: Math.abs(steps) }, (_, i) => {
        const v = p + Math.sign(steps) * (i + 1);
        return v < 0 ? (v + 64) % 64 : v;
      });
  for (const pos of path) {
    for (let j = 0; j < 16; j++) {
      if (j === marble || s.marbles[j] < 0) continue;
      const q = s.marbles[j],
        other = Math.floor(j / 4);
      const same =
        pos >= 64
          ? other === owner && q === pos
          : q < 64 && trackCell(j, q) === trackCell(marble, pos);
      if (!same) continue;
      demand(
        q !== 0 || other === owner,
        "An opponent's start marble blocks the path",
      );
      demand(other !== owner, "Your own marble blocks this move");
      if (pos === end) s.marbles[j] = -1;
    }
  }
  s.marbles[marble] = end;
}
function jackMove(s: GameState, player: number, m: Move) {
  demand(
    integer(m.card, 0, 3) && m.card! < s.hands[player].length,
    "Choose a card in your hand",
  );
  const rank = cardRank(s.hands[player][m.card!]),
    owner = controlledSeat(s, player);
  demand(
    integer(m.marble, owner * 4, owner * 4 + 3),
    "Choose a marble you control",
  );
  const marble = m.marble!;
  if (rank === 11) {
    demand(
      integer(m.target, 0, 15) && Math.floor(m.target! / 4) !== owner,
      "Choose another player's track marble",
    );
    const target = m.target!,
      p = s.marbles[marble],
      q = s.marbles[target];
    demand(
      p > 0 && p < 64 && q > 0 && q < 64,
      "Start, yard and safe marbles cannot swap",
    );
    const a = trackCell(marble, p),
      b = trackCell(target, q);
    s.marbles[marble] = (b - owner * 16 + 64) % 64;
    s.marbles[target] = (a - Math.floor(target / 4) * 16 + 64) % 64;
  } else if (m.steps === 0) {
    demand(rank === 1 || rank === 13, "Only Ace or King can launch");
    moveMarble(s, marble, 0, true);
  } else if (rank === 7) {
    const first = m.split ?? 7;
    demand(integer(first, 1, 7), "Split must total seven steps");
    moveMarble(s, marble, first);
    if (first < 7) {
      const nextOwner = controlledSeat(s, player);
      demand(
        integer(m.second, nextOwner * 4, nextOwner * 4 + 3) &&
          m.second !== marble,
        "Choose a different second marble",
      );
      moveMarble(s, m.second!, 7 - first);
    }
  } else {
    const steps = rank === 4 ? -4 : rank === 1 ? m.steps : rank;
    demand(
      rank !== 13 && (rank !== 1 || steps === 1 || steps === 11),
      "Choose a valid card action",
    );
    moveMarble(s, marble, steps!);
  }
}
export function jackOptions(s: GameState, player: number): Move[] {
  const options: Move[] = [],
    owner = controlledSeat(s, player);
  const attempt = (m: Move) => {
    try {
      jackMove(structuredClone(s), player, m);
      options.push(m);
    } catch {
      /* illegal candidate */
    }
  };
  s.hands[player].forEach((card, index) => {
    const rank = cardRank(card);
    for (let marble = owner * 4; marble < owner * 4 + 4; marble++) {
      if (rank === 11) {
        for (let target = 0; target < 16; target++)
          attempt({ card: index, marble, target });
      } else if (rank === 7) {
        attempt({ card: index, marble, split: 7 });
        for (let split = 1; split < 7; split++)
          for (let second = 0; second < 16; second++)
            attempt({ card: index, marble, split, second });
      } else {
        if (rank === 1 || rank === 13)
          attempt({ card: index, marble, steps: 0 });
        if (rank !== 13)
          attempt({ card: index, marble, steps: rank === 4 ? -4 : rank });
        if (rank === 1) attempt({ card: index, marble, steps: 11 });
      }
    }
  });
  return options;
}
export function applyMove(
  key: GameKey,
  input: GameState,
  player: number,
  m: Move,
  random = secureRandom,
  now = Date.now(),
): GameState {
  demand(!input.result, "This match is finished");
  if (input.extra) {
    demand(Number.isInteger(player) && player >= 0 && player < seatsFor(key), "Join the match first");
    const copy = structuredClone(input);
    extraApply(key, copy, player, m, random, now);
    return copy;
  }
  demand(player === input.turn, "It is not your turn");
  const s = structuredClone(input);
  if (key === "chess") {
    const c = chessPosition(s);
    demand(
      typeof m.from === "string" &&
        typeof m.to === "string" &&
        (m.promotion === undefined ||
          ["q", "r", "b", "n"].includes(m.promotion)),
      "Choose a legal chess move",
    );
    const move = (() => {
      try {
        return c.move({
          from: m.from!,
          to: m.to!,
          promotion: m.promotion || "q",
        });
      } catch {
        // The library's own message quotes the raw request, which is not for players.
        throw new Error("That move is not legal in this position");
      }
    })();
    s.moves.push(move.san);
    s.lastMove = { from: move.from, to: move.to };
    s.turn = 1 - player;
    if (c.isCheckmate()) win(s, [player], "Checkmate");
    else if (c.isDraw())
      win(
        s,
        [],
        "Draw — " +
          (c.isStalemate()
            ? "stalemate"
            : c.isThreefoldRepetition()
              ? "threefold repetition"
              : c.isInsufficientMaterial()
                ? "insufficient material"
                : "fifty-move rule"),
      );
  } else if (key === "tictactoe" || key === "connect4") {
    let cell = m.cell;
    demand(
      integer(cell, 0, key === "tictactoe" ? 8 : 6),
      "Select a valid position",
    );
    if (key === "connect4") {
      cell = -1;
      for (let r = 5; r >= 0; r--)
        if (s.board[r * 7 + m.cell!] === -1) {
          cell = r * 7 + m.cell!;
          break;
        }
    }
    demand(cell! >= 0 && s.board[cell!] === -1, "That position is occupied");
    s.board[cell!] = player;
    s.last = { cell: cell! };
    s.turn = 1 - player;
    const winner = lineWinner(
      s.board,
      key === "tictactoe" ? 3 : 6,
      key === "tictactoe" ? 3 : 7,
      key === "tictactoe" ? 3 : 4,
    );
    if (winner !== null)
      win(
        s,
        [winner],
        key === "tictactoe" ? "Three in a row" : "Four connected",
      );
    else if (!s.board.includes(-1)) win(s, [], "Draw");
  } else if (key === "reversi") {
    const flips = reversiFlips(s.board, m.cell!, player);
    demand(flips.length, "Choose a highlighted legal square");
    s.board[m.cell!] = player;
    flips.forEach((i) => (s.board[i] = player));
    s.last = { cell: m.cell!, also: flips };
    const hasMove = (p: number) =>
      s.board.some((_, i) => reversiFlips(s.board, i, p).length);
    s.turn = hasMove(1 - player) ? 1 - player : player;
    if (!hasMove(0) && !hasMove(1)) {
      const a = s.board.filter((x) => x === 0).length,
        b = s.board.filter((x) => x === 1).length;
      win(s, a === b ? [] : [a > b ? 0 : 1], `Final discs ${a}–${b}`);
    }
  } else if (key === "dots") {
    demand(
      integer(m.cell, 0, 23) && s.edges[m.cell!] === -1,
      "Choose an unused edge",
    );
    s.edges[m.cell!] = player;
    let taken = 0;
    const closed: number[] = [];
    for (let b = 0; b < 9; b++)
      if (s.boxes[b] === -1 && boxEdges(b).every((e) => s.edges[e] !== -1)) {
        s.boxes[b] = player;
        closed.push(b);
        taken++;
      }
    s.last = { cell: m.cell!, also: closed };
    if (!taken) s.turn = 1 - player;
    if (!s.boxes.includes(-1)) {
      const a = s.boxes.filter((x) => x === 0).length;
      win(s, [a > 4 ? 0 : 1], `Boxes ${a}–${9 - a}`);
    }
  } else if (key === "jackaroo") {
    demand(
      integer(m.card, 0, 3) && m.card! < s.hands[player].length,
      "Choose a card",
    );
    if (m.discard)
      demand(
        jackOptions(s, player).length === 0,
        "A legal move is available; you cannot discard",
      );
    else jackMove(s, player, m);
    s.discarded.push(s.hands[player].splice(m.card!, 1)[0]);
    for (let team = 0; team < 2; team++)
      if (allHome(s, team) && allHome(s, team + 2))
        win(
          s,
          [team, team + 2],
          `Team ${team + 1} brings all eight marbles home`,
        );
    if (!s.result) {
      if (s.hands.every((h) => !h.length)) deal(s, random);
      else {
        do {
          s.turn = (s.turn + 1) % 4;
        } while (!s.hands[s.turn].length);
      }
    }
  } else throw new Error("Unknown game");
  return s;
}
export function publicState(
  key: GameKey,
  s: GameState,
  player: number,
  running: boolean,
) {
  if (s.extra) return extraPublic(key, s, player, running);
  const { hands, deck, discarded, ...safe } = s;
  const c = key === "chess" ? chessPosition(s) : null;
  return {
    ...safe,
    hand: player >= 0 ? hands[player] || [] : [],
    handCounts: hands.map((h) => h.length),
    deckCount: deck.length,
    lastCard: discarded.at(-1) ?? null,
    fen: c?.fen(),
    check: c?.isCheck() ?? false,
    chessBoard: c
      ?.board()
      .flat()
      .map((p) => (p ? `${p.color}${p.type}` : null)),
    legal:
      running && player === s.turn
        ? key === "chess"
          ? c!
              .moves({ verbose: true })
              .map((m) => ({ from: m.from, to: m.to, promotion: m.promotion }))
          : key === "jackaroo"
            ? jackOptions(s, player)
            : key === "reversi"
              ? s.board.flatMap((_, cell) =>
                  reversiFlips(s.board, cell, player).length ? [{ cell }] : [],
                )
              : []
        : [],
  };
}
