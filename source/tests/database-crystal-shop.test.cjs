const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = name => readFileSync(path.join(__dirname, "../supabase/migrations", name), "utf8");
const shop = migration("20261217142958_crystal_shop_entitlements.sql");

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  // Include the shipped notification trigger, so failed purchases must also
  // roll back their inventory announcements.
  for (const name of [
    "20260917085852_staff_awards_owner_analytics.sql",
    "20260917174921_profile_visitors.sql",
    "20260918120000_social_presence_profile_and_analytics.sql",
  ]) await db.exec(migration(name));
  const one = async (q,args=[]) => (await db.query(q,args)).rows[0];
  const id = randomUUID(), other = randomUUID();
  for (const [member,n] of [[id,44001],[other,44002]]) {
    await db.query("insert into auth.users(id) values($1)",[member]);
    await db.query("insert into public.profiles(id,public_id,username) values($1,$2,$3)", [member,n,"test"+n]);
    await db.query("insert into public.wallets(user_id,coins,diamonds,crystals) values($1,80,40,1200)",[member]);
  }
  await db.exec(
    "insert into public.cosmetics(sku,name,type) values " +
    "('frame_royal_orbit','Orbit','frame'),('entrance_voltage','Electric','entrance')," +
    "('theme_velvet_trial','Velvet','profile_theme');"
  );
  // Use the real six original catalog entries without replaying starter DDL.
  const seed = migration("0006_social_identity_ecosystem.sql");
  const start = seed.indexOf("insert into public.crystal_shop_items(");
  assert.ok(start > 0);
  await db.exec(seed.slice(start, seed.indexOf(";", start)+1));
  const ids = async table => Object.fromEntries((await db.query("select id,sku from public."+table)).rows.map(r=>[r.sku,r.id]));
  const items = await ids("crystal_shop_items");
  const cosmetics = await ids("cosmetics");
  const frame = items.crystal_orbit_frame, entrance = items.crystal_entrance_trial;
  const orbit = cosmetics.frame_royal_orbit, voltage = cosmetics.entrance_voltage;
  const wallet = (member=id) => one("select coins,diamonds,crystals from public.wallets where user_id=$1",[member]);
  const entries = () => one(
    "select (select count(*)::int from public.crystal_redemptions) receipts,"+
    "(select count(*)::int from public.wallet_ledger) ledger,"+
    "(select count(*)::int from public.user_cosmetics) inventory,"+
    "(select count(*)::int from public.notifications where type='inventory_item') messages"
  );
  const inventory = cosmetic => one("select * from public.user_cosmetics where user_id=$1 and cosmetic_id=$2",[id,cosmetic]);
  const visible = (member=id) => asUser(db,member,async()=> (await db.query(
    "select id from public.crystal_shop_items order by sort_order")).rows.map(r=>r.id));
  const redeem = async (item,member=id) => {
    await db.exec("set role service_role");
    try {
      return (await one("select public.process_crystal_redemption($1,$2) result",[member,item])).result;
    } finally { await db.exec("reset role"); }
  };
  return {db,one,id,other,items,frame,entrance,orbit,voltage,wallet,entries,inventory,visible,redeem};
}

test("Restrictive listing and service-only delivery reject unmapped, inactive, incomplete and mismatched trials", {timeout:90000}, async t=>{
  const {db,one,id,items,frame,entrance,orbit,voltage,wallet,entries,visible,redeem}=await setup(t);
  const oldWallet=await wallet(), oldEntries=await entries();
  await db.exec(shop);
  assert.deepEqual(await visible(), [frame,entrance]);
  assert.equal((await one("select count(*)::int n from public.crystal_shop_items")).n, 6);
  for(const name of ["anon","authenticated","service_role"]) {
    assert.equal((await one("select has_function_privilege($1,'public.process_crystal_redemption(uuid,uuid)','execute') allowed",[name])).allowed,name==="service_role");
  }
  await assert.rejects(asUser(db,id,()=>one("select public.process_crystal_redemption($1,$2)",[id,frame])),/permission denied/i);
  for(const item of [items.crystal_game_ticket,items.crystal_xp_boost,items.crystal_badge_fragment,
    items.crystal_velvet_theme,randomUUID(),null]) await assert.rejects(redeem(item),/unavailable/i);
  for(const mutation of [
    "category='entrance'", "duration_days=null", "duration_days=0", "crystal_price=0", "active=false"
  ]) {
    await db.query("update public.crystal_shop_items set "+mutation+" where id=$1",[frame]);
    assert.deepEqual(await visible(),[entrance]);
    await assert.rejects(redeem(frame),/unavailable/i);
    await db.query("update public.crystal_shop_items set category='frame',duration_days=3,crystal_price=350,active=true where id=$1",[frame]);
  }
  await db.query("update public.cosmetics set type='frame' where id=$1",[voltage]);
  await db.query("update public.cosmetics set active=false where id=$1",[orbit]);
  assert.deepEqual(await visible(),[]);
  await assert.rejects(redeem(entrance),/unavailable/i);
  await assert.rejects(redeem(frame),/unavailable/i);
  await db.query("delete from public.cosmetics where id=$1",[orbit]);
  await assert.rejects(redeem(frame),/unavailable/i);
  assert.deepEqual(await wallet(),oldWallet);
  assert.deepEqual(await entries(),oldEntries);
});

test("Frame and entrance grant the exact equippable item for its advertised duration and settle once", {timeout:90000}, async t=>{
  const {db,one,id,other,frame,entrance,orbit,voltage,wallet,entries,inventory,visible,redeem}=await setup(t);
  await db.exec(shop);
  let balance=1200;
  for(const [item,cosmetic,price,days] of [[frame,orbit,350,3],[entrance,voltage,500,1]]) {
    const result=await redeem(item);
    balance-=price;
    assert.equal(result.already_owned,false);
    assert.equal(result.charged,price);
    assert.equal(result.balance,balance);
    assert.equal(result.reward.cosmetic_id,cosmetic);
    const owned=await inventory(cosmetic);
    assert.equal(owned.source,"crystal_shop");
    assert.equal(owned.equipped,false);
    assert.equal(new Date(owned.expires_at)-new Date(owned.acquired_at),days*86400000);
    assert.equal(new Date(owned.expires_at).getTime(),Date.parse(result.reward.expires_at));
    const receipt=await one("select * from public.crystal_redemptions where id=$1",[result.redemption_id]);
    assert.equal(receipt.user_id,id);
    assert.equal(receipt.item_id,item);
    assert.equal(receipt.crystal_cost,price);
    assert.deepEqual(receipt.reward,result.reward);
    const line=await one("select * from public.wallet_ledger where metadata->>'redemption_id'=$1",[result.redemption_id]);
    assert.equal(line.currency,"crystals");
    assert.equal(line.amount,-price);
    assert.equal(line.balance_after,balance);
    assert.equal(line.reference_id,item);
    await asUser(db,id,()=>one("select public.equip_member_style('cosmetic',$1,true)",[cosmetic]));
    const equipped=await inventory(cosmetic);
    assert.ok(equipped.equipped);
    assert.equal((await visible()).includes(item),false);
    assert.deepEqual(await visible(other),[frame,entrance]);
    const replay=await redeem(item);
    assert.equal(replay.already_owned,true);
    assert.equal(replay.charged,0);
    assert.equal(replay.balance,balance);
    assert.deepEqual(await inventory(cosmetic),equipped);
  }
  assert.deepEqual(await wallet(),{coins:80,diamonds:40,crystals:350});
  assert.deepEqual(await wallet(other),{coins:80,diamonds:40,crystals:1200});
  assert.deepEqual(await entries(),{receipts:2,ledger:2,inventory:2,messages:2});
});

test("Migration and retries preserve permanent, longer and shorter active items. Expired trials can be acquired again", {timeout:90000},async t=>{
  const {db,id,frame,entrance,orbit,voltage,wallet,entries,inventory,visible,redeem}=await setup(t);
  await db.query("insert into public.user_cosmetics(user_id,cosmetic_id,equipped,source,expires_at) values "+
    "($1,$2,true,'owner_award',null),($1,$3,true,'coin_purchase',now()+interval '60 days')",[id,orbit,voltage]);
  const prior=[await inventory(orbit),await inventory(voltage),await wallet(),await entries()];
  await db.exec(shop);
  assert.deepEqual(await visible(),[]);
  for(const item of [frame,entrance]) assert.equal((await redeem(item)).charged,0);
  assert.deepEqual([await inventory(orbit),await inventory(voltage),await wallet(),await entries()],prior);
  await db.query("update public.user_cosmetics set expires_at=now()+interval '10 minutes' where cosmetic_id=$1",[voltage]);
  const shorter=await inventory(voltage);
  assert.equal((await redeem(entrance)).charged,0);
  assert.deepEqual(await inventory(voltage),shorter);
  await db.query("update public.user_cosmetics set expires_at=now()-interval '10 minutes' where cosmetic_id=$1",[voltage]);
  assert.deepEqual(await visible(),[entrance]);
  assert.equal((await redeem(entrance)).charged,500);
  const renewed=await inventory(voltage);
  assert.equal(renewed.equipped,false);
  assert.equal(renewed.source,"crystal_shop");
  assert.equal(new Date(renewed.expires_at)-new Date(renewed.acquired_at),86400000);
  assert.deepEqual(await inventory(orbit),prior[0]);
  assert.equal((await wallet()).crystals,700);
  assert.equal((await entries()).receipts,1);
});

test("Suspension, low balance and a failed ledger insert leave no partial delivery or debit", {timeout:90000},async t=>{
  const {db,id,frame,wallet,entries,redeem}=await setup(t);
  await db.exec(shop);
  const before=await entries();
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')",[id]);
  await assert.rejects(redeem(frame),/unavailable/i);
  await db.query("delete from public.account_controls where user_id=$1",[id]);
  await db.query("update public.wallets set crystals=349 where user_id=$1",[id]);
  await assert.rejects(redeem(frame),/Insufficient Crystals/);
  assert.deepEqual(await entries(),before);
  assert.equal((await wallet()).crystals,349);
  await db.query("update public.wallets set crystals=350 where user_id=$1",[id]);
  await db.exec("alter table public.wallet_ledger add constraint simulated_failure check (reason <> 'crystal_shop_redeem')");
  await assert.rejects(redeem(frame),/simulated_failure/);
  assert.equal((await wallet()).crystals,350);
  assert.deepEqual(await entries(),before);
});
