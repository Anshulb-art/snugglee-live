const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { makeDatabase, asUser } = require("./database-harness.cjs");
const {
  transition,
  projectMatch,
  GAME_KEYS,
  seatsFor,
} = require("./game-engine-loader.cjs");
const A = "10000000-0000-4000-8000-000000000021",
  B = "10000000-0000-4000-8000-000000000022",
  C = "10000000-0000-4000-8000-000000000023",
  D = "10000000-0000-4000-8000-000000000024",
  R = "30000000-0000-4000-8000-000000000021";
async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  // Test the current released schema, including Pool and scoped room restrictions.
  if (!process.env.SNUGGLEE_TEST_DATABASE_URL) await db.exec(`create schema extensions;
    create function extensions.gen_salt(text,integer) returns text language sql as $$select 'test-salt'::text$$;
    create function extensions.crypt(text,text) returns text language sql as $$select 'test-hash'::text$$;`);
  for (const file of ['0005_profile_level_progress_details.sql','20260918200411_room_share_links.sql','20260918201612_live_room_control_system.sql'])
    await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',file),'utf8'));
  await db.exec(
    fs.readFileSync(
      path.join(
        __dirname,
        "../supabase/migrations/20260918161603_multiplayer_game_hub.sql",
      ),
      "utf8",
    ),
  );
  await db.exec(
    fs.readFileSync(
      path.join(
        __dirname,
        "../supabase/migrations/20260918170527_expanded_game_catalog.sql",
      ),
      "utf8",
    ),
  );
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260920221454_global_game_matchmaking.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260920223430_room_account_erasure_guard.sql'),'utf8'));
  assert.equal(
    (await db.query("select paid_enabled from private.game_hub_settings"))
      .rows[0].paid_enabled,
    true,
    "catalogue upgrade enables all requested entry modes",
  );
  // Exercise both the operator kill switch and enabled modes in independent tests.
  await db.exec("update private.game_hub_settings set paid_enabled=false");
  for (const [i, id] of [A, B, C, D].entries()) {
    await db.query("insert into auth.users(id)values($1)", [id]);
    await db.query(
      "insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)",
      [id, 101021 + i, "player" + i],
    );
    await db.query(
      "insert into public.wallets(user_id,coins,crystals)values($1,100,20)",
      [id],
    );
  }
  await db.query(
    "insert into public.rooms(id,created_by,name,is_live)values($1,$2,'Game hub test',true)",
    [R, A],
  );
  for (const user of [A, B, C])
    await db.query(
      "insert into public.room_members(room_id,user_id,room_role)values($1,$2,$3)",
      [R, user, user === A ? "host" : "listener"],
    );
  return db;
}
async function service(db, run) {
  await db.exec("set role service_role");
  try {
    return await run();
  } finally {
    await db.exec("reset role");
  }
}
async function load(db, user, request = null) {
  return service(
    db,
    async () =>
      (
        await db.query("select public.game_hub_load($1,$2,$3) as x", [
          R,
          user,
          request,
        ])
      ).rows[0].x,
  );
}
async function commit(db, user, request, old, next, action) {
  return service(
    db,
    async () =>
      (
        await db.query(
          "select public.game_hub_commit($1,$2,$3,$4,$5,$6,$7) as x",
          [
            R,
            user,
            request,
            old?.id || null,
            old?.version || null,
            action,
            next,
          ],
        )
      ).rows[0].x,
  );
}
async function send(
  db,
  user,
  action,
  body = {},
  request = crypto.randomUUID(),
) {
  const data = await load(db, user, request);
  if (data.repeated) return data.match;
  const old = data.match,
    next = transition(
      old,
      { id: user, name: user === A ? "Alice" : "Guest" },
      data.canHost,
      R,
      { action, matchId: old?.id, version: old?.version, ...body },
      data.settings,
    );
  return commit(db, user, request, old, next, action);
}
const balances = async (db) =>
  (
    await db.query(
      "select user_id,coins,crystals from public.wallets order by user_id",
    )
  ).rows;
test(
  "Game hub: private tables and service-only RPCs reject client access; banned/inactive members denied",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    for (const sql of [
      "select * from private.game_hub_matches",
      "select public.game_hub_sweep()",
      `select public.game_hub_load('${R}','${A}',null)`,
    ])
      await asUser(db, A, () =>
        assert.rejects(() => db.query(sql), /permission denied/),
      );
    await assert.rejects(() => load(db, D), /Join a live room/);
    await db.query(
      "insert into public.room_bans(room_id,user_id,blocked_by)values($1,$2,$3)",
      [R, B, A],
    );
    await assert.rejects(() => load(db, B), /blocked/);
    await db.query(
      "insert into public.account_controls(user_id,status)values($1,'suspended')",
      [C],
    );
    await assert.rejects(() => load(db, C), /unavailable/);
  },
);
test(
  "Game hub: free round is playable, reconnects exactly, stale moves rejected and duplicate move deduplicated",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    const before = await balances(db);
    let g = await send(db, A, "create", {
      game: "tictactoe",
      currency: "free",
      price: 0,
    });
    await send(db, B, "join", { currency: "free", price: 0 });
    g = await send(db, A, "start");
    const stale = structuredClone(g),
      request = crypto.randomUUID();
    g = await send(db, A, "move", { move: { cell: 0 } }, request);
    assert.equal(
      (await send(db, A, "move", { move: { cell: 0 } }, request)).version,
      g.version,
    );
    await assert.rejects(
      () => commit(db, B, crypto.randomUUID(), stale, stale, "move"),
      /Game updated/,
    );
    for (const [user, cell] of [
      [B, 3],
      [A, 1],
      [B, 4],
      [A, 2],
    ])
      g = await send(db, user, "move", { move: { cell } });
    assert.equal(g.status, "finished");
    assert.deepEqual(g.state.winners, [0]);
    assert.deepEqual((await load(db, B)).match, g);
    assert.deepEqual(await balances(db), before);
  },
);
test(
  "Game hub: paid modes gated, atomic capture, retry-safe start and cancellation refunds",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await assert.rejects(
      () =>
        send(db, A, "create", { game: "chess", currency: "coins", price: 10 }),
      /not enabled/,
    );
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    let g = await send(db, A, "create", {
      game: "chess",
      currency: "coins",
      price: 10,
    });
    await send(db, B, "join", { currency: "coins", price: 10 });
    assert.equal((await balances(db))[0].coins, 100);
    await db.query("update public.wallets set coins=0 where user_id=$1", [B]);
    await assert.rejects(() => send(db, A, "start"), /insufficient/);
    assert.equal((await balances(db))[0].coins, 100);
    assert.equal(
      (await db.query("select count(*)::int n from private.game_hub_entries"))
        .rows[0].n,
      0,
    );
    await db.query("update public.wallets set coins=100 where user_id=$1", [B]);
    const request = crypto.randomUUID();
    g = await send(db, A, "start", {}, request);
    await send(db, A, "start", {}, request);
    assert.deepEqual(
      (await balances(db)).slice(0, 2).map((w) => w.coins),
      [90, 90],
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.wallet_ledger where reason='game_entry'",
        )
      ).rows[0].n,
      2,
    );
    await send(db, A, "move", { move: { from: "e2", to: "e4" } });
    const cancel = crypto.randomUUID();
    await send(db, A, "cancel", {}, cancel);
    await send(db, A, "cancel", {}, cancel);
    assert.deepEqual(
      (await balances(db)).slice(0, 2).map((w) => w.coins),
      [100, 100],
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.wallet_ledger where reason='game_entry_refund'",
        )
      ).rows[0].n,
      2,
    );
  },
);
test(
  "Game hub: Crystals captured for four-player Jackaroo; hands private; room ending refunds",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    await db.query(
      "insert into public.room_members(room_id,user_id,room_role)values($1,$2,'listener')",
      [R, D],
    );
    await send(db, A, "create", {
      game: "jackaroo",
      currency: "crystals",
      price: 1,
    });
    for (const u of [B, C, D])
      await send(db, u, "join", { currency: "crystals", price: 1 });
    const g = await send(db, A, "start");
    assert.deepEqual(
      (await balances(db)).map((w) => w.crystals),
      [19, 19, 19, 19],
    );
    for (const u of [A, B, C, D]) {
      const p = projectMatch(g, u);
      assert.equal(p.state.hand.length, 4);
      assert.equal(p.state.hands, undefined);
      assert.equal(p.state.deck, undefined);
    }
    await db.query("update public.rooms set is_live=false where id=$1", [R]);
    assert.deepEqual(
      (await balances(db)).map((w) => w.crystals),
      [20, 20, 20, 20],
    );
    assert.equal(
      (
        await db.query(
          "select status from private.game_hub_matches where id=$1",
          [g.id],
        )
      ).rows[0].status,
      "cancelled",
    );
  },
);
test(
  "Game hub: start rechecks membership; timed-out entries automatically refunded once",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    await send(db, A, "create", {
      game: "reversi",
      currency: "coins",
      price: 10,
    });
    await send(db, B, "join", { currency: "coins", price: 10 });
    await db.query(
      "update public.room_members set last_seen_at=now()-interval '2 minutes' where user_id=$1",
      [B],
    );
    await assert.rejects(() => send(db, A, "start"), /Join a live room/);
    await db.query(
      "update public.room_members set last_seen_at=now() where user_id=$1",
      [B],
    );
    const g = await send(db, A, "start");
    await assert.rejects(() => send(db, B, "timeout"), /timed out/);
    await db.query(
      "update private.game_hub_matches set updated_at=now()-interval '11 minutes' where id=$1",
      [g.id],
    );
    const sweep = () =>
      service(
        db,
        async () =>
          (await db.query("select public.game_hub_sweep() as n")).rows[0].n,
      );
    assert.equal(await sweep(), 1);
    assert.equal(await sweep(), 0);
    assert.deepEqual(
      (await balances(db)).slice(0, 2).map((w) => w.coins),
      [100, 100],
    );
  },
);

test(
  "Game hub: price changes between load and commit require renewed consent",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    const loaded = await load(db, A),
      next = transition(
        null,
        { id: A, name: "Alice" },
        true,
        R,
        { action: "create", game: "dots", currency: "coins", price: 10 },
        loaded.settings,
      );
    await db.exec("update private.game_hub_settings set coin_entry=20");
    await assert.rejects(
      () => commit(db, A, crypto.randomUUID(), null, next, "create"),
      /price changed/,
    );
    assert.equal(
      (await db.query("select count(*)::int n from private.game_hub_matches"))
        .rows[0].n,
      0,
    );
  },
);
test(
  "Game hub: disabling room games refunds without needing a connected client",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    await send(db, A, "create", {
      game: "dots",
      currency: "crystals",
      price: 1,
    });
    await send(db, B, "join", { currency: "crystals", price: 1 });
    await send(db, A, "start");
    await db.query("update public.rooms set games_enabled=false where id=$1", [
      R,
    ]);
    assert.deepEqual(
      (await balances(db)).slice(0, 2).map((w) => w.crystals),
      [20, 20],
    );
  },
);
test(
  "Game hub: deleting a participant cancels, refunds survivors and redacts game identity",
  { timeout: 60000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    await send(db, A, "create", {
      game: "connect4",
      currency: "coins",
      price: 10,
    });
    await send(db, B, "join", { currency: "coins", price: 10 });
    const g = await send(db, A, "start");
    await db.query("delete from public.profiles where id=$1", [B]);
    assert.equal(
      (await db.query("select coins from public.wallets where user_id=$1", [A]))
        .rows[0].coins,
      100,
    );
    const saved = (
      await db.query(
        "select status,players from private.game_hub_matches where id=$1",
        [g.id],
      )
    ).rows[0];
    assert.equal(saved.status, "cancelled");
    assert.equal(JSON.stringify(saved.players).includes(B), false);
    assert.equal(saved.players[1].name, "Deleted member");
  },
);

test(
  "Every game starts in Free, Coins and Crystals with atomic entry and one cancellation refund",
  { timeout: 120000 },
  async (t) => {
    const db = await setup(t);
    await db.exec("update private.game_hub_settings set paid_enabled=true");
    await db.query(
      "insert into public.room_members(room_id,user_id,room_role)values($1,$2,'listener')",
      [R, D],
    );
    const original = await balances(db);
    for (const game of GAME_KEYS)
      for (const currency of ["free", "coins", "crystals"]) {
        await db.exec("delete from private.game_hub_rate");
        const price =
          currency === "coins" ? 10 : currency === "crystals" ? 1 : 0;
        await send(db, A, "create", { game, currency, price });
        for (const user of [B, C, D].slice(0, seatsFor(game) - 1))
          await send(db, user, "join", { currency, price });
        const started = await send(db, A, "start");
        assert.equal(started.status, "running", `${game}/${currency}`);
        const charged = await balances(db);
        for (let i = 0; i < 4; i++) {
          assert.equal(
            charged[i].coins,
            original[i].coins -
              (i < seatsFor(game) && currency === "coins" ? price : 0),
          );
          assert.equal(
            charged[i].crystals,
            original[i].crystals -
              (i < seatsFor(game) && currency === "crystals" ? price : 0),
          );
        }
        const request = crypto.randomUUID();
        await send(db, A, "cancel", {}, request);
        await send(db, A, "cancel", {}, request);
        assert.deepEqual(
          await balances(db),
          original,
          `${game}/${currency} refund drift`,
        );
      }
  },
);
