import type { GameKey, GameState, Move } from "./game-rules.ts";
import {
  need,
  int,
  shuffled,
  seq,
  finish,
  scoreFinish,
  sameMove,
} from "./game-common.ts";

// Double-six tiles have stable IDs, independent of a player's private hand order.
export const DOMINOES = seq(7).flatMap((a) =>
  seq(7 - a).map((b) => [a, a + b]),
);
export const SNAKES: Record<number, number> = {
  4: 14,
  9: 31,
  20: 38,
  28: 84,
  40: 59,
  51: 67,
  63: 81,
  71: 91,
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  99: 78,
};
export const ludoCell = (player: number, pos: number) =>
  (player * 13 + pos) % 52;
export const ludoSafe = (cell: number) =>
  [0, 8, 13, 21, 26, 34, 39, 47].includes(cell);
function checkerMoves(s: GameState, p: number, only = -1): Move[] {
  const quiet: Move[] = [],
    jumps: Move[] = [];
  s.board.forEach((piece, from) => {
    if (piece < 0 || piece % 2 !== p || (only >= 0 && only !== from)) return;
    const row = Math.floor(from / 8),
      col = from % 8;
    for (const dr of piece >= 2 ? [-1, 1] : [p === 0 ? -1 : 1])
      for (const dc of [-1, 1]) {
        const r = row + dr,
          c = col + dc,
          mid = r * 8 + c;
        if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        if (s.board[mid] === -1 && only < 0)
          quiet.push({ from: String(from), to: String(mid) });
        const rr = r + dr,
          cc = c + dc;
        if (
          s.board[mid] >= 0 &&
          s.board[mid] % 2 !== p &&
          rr >= 0 &&
          rr < 8 &&
          cc >= 0 &&
          cc < 8 &&
          s.board[rr * 8 + cc] === -1
        )
          jumps.push({ from: String(from), to: String(rr * 8 + cc) });
      }
  });
  return jumps.length ? jumps : quiet;
}
export function tableInitial(key: GameKey, s: GameState, random: () => number) {
  const x = s.extra!;
  if (key === "checkers")
    s.board = seq(64).map((i) =>
      (Math.floor(i / 8) + (i % 8)) % 2 === 0
        ? -1
        : i < 24
          ? 1
          : i >= 40
            ? 0
            : -1,
    );
  if (key === "mancala")
    s.board = seq(14).map((i) => (i === 6 || i === 13 ? 0 : 4));
  if (key === "ludo") {
    x.positions = Array(16).fill(-1);
    x.phase = "roll";
  }
  if (key === "snakes") {
    x.positions = [0, 0];
    x.phase = "roll";
  }
  if (key === "dominoes") {
    s.deck = shuffled(seq(28), random);
    s.hands = [s.deck.splice(0, 7), s.deck.splice(0, 7)];
  }
  if (key === "crazy8") {
    s.deck = shuffled(seq(52), random);
    s.hands = [s.deck.splice(0, 7), s.deck.splice(0, 7)];
    const index = s.deck.findIndex((c) => c % 13 !== 7);
    s.discarded = s.deck.splice(index, 1);
    x.active = Math.floor(s.discarded[0] / 13);
  }
  if (key === "seabattle") {
    x.phase = "setup";
    x.secret.layout = [[], []];
    x.owners = Array(128).fill(-1);
  }
  if (key === "hearts" || key === "spades") {
    s.deck = shuffled(seq(52), random);
    s.hands = seq(4).map(() => s.deck.splice(0, 13).sort((a, b) => a - b));
    x.choices = Array(4).fill(-1);
    x.active = 0;
    if (key === "hearts")
      s.turn = s.hands.findIndex((h) => h.includes(26)); // two of clubs
    else x.phase = "bid";
  }
}
export function tableLegal(key: GameKey, s: GameState, p: number): Move[] {
  const x = s.extra!;
  if (key === "checkers") return checkerMoves(s, p, x.active);
  if (key === "mancala")
    return seq(6)
      .map((i) => i + p * 7)
      .filter((i) => s.board[i] > 0)
      .map((cell) => ({ cell }));
  if (key === "ludo") {
    if (x.phase === "roll") return [{ action: "roll" }];
    return seq(4)
      .map((i) => p * 4 + i)
      .filter(
        (i) =>
          x.positions[i] < 56 &&
          (x.positions[i] < 0
            ? x.dice[0] === 6
            : x.positions[i] + x.dice[0] <= 56),
      )
      .map((marble) => ({ marble }));
  }
  if (key === "snakes") return [{ action: "roll" }];
  if (key === "dominoes") {
    const moves: Move[] = [];
    s.hands[p].forEach((id, card) => {
      const tile = DOMINOES[id];
      for (const side of [0, 1])
        if (!x.ends.length || tile.includes(x.ends[side]))
          moves.push({ card, side });
    });
    return moves.length ? moves : [{ action: s.deck.length ? "draw" : "pass" }];
  }
  if (key === "crazy8") {
    const moves: Move[] = [];
    s.hands[p].forEach((c, card) => {
      if (c % 13 === 7)
        for (let choice = 0; choice < 4; choice++) moves.push({ card, choice });
      else if (
        Math.floor(c / 13) === x.active ||
        c % 13 === s.discarded.at(-1)! % 13
      )
        moves.push({ card });
    });
    if (!moves.length)
      moves.push({
        action: s.deck.length || s.discarded.length > 1 ? "draw" : "pass",
      });
    return moves;
  }
  if (key === "hearts" || key === "spades") {
    if (x.phase === "bid") return seq(14).map((choice) => ({ choice }));
    const lead = x.trick.length ? Math.floor(x.trick[0].card / 13) : -1;
    let cards = s.hands[p].map((c, card) => ({ c, card }));
    if (lead >= 0 && cards.some(({ c }) => Math.floor(c / 13) === lead))
      cards = cards.filter(({ c }) => Math.floor(c / 13) === lead);
    else if (lead < 0) {
      if (key === "hearts" && x.round === 1)
        cards = cards.filter(({ c }) => c === 26);
      else if (
        !x.active &&
        cards.some(({ c }) => Math.floor(c / 13) !== (key === "spades" ? 0 : 1))
      )
        cards = cards.filter(
          ({ c }) => Math.floor(c / 13) !== (key === "spades" ? 0 : 1),
        );
    }
    if (
      key === "hearts" &&
      x.round === 1 &&
      lead >= 0 &&
      cards.some(({ c }) => Math.floor(c / 13) !== 1 && c !== 10)
    )
      cards = cards.filter(({ c }) => Math.floor(c / 13) !== 1 && c !== 10);
    return cards.map(({ card }) => ({ card }));
  }
  return [];
}
export function tableApply(
  key: GameKey,
  s: GameState,
  p: number,
  m: Move,
  random: () => number,
) {
  const x = s.extra!;
  if (key === "seabattle" && x.phase === "setup") {
    need(x.secret.layout[p].length === 0, "Your fleet is already locked");
    need(
      Array.isArray(m.path) &&
        m.path.length === 11 &&
        m.path.every((c) => int(c, 0, 63)) &&
        new Set(m.path).size === 11,
      "Place four non-overlapping ships: 4, 3, 2, 2 squares",
    );
    let start = 0;
    for (const size of [4, 3, 2, 2]) {
      const cells = m.path!.slice(start, start + size).sort((a, b) => a - b);
      start += size;
      need(
        cells.every(
          (c, i) =>
            !i ||
            c === cells[i - 1] + 8 ||
            (c === cells[i - 1] + 1 &&
              Math.floor(c / 8) === Math.floor(cells[0] / 8)),
        ) &&
          cells.every((c, i) => !i || c - cells[i - 1] === cells[1] - cells[0]),
        "Ships must be straight and continuous",
      );
    }
    x.secret.layout[p] = [...m.path!];
    x.counters[p] = 1;
    if (x.counters.every(Boolean)) {
      x.phase = "play";
      s.turn = 0;
    }
    return;
  }
  need(s.turn === p, "It is not your turn");
  if (key === "seabattle") {
    need(
      int(m.cell, 0, 63) && x.owners[p * 64 + m.cell!] === -1,
      "Choose an untried square",
    );
    const hit = x.secret.layout[1 - p].includes(m.cell!);
    x.owners[p * 64 + m.cell!] = hit ? 1 : 0;
    if (hit) x.scores[p]++;
    x.last = m.cell!;
    s.turn = 1 - p;
    if (x.scores[p] === 11) finish(s, [p], "Entire opposing fleet sunk");
    return;
  }
  need(
    tableLegal(key, s, p).some((v) => sameMove(v, m)),
    "Choose a legal move",
  );
  if (key === "checkers") {
    const from = Number(m.from),
      to = Number(m.to),
      piece = s.board[from];
    const jumped = Math.abs(Math.floor(from / 8) - Math.floor(to / 8)) === 2;
    s.board[from] = -1;
    s.board[to] = piece;
    if (jumped) {
      s.board[
        ((Math.floor(from / 8) + Math.floor(to / 8)) / 2) * 8 +
          ((from % 8) + (to % 8)) / 2
      ] = -1;
      x.counters[0] = 0;
    } else x.counters[0]++;
    const crowned = piece < 2 && (p === 0 ? to < 8 : to >= 56);
    if (crowned) {
      s.board[to] += 2;
      x.counters[0] = 0;
    }
    x.active = jumped && !crowned && checkerMoves(s, p, to).length ? to : -1;
    if (x.active < 0) s.turn = 1 - p;
    if (!checkerMoves(s, s.turn, x.active).length)
      finish(s, [p], "No opposing legal move");
    else if (x.counters[0] >= 80)
      finish(s, [], "Draw after 80 moves without capture or promotion");
  } else if (key === "mancala") {
    let cell = m.cell!,
      seeds = s.board[cell];
    s.board[cell] = 0;
    while (seeds) {
      cell = (cell + 1) % 14;
      if (cell === (p === 0 ? 13 : 6)) continue;
      s.board[cell]++;
      seeds--;
    }
    const store = p === 0 ? 6 : 13,
      own = cell >= p * 7 && cell < p * 7 + 6;
    if (own && s.board[cell] === 1 && s.board[12 - cell] > 0) {
      s.board[store] += 1 + s.board[12 - cell];
      s.board[cell] = s.board[12 - cell] = 0;
    }
    if (cell !== store) s.turn = 1 - p;
    if (
      [0, 1].some((i) => s.board.slice(i * 7, i * 7 + 6).every((n) => n === 0))
    ) {
      for (let i = 0; i < 2; i++)
        for (let j = i * 7; j < i * 7 + 6; j++) {
          s.board[i * 7 + 6] += s.board[j];
          s.board[j] = 0;
        }
      x.scores = [s.board[6], s.board[13]];
      scoreFinish(s);
    }
  } else if (key === "snakes") {
    const die = 1 + Math.floor(random() * 6);
    x.dice = [die];
    const end = x.positions[p] + die;
    if (end <= 100) x.positions[p] = SNAKES[end] ?? end;
    if (x.positions[p] === 100) finish(s, [p], "Reached square 100");
    s.turn = 1 - p;
  } else if (key === "ludo") {
    if (m.action === "roll") {
      x.dice = [1 + Math.floor(random() * 6)];
      x.phase = "move";
      x.counters[p] = x.dice[0] === 6 ? x.counters[p] + 1 : 0;
      if (x.counters[p] === 3 || !tableLegal(key, s, p).length) {
        x.phase = "roll";
        x.counters[p] = 0;
        s.turn = (p + 1) % 4;
      }
    } else {
      const id = m.marble!;
      x.positions[id] = x.positions[id] < 0 ? 0 : x.positions[id] + x.dice[0];
      let captured = false;
      if (x.positions[id] < 51) {
        const cell = ludoCell(p, x.positions[id]);
        if (!ludoSafe(cell))
          x.positions.forEach((pos, j) => {
            if (
              Math.floor(j / 4) !== p &&
              pos >= 0 &&
              pos < 51 &&
              ludoCell(Math.floor(j / 4), pos) === cell
            ) {
              x.positions[j] = -1;
              captured = true;
            }
          });
      }
      x.scores[p] = x.positions
        .slice(p * 4, p * 4 + 4)
        .filter((v) => v === 56).length;
      if (x.scores[p] === 4) finish(s, [p], "All four tokens home");
      if (x.dice[0] !== 6 && !captured && x.positions[id] !== 56) {
        s.turn = (p + 1) % 4;
        x.counters[p] = 0;
      }
      x.phase = "roll";
    }
  } else if (key === "dominoes") {
    if (m.action === "draw") s.hands[p].push(s.deck.pop()!);
    else if (m.action === "pass") {
      s.turn = 1 - p;
      x.active++;
      if (x.active >= 1) {
        x.scores = s.hands.map((h) =>
          h.reduce((n, id) => n + DOMINOES[id][0] + DOMINOES[id][1], 0),
        );
        scoreFinish(s, true);
      }
    } else {
      const tile = [...DOMINOES[s.hands[p].splice(m.card!, 1)[0]]];
      x.active = -1;
      if (!x.ends.length) {
        x.chain.push(tile);
        x.ends = [...tile];
      } else if (m.side === 0) {
        if (tile[1] !== x.ends[0]) tile.reverse();
        x.chain.unshift(tile);
        x.ends[0] = tile[0];
      } else {
        if (tile[0] !== x.ends[1]) tile.reverse();
        x.chain.push(tile);
        x.ends[1] = tile[1];
      }
      if (!s.hands[p].length) finish(s, [p], "All dominoes played");
      s.turn = 1 - p;
    }
  } else if (key === "crazy8") {
    if (m.action === "draw") {
      if (!s.deck.length) {
        const top = s.discarded.pop()!;
        s.deck = shuffled(s.discarded, random);
        s.discarded = [top];
      }
      s.hands[p].push(s.deck.pop()!);
      s.turn = 1 - p;
      x.counters[0] = 0;
    } else if (m.action === "pass") {
      s.turn = 1 - p;
      if (++x.counters[0] >= 2) {
        x.scores = s.hands.map((h) => h.length);
        scoreFinish(s, true);
      }
    } else {
      const card = s.hands[p].splice(m.card!, 1)[0];
      s.discarded.push(card);
      x.active = card % 13 === 7 ? m.choice! : Math.floor(card / 13);
      x.counters[0] = 0;
      if (!s.hands[p].length) finish(s, [p], "All cards played");
      s.turn = 1 - p;
    }
  } else if (key === "hearts" || key === "spades") {
    if (x.phase === "bid") {
      x.choices[p] = m.choice!;
      s.turn = (p + 1) % 4;
      if (x.choices.every((n) => n >= 0)) x.phase = "play";
      return;
    }
    const card = s.hands[p].splice(m.card!, 1)[0];
    x.trick.push({ player: p, card });
    if (Math.floor(card / 13) === (key === "spades" ? 0 : 1)) x.active = 1;
    s.turn = (p + 1) % 4;
    if (x.trick.length === 4) {
      const lead = Math.floor(x.trick[0].card / 13);
      const value = (c: number) =>
        (key === "spades" && c < 13
          ? 100
          : Math.floor(c / 13) === lead
            ? 50
            : 0) +
        (c % 13);
      const winner = x.trick.reduce((a, b) =>
        value(b.card) > value(a.card) ? b : a,
      ).player;
      if (key === "hearts")
        x.scores[winner] += x.trick.reduce(
          (n, v) =>
            n + (Math.floor(v.card / 13) === 1 ? 1 : v.card === 10 ? 13 : 0),
          0,
        );
      else x.counters[winner]++;
      x.history = [`Trick ${x.round}: seat ${winner + 1}`, ...x.history].slice(
        0,
        13,
      );
      s.discarded.push(...x.trick.map((v) => v.card));
      x.trick = [];
      x.round++;
      s.turn = winner;
      if (s.hands.every((h) => !h.length)) {
        if (key === "hearts") {
          const moon = x.scores.indexOf(26);
          if (moon >= 0) x.scores = seq(4).map((i) => (i === moon ? 0 : 26));
          scoreFinish(s, true);
        } else {
          for (const team of [0, 1]) {
            const members = [team, team + 2],
              bid = members.reduce((n, i) => n + x.choices[i], 0),
              won = members.reduce((n, i) => n + x.counters[i], 0);
            let score = won >= bid ? bid * 10 + won - bid : -bid * 10;
            for (const i of members)
              if (x.choices[i] === 0) score += x.counters[i] === 0 ? 100 : -100;
            for (const i of members) x.scores[i] = score;
          }
          scoreFinish(s);
        }
      }
    }
  }
}

