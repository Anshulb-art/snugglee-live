import type { GameState, Move } from "./game-rules.ts";
import type { ExtraState } from "../../../shared/game-types.ts";
export const need = (ok: unknown, text: string) => {
  if (!ok) throw Error(text);
};
export const int = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && Number(n) >= min && Number(n) <= max;
export function shuffled<T>(values: T[], random: () => number): T[] {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export function finish(s: GameState, winners: number[], result: string) {
  s.winners = winners;
  s.result = result;
}
export function scoreFinish(s: GameState, low = false) {
  const scores = s.extra!.scores,
    best = low ? Math.min(...scores) : Math.max(...scores);
  const tied = scores.flatMap((n, i) => (n === best ? [i] : []));
  finish(
    s,
    tied.length === scores.length ? [] : tied,
    `Final score: ${scores.join(" · ")}`,
  );
}
export function extraState(seats: number): ExtraState {
  return {
    phase: "play",
    round: 1,
    scores: Array(seats).fill(0),
    counters: Array(seats).fill(0),
    dice: [],
    held: [],
    chain: [],
    ends: [],
    positions: [],
    pieces: [],
    frames: [],
    shot: 0,
    queen: -1,
    cover: -1,
    strokes: [],
    guesses: [],
    deadline: 0,
    revealed: [],
    owners: [],
    active: -1,
    history: [],
    choices: [],
    last: -1,
    trick: [],
    secret: { word: "", spy: -1, layout: [], votes: [] },
  };
}
export function sameMove(a: Move, b: Move) {
  return [
    "cell",
    "from",
    "to",
    "action",
    "side",
    "card",
    "marble",
    "choice",
  ].every((k) => a[k as keyof Move] === b[k as keyof Move]);
}

