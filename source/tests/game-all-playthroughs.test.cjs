const test = require("node:test");
const assert = require("node:assert/strict");
const { transition, projectMatch, GAME_KEYS, seatsFor, canRebase } = require("./game-engine-loader.cjs");
const shots = {
  pool: require("./fixtures/pool-complete-match.json"),
  carrom: require("./fixtures/carrom-complete-match.json"),
};
const room = "bf34a82f-aa95-4652-8509-1118b568d6be";
const settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 };
const free = { currency: "free", price: 0 };
const reload = (value) => JSON.parse(JSON.stringify(value));
function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
}

// Exercise the room command boundary, including the version and timestamp
// advanced by the database. Reload both sides over JSON, just like reconnects.
function openTable(t, key) {
  const rand = randomStream(673);
  t.mock.method(globalThis.crypto, "getRandomValues", (arr) => {
    for (let i = 0; i < arr.length; i++) arr[i] = rand();
    return arr;
  });
  const seats = seatsFor(key);
  const players = Array.from({ length: seats + 1 }, (_, i) => ({
    id: crypto.randomUUID(),
    name: "Player " + (i + 1),
  }));
  let g = null,
    beforePersistence,
    now = Date.UTC(2026, 1, 1);
  function issue(p, cmd) {
    return transition(
      g,
      players[p],
      p === 0,
      room,
      reload({ matchId: g?.id, version: g?.version, ...cmd }),
      settings,
      now,
    );
  }
  function save(p, cmd) {
    const next = issue(p, cmd);
    next.version = (g?.version || 0) + 1;
    next.updated_at = new Date(now).toISOString();
    beforePersistence = next;
    g = reload(next);
    now += 500;
  }
  function view(p) {
    return reload(projectMatch(g, players[p].id)).state;
  }
  function reconnect() {
    for (let p = 0; p <= seats; p++) {
      const current = view(p);
      assert.deepEqual(
        reload(projectMatch(beforePersistence, players[p].id)),
        reload(projectMatch(g, players[p].id)),
      );
      assert.equal(current.extra?.secret, undefined);
      assert.equal(current.deck, undefined);
      assert.equal(current.hands, undefined);
      if (p === seats) {
        assert.deepEqual(current.hand, []);
        assert.deepEqual(current.legal, []);
      }
    }
  }
  save(0, { action: "create", game: key, ...free });
  assert.throws(() => issue(0, { action: "start" }), /Fill all seats/);
  for (let p = 1; p < seats; p++) save(p, { action: "join", ...free });
  assert.throws(() => issue(1, { action: "start" }), /Only the table host/);
  save(0, { action: "start" });
  if (key === "spy") now += 31000;
  assert.equal(g.status, "running");
  return {
    get match() {
      return g;
    },
    seats,
    issue,
    save,
    view,
    reconnect,
  };
}

function memoryMove({ board, extra: x }, seen) {
  board.forEach((v, i) => {
    if (v >= 0) seen[i] = v;
  });
  if (x.phase === "miss") return { action: "continue" };
  const free = (i) => x.owners[i] < 0 && !x.revealed.includes(i);
  const [first] = x.revealed;
  const pair = board.findIndex(
    (_, i) =>
      free(i) &&
      seen[i] !== undefined &&
      (first === undefined
        ? seen.some((v, j) => j !== i && free(j) && v === seen[i])
        : seen[i] === seen[first]),
  );
  return { cell: pair >= 0 ? pair : board.findIndex((_, i) => free(i) && seen[i] === undefined) };
}
const stroke = {
  action: "stroke",
  points: [
    [20, 10],
    [30, 40],
  ],
  colour: "#263A37",
  width: 8,
};
function choose(key, n, table, rand, seen) {
  const turn = table.match.state.turn;
  let p = turn;
  if (key === "spy") p = n;
  if (key === "roulette" || (key === "seabattle" && n < 2)) p = n % 2;
  if (key === "draw") p = (turn + ((n % 5) % 4)) % 4;
  const state = table.view(p),
    x = state.extra;
  function pick() {
    switch (key) {
      case "chess": {
        const uci = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6", "h5f7"][n];
        return state.legal.find((m) => m.from + m.to === uci);
      }
      case "tictactoe":
        return { cell: [0, 4, 1, 8, 2][n] };
      case "connect4":
        return { cell: [0, 0, 1, 1, 2, 2, 3][n] };
      case "dots":
        return { cell: n };
      case "pool":
      case "carrom":
        return shots[key][n];
      case "draw":
        if (x.phase === "reveal") return { action: "next" };
        if (p === turn) return stroke;
        assert.equal(x.word, undefined);
        // Use the drawer's public prompt as a scripted correct guess.
        return { action: "guess", text: table.view(turn).extra.word };
      case "spy":
        return { action: "vote", target: p === 1 ? 2 : 1 };
      case "roulette":
        return { choice: 37 + p };
      case "seabattle":
        if (x.phase === "setup")
          return { path: [0, 1, 2, 3, 16, 17, 18, 32, 33, 48, 49].map((i) => i + 8 * p) };
        return { cell: x.owners.slice(p * 64, (p + 1) * 64).indexOf(-1) };
      case "memory":
        return memoryMove(state, seen);
      case "mines":
        return { cell: x.owners.indexOf(-1) };
      case "dice":
        if (!x.dice.length) return { action: "roll", held: [] };
        if (x.active === 0) return { action: "roll", held: [0, 1] };
        return { action: "score", choice: x.choices.slice(p * 13, (p + 1) * 13).indexOf(-1) };
      case "greedy":
        return { action: x.active > 0 ? "bank" : "spin" };
      case "spades":
        if (x.phase === "bid") return { choice: 3 };
        break;
      case "jackaroo":
        if (!state.legal.length) return { card: 0, discard: true };
        break;
    }
    return state.legal[rand() % state.legal.length];
  }
  const input = pick();
  assert.ok(input, `${key} stalled at ${n} (${x?.phase})`);
  return [p, { action: "move", move: { ...input, round: x?.round } }];
}

for (const key of GAME_KEYS)
  test(`${key} · complete room match with reconnects`, (t) => {
    const table = openTable(t, key),
      rand = randomStream(191),
      seen = [];
    let n = 0;
    table.reconnect();
    while (table.match.status === "running" && n < 4000) {
      const [p, cmd] = choose(key, n, table, rand, seen);
      const g = table.match;
      if (n === 0) {
        assert.throws(() => table.issue(table.seats, cmd), /Join the table/);
        assert.throws(
          () => table.issue(p, { ...cmd, version: g.version - 1, move: { ...cmd.move, round: 0 } }),
          /Game updated/,
        );
        if (!["draw", "spy", "roulette", "seabattle"].includes(key)) {
          assert.throws(() => table.issue((p + 1) % table.seats, cmd), /turn/i);
        }
      }
      if (n === 1 && ["draw", "spy", "roulette", "seabattle"].includes(key)) {
        // The second participant sent their input before receiving the first.
        cmd.version = g.version - 1;
        assert.ok(canRebase(g, { ...cmd, matchId: g.id }));
      }
      const before = JSON.stringify(g);
      table.save(p, cmd);
      assert.ok(JSON.stringify(g) === before, "Previous version mutated");
      n++;
      if (n === 1) table.reconnect();
    }
    const g = table.match;
    assert.equal(g.status, "finished", `${key} did not finish in ${n} moves`);
    assert.ok(n > 1 && g.state.result);
    assert.ok(g.state.winners.every((i) => Number.isInteger(i) && i >= 0 && i < table.seats));
    assert.equal(new Set(g.state.winners).size, g.state.winners.length);
    if (shots[key]) assert.equal(n, shots[key].length);
    if (key === "pool") {
      assert.equal(g.state.result, "Eight ball pocketed in the called pocket");
      assert.deepEqual(g.state.winners, [0]);
    }
    if (key === "chess") assert.equal(g.state.result, "Checkmate");
    table.reconnect();
    assert.throws(() => table.issue(0, { action: "move", move: {} }), /finished/);
    t.diagnostic(`${n} moves · ${g.state.result}`);
  });

test("Draw · a dense canvas and multilingual guesses fit the 64 KiB game commit", (t) => {
  const table = openTable(t, "draw");
  const points = Array.from({ length: 64 }, (_, i) => [1000 - i, 1000 - (i % 4)]);
  for (let i = 0; i < 80; i++) {
    table.save(0, { action: "move", move: { ...stroke, points } });
    assert.deepEqual(table.match.state.extra.strokes.at(-1).points, points);
  }
  for (let i = 0; i < 20; i++)
    table.save(1 + (i % 3), { action: "move", move: { action: "guess", text: "遊".repeat(50) } });
  const x = table.match.state.extra;
  assert.equal(x.strokes.length, 80);
  for (const s of x.strokes) {
    assert.deepEqual(s.points[0], points[0]);
    assert.deepEqual(s.points.at(-1), points.at(-1));
  }
  // JSONB inserts a space after commas and colons. Overcount separators
  // inside strings for a conservative bound on octet_length(p_next::text).
  const bytes = Buffer.byteLength(JSON.stringify(table.match).replace(/([,:])/g, "$1 "));
  t.diagnostic(`At most ${bytes} bytes`);
  assert.ok(bytes <= 65536, `${bytes} bytes exceeds the game commit limit`);
  for (let p = 1; p < 4; p++)
    table.save(p, { action: "move", move: { action: "guess", text: table.view(0).extra.word } });
  table.save(0, { action: "move", move: { action: "next" } });
  assert.equal(table.match.state.extra.round, 2);
  assert.deepEqual(table.match.state.extra.strokes, []);
});

test("Draw · truncation never sends half an emoji to PostgreSQL JSONB", (t) => {
  const table = openTable(t, "draw");
  table.save(1, { action: "move", move: { action: "guess", text: "a" + "🙂".repeat(25) } });
  assert.doesNotMatch(table.match.state.extra.guesses[0].text, /[\ud800-\udfff]/u);
});

test("Spy · a blank guess cannot concede the match", (t) => {
  const table = openTable(t, "spy");
  const spy = table.match.players.findIndex((_, p) => table.view(p).extra.role === "Spy");
  assert.throws(
    () => table.issue(spy, { action: "move", move: { action: "guess", text: "   " } }),
    /Enter a guess/,
  );
  const word = table.view((spy + 1) % 4).extra.word;
  table.save(spy, { action: "move", move: { action: "guess", text: word } });
  assert.equal(table.match.status, "finished");
  assert.deepEqual(table.match.state.winners, [spy]);
});
