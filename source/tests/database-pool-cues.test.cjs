const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => fs.readFileSync(path.join(__dirname, "../supabase/migrations", name + ".sql"), "utf8");
// The cue looks the app can draw.
const app = (() => {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "../src/gaming/poolCues.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", code)(m, m.exports);
  return m.exports;
})();

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  await db.exec(migration("20261217200000_pool_cue_type"));
  await db.exec(migration("20261217200100_pool_cue_catalog"));
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const ids = { ana: randomUUID(), ben: randomUUID(), vip: randomUUID() };
  let n = 0;
  for (const id of Object.values(ids)) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,username) values($1,$2,$3)", [id, 88100 + ++n, "cue" + n]);
    await db.query("insert into public.wallets(user_id,coins,diamonds,crystals) values($1,1000,0,400) on conflict(user_id) do update set coins=1000,crystals=400", [id]);
  }
  await db.query("insert into public.vip_tiers(tier,name,required_points,accent,benefit_summary) values(1,'VIP 1',0,'#C9A85A','Test tier') on conflict(tier) do nothing");
  await db.query("insert into public.vip_memberships(user_id,tier) values($1,1) on conflict(user_id) do update set tier=1,expires_at=null", [ids.vip]);
  const cues = Object.fromEntries((await db.query("select sku,id from public.cosmetics where type='pool_cue'")).rows.map((r) => [r.sku, r.id]));
  const as = (who, sql, args = []) => asUser(db, ids[who], () => db.query(sql, args));
  const buy = async (who, sku) => (await as(who, "select public.purchase_cosmetic($1) as result", [cues[sku]])).rows[0].result;
  const use = (who, sku, on = true) => as(who, "select public.equip_member_style('cosmetic',$1,$2)", [cues[sku], on]);
  const wallet = (who) => one("select coins::int as coins, crystals::int as crystals from public.wallets where user_id=$1", [ids[who]]);
  // What any player can see of another player's hand: the equipped cue, by SKU.
  const holding = async (viewer, who) => (await as(viewer,
    "select c.sku from public.user_cosmetics u join public.cosmetics c on c.id=u.cosmetic_id where u.user_id=$1 and u.equipped and c.type='pool_cue'", [ids[who]])).rows.map((r) => r.sku);
  return { db, ids, cues, one, as, buy, use, wallet, holding };
}

test("Pool cues: the catalogue matches what the app can draw, and every cue has exactly one way to get it", async (t) => {
  const { db, cues } = await setup(t);
  assert.deepEqual(Object.keys(cues).sort(), [...app.POOL_CUE_SKUS].sort());
  const rows = (await db.query("select sku,name,coin_price,crystal_price,duration_days,vip_required,active from public.cosmetics where type='pool_cue'")).rows;
  for (const row of rows) {
    const ways = [Number(row.coin_price) > 0, Number(row.crystal_price) > 0, row.vip_required !== null].filter(Boolean).length;
    assert.equal(ways, 1, row.sku);
    assert.equal(row.active, true);
    assert.equal(row.name, app.poolCueStyle(row.sku).name, "the shop and the table use one name");
  }
  // The shop already sells four ways; the first cues use each of them.
  assert.ok(rows.some((r) => Number(r.coin_price) > 0) && rows.some((r) => Number(r.crystal_price) > 0 && !r.duration_days));
  assert.ok(rows.some((r) => r.duration_days > 0) && rows.some((r) => r.vip_required !== null));
  assert.equal(app.poolCueStyle("cue_house").name, "House Cue");
  assert.equal(cues.cue_house, undefined, "the house cue is not for sale");

  // Applying the catalogue again adds nothing and keeps a price the owner changed.
  await db.query("update public.cosmetics set coin_price=750 where sku='cue_maple_classic'");
  await db.exec(migration("20261217200100_pool_cue_catalog"));
  assert.equal((await db.query("select count(*)::int as n from public.cosmetics where type='pool_cue'")).rows[0].n, rows.length);
  assert.equal(Number((await db.query("select coin_price from public.cosmetics where sku='cue_maple_classic'")).rows[0].coin_price), 750);
});

test("Pool cues: bought with Coins or Crystals, charged once, and refused without the balance", async (t) => {
  const { ids, cues, one, buy, wallet } = await setup(t);
  assert.deepEqual(await wallet("ana"), { coins: 1000, crystals: 400 });
  assert.equal((await buy("ana", "cue_maple_classic")).source, "coin_purchase");
  assert.deepEqual(await wallet("ana"), { coins: 400, crystals: 400 });
  assert.equal((await buy("ana", "cue_emerald_inlay")).source, "crystal_purchase");
  assert.deepEqual(await wallet("ana"), { coins: 400, crystals: 100 });
  // A second tap, or a retry after a lost reply, costs nothing.
  assert.equal((await buy("ana", "cue_maple_classic")).already_owned, true);
  assert.deepEqual(await wallet("ana"), { coins: 400, crystals: 100 });
  const ledger = await one("select count(*)::int as n, sum(amount)::int as total from public.wallet_ledger where user_id=$1 and reason='cosmetic_purchase'", [ids.ana]);
  assert.deepEqual(ledger, { n: 2, total: -900 });

  await assert.rejects(() => buy("ana", "cue_midnight_carbon"), /Not enough coins/);
  await assert.rejects(() => buy("ana", "cue_ocean_wave"), /Not enough crystals/);
  assert.deepEqual(await wallet("ana"), { coins: 400, crystals: 100 });
  const owned = await one("select count(*)::int as n from public.user_cosmetics where user_id=$1 and cosmetic_id = any($2::uuid[])", [ids.ana, Object.values(cues)]);
  assert.equal(owned.n, 2);
});

test("Pool cues: the seven-day pass expires and the membership cue is free for members only", async (t) => {
  const { ids, cues, one, buy, wallet } = await setup(t);
  const pass = await buy("ben", "cue_rose_quartz");
  assert.deepEqual(await wallet("ben"), { coins: 1000, crystals: 280 });
  const days = (Date.parse(pass.expires_at) - Date.now()) / 86400000;
  assert.ok(days > 6.99 && days < 7.01, `expires in ${days} days`);
  const kept = await buy("ben", "cue_ocean_wave").catch((e) => e.message);
  assert.match(String(kept), /Not enough crystals/);

  await assert.rejects(() => buy("ben", "cue_member_ivory"), /eligible membership/);
  const gift = await buy("vip", "cue_member_ivory");
  assert.equal(gift.source, "vip_unlock");
  assert.equal(gift.expires_at, null);
  assert.deepEqual(await wallet("vip"), { coins: 1000, crystals: 400 });
  assert.equal((await one("select count(*)::int as n from public.user_cosmetics where user_id=$1 and cosmetic_id=$2", [ids.ben, cues.cue_member_ivory])).n, 0);
});

test("Pool cues: one cue in hand at a time, visible to the other player, and only if owned", async (t) => {
  const { db, ids, cues, buy, use, holding } = await setup(t);
  await buy("ana", "cue_maple_classic");
  await buy("ana", "cue_emerald_inlay");
  assert.deepEqual(await holding("ben", "ana"), [], "buying does not put the cue in hand by itself");
  await use("ana", "cue_maple_classic");
  assert.deepEqual(await holding("ben", "ana"), ["cue_maple_classic"]);
  await use("ana", "cue_emerald_inlay");
  assert.deepEqual(await holding("ben", "ana"), ["cue_emerald_inlay"], "the first cue was put down");
  assert.deepEqual(await holding("ana", "ben"), []);

  // Something of another kind stays equipped alongside the cue.
  const frame = randomUUID();
  await db.query("insert into public.cosmetics(id,sku,type,name) values($1,'cue_test_frame','frame','Test frame')", [frame]);
  await db.query("insert into public.user_cosmetics(user_id,cosmetic_id,equipped) values($1,$2,true)", [ids.ana, frame]);
  await use("ana", "cue_maple_classic");
  assert.equal((await db.query("select equipped from public.user_cosmetics where user_id=$1 and cosmetic_id=$2", [ids.ana, frame])).rows[0].equipped, true);

  await use("ana", "cue_maple_classic", false);
  assert.deepEqual(await holding("ben", "ana"), [], "back to the house cue");
  await assert.rejects(() => use("ben", "cue_royal_gold"), /do not own/);
  // Writing the table directly changes nothing: either refused outright or no row is touched.
  const forced = await asUser(db, ids.ben, () => db.query("update public.user_cosmetics set equipped=true where user_id=$1 returning cosmetic_id", [ids.ana])).then((r) => r.rows.length, () => 0);
  assert.equal(forced, 0);
  assert.deepEqual(await holding("ben", "ana"), []);
});
