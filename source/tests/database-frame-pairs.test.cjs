const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => fs.readFileSync(path.join(__dirname, "../supabase/migrations", name), "utf8");
const install = migration("20261217180500_frame_pairs.sql");
const designs = {
  luna_moth: "Luna Moth",
  pearl_tide: "Pearl Tide",
  solar_regalia: "Solar Regalia",
  ember_plume: "Ember Plume",
};
const skus = Object.keys(designs).flatMap((key) => ["frame_" + key + "_motion", "frame_" + key + "_still"]);

async function fixture(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  // The motorcycle release installed the current acquire_cosmetic function.
  await db.exec(migration("20260920221639_motorcycle_entrances.sql"));
  const user = randomUUID();
  await db.query("insert into auth.users(id) values($1)", [user]);
  await db.query(
    "insert into public.profiles(id,public_id,role,username,display_name) values($1,119125,'user','frameguest','Frame Guest')",
    [user],
  );
  await db.query("insert into public.wallets(user_id,coins,crystals) values($1,4100,700)", [user]);
  const member = (sql, params = []) => asUser(db, user, async () => (await db.query(sql, params)).rows);
  const inventory = async () =>
    (
      await db.query(
        "select cosmetic_id, equipped, expires_at, source from public.user_cosmetics where user_id=$1 order by cosmetic_id",
        [user],
      )
    ).rows;
  const wallet = async () =>
    (await db.query("select coins, crystals from public.wallets where user_id=$1", [user])).rows[0];
  return { db, member, inventory, wallet, user };
}

test(
  "frame migration adds four matched pairs without grants or changes to existing listings",
  { timeout: 90000 },
  async (t) => {
    const { db, member, inventory, wallet } = await fixture(t);
    const all = async () => (await db.query("select * from public.cosmetics order by sku")).rows;
    const before = await all();
    const shop = () =>
      member("select * from public.cosmetics where sku=any($1::text[]) order by sku", [skus]);
    await db.exec(install);
    const items = await shop();
    assert.equal(items.length, 8);
    assert.deepEqual(
      (await all()).filter((row) => !skus.includes(row.sku)),
      before,
    );
    for (const [key, name] of Object.entries(designs)) {
      for (const [suffix, label, format] of [
        ["motion", "Motion", "native"],
        ["still", "Static", "static"],
      ]) {
        const sku = "frame_" + key + "_" + suffix;
        const item = items.find((row) => row.sku === sku);
        assert.ok(item, sku);
        assert.equal(item.name, name + " · " + label);
        assert.equal(item.type, "frame");
        assert.equal(item.animation_format, format);
        assert.equal(item.asset_url, "snugglee://frame/" + key + "_" + suffix);
        assert.equal(item.coin_price, null);
        assert.equal(item.crystal_price, 350);
        assert.equal(item.vip_required, null);
        assert.equal(item.duration_days, null);
        assert.equal(item.active, true);
      }
    }
    await db.query("update public.cosmetics set name='Custom', active=false, crystal_price=290 where id=$1", [
      items[0].id,
    ]);
    const edited = await all();
    await db.exec(install);
    assert.deepEqual(await all(), edited);
    assert.deepEqual(await shop(), items.slice(1));
    await assert.rejects(() => member("select public.acquire_cosmetic($1)", [items[0].id]), /unavailable/);
    assert.deepEqual(await inventory(), []);
    assert.deepEqual(await wallet(), { coins: 4100, crystals: 700 });
  },
);

test(
  "motion and static versions have independent ownership, charge Crystals once and replace only the equipped frame",
  { timeout: 90000 },
  async (t) => {
    const { db, member, inventory, wallet, user } = await fixture(t);
    await db.exec(install);
    const [motion, still, other] = skus.slice(0, 3);
    const items = await member("select id, sku from public.cosmetics where sku=any($1::text[])", [skus]);
    const id = (sku) => items.find((item) => item.sku === sku).id;
    const equip = (sku) => member("select public.equip_member_style('cosmetic',$1,true)", [id(sku)]);
    const buy = async (sku) =>
      (await member("select public.acquire_cosmetic($1) as receipt", [id(sku)]))[0].receipt;
    const entrance = (await db.query("select id from public.cosmetics where sku='entrance_motorcycle'"))
      .rows[0].id;
    await db.query("insert into public.user_cosmetics(user_id,cosmetic_id,equipped) values($1,$2,true)", [
      user,
      entrance,
    ]);
    await assert.rejects(() => equip(motion), /do not own/);
    assert.equal((await buy(motion)).source, "crystal_purchase");
    await equip(motion);
    await assert.rejects(() => equip(still), /do not own/);
    assert.equal((await buy(motion)).already_owned, true);
    assert.deepEqual(await wallet(), { coins: 4100, crystals: 350 });
    assert.equal((await buy(still)).source, "crystal_purchase");
    assert.equal((await inventory()).find((row) => row.cosmetic_id === id(motion)).equipped, true);
    await equip(still);
    const owned = await inventory();
    assert.equal(owned.length, 3);
    assert.deepEqual(
      owned
        .filter((row) => row.equipped)
        .map((row) => row.cosmetic_id)
        .sort(),
      [entrance, id(still)].sort(),
    );
    for (const item of owned.filter((row) => row.cosmetic_id !== entrance)) {
      assert.equal(item.expires_at, null);
      assert.equal(item.source, "crystal_purchase");
    }
    await db.exec(install);
    assert.equal((await buy(still)).already_owned, true);
    await assert.rejects(() => buy(other), /Not enough crystals/);
    assert.deepEqual(await inventory(), owned);
    assert.deepEqual(await wallet(), { coins: 4100, crystals: 0 });
    const ledger = (
      await db.query(
        "select currency, amount, reference_id from public.wallet_ledger where user_id=$1 and reason='cosmetic_purchase' order by reference_id",
        [user],
      )
    ).rows;
    assert.deepEqual(
      ledger,
      [id(motion), id(still)]
        .sort()
        .map((reference_id) => ({ currency: "crystals", amount: -350, reference_id })),
    );
  },
);
