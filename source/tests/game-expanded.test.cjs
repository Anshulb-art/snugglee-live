const { test } = require("node:test"),
  assert = require("node:assert/strict");
const {
  initialState,
  applyMove,
  publicState,
  seatsFor,
  GAME_KEYS,
  transition,
  projectMatch,
} = require("./game-engine-loader.cjs");
function rng(seed = 12345) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const move = (key, s, m, p = s.turn, r = rng(), now = Date.now()) =>
  applyMove(key, s, p, m, r, now);
const legal = (key, s, p = s.turn) => publicState(key, s, p, true).legal;

test("all 25 released table initialisations project without server secrets", () => {
  assert.equal(GAME_KEYS.length, 25);
  for (const key of GAME_KEYS) {
    const s = initialState(key, rng());
    for (const p of [
      -1,
      ...Array.from({ length: seatsFor(key) }, (_, i) => i),
    ]) {
      const projected = publicState(key, s, p, true),
        json = JSON.stringify(projected);
      for (const name of [
        '"secret"',
        '"layout"',
        '"hands"',
        '"deck"',
        '"discarded"',
        '"votes"',
      ])
        assert.ok(!json.includes(name), `${key} leaked ${name}`);
      if (p < 0) assert.deepEqual(projected.hand, []);
      if (key === "spy" && p !== s.extra.secret.spy && p >= 0)
        assert.ok(projected.extra.word);
      if (key === "spy" && p === s.extra.secret.spy)
        assert.equal(projected.extra.word, undefined);
    }
  }
});
test("Checkers enforces captures, multi-jumps and crowning ends the turn", () => {
  let s = initialState("checkers");
  s.board.fill(-1);
  s.board[42] = 0;
  s.board[35] = 1;
  s.board[21] = 1;
  s.board[7] = 1;
  assert.deepEqual(legal("checkers", s), [{ from: "42", to: "28" }]);
  assert.throws(() => move("checkers", s, { from: "42", to: "33" }), /legal/);
  s = move("checkers", s, { from: "42", to: "28" });
  assert.equal(s.turn, 0);
  assert.equal(s.extra.active, 28);
  s = move("checkers", s, { from: "28", to: "14" });
  assert.equal(s.turn, 1);
  assert.equal(s.board[21], -1);
  s = initialState("checkers");
  s.board.fill(-1);
  s.board[17] = 0;
  s.board[10] = 1;
  s.board[12] = 1;
  s = move("checkers", s, { from: "17", to: "3" });
  assert.equal(s.board[3], 2);
  assert.equal(s.turn, 1);
});
test("Mancala conserves stones and resolves a full game", () => {
  let s = initialState("mancala"),
    random = rng();
  s = move("mancala", s, { cell: 2 });
  assert.equal(s.turn, 0);
  assert.equal(s.board[6], 1);
  for (let n = 0; n < 500 && !s.result; n++) {
    const choices = legal("mancala", s);
    s = move("mancala", s, choices[Math.floor(random() * choices.length)]);
    assert.equal(
      s.board.reduce((a, b) => a + b, 0),
      48,
    );
  }
  assert.ok(s.result);
  assert.equal(
    s.extra.scores.reduce((a, b) => a + b, 0),
    48,
  );
});
test("Ludo launches, captures, protects safe squares and rejects overshoot", () => {
  let s = initialState("ludo");
  assert.throws(() => move("ludo", s, { marble: 0 }), /legal/);
  s = move("ludo", s, { action: "roll" }, 0, () => 0.99);
  s = move("ludo", s, { marble: 0 });
  assert.equal(s.extra.positions[0], 0);
  assert.equal(s.turn, 0);
  s.extra.positions[0] = 9;
  s.extra.positions[4] = 49;
  s.extra.phase = "move";
  s.extra.dice = [1];
  s = move("ludo", s, { marble: 0 });
  assert.equal(s.extra.positions[4], -1);
  assert.equal(s.turn, 0);
  s.extra.positions[0] = 55;
  s.extra.dice = [2];
  assert.ok(!legal("ludo", s).some((m) => m.marble === 0));
  s.extra.phase = "move";
  s.extra.dice = [1];
  s.extra.positions = [56, 56, 56, 55, ...s.extra.positions.slice(4)];
  s = move("ludo", s, { marble: 3 });
  assert.deepEqual(s.winners, [0]);
});
for (const key of [
  "checkers",
  "ludo",
  "snakes",
  "dominoes",
  "crazy8",
  "hearts",
  "spades",
  "fruit",
  "mines",
])
  test(`${key}: legal actions complete an actual match`, () => {
    const random = rng(673),
      before = initialState(key, random);
    let s = before;
    for (let n = 0; n < 12000 && !s.result; n++) {
      let choices = legal(key, s),
        m;
      if (key === "mines") m = { cell: s.extra.owners.findIndex((n) => n < 0) };
      else if (key === "spades" && s.extra.phase === "bid") m = { choice: 3 };
      else {
        assert.ok(choices.length, `${key} stalled at ${n}`);
        m = choices[Math.floor(random() * choices.length)];
      }
      const snap = JSON.stringify(s);
      s = move(key, s, m, s.turn, random);
      assert.equal(JSON.stringify(n === 0 ? before : JSON.parse(snap)), snap);
      assert.ok(JSON.stringify(s).length < 65536);
    }
    assert.ok(s.result, `${key} did not finish`);
    assert.throws(() => move(key, s, { action: "roll" }), /finished/);
  });
test("Dominoes keeps the visible chain connected as both ends grow", () => {
  let s = initialState("dominoes");
  s.hands = [[0, 1, 7], [27]];
  s.deck = [];
  s = move("dominoes", s, { card: 0, side: 0 });
  s.turn = 0;
  s = move("dominoes", s, { card: 0, side: 1 });
  assert.deepEqual(s.extra.chain, [
    [0, 0],
    [0, 1],
  ]);
  assert.deepEqual(s.extra.ends, [0, 1]);
});
test("Sea Battle validates private placement and wins only after eleven hits", () => {
  let s = initialState("seabattle");
  const a = [0, 1, 2, 3, 16, 17, 18, 32, 33, 48, 49],
    b = [8, 9, 10, 11, 24, 25, 26, 40, 41, 56, 57];
  assert.throws(
    () =>
      move("seabattle", s, { path: [0, 1, 2, 8, 16, 17, 18, 32, 33, 48, 49] }),
    /straight/,
  );
  s = move("seabattle", s, { path: a }, 0);
  s = move("seabattle", s, { path: b }, 1);
  assert.equal(s.extra.phase, "play");
  assert.deepEqual(publicState("seabattle", s, 0, true).extra.myFleet, a);
  assert.deepEqual(publicState("seabattle", s, -1, true).extra.myFleet, []);
  for (let i = 0; i < 11; i++) {
    s = move("seabattle", s, { cell: b[i] }, 0);
    if (!s.result) s = move("seabattle", s, { cell: 63 - i }, 1);
  }
  assert.deepEqual(s.winners, [0]);
});
test("Memory never exposes hidden faces and completes twelve pairs", () => {
  let s = initialState("memory", rng());
  assert.ok(publicState("memory", s, 0, true).board.every((n) => n === -1));
  for (let value = 0; value < 12; value++) {
    const ids = s.extra.secret.layout[0].flatMap((v, i) =>
      v === value ? [i] : [],
    );
    s = move("memory", s, { cell: ids[0] });
    assert.equal(publicState("memory", s, 1, true).board[ids[0]], value);
    s = move("memory", s, { cell: ids[1] });
  }
  assert.equal(s.extra.scores[0], 12);
  assert.deepEqual(s.winners, [0]);
});
test("Drawing: private word, real strokes, guesses, expiry and eight rounds", () => {
  const random = rng();
  let s = initialState("draw", random, 1000);
  for (let round = 1; round <= 8; round++) {
    const drawer = s.turn,
      word = s.extra.secret.word;
    assert.equal(
      publicState("draw", s, (drawer + 1) % 4, true).extra.word,
      undefined,
    );
    assert.throws(
      () =>
        move(
          "draw",
          s,
          {
            action: "stroke",
            points: [
              [1, 2],
              [2, 3],
            ],
            colour: "#263A37",
            width: 8,
          },
          (drawer + 1) % 4,
          random,
          1001,
        ),
      /drawer/,
    );
    s = move(
      "draw",
      s,
      {
        action: "stroke",
        points: [
          [1, 2],
          [200, 300],
        ],
        colour: "#263A37",
        width: 8,
      },
      drawer,
      random,
      1001,
    );
    assert.equal(publicState("draw", s, -1, true).extra.strokes.length, 1);
    for (let i = 1; i < 4; i++)
      s = move(
        "draw",
        s,
        { action: "guess", text: word },
        (drawer + i) % 4,
        random,
        1001,
      );
    assert.equal(s.extra.phase, "reveal");
    if (round < 8)
      s = move("draw", s, { action: "next" }, drawer, random, 1002);
  }
  assert.ok(s.result);
  assert.ok(s.extra.scores.every((n) => n > 0));
  s = initialState("draw", random, 0);
  assert.throws(
    () =>
      move("draw", s, { action: "guess", text: "hello" }, 1, random, 120001),
    /ended/,
  );
  s = move("draw", s, { action: "end" }, 1, random, 120001);
  assert.equal(s.extra.phase, "reveal");
});
test("Spy roles and sealed votes stay private, majority and ties resolve", () => {
  let s = initialState("spy", rng(), 0),
    spy = s.extra.secret.spy;
  assert.throws(
    () =>
      move(
        "spy",
        s,
        { action: "vote", target: (spy + 1) % 4 },
        spy,
        rng(),
        1000,
      ),
    /30 seconds/,
  );
  for (let p = 0; p < 4; p++) {
    s = move(
      "spy",
      s,
      { action: "vote", target: p === spy ? (p + 1) % 4 : spy },
      p,
      rng(),
      31000,
    );
    if (p < 3) {
      const v = publicState("spy", s, -1, true).extra;
      assert.equal(v.voteResults, undefined);
      assert.equal(v.spy, undefined);
    }
  }
  assert.deepEqual(
    s.winners,
    [0, 1, 2, 3].filter((p) => p !== spy),
  );
  assert.equal(publicState("spy", s, -1, false).extra.spy, spy);
});
test("Dice Party validates holds, scores full house and completes all categories", () => {
  let s = initialState("dice", rng());
  assert.throws(
    () => move("dice", s, { action: "roll", held: [0] }),
    /valid dice/,
  );
  const random = rng();
  for (let n = 0; n < 26; n++) {
    s = move("dice", s, { action: "roll", held: [] }, s.turn, random);
    s = move(
      "dice",
      s,
      { action: "score", choice: Math.floor(n / 2) },
      s.turn,
      random,
    );
  }
  assert.ok(s.result);
  assert.equal(s.extra.choices.filter((n) => n >= 0).length, 26);
  s = initialState("dice");
  s.extra.dice = [2, 2, 2, 5, 5];
  s = move("dice", s, { action: "score", choice: 8 });
  assert.equal(s.extra.scores[0], 25);
});
test("Greedy Wheel and Roulette finish with score points and private predictions", () => {
  let s = initialState("greedy");
  for (let n = 0; n < 10; n++) {
    s = move("greedy", s, { action: "spin" }, s.turn, () => 0.4);
    s = move("greedy", s, { action: "bank" });
  }
  assert.ok(s.result);
  s = initialState("roulette");
  for (let n = 0; n < 10; n++) {
    s = move("roulette", s, { choice: 0 }, 0, () => 0);
    assert.equal(publicState("roulette", s, 1, true).extra.choices[0], -2);
    assert.throws(() => move("roulette", s, { choice: 1 }, 0), /once/);
    s = move("roulette", s, { choice: 37 }, 1, () => 0);
  }
  assert.deepEqual(s.extra.scores, [360, 0]);
  assert.deepEqual(s.winners, [0]);
});
test("Carrom completes a full board from the initial rack using physical shots", () => {
  let s = initialState("carrom");
  const shots = require("./fixtures/carrom-complete-match.json");
  for (const shot of shots) {
    s = move("carrom", s, shot);
    assert.ok(JSON.stringify(s).length < 65536);
    assert.equal(s.extra.pieces.length, 19);
    assert.ok(
      s.extra.pieces.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y)),
    );
  }
  assert.ok(s.result);
  assert.deepEqual(s.winners, [1]);
  assert.deepEqual(s.extra.scores, [6, 9]);
  assert.equal(s.extra.queen, 1);
  assert.throws(() => move("carrom", s, shots[0]), /finished/);
});

test("Carrom requires the next shot to cover the queen and returns an uncovered queen", () => {
  const shot = { action: "shoot", position: 780, angle: 0, power: 0.05 };
  let s = initialState("carrom");
  s.extra.pieces[0].x = 60;
  s.extra.pieces[0].y = 60;
  s = move("carrom", s, shot);
  assert.equal(s.extra.cover, 0);
  assert.equal(s.extra.queen, -1);
  assert.equal(s.turn, 0);
  const missed = move("carrom", s, shot);
  assert.equal(missed.extra.cover, -1);
  assert.equal(missed.extra.pieces[0].pocketed, false);
  assert.equal(missed.turn, 1);
  s.extra.pieces.find((d) => d.owner === 0).x = 60;
  s.extra.pieces.find((d) => d.owner === 0).y = 60;
  const covered = move("carrom", s, shot);
  assert.equal(covered.extra.queen, 0);
  assert.equal(covered.extra.cover, -1);
  assert.equal(covered.extra.pieces[0].pocketed, true);
  assert.equal(covered.turn, 0);
});

test("Carrom uses deterministic physics, rejects forged inputs and bounds replay size", () => {
  const s = initialState("carrom"),
    a = move("carrom", s, {
      action: "shoot",
      position: 500,
      angle: 0,
      power: 1,
    }),
    b = move("carrom", s, {
      action: "shoot",
      position: 500,
      angle: 0,
      power: 1,
    });
  assert.deepEqual(a, b);
  assert.ok(a.extra.frames.length > 20);
  assert.ok(
    a.extra.pieces.some(
      (d, i) => d.x !== s.extra.pieces[i].x || d.y !== s.extra.pieces[i].y,
    ),
  );
  assert.ok(JSON.stringify(a).length < 65536);
  assert.equal(s.extra.shot, 0);
  assert.throws(
    () =>
      move("carrom", s, {
        action: "shoot",
        position: 500,
        angle: NaN,
        power: 1,
      }),
    /valid/,
  );
  assert.throws(
    () =>
      move("carrom", s, {
        action: "shoot",
        position: 500,
        angle: 0,
        power: 50,
      }),
    /valid/,
  );
});
test("same-round drawing actions can rebase, stale rounds and board moves cannot", () => {
  const settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 },
    players = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));
  const match = {
    id: "m",
    room_id: "r",
    host_id: "a",
    game_key: "draw",
    currency: "free",
    price: 0,
    status: "running",
    players,
    state: initialState("draw"),
    version: 9,
    updated_at: new Date().toISOString(),
  };
  const result = transition(
    match,
    players[1],
    false,
    "r",
    {
      action: "move",
      matchId: "m",
      version: 8,
      move: { round: 1, action: "guess", text: "hello" },
    },
    settings,
  );
  assert.equal(result.state.extra.guesses.length, 1);
  assert.throws(
    () =>
      transition(
        match,
        players[1],
        false,
        "r",
        {
          action: "move",
          matchId: "m",
          version: 8,
          move: { round: 0, action: "guess", text: "hello" },
        },
        settings,
      ),
    /updated/,
  );
});
