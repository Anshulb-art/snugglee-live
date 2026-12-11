const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { makeDatabase, asUser } = require('./database-harness.cjs');
const { resolveEntrance } = require('../src/components/entranceCatalog');

const load = name => fs.readFileSync('supabase/migrations/' + name, 'utf8');

test('classic arrivals are separately owned, charged once and equipped through the existing entrance slot', { timeout: 90000 }, async t => {
  const db = await makeDatabase();
  t.after(() => db.close());
  await db.exec(load('20260920221639_motorcycle_entrances.sql'));
  const migration = load('20261107174800_classic_vehicle_entrances.sql');
  await db.exec(migration);
  await db.exec(migration);

  const items = (await db.query("select id,sku,type,name,asset_url,coin_price,duration_days from public.cosmetics where left(sku,17)='entrance_classic_' order by sku")).rows;
  assert.equal(items.length, 9);
  assert.equal(new Set(items.map(item => resolveEntrance(item.sku, item.name))).size, 9);
  for (const item of items) {
    assert.equal(item.type, 'entrance');
    assert.equal(item.asset_url, 'snugglee://entrance/' + resolveEntrance(item.sku, item.name));
    assert.equal(item.duration_days, 30);
  }

  const id = '98000000-0000-4000-8000-000000000049';
  await db.query('insert into auth.users(id) values($1)', [id]);
  await db.query("insert into public.profiles(id,public_id,role,username,display_name) values($1,119109,'user','classicrider','Classic rider')", [id]);
  await db.query('insert into public.wallets(user_id,coins) values($1,15000)', [id]);
  const acquire = item => asUser(db, id, async () =>
    (await db.query('select public.acquire_cosmetic($1) result', [item.id])).rows[0].result);
  const equip = item => asUser(db, id, () =>
    db.query("select public.equip_member_style('cosmetic',$1,true)", [item.id]));
  const flight = items.find(item => item.sku === 'entrance_classic_flight_supercar');
  const trike = items.find(item => item.sku === 'entrance_classic_motor_trike');
  await assert.rejects(() => equip(flight), /do not own/);
  assert.equal((await acquire(flight)).source, 'coin_purchase');
  assert.equal((await acquire(flight)).already_owned, true);
  await equip(flight);
  await acquire(trike);
  await equip(trike);
  assert.deepEqual((await db.query('select cosmetic_id from public.user_cosmetics where user_id=$1 and equipped', [id])).rows, [{ cosmetic_id: trike.id }]);
  assert.equal((await db.query('select coins from public.wallets where user_id=$1', [id])).rows[0].coins, 15000 - flight.coin_price - trike.coin_price);

  await db.query('update public.cosmetics set active=false where id=$1', [flight.id]);
  await db.exec(migration);
  assert.equal((await db.query('select active from public.cosmetics where id=$1', [flight.id])).rows[0].active, false);
});
