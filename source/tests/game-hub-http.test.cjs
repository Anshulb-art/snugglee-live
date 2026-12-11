const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript");
const engine = require("./game-engine-loader.cjs");
test("Edge handler rebases a simultaneous drawing guess without dropping the other guess or revealing the word", async () => {
  const ids = [
      "10000000-0000-4000-8000-000000000021",
      "10000000-0000-4000-8000-000000000022",
      "10000000-0000-4000-8000-000000000023",
      "10000000-0000-4000-8000-000000000024",
    ],
    room = "30000000-0000-4000-8000-000000000021";
  let match = {
      id: crypto.randomUUID(),
      room_id: room,
      host_id: ids[0],
      game_key: "draw",
      currency: "free",
      price: 0,
      status: "running",
      players: ids.map((id, i) => ({ id, name: "Player " + i })),
      state: engine.initialState("draw"),
      version: 1,
      updated_at: new Date().toISOString(),
    },
    handler,
    commits = 0,
    request;
  const settings = { paid_enabled: true, coin_entry: 10, crystal_entry: 1 },
    seen = new Set();
  const service = {
    rpc: async (name, args) => {
      if (name === "game_hub_load")
        return {
          data: {
            match: structuredClone(match),
            settings,
            canHost: false,
            repeated: seen.has(args.p_request),
          },
          error: null,
        };
      assert.equal(name, "game_hub_commit");
      commits++;
      if (commits === 1) {
        match.state = engine.applyMove("draw", match.state, 2, {
          action: "guess",
          text: "train",
        });
        match.version++;
        return { error: { message: "Game updated. Refresh and try again." } };
      }
      assert.equal(args.p_version, 2);
      match = { ...args.p_next, version: 3 };
      seen.add(args.p_request);
      return { data: structuredClone(match), error: null };
    },
  };
  const http = {
    headers: {},
    json: (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    readBody: (r) => r.json(),
    requestUser: async () => ({
      user: { id: ids[1] },
      client: {
        from: () => ({
          select: () => ({
            eq: () => ({
              single: async () => ({ data: { display_name: "Player 1" } }),
            }),
          }),
        }),
      },
    }),
    serviceClient: () => service,
  };
  const code = ts.transpileModule(
    fs.readFileSync("supabase/functions/game-hub/index.ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  new Function("require", "exports", "Deno", code)(
    (id) => (id.endsWith("http.ts") ? http : engine),
    {},
    { serve: (fn) => (handler = fn) },
  );
  const body = {
    roomId: room,
    action: "move",
    matchId: match.id,
    version: 1,
    requestId: crypto.randomUUID(),
    move: { round: 1, action: "guess", text: "umbrella" },
  };
  request = () =>
    new Request("https://example.invalid/game-hub", {
      method: "POST",
      body: JSON.stringify(body),
    });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(
    result.match.state.extra.guesses.map((g) => g.player),
    [2, 1],
  );
  assert.equal(result.match.state.extra.word, undefined);
  assert.equal(result.match.state.extra.secret, undefined);
  assert.ok(result.serverTime);
  await handler(request());
  assert.equal(commits, 2, "duplicate request must not commit twice");
});
