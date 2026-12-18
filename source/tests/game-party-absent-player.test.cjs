const test = require("node:test");
const assert = require("node:assert/strict");
const { transition, projectMatch } = require("./game-engine-loader.cjs");

// One player walking away must not freeze a four-player party table.
const room = "bf34a82f-aa95-4652-8509-1118b568d6be";
const settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 };
const free = { currency: "free", price: 0 };
const reload = (value) => JSON.parse(JSON.stringify(value));

function openTable(key) {
  const players = Array.from({ length: 5 }, (_, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i}`,
    name: "Player " + (i + 1),
  }));
  let g = null,
    now = Date.UTC(2026, 11, 17);
  const table = {
    get match() {
      return g;
    },
    get now() {
      return now;
    },
    wait(ms) {
      now += ms;
    },
    issue(p, cmd) {
      return transition(
        g,
        players[p],
        p === 0,
        room,
        reload({ matchId: g?.id, version: g?.version, ...cmd }),
        settings,
        now,
      );
    },
    // Mirrors the commit RPC: a new version and timestamp, reloaded over JSON.
    save(p, cmd) {
      const next = table.issue(p, cmd);
      next.version = (g?.version || 0) + 1;
      next.updated_at = new Date(now).toISOString();
      g = reload(next);
      now += 250;
    },
    move(p, move) {
      table.save(p, { action: "move", move: { ...move, round: g.state.extra.round } });
    },
    tryMove(p, move) {
      return () => table.issue(p, { action: "move", move: { ...move, round: g.state.extra.round } });
    },
    view(p) {
      return reload(projectMatch(g, players[p].id)).state;
    },
  };
  table.save(0, { action: "create", game: key, ...free });
  for (let p = 1; p < 4; p++) table.save(p, { action: "join", ...free });
  table.save(0, { action: "start" });
  return table;
}
const spyOf = (table) => [0, 1, 2, 3].find((p) => table.view(p).extra.role === "Spy");

test("Spy · votes can be counted once time is up, even if one player never votes", () => {
  const table = openTable("spy"),
    spy = spyOf(table),
    citizens = [0, 1, 2, 3].filter((p) => p !== spy),
    absent = citizens[2];
  table.wait(31000);
  for (const p of [spy, citizens[0], citizens[1]])
    table.move(p, { action: "vote", target: p === spy ? citizens[0] : spy });
  assert.equal(table.match.status, "running", "three votes do not settle a four-player table");
  // Counting early would let three players cut the fourth out of the vote.
  assert.throws(table.tryMove(citizens[0], { action: "tally" }), /until the discussion time runs out/);
  // Only seated players may settle the table.
  table.wait(180000);
  assert.throws(table.tryMove(4, { action: "tally" }), /Join the table/);
  assert.equal(table.view(absent).extra.myVote, -1);
  table.move(citizens[0], { action: "tally" });
  assert.equal(table.match.status, "finished");
  assert.match(table.match.state.result, /^The spy was caught · /);
  assert.deepEqual(table.match.state.winners, citizens);
  // The verdict reveals the same private details as a complete vote.
  const final = table.view(absent).extra;
  assert.equal(final.spy, spy);
  assert.equal(final.voteResults[absent], -1);
});

test("Spy · with no votes or a tied vote at the deadline the spy escapes", () => {
  const silent = openTable("spy"),
    spy = spyOf(silent);
  silent.wait(181000);
  silent.move((spy + 1) % 4, { action: "tally" });
  assert.equal(silent.match.status, "finished");
  assert.match(silent.match.state.result, /^The spy escaped · /);
  assert.deepEqual(silent.match.state.winners, [spy]);

  const tied = openTable("spy"),
    tiedSpy = spyOf(tied),
    others = [0, 1, 2, 3].filter((p) => p !== tiedSpy);
  tied.wait(31000);
  tied.move(others[0], { action: "vote", target: tiedSpy });
  tied.move(others[1], { action: "vote", target: others[2] });
  tied.wait(180000);
  tied.move(tiedSpy, { action: "tally" });
  assert.match(tied.match.state.result, /^The spy escaped · /);
  assert.deepEqual(tied.match.state.winners, [tiedSpy]);
});

test("Spy · a late vote is still accepted, and a full vote settles without a tally", () => {
  const table = openTable("spy"),
    spy = spyOf(table);
  table.wait(200000);
  for (const p of [0, 1, 2, 3]) {
    assert.equal(table.match.status, "running");
    table.move(p, { action: "vote", target: p === spy ? (spy + 1) % 4 : spy });
  }
  assert.equal(table.match.status, "finished");
  assert.match(table.match.state.result, /^The spy was caught · /);
  assert.throws(table.tryMove(0, { action: "tally" }), /finished/);
});

test("Draw · anyone seated can start the next round once the word has been shown", () => {
  const table = openTable("draw"),
    drawer = table.match.state.turn,
    guesser = (drawer + 1) % 4;
  table.move(drawer, { action: "end" });
  assert.equal(table.match.state.extra.phase, "reveal");
  // The word stays up for a moment before anyone else may move on.
  assert.throws(table.tryMove(guesser, { action: "next" }), /drawer starts the next round/);
  assert.ok(table.view(guesser).extra.deadline > table.now, "the reveal countdown is visible to players");
  table.wait(6000);
  assert.throws(table.tryMove(4, { action: "next" }), /Join the table/);
  table.move(guesser, { action: "next" });
  const x = table.match.state.extra;
  assert.equal(x.round, 2);
  assert.equal(x.phase, "draw");
  assert.equal(table.match.state.turn, 1, "the next drawer is chosen by round, not by who tapped");
  assert.ok(x.deadline - table.now > 110000, "the new round has its full drawing time");
  // A second tap from another player belongs to the old round and is refused.
  assert.throws(
    () => table.issue((guesser + 1) % 4, { action: "move", move: { action: "next", round: 1 } }),
    /Round ended|drawer starts the next round|The drawer/,
  );
});

test("Draw · the drawer can still continue immediately", () => {
  const table = openTable("draw"),
    drawer = table.match.state.turn;
  table.move(drawer, { action: "end" });
  table.move(drawer, { action: "next" });
  assert.equal(table.match.state.extra.round, 2);
});

test("Draw · a table whose drawers never return still reaches a result", () => {
  const table = openTable("draw");
  let rounds = 0;
  while (table.match.status === "running" && rounds < 20) {
    const x = table.match.state.extra,
      drawer = table.match.state.turn,
      other = (drawer + 1) % 4;
    if (x.phase === "draw") {
      // Nobody draws. After the round timer another player reveals the word.
      assert.throws(table.tryMove(other, { action: "end" }), /Only the drawer can end early/);
      table.wait(120000);
      table.move(other, { action: "end" });
    } else {
      table.wait(6000);
      table.move(other, { action: "next" });
    }
    rounds++;
  }
  assert.equal(table.match.status, "finished");
  assert.equal(table.match.state.extra.round, 8);
  assert.deepEqual(table.match.state.winners, [], "no points were scored, so nobody wins");
});
