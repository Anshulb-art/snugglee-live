import type { GameKey, GameState, Move } from "./game-rules.ts";
import type { Stroke } from "../../../shared/game-types.ts";
import {
  need,
  int,
  shuffled,
  seq,
  finish,
  scoreFinish,
} from "./game-common.ts";

const WORDS = [
  "sunflower",
  "bicycle",
  "lighthouse",
  "elephant",
  "umbrella",
  "guitar",
  "snowman",
  "volcano",
  "butterfly",
  "rocket",
  "sandcastle",
  "penguin",
  "waterfall",
  "airplane",
  "rainbow",
  "octopus",
  "pineapple",
  "telescope",
  "suitcase",
  "dinosaur",
  "campfire",
  "jellyfish",
  "windmill",
  "crocodile",
  "headphones",
  "skateboard",
  "coconut",
  "sunglasses",
  "teapot",
  "fireworks",
  "mermaid",
  "compass",
  "fountain",
  "helicopter",
  "scarecrow",
  "parachute",
  "dolphin",
  "mushroom",
  "hammock",
  "spaceship",
];
const LOCATIONS = [
  "airport",
  "hospital",
  "school",
  "restaurant",
  "beach",
  "cinema",
  "library",
  "train station",
  "supermarket",
  "museum",
  "hotel",
  "zoo",
  "gym",
  "farm",
  "cruise ship",
  "space station",
  "bakery",
  "police station",
  "amusement park",
  "swimming pool",
];
const COLOURS = [
  "#263A37",
  "#B84343",
  "#3A73A5",
  "#488662",
  "#C19D46",
  "#855BA2",
];
const clean = (v: unknown, max: number) =>
  typeof v === "string"
    ? v
        .trim()
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, max)
        // JSONB rejects lone surrogates, including an emoji split by slice.
        .replace(/[\ud800-\udfff]/gu, "")
    : "";
const normal = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");

// Both commit RPCs cap the whole JSONB match at 64 KiB. At 14 bytes per
// [1000, 1000] sample, 3,250 points leave room for all guesses and metadata.
// Only thin older long lines. The latest stays exact for client acknowledgement.
function fitCanvas(strokes: Stroke[]) {
  let count = strokes.reduce((sum, line) => sum + line.points.length, 0);
  for (let i = 0; count > 3250 && i < strokes.length - 1; i++) {
    const points = strokes[i].points;
    if (points.length <= 40) continue;
    // The client samples along arc length. Retain both endpoints.
    strokes[i].points = Array.from(
      { length: 40 },
      (_, n) => points[Math.round((n * (points.length - 1)) / 39)],
    );
    count -= points.length - 40;
  }
}
function drawRound(s: GameState, random: () => number, now: number) {
  const x = s.extra!;
  s.turn = (x.round - 1) % 4;
  x.secret.word = WORDS[Math.floor(random() * WORDS.length)];
  x.strokes = [];
  x.guesses = [];
  x.revealed = [];
  x.counters = [0, 0, 0, 0];
  x.phase = "draw";
  x.deadline = now + 120000;
}
export function partyInitial(
  key: GameKey,
  s: GameState,
  random: () => number,
  now: number,
) {
  const x = s.extra!;
  if (key === "draw") drawRound(s, random, now);
  if (key === "spy") {
    x.secret.word = LOCATIONS[Math.floor(random() * LOCATIONS.length)];
    x.secret.spy = Math.floor(random() * 4);
    x.secret.votes = Array(4).fill(-1);
    x.phase = "discuss";
    x.deadline = now + 180000;
  }
  if (key === "memory") {
    x.secret.layout = [shuffled([...seq(12), ...seq(12)], random)];
    x.owners = Array(24).fill(-1);
  }
  if (key === "mines") {
    x.secret.layout = [shuffled(seq(64), random).slice(0, 10)];
    x.owners = Array(64).fill(-1);
    s.board = Array(64).fill(-1);
  }
  if (key === "dice") {
    x.choices = Array(26).fill(-1);
    x.phase = "roll";
  }
  if (key === "fruit") {
    s.board = seq(36).map(() => Math.floor(random() * 6));
    stabiliseFruit(s, random, false);
  }
  if (key === "greedy") {
    x.phase = "spin";
    x.active = 0;
  }
  if (key === "roulette") {
    x.phase = "pick";
    x.choices = [-1, -1];
  }
}
// How long the word stays on screen before anyone at the table may move on.
const REVEAL_MS = 6000;
function drawEnd(s: GameState, now: number) {
  const x = s.extra!;
  x.phase = "reveal";
  // The drawer may continue at once. After this moment any seated player may,
  // so a drawer who has stepped away cannot hold up the other three.
  x.deadline = now + REVEAL_MS;
  x.history = [`Round ${x.round}: ${x.secret.word}`, ...x.history].slice(0, 8);
  if (x.round === 8) scoreFinish(s);
}
function matches(board: number[]) {
  const cells = new Set<number>();
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 6; c++)
      for (const step of [1, 6]) {
        if ((step === 1 && c > 3) || (step === 6 && r > 3)) continue;
        const i = r * 6 + c;
        if (board[i] === board[i + step] && board[i] === board[i + step * 2]) {
          cells.add(i);
          cells.add(i + step);
          cells.add(i + step * 2);
        }
      }
  return cells;
}
function stabiliseFruit(s: GameState, random: () => number, score: boolean) {
  let cascades = 0,
    total = 0;
  while (matches(s.board).size && cascades < 30) {
    const cells = matches(s.board);
    total += cells.size * 10;
    cascades++;
    for (let c = 0; c < 6; c++) {
      const remaining = seq(6)
        .map((r) => r * 6 + c)
        .filter((i) => !cells.has(i))
        .map((i) => s.board[i]);
      while (remaining.length < 6) remaining.unshift(Math.floor(random() * 6));
      for (let r = 0; r < 6; r++) s.board[r * 6 + c] = remaining[r];
    }
  }
  if (matches(s.board).size || !fruitLegal(s).length) {
    // Bounded deterministic fallback with a known legal swap. Prevents pathological RNG loops.
    s.board = seq(36).map((i) => (Math.floor(i / 6) + (i % 6)) % 6);
    s.board[0] = 0;
    s.board[1] = 1;
    s.board[2] = 0;
    s.board[7] = 0;
  }
  if (score) s.extra!.scores[s.turn] += total;
}
export function fruitLegal(s: GameState): Move[] {
  const moves: Move[] = [];
  for (let i = 0; i < 36; i++)
    for (const j of [i % 6 < 5 ? i + 1 : -1, i + 6 < 36 ? i + 6 : -1]) {
      if (j < 0 || s.board[i] === s.board[j]) continue;
      const b = [...s.board];
      [b[i], b[j]] = [b[j], b[i]];
      if (matches(b).size) moves.push({ cell: i, target: j });
    }
  return moves;
}
export function diceScore(dice: number[], category: number) {
  const counts = seq(6).map((i) => dice.filter((d) => d === i + 1).length),
    sum = dice.reduce((a, b) => a + b, 0);
  if (category < 6) return counts[category] * (category + 1);
  if (category === 6) return counts.some((n) => n >= 3) ? sum : 0;
  if (category === 7) return counts.some((n) => n >= 4) ? sum : 0;
  if (category === 8) return counts.includes(3) && counts.includes(2) ? 25 : 0;
  if (category === 9)
    return [0, 1, 2].some((i) => counts.slice(i, i + 4).every((n) => n > 0))
      ? 30
      : 0;
  if (category === 10)
    return [0, 1].some((i) => counts.slice(i, i + 5).every((n) => n > 0))
      ? 40
      : 0;
  if (category === 11) return counts.includes(5) ? 50 : 0;
  return sum;
}
// Settles Who's the Spy from the votes that are in. A player who has not voted
// abstains; a tie, or no votes at all, lets the spy escape.
function spyVerdict(s: GameState) {
  const x = s.extra!;
  const counts = seq(4).map(
      (i) => x.secret.votes.filter((v) => v === i).length,
    ),
    max = Math.max(...counts),
    accused = counts.flatMap((n, i) => (n === max ? [i] : []));
  const caught = max > 0 && accused.length === 1 && accused[0] === x.secret.spy;
  finish(
    s,
    caught ? seq(4).filter((i) => i !== x.secret.spy) : [x.secret.spy],
    `${caught ? "The spy was caught" : "The spy escaped"} · ${x.secret.word}`,
  );
}
export function partyApply(
  key: GameKey,
  s: GameState,
  p: number,
  m: Move,
  random: () => number,
  now: number,
) {
  const x = s.extra!;
  if (key === "draw") {
    if (m.action === "next") {
      need(
        x.phase === "reveal" && (p === s.turn || now >= x.deadline),
        "The drawer starts the next round",
      );
      x.round++;
      drawRound(s, random, now);
      return;
    }
    if (m.action === "end") {
      need(
        x.phase === "draw" && (now >= x.deadline || p === s.turn),
        "Only the drawer can end early",
      );
      drawEnd(s, now);
      return;
    }
    need(
      x.phase === "draw" && now < x.deadline,
      "Round ended; reveal the word",
    );
    if (m.action === "stroke") {
      need(p === s.turn, "Only the drawer can draw");
      need(
        x.strokes.length < 80 &&
          Array.isArray(m.points) &&
          m.points.length >= 2 &&
          m.points.length <= 64 &&
          m.points.every(
            (v) =>
              Array.isArray(v) &&
              v.length === 2 &&
              v.every((n) => int(n, 0, 1000)),
          ) &&
          COLOURS.includes(m.colour!) &&
          [4, 8, 14].includes(m.width!),
        "Invalid stroke or canvas full",
      );
      x.strokes.push({ points: m.points!, colour: m.colour!, width: m.width! });
      fitCanvas(x.strokes);
    } else if (m.action === "clear") {
      need(p === s.turn, "Only the drawer can clear");
      need(x.counters[p] < 8, "Canvas clear limit reached");
      x.counters[p]++;
      x.strokes = [];
    } else if (m.action === "guess") {
      need(
        p !== s.turn && !x.revealed.includes(p),
        "You cannot guess this round",
      );
      const text = clean(m.text, 50);
      need(
        text && ++x.counters[p] <= 20,
        "Enter a guess; maximum 20 per round",
      );
      const correct = normal(text) === normal(x.secret.word);
      x.guesses.push({ player: p, text: correct ? "Guessed correctly" : text });
      x.guesses = x.guesses.slice(-20);
      if (correct) {
        x.revealed.push(p);
        x.scores[p] += Math.max(25, 100 - x.revealed.length * 15);
        x.scores[s.turn] += 25;
      }
      if (x.revealed.length === 3) drawEnd(s, now);
    } else throw Error("Choose a drawing action");
    return;
  }
  if (key === "spy") {
    if (m.action === "guess") {
      need(
        p === x.secret.spy && x.phase === "discuss",
        "Only the spy can guess during discussion",
      );
      const text = clean(m.text, 50);
      need(text, "Enter a guess");
      const correct = normal(text) === normal(x.secret.word);
      finish(
        s,
        correct ? [p] : seq(4).filter((i) => i !== p),
        correct
          ? `Spy escaped · ${x.secret.word}`
          : `Spy guessed wrong · ${x.secret.word}`,
      );
      return;
    }
    if (m.action === "vote") {
      need(
        (x.phase === "discuss" || x.phase === "vote") &&
          now >= x.deadline - 150000,
        "Discuss for at least 30 seconds",
      );
      need(
        int(m.target, 0, 3) && m.target !== p && x.secret.votes[p] < 0,
        "Vote once for another player",
      );
      x.phase = "vote";
      x.secret.votes[p] = m.target!;
      x.counters[p] = 1;
      if (x.secret.votes.every((n) => n >= 0)) spyVerdict(s);
    } else if (m.action === "tally") {
      // Without this the table waits for four votes for ever when one player
      // has walked away. Once the discussion clock runs out, any seated player
      // may count the votes that are in.
      need(
        (x.phase === "discuss" || x.phase === "vote") && now >= x.deadline,
        "Voting stays open until the discussion time runs out",
      );
      spyVerdict(s);
    } else throw Error("Choose a vote or spy guess");
    return;
  }
  if (key === "roulette") {
    need(
      x.choices[p] === -1 && int(m.choice, 0, 38),
      "Choose once: number 0–36, red 37 or black 38",
    );
    x.choices[p] = m.choice!;
    if (x.choices.every((n) => n >= 0)) {
      const number = Math.floor(random() * 37),
        red = [
          1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
        ].includes(number);
      x.last = number;
      x.shot++;
      x.choices.forEach((choice, i) => {
        if (choice === number) x.scores[i] += 36;
        else if (number !== 0 && choice === (red ? 37 : 38)) x.scores[i] += 2;
      });
      x.history = [`Round ${x.round}: ${number}`, ...x.history].slice(0, 10);
      x.round++;
      if (x.round > 10) scoreFinish(s);
      else x.choices = [-1, -1];
    }
    return;
  }
  need(s.turn === p, "It is not your turn");
  if (key === "memory") {
    if (m.action === "continue") {
      need(x.phase === "miss", "Finish revealing two cards first");
      x.revealed = [];
      x.phase = "play";
      s.turn = 1 - p;
      return;
    }
    need(
      x.phase !== "miss" &&
        int(m.cell, 0, 23) &&
        x.owners[m.cell!] < 0 &&
        !x.revealed.includes(m.cell!),
      "Choose a face-down card",
    );
    x.revealed.push(m.cell!);
    if (x.revealed.length === 2) {
      if (
        x.secret.layout[0][x.revealed[0]] === x.secret.layout[0][x.revealed[1]]
      ) {
        for (const i of x.revealed) x.owners[i] = p;
        x.scores[p]++;
        x.revealed = [];
        if (x.owners.every((n) => n >= 0)) scoreFinish(s);
      } else x.phase = "miss";
    }
  } else if (key === "mines") {
    need(
      int(m.cell, 0, 63) && x.owners[m.cell!] === -1,
      "Choose an unrevealed square",
    );
    const cell = m.cell!,
      mine = x.secret.layout[0].includes(cell);
    x.owners[cell] = p;
    s.board[cell] = mine
      ? 9
      : x.secret.layout[0].filter(
          (i) =>
            Math.abs((i % 8) - (cell % 8)) <= 1 &&
            Math.abs(Math.floor(i / 8) - Math.floor(cell / 8)) <= 1,
        ).length;
    x.scores[p] += mine ? -3 : 1;
    s.turn = 1 - p;
    if (x.owners.filter((n) => n >= 0).length === 64) scoreFinish(s);
  } else if (key === "dice") {
    if (m.action === "roll") {
      need(x.active < 2, "Three rolls maximum; choose a score category");
      need(
        Array.isArray(m.held) &&
          m.held.length <= 5 &&
          new Set(m.held).size === m.held.length &&
          m.held.every((i) => int(i, 0, 4)) &&
          (x.dice.length === 5 || !m.held.length),
        "Choose valid dice to hold",
      );
      x.dice = seq(5).map((i) =>
        m.held!.includes(i) ? x.dice[i] : 1 + Math.floor(random() * 6),
      );
      x.active++;
      x.phase = "score";
    } else {
      need(
        m.action === "score" &&
          x.dice.length === 5 &&
          int(m.choice, 0, 12) &&
          x.choices[p * 13 + m.choice!] === -1,
        "Choose an unused score category",
      );
      x.choices[p * 13 + m.choice!] = diceScore(x.dice, m.choice!);
      x.dice = [];
      x.active = -1;
      x.phase = "roll";
      s.turn = 1 - p;
      x.scores = [0, 1].map((i) => {
        const card = x.choices.slice(i * 13, i * 13 + 13),
          upper = card.slice(0, 6).reduce((a, b) => a + Math.max(0, b), 0);
        return (
          card.reduce((a, b) => a + Math.max(0, b), 0) + (upper >= 63 ? 35 : 0)
        );
      });
      if (x.choices.every((n) => n >= 0)) scoreFinish(s);
    }
  } else if (key === "fruit") {
    need(
      int(m.cell, 0, 35) &&
        int(m.target, 0, 35) &&
        fruitLegal(s).some(
          (v) =>
            (v.cell === m.cell && v.target === m.target) ||
            (v.cell === m.target && v.target === m.cell),
        ),
      "Swap adjacent fruit to match three or more",
    );
    [s.board[m.cell!], s.board[m.target!]] = [
      s.board[m.target!],
      s.board[m.cell!],
    ];
    stabiliseFruit(s, random, true);
    x.counters[p]++;
    s.turn = 1 - p;
    x.shot++;
    if (x.counters.every((n) => n === 15)) scoreFinish(s);
  } else if (key === "greedy") {
    if (m.action === "bank") {
      need(x.active > 0, "Spin before banking");
      x.scores[p] += x.active;
      x.active = 0;
      x.counters[p]++;
      s.turn = 1 - p;
    } else {
      need(m.action === "spin", "Spin or bank the round points");
      const segments = [0, 10, 20, 30, 0, 40, 20, 60];
      x.last = Math.floor(random() * 8);
      x.shot++;
      if (segments[x.last] === 0) {
        x.active = 0;
        x.counters[p]++;
        s.turn = 1 - p;
      } else {
        x.active += segments[x.last];
        if (x.active >= 500) {
          x.scores[p] += x.active;
          x.active = 0;
          x.counters[p]++;
          s.turn = 1 - p;
        }
      }
    }
    if (x.counters.every((n) => n >= 5)) scoreFinish(s);
  }
}
