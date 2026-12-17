const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => fs.readFileSync(path.join(__dirname, "../supabase/migrations", name), "utf8");
const install = migration("20261217180400_cinematic_entrances.sql");
const motorcycle = "entrance_blazing_motorcycle";
const expected = {
  entrance_phoenix_pursuit: "Phoenix Pursuit",
  entrance_eclipse_run: "Eclipse Run",
  entrance_dragon_crown: "Dragon Crown",
  [motorcycle]: "Blazing Motorcycle",
};

async function fixture(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  const user = randomUUID();
  await db.query("insert into auth.users(id) values($1)", [user]);
  await db.query(
    "insert into public.profiles(id,public_id,role,username,display_name) values($1,119125,'user','skyguest','Sky Guest')",
    [user],
  );
  await db.query("insert into public.wallets(user_id,coins,crystals) values($1,18000,135)", [user]);
  const catalog = async () =>
    (
      await db.query("select * from public.cosmetics where sku = any($1::text[]) order by sku", [
        Object.keys(expected),
      ])
    ).rows;
  // Include timestamps, source, balance history, equipment and expiry in the comparison.
  const ownership = async () =>
    (
      await db.query(
        `select
      (select to_jsonb(w) from public.wallets w where user_id=$1) wallet,
      (select jsonb_agg(to_jsonb(l) order by l.id) from public.wallet_ledger l where user_id=$1) ledger,
      (select jsonb_agg(to_jsonb(c) order by cosmetic_id) from public.user_cosmetics c where user_id=$1) inventory`,
        [user],
      )
    ).rows[0];
  return { db, user, catalog, ownership };
}

test(
  "Cinematic entrances fill catalog gaps once without awarding inventory or changing balances",
  { timeout: 90000 },
  async (t) => {
    const { db, user, catalog, ownership } = await fixture(t);
    const before = await ownership();
    const old = (await db.query("select * from public.cosmetics order by sku")).rows;
    assert.equal((await catalog()).length, 0);
    await db.exec(install);
    const rows = await asUser(db, user, catalog);
    assert.equal(rows.length, 4);
    for (const row of rows) {
      assert.equal(row.name, expected[row.sku]);
      assert.equal(row.type, "entrance");
      assert.equal(row.active, true);
      assert.equal(row.rarity, "legendary");
      assert.equal(row.asset_url, "snugglee://entrance/" + row.sku.slice("entrance_".length));
      assert.equal(row.animation_format, "static");
      assert.match(row.description, /eight-second/);
      assert.equal(row.coin_price, 5999);
      assert.equal(row.crystal_price, null);
      assert.equal(row.duration_days, 30);
      assert.equal(row.vip_required, 6);
      await assert.rejects(
        asUser(db, user, () => db.query("select public.equip_member_style('cosmetic',$1,true)", [row.id])),
        /do not own/,
      );
    }
    await db.exec(install);
    assert.deepEqual(await catalog(), rows);
    assert.deepEqual(
      (
        await db.query("select * from public.cosmetics where not (sku = any($1::text[])) order by sku", [
          Object.keys(expected),
        ])
      ).rows,
      old,
    );
    assert.deepEqual(await ownership(), before);
  },
);

test(
  "Existing riders retain the exact item, equipment, price and expiry through the upgrade",
  { timeout: 90000 },
  async (t) => {
    const { db, user, catalog, ownership } = await fixture(t);
    await db.exec(migration("20260920221639_motorcycle_entrances.sql"));
    await db.exec(migration("20261107174800_classic_vehicle_entrances.sql"));
    await db.query(
      "update public.cosmetics set coin_price=7234, vip_required=8, duration_days=60 where sku=$1",
      [motorcycle],
    );
    const flight = async () =>
      (await db.query("select * from public.cosmetics where sku='entrance_classic_flight_supercar'")).rows[0];
    const car = await flight();
    assert.match(car.description, /jet formation/);
    const [item] = await catalog();
    assert.match(item.description, /2\.1-second/);
    await db.query(
      `insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,equipped,source)
     values ($1,$2,now()+interval '13 days',true,'coin_purchase')`,
      [user, item.id],
    );
    const before = await ownership();
    await db.exec(install);
    const updated = (await catalog()).find((row) => row.sku === motorcycle);
    assert.match(updated.description, /eight-second/);
    assert.deepEqual({ ...updated, description: item.description }, item);
    const solo = await flight();
    assert.match(solo.description, /cobalt coupe/);
    assert.doesNotMatch(solo.description, /jets?|formation/);
    assert.deepEqual({ ...solo, description: car.description }, car);
    await db.query("update public.cosmetics set description='Studio coupe' where id=$1", [car.id]);
    const receipt = await asUser(
      db,
      user,
      async () => (await db.query("select public.acquire_cosmetic($1) result", [item.id])).rows[0].result,
    );
    assert.equal(receipt.already_owned, true);
    assert.deepEqual(await ownership(), before);

    // The earlier catalog also shipped one exact four-second line before the
    // 2.1-second revision. Unknown copy that mentions an old time is not stock.
    await db.query("update public.cosmetics set description=$2 where sku=$1", [
      motorcycle,
      "A titanium superbike with ember-lit wheels, flowing fire and a cinematic four-second arrival.",
    ]);
    await db.exec(install);
    assert.deepEqual(
      (await catalog()).find((row) => row.sku === motorcycle),
      updated,
    );
    await db.query(
      `update public.cosmetics set active=false, name='Custom '||name, description='Studio 2.1-second edition',
       coin_price=9045, asset_url='snugglee://entrance/custom' where sku = any($1::text[])`,
      [Object.keys(expected)],
    );
    const customized = await catalog();
    await db.exec(install);
    assert.equal((await flight()).description, "Studio coupe");
    assert.deepEqual(await catalog(), customized);
    assert.deepEqual(await asUser(db, user, catalog), []);
    assert.deepEqual(await ownership(), before);
  },
);
