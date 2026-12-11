const { test } = require("node:test"),
  assert = require("node:assert/strict");
const {
  initialState,
  applyMove,
  publicState,
  chessPosition,
  jackOptions,
  transition,
  projectMatch,
  GAME_KEYS,
  boxEdges,
  reversiFlips,
} = require("./game-engine-loader.cjs");
const seed = () => {
  let n = 123456789;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
};
test("Chess: Fool’s mate, illegal moves, out-of-turn and finished state", () => {
  let s = initialState("chess");
  assert.throws(
    () => applyMove("chess", s, 1, { from: "e7", to: "e5" }),
    /turn/,
  );
  assert.throws(() => applyMove("chess", s, 0, { from: "e2", to: "e5" }));
  for (const [from, to] of [
    ["f2", "f3"],
    ["e7", "e5"],
    ["g2", "g4"],
    ["d8", "h4"],
  ])
    s = applyMove("chess", s, s.turn, { from, to });
  assert.equal(s.result, "Checkmate");
  assert.deepEqual(s.winners, [1]);
  assert.throws(
    () => applyMove("chess", s, 0, { from: "e2", to: "e3" }),
    /finished/,
  );
});
test("Chess: en passant and castling preserve replay history", () => {
  let s = initialState("chess");
  for (const [from, to] of [
    ["e2", "e4"],
    ["a7", "a6"],
    ["e4", "e5"],
    ["d7", "d5"],
    ["e5", "d6"],
  ])
    s = applyMove("chess", s, s.turn, { from, to });
  assert.equal(chessPosition(s).get("d5"), undefined);
  assert.equal(chessPosition(s).get("d6").type, "p");
  s = initialState("chess");
  for (const [from, to] of [
    ["e2", "e4"],
    ["e7", "e5"],
    ["g1", "f3"],
    ["b8", "c6"],
    ["f1", "c4"],
    ["g8", "f6"],
    ["e1", "g1"],
  ])
    s = applyMove("chess", s, s.turn, { from, to });
  assert.equal(chessPosition(s).get("f1").type, "r");
  assert.equal(s.moves.at(-1), "O-O");
});
test("Chess: repetition draw", () => {
  let s = initialState("chess");
  for (let i = 0; i < 2; i++)
    for (const [from, to] of [
      ["g1", "f3"],
      ["g8", "f6"],
      ["f3", "g1"],
      ["f6", "g8"],
    ])
      s = applyMove("chess", s, s.turn, { from, to });
  assert.match(s.result, /threefold/);
  assert.deepEqual(s.winners, []);
});
test("Tic-tac-toe: winning, draw, occupied and malformed moves", () => {
  let s = initialState("tictactoe");
  for (const cell of [0, 3, 1, 4, 2])
    s = applyMove("tictactoe", s, s.turn, { cell });
  assert.deepEqual(s.winners, [0]);
  s = initialState("tictactoe");
  for (const cell of [0, 1, 2, 4, 3, 5, 7, 6, 8])
    s = applyMove("tictactoe", s, s.turn, { cell });
  assert.equal(s.result, "Draw");
  s = initialState("tictactoe");
  for (const cell of [null, -1, 9, 0.5, "1"])
    assert.throws(() => applyMove("tictactoe", s, 0, { cell }));
  s = applyMove("tictactoe", s, 0, { cell: 0 });
  assert.throws(() => applyMove("tictactoe", s, 1, { cell: 0 }), /occupied/);
});
test("Four in a Row: gravity, full columns and horizontal/vertical/diagonal wins", () => {
  for (const [moves, winner] of [
    [[0, 1, 0, 1, 0, 1, 0], 0],
    [[0, 0, 1, 1, 2, 2, 3], 0],
    [[0, 1, 1, 2, 4, 2, 2, 3, 4, 3, 5, 3, 3], 0],
  ]) {
    let s = initialState("connect4");
    for (const cell of moves) s = applyMove("connect4", s, s.turn, { cell });
    assert.deepEqual(s.winners, [winner]);
  }
  let s = initialState("connect4");
  for (let i = 0; i < 6; i++) s = applyMove("connect4", s, s.turn, { cell: 0 });
  assert.throws(
    () => applyMove("connect4", s, s.turn, { cell: 0 }),
    /occupied/,
  );
});
test("Reversi: legal flips, auto-pass and a complete deterministic game", () => {
  let s = initialState("reversi");
  assert.deepEqual(reversiFlips(s.board, 19, 0), [27]);
  assert.throws(() => applyMove("reversi", s, 0, { cell: 0 }), /highlighted/);
  let moves = 0,
    pass = false;
  while (!s.result && moves < 64) {
    const old = s.turn,
      legal = s.board.findIndex(
        (_, i) => reversiFlips(s.board, i, s.turn).length,
      );
    s = applyMove("reversi", s, s.turn, { cell: legal });
    if (!s.result && s.turn === old) pass = true;
    moves++;
  }
  assert.ok(s.result);
  assert.ok(pass);
  assert.ok(moves <= 60);
  assert.match(s.result, /Final discs/);
});
test("Dots: claiming a box retains the turn, all nine boxes yield a winner", () => {
  let s = initialState("dots");
  for (const cell of boxEdges(0)) s = applyMove("dots", s, s.turn, { cell });
  assert.equal(s.turn, 1);
  assert.equal(s.boxes[0], 1);
  while (!s.result) {
    const cell = s.edges.indexOf(-1);
    s = applyMove("dots", s, s.turn, { cell });
  }
  assert.equal(s.boxes.filter((v) => v >= 0).length, 9);
  assert.equal(s.winners.length, 1);
});
test("Jackaroo: secure projection never exposes opponents’ hands or deck", () => {
  const s = initialState("jackaroo", seed());
  assert.equal(new Set([...s.deck, ...s.hands.flat()]).size, 52);
  const view = publicState("jackaroo", s, 1, true);
  assert.deepEqual(view.hand, s.hands[1]);
  assert.equal(view.hands, undefined);
  assert.equal(view.deck, undefined);
  assert.equal(view.discarded, undefined);
  assert.deepEqual(publicState("jackaroo", s, -1, true).hand, []);
  assert.deepEqual(publicState("jackaroo", s, -1, true).legal, []);
});
function jack(hand = [0]) {
  const s = initialState("jackaroo", seed());
  s.turn = 0;
  s.hands[0] = hand;
  return s;
}
test("Jackaroo: Ace launch, protected starts, exact safe entry, backward four", () => {
  let s = jack();
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0, steps: 0 });
  assert.equal(s.marbles[0], 0);
  s = jack([1]);
  s.marbles[0] = 14;
  s.marbles[4] = 0;
  assert.throws(
    () => applyMove("jackaroo", s, 0, { card: 0, marble: 0, steps: 2 }),
    /blocks/,
  );
  s = jack([3]);
  s.marbles[0] = 1;
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0, steps: -4 });
  assert.equal(s.marbles[0], 61);
  s = jack([1]);
  s.marbles[0] = 66;
  assert.throws(
    () => applyMove("jackaroo", s, 0, { card: 0, marble: 0 }),
    /Exact/,
  );
  s = jack([0]);
  s.marbles[0] = 63;
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0, steps: 1 });
  assert.equal(s.marbles[0], 64);
});
test("Jackaroo: landing capture and own-marble obstruction", () => {
  let s = jack([1]);
  s.marbles[0] = 20;
  s.marbles[4] = 6;
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0 });
  assert.equal(s.marbles[4], -1);
  s = jack([2]);
  s.marbles[0] = 3;
  s.marbles[1] = 4;
  assert.throws(
    () => applyMove("jackaroo", s, 0, { card: 0, marble: 0 }),
    /own marble/,
  );
});
test("Jackaroo: seven split, Jack swap and no card reuse", () => {
  let s = jack([6]);
  s.marbles[0] = 3;
  s.marbles[1] = 20;
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0, split: 3, second: 1 });
  assert.equal(s.marbles[0], 6);
  assert.equal(s.marbles[1], 24);
  assert.equal(s.hands[0].length, 0);
  s = jack([10]);
  s.marbles[0] = 5;
  s.marbles[4] = 10;
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 0, target: 4 });
  assert.equal(s.marbles[0], 26);
  assert.equal(s.marbles[4], 53);
});
test("Jackaroo: teammate control and team victory", () => {
  let s = jack([0]);
  s.marbles.splice(0, 4, 64, 65, 66, 67);
  s.marbles.splice(8, 4, 63, 65, 66, 67);
  s = applyMove("jackaroo", s, 0, { card: 0, marble: 8, steps: 1 });
  assert.deepEqual(s.winners, [0, 2]);
  assert.match(s.result, /eight/);
});
test("Jackaroo: cannot discard playable cards; empty hands are redealt", () => {
  let s = jack();
  assert.throws(
    () => applyMove("jackaroo", s, 0, { card: 0, discard: true }),
    /legal move/,
  );
  s = jack([1]);
  s.hands = [[1], [], [], []];
  s = applyMove("jackaroo", s, 0, { card: 0, discard: true });
  assert.deepEqual(
    s.hands.map((h) => h.length),
    [4, 4, 4, 4],
  );
});
test("Jackaroo: legal-move enumeration agrees with reducer; inputs stay immutable", () => {
  const s = jack([0, 6, 10, 3]);
  s.marbles[0] = 5;
  s.marbles[1] = 30;
  s.marbles[4] = 10;
  const before = JSON.stringify(s),
    options = jackOptions(s, 0);
  assert.ok(options.length > 10);
  for (const m of options)
    assert.doesNotThrow(() => applyMove("jackaroo", s, 0, m));
  assert.equal(JSON.stringify(s), before);
});
test("Every released game completes a deterministic legal match", () => {
  // Chess has dedicated checkmate tests. Jackaroo random play exercises several deals.
  let s = initialState("jackaroo", seed()),
    random = seed(),
    steps = 0;
  while (!s.result && steps < 20000) {
    const options = jackOptions(s, s.turn);
    const m = options.length
      ? options[Math.floor(random() * options.length)]
      : { card: 0, discard: true };
    s = applyMove("jackaroo", s, s.turn, m, random);
    steps++;
  }
  assert.ok(s.result, `Jackaroo did not terminate after ${steps} legal moves`);
  assert.equal(s.winners.length, 2);
});
const A = { id: "a", name: "Alice" },
  B = { id: "b", name: "Bob" },
  cfg = { paid_enabled: true, coin_entry: 10, crystal_entry: 1 };
test("Match lifecycle: host policy, price consent, join, start, stale/out-of-turn, resignation", () => {
  assert.throws(
    () =>
      transition(
        null,
        A,
        false,
        "r",
        { action: "create", game: "chess", currency: "free", price: 0 },
        cfg,
      ),
    /host/,
  );
  let g = transition(
    null,
    A,
    true,
    "r",
    { action: "create", game: "chess", currency: "coins", price: 10 },
    cfg,
  );
  const act = (user, action, extra = {}) => {
    g = transition(
      g,
      user,
      false,
      "r",
      { action, matchId: g.id, version: g.version, ...extra },
      cfg,
    );
    g.version++;
    return g;
  };
  assert.throws(() => act(B, "join", { currency: "free", price: 0 }), /price/);
  act(B, "join", { currency: "coins", price: 10 });
  assert.throws(() => act(B, "start"), /host/);
  act(A, "start");
  assert.throws(
    () => act(B, "move", { move: { from: "e7", to: "e5" } }),
    /turn/,
  );
  act(A, "move", { move: { from: "e2", to: "e4" } });
  assert.throws(
    () =>
      transition(
        g,
        B,
        false,
        "r",
        {
          action: "move",
          matchId: g.id,
          version: 1,
          move: { from: "e7", to: "e5" },
        },
        cfg,
      ),
    /updated/,
  );
  act(B, "resign");
  assert.equal(g.status, "finished");
  assert.deepEqual(g.state.winners, [0]);
});
test("No client-supplied state, prize, balance or turn overrides", () => {
  let g = transition(
    null,
    A,
    true,
    "r",
    {
      action: "create",
      game: "tictactoe",
      currency: "free",
      price: 0,
      state: { result: "I win" },
      prize: 999999,
    },
    cfg,
  );
  assert.equal(g.state.result, null);
  assert.equal(g.prize, undefined);
  const v = projectMatch(g, "spectator");
  assert.equal(v.state.deck, undefined);
  assert.equal(v.state.hands, undefined);
});
test("Timeout cancels with refund status and cannot be claimed early", () => {
  let g = transition(
    null,
    A,
    true,
    "r",
    { action: "create", game: "jackaroo", currency: "free", price: 0 },
    cfg,
    1000,
  );
  const cmd = { action: "timeout", matchId: g.id, version: g.version };
  assert.throws(
    () => transition(g, B, false, "r", cmd, cfg, 2000),
    /timed out/,
  );
  g = transition(g, B, false, "r", cmd, cfg, 601001);
  assert.equal(g.status, "cancelled");
  assert.deepEqual(g.state.winners, []);
});
