const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = name => readFileSync(__dirname + "/../supabase/migrations/" + name + ".sql", "utf8");
const denied = promise => assert.rejects(promise, { code: "42501" });
const invalid = promise => assert.rejects(promise, { code: "22023" });
const options = { timeout: 90000 };

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const name of [
    "0005_profile_level_progress_details",
    "20260918200411_room_share_links",
    "20260918201612_live_room_control_system",
    "20261217180000_room_trust",
    "20261217180100_live_room_theme_selection",
    "20261217180300_host_microphone_consent",
  ]) await db.exec(migration(name));
  const [host, member, room] = [randomUUID(), randomUUID(), randomUUID()];
  for (const [i, id] of [host, member].entries()) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,display_name,username) values($1,$2,$3,$3)",
      [id, 510031 + i, "seatowner" + i]);
    await db.query("insert into public.wallets(user_id,coins,crystals,diamonds) values($1,1500,20,45)", [id]);
  }
  const upload = "https://cdn.example.test/storage/v1/object/public/room-backgrounds/" + host + "/" + room + "/photo.jpg";
  await db.query("insert into public.rooms(id,room_id,created_by,name,theme_key,background_url,is_live) " +
    "values($1,838411,$2,'Radio','library',$3,true)", [room, host, upload]);
  await db.exec(migration("20261218110000_room_seat_styles"));
  const one = async (q, args) => (await db.query(q, args)).rows[0];
  const rpc = (id, sql, args) => asUser(db, id, async () => (await one(sql, args)).result);
  const join = id => rpc(id, "select public.room_session($1,'join',$2) result", [room, { visitId: randomUUID() }]);
  const style = (theme, seat, background = null, user = host) =>
    rpc(user, "select public.set_live_room_style($1,$2,$3,$4) result", [room, theme, seat, background]);
  const buy = (key, price = 500, user = host, expected = user) =>
    rpc(user, "select public.purchase_room_seat($1,$2,$3) result", [key, price, expected]);
  const catalog = (user = host) => rpc(user, "select public.room_seat_catalog() result");
  const wallet = (user = host) => one("select coins,crystals,diamonds from public.wallets where user_id=$1", [user]);
  const snapshot = () => rpc(member, "select public.live_room($1,'snapshot') result", [room]);
  const version = async () => (await one("select version::int v from public.room_live_versions where room_id=$1", [room])).v;
  return { db, host, member, room, upload, one, rpc, join, style, buy, catalog, wallet, snapshot, version };
}

test("Every style has free seats, background changes are independent and guests join decorated seats for free", options, async t => {
  const { host, member, room, upload, rpc, join, style, buy, wallet, snapshot, version } = await setup(t);
  await join(host);
  await join(member);
  const before = (await snapshot()).room;
  assert.equal(before.style_key, "radio");
  assert.equal(before.seat_style, "normal");
  assert.equal(before.theme_key, "library");
  assert.equal(before.background_url, upload);
  const initial = await version();
  const free = await style("drift", "normal");
  assert.deepEqual(free, { style_key: "drift", seat_style: "normal", theme_key: "library", background_url: upload });
  assert.deepEqual(await rpc(host, "select public.set_live_room_style($1,'drift','normal') result", [room]), free);
  assert.equal(await version(), initial + 1);
  // All legacy background presets remain available through the atomic style picker.
  const ts = require("typescript");
  const source = readFileSync(__dirname + "/../src/room/roomThemes.ts", "utf8");
  const themes = {};
  const built = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  new Function("exports", "require", built.outputText)(themes, () => 1);
  assert.equal(themes.LIVE_THEMES.length, 24);
  for (const { key } of themes.LIVE_THEMES) {
    assert.equal((await style("moon", "normal", key)).theme_key, key);
  }
  for (const theme of ["moon", "radio", "drift"]) {
    for (const background of ["pavilion", "peachfm", "slipstream", "library", "moon"]) {
      await style(theme, "normal", background);
      const visible = (await snapshot()).room;
      assert.equal(visible.style_key, theme);
      assert.equal(visible.theme_key, background);
      assert.equal(visible.seat_style, "normal");
      assert.equal(visible.background_url, null);
    }
  }
  assert.equal((await wallet()).coins, 1500);
  await buy("sofa");
  assert.equal((await snapshot()).room.seat_style, "normal");
  await style("moon", "sofa", "slipstream");
  const v = await version();
  await style("moon", "sofa", "slipstream");
  assert.equal(await version(), v);
  await rpc(host, "select public.set_live_room_theme($1,'coast') result", [room]);
  assert.equal((await snapshot()).room.seat_style, "sofa");
  await rpc(host, "select public.live_room($1,'settings',$2) result", [room, { freeMic: true }]);
  assert.equal((await rpc(member, "select public.live_room($1,'join_mic',$2) result", [room, { seat: 2 }])).seat, 2);
  assert.equal((await wallet(member)).coins, 1500);
  await style("drift", "normal");
  const after = await snapshot();
  assert.equal(after.room.seat_style, "normal");
  assert.equal(after.room.theme_key, "coast");
  assert.equal(after.members.find(m => m.user_id === member).seat_number, 2);
  await style("radio", "sofa");
  assert.equal((await wallet()).coins, 1000);
});

test("Seat purchases are private, permanent and charged once at the confirmed price", options, async t => {
  const { db, host, member, one, catalog, buy, wallet } = await setup(t);
  const empty = ["lotus", "race", "sofa"].map(key => ({ key, price: 500, owned: false }));
  assert.deepEqual(await catalog(), empty);
  await denied(buy("race", 500, member, host));
  await denied(buy("sofa", 500, host, null));
  assert.equal((await wallet(member)).coins, 1500);
  for (const key of ["normal", "unknown", null, "", "LOTUS", "lotus ", "x".repeat(9000)]) await invalid(buy(key));
  for (const quote of [null, 0, -1, 200, 999]) await invalid(buy("lotus", quote));
  await db.exec("update private.room_seat_prices set coins=600 where seat='lotus'");
  await invalid(buy("lotus"));
  assert.equal((await wallet()).coins, 1500);
  assert.equal((await catalog())[0].price, 600);
  assert.deepEqual(await buy("lotus", 600), { key: "lotus", charged: 600, balance: 900, already_owned: false });
  await db.exec("update private.room_seat_prices set coins=500 where seat='lotus'");
  assert.deepEqual(await buy("lotus", 600), { key: "lotus", charged: 0, balance: 900, already_owned: true });
  assert.deepEqual(await catalog(member), empty);
  assert.equal((await catalog())[0].owned, true);
  const entry = await one("select * from public.wallet_ledger where user_id=$1", [host]);
  assert.equal(entry.amount, -600);
  assert.equal(entry.currency, "coins");
  assert.equal(entry.balance_after, 900);
  assert.equal(entry.reference_id, "lotus");
  assert.equal(entry.reason, "room_seat_purchase");
  assert.equal((await one("select count(*)::int as n from public.wallet_ledger")).n, 1);
  await buy("race");
  await assert.rejects(buy("sofa"), /not enough coins/i);
  assert.deepEqual(await wallet(), { coins: 400, diamonds: 45, crystals: 20 });
  assert.equal((await catalog()).find(r => r.key === "sofa").owned, false);
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [member]);
  await assert.rejects(buy("race", 500, member), /account access restricted/i);
  assert.equal((await wallet(member)).coins, 1500);
});

test("A failed ledger entry rolls back both debit and entitlement", options, async t => {
  const { db, catalog, buy, wallet } = await setup(t);
  await db.exec("alter table public.wallet_ledger add constraint deny_charge check(reason <> 'room_seat_purchase')");
  await assert.rejects(buy("race"), /deny_charge/);
  assert.equal((await wallet()).coins, 1500);
  assert.equal((await catalog()).some(r => r.owned), false);
});

test("The active host alone can apply a style, and direct writes cannot forge paid seats", options, async t => {
  const { db, host, member, room, one, join, buy, style, snapshot, version } = await setup(t);
  for (const signature of ["set_live_room_style(uuid,text,text,text)", "purchase_room_seat(text,integer,uuid)", "room_seat_catalog()"]) {
    for (const schema of ["public", "private"]) {
      assert.equal((await one("select has_function_privilege('anon',$1,'execute') allowed", [schema + "." + signature])).allowed, false);
    }
  }
  await denied(asUser(db, host, () => db.query("select * from private.room_seat_ownership")));
  await denied(asUser(db, host, () => db.query("update private.room_seat_prices set coins=1")));
  await denied(asUser(db, host, () => db.query("insert into private.room_seat_ownership(user_id,seat,coins_paid) values($1,'race',1)", [host])));
  await denied(asUser(db, host, () => db.query("insert into public.rooms(room_id,created_by,name,seat_style) values(838413,$1,'New','race')", [host])));
  // A restrictive UPDATE policy may hide the row before the trigger runs.
  const forged = await asUser(db, host, () => db.query(
    "update public.rooms set seat_style='race' where id=$1 returning id", [room]
  )).catch(e => { assert.equal(e.code, "42501"); return { rows: [] }; });
  assert.equal(forged.rows.length, 0);
  assert.equal((await one("select seat_style from public.rooms where id=$1", [room])).seat_style, "normal");
  await denied(style("moon", "normal"));
  await join(host);
  await join(member);
  const initial = await version();
  await buy("race", 500, member);
  await denied(style("moon", "race", "pavilion", member));
  await denied(style("radio", "race", "peachfm"));
  await invalid(style("radio", "normal", "/other.jpg"));
  await invalid(style("jade", "normal"));
  await invalid(style("moon", "chair"));
  await invalid(style("radio", null));
  assert.equal(await version(), initial);
  assert.equal((await snapshot()).room.seat_style, "normal");
  await db.query("update public.room_members set room_role='cohost' where user_id=$1", [member]);
  await denied(style("drift", "race", "pavilion", member));
  await db.query("insert into public.room_bans(room_id,user_id,blocked_by) values ($1,$2,$3)", [room, host, member]);
  await denied(style("radio", "normal"));
  await db.query("delete from public.room_bans where room_id=$1", [room]);
  await db.query("insert into private.live_restrictions(room_id,target_user_id,moderator_id,scope) values ($1,$2,$3,'ROOM_ACCESS')",
    [room, host, member]);
  await denied(style("radio", "normal"));
  await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [host]);
  await db.query("update public.room_members set last_seen_at=now()-interval '91 seconds' where user_id=$1", [host]);
  await denied(style("moon", "normal"));
  await db.query("update public.room_members set last_seen_at=now() where user_id=$1", [host]);
  await db.query("update public.room_visits set ended_at=now() where user_id=$1", [host]);
  await denied(style("moon", "normal"));
  await join(host);
  await db.query("update public.rooms set is_live=false where id=$1", [room]);
  await denied(style("moon", "normal"));
});

test("Concurrent purchase retries debit the wallet exactly once", {
  ...options, skip: !process.env.SNUGGLEE_TEST_DATABASE_URL,
}, async t => {
  const { db, host, one, wallet } = await setup(t);
  const { Client } = require("pg");
  const url = new URL(process.env.SNUGGLEE_TEST_DATABASE_URL);
  url.pathname = "/" + (await one("select current_database() name")).name;
  const clients = Array.from({ length: 4 }, () => new Client({ connectionString: url.toString() }));
  try {
    await Promise.all(clients.map(c => c.connect()));
    const results = await Promise.all(clients.map(c =>
      asUser({ exec: q => c.query(q), query: (q, args) => c.query(q, args) }, host,
        async () => (await c.query("select public.purchase_room_seat('lotus',500,$1) result", [host])).rows[0].result)
    ));
    assert.deepEqual(results.map(r => r.charged).sort((a,b) => a-b), [0,0,0,500]);
    assert.equal((await wallet()).coins, 1000);
    assert.equal((await one("select count(*)::int as n from public.wallet_ledger")).n, 1);
  } finally {
    await Promise.all(clients.map(c => c.end()));
  }
});

test("A new primary room accepts every bundled background on reopening without losing its equipped seat", options, async t => {
  const { db, host, rpc, buy } = await setup(t);
  if (!process.env.SNUGGLEE_TEST_DATABASE_URL) await db.exec(`
    create schema extensions;
    create function extensions.gen_salt(text,integer) returns text language plpgsql as $$begin raise exception 'Unexpected password set'; end$$;
    create function extensions.crypt(text,text) returns text language plpgsql as $$begin raise exception 'Unexpected password set'; end$$;
  `);
  let primary;
  for (const background of ["peachfm", "pavilion", "slipstream"]) {
    const { roomId } = await rpc(host, "select public.room_session(null,'create',$1) result", [
      { name: "House", seats: 9, theme: background },
    ]);
    await rpc(host, "select public.room_session($1,'join',$2) result", [roomId, { visitId: randomUUID() }]);
    const { room } = await rpc(host, "select public.live_room($1,'snapshot') result", [roomId]);
    assert.equal(room.theme_key, background);
    assert.equal(room.background_url, null);
    if (!primary) {
      primary = roomId;
      assert.equal(room.style_key, "radio");
      assert.equal(room.seat_style, "normal");
      await buy("lotus");
      await rpc(host, "select public.set_live_room_style($1,'drift','lotus') result", [roomId]);
    } else {
      assert.equal(roomId, primary);
      assert.equal(room.style_key, "drift");
      assert.equal(room.seat_style, "lotus");
    }
    await rpc(host, "select public.live_room($1,'end') result", [roomId]);
  }
});
