const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { makeDatabase, asUser } = require("./database-harness.cjs");

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  // Stub only Supabase Auth fields missing from the repository's local snapshot.
  await db.exec(`
    alter table auth.users add column phone_confirmed_at timestamptz,
      add column email_confirmed_at timestamptz,add column created_at timestamptz default now();
    create table auth.sessions(id uuid primary key,user_id uuid references auth.users,not_after timestamptz);
    create table auth.identities(user_id uuid references auth.users,provider text);
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('role',auth.role(),'sub',auth.uid(),
        'session_id',nullif(current_setting('request.jwt.claim.session_id',true),''))
    $$;
  `);
  for (const migration of [
    "20260917085852_staff_awards_owner_analytics.sql",
    "20260917174921_profile_visitors.sql",
    "20260918120000_social_presence_profile_and_analytics.sql",
    "20260918152000_owner_universal_awards.sql",
    "20260918183000_owner_reward_revocation.sql",
    "20260918193000_premium_room_arcade.sql",
    "20261217142804_crystal_earning_limits.sql",
    "20261217142807_gift_currency_progression.sql",
    "20261217142956_staff_console_controls.sql",
  ]) await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations", migration), "utf8"));

  const [owner, superAdmin, mod, store, customer] = Array.from({ length: 5 }, () => randomUUID());
  for (const [id, n, role] of [[owner, 1000, "owner"], [superAdmin, 1001, "super_admin"],
    [mod, 1003, "moderator"], [store, 10545, "user"], [customer, 10546, "user"]]) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,role,username,display_name,unlimited_system_spend) values($1,$2,$3,$4,$4,$5)", [id,n,role,"test"+n,role==="owner"]);
    await db.query("insert into public.wallets(user_id,coins,crystals) values($1,250,10)", [id]);
  }
  const one = async (q,args=[]) => (await db.query(q,args)).rows[0];
  const call = (id, action="overview", payload={}) => asUser(db,id,async () =>
    (await one("select public.staff_console($1,$2) r",[action,JSON.stringify(payload)])).r);
  return { db, owner, superAdmin, store, customer, mod, one, call };
}

test("Three roles, limited results, stale writes and immediate staff removal", { timeout:90000 }, async t => {
  const { db, owner, superAdmin, store, customer, mod, one, call } = await setup(t);
  const report = randomUUID(), banner = randomUUID(), event = randomUUID();
  await db.query("insert into public.user_reports(id,reporter_id,category,details) values($1,$2,'spam','Sensitive report')", [report,customer]);
  await db.query("insert into public.dynamic_banners(id,title) values($1,'Midnight')",[banner]);
  await db.query("insert into public.scheduled_events(id,host_id,title,starts_at) values($1,$2,'Sing',now())",[event,customer]);
  assert.equal((await one("select has_function_privilege('anon','public.staff_console(text,jsonb)','execute') allowed")).allowed,false);
  const reason = "Festival schedule";
  const member = { publicId:10545, active:true, reason };
  await assert.rejects(call(customer), /Staff access required/);
  await assert.rejects(call(store,"manager",member), /Staff access required/);
  await assert.rejects(call(mod,"manager",member), /unavailable/);
  await assert.rejects(call(superAdmin,"manager",{...member,publicId:1003}),/eligible/);
  await call(superAdmin,"manager",member);
  const shop = await call(store), safety = await call(mod), summary = await call(owner);
  assert.equal(shop.role,"store");
  assert.ok(shop.gifts.find(g=>g.currency==="CRYSTAL"));
  assert.equal(safety.role,"safety");
  assert.equal(safety.reports[0].details,"Sensitive report");
  assert.equal(safety.reports[0].reporter_id,undefined);
  assert.equal(summary.role,"super_admin");
  assert.deepEqual(summary.managers,[10545]);
  for (const k of ["reports","log","products","managers","billing"]) assert.equal(shop[k],undefined);
  for (const k of ["events","gifts","banners","log","managers","products"]) assert.equal(safety[k],undefined);
  const gift = shop.gifts.find(g=>g.active && g.currency==="COIN");
  const payload = {id: gift.id, active:false, reason};
  await assert.rejects(call(store,"gift",{...payload,reason:" "}), /reason/);
  await assert.rejects(call(mod,"gift",payload), /unavailable/);
  await assert.rejects(call(store,"manager",{...member,publicId:10546}), /unavailable/);
  await call(store,"gift",payload);
  await assert.rejects(call(store,"gift",payload),/State changed/);
  await call(store,"banner",{...payload,id:banner});
  await assert.rejects(call(store,"event",{...payload,id:event,active:true}), /unavailable/);
  const after = await call(superAdmin);
  assert.equal(after.gifts.find(g=>g.id===gift.id).active,false);
  assert.equal(after.events.find(g=>g.id===event).active,false);
  assert.equal(after.banners.find(g=>g.id===banner).active,false);
  const review = {id:report,previous:"open",status:"reviewing",reason:"Triaged report"};
  await assert.rejects(call(store,"report",review),/unavailable/);
  await assert.rejects(call(mod,"report",{...review,status:"resolved"}),/State changed/);
  await call(mod,"report",review);
  await call(mod,"report",{...review,previous:"reviewing",status:"resolved"});
  assert.deepEqual((await call(mod)).reports,[]);
  await asUser(db,store,async () => {
    await assert.rejects(db.query("update public.gift_catalog set active=true"),/permission denied/);
    await assert.rejects(db.query("select * from private.staff_change_log"),/permission denied/);
    await assert.rejects(db.query("insert into private.store_managers(user_id) values($1)",[customer]),/permission denied/);
  });
  const room = randomUUID();
  await db.query("insert into public.rooms(id,created_by,name,is_live) values ($1,$2,'Evening',true)", [room,customer]);
  await asUser(db,store,async()=>{
    await db.query("select public.room_session($1,'join',$2)",[room,{visitId: randomUUID()}]);
    const g = await one("select id from public.gift_catalog where active and currency_type='COIN' order by coin_price limit 1");
    const { r } = await one("select public.send_live_gift($1,$2,$3,1,$4) r",[room,customer,g.id,randomUUID()]);
    assert.equal(r.sender_xp,0);
    assert.equal(r.recipient_xp,0);
  });
  await call(owner,"manager",{...member,active:false});
  await assert.rejects(call(store), /Staff access required/);
  const log = (await call(owner)).log;
  assert.equal(log.length,6);
  assert.equal(log[0].admin_id,owner);
  assert.equal(log[0].target_user_id,store);
  assert.ok(log.every(x=>x.reason && x.occurred_at));
  for (const statement of ["delete from","truncate","update"]) {
    await assert.rejects(db.query(statement+" private.staff_change_log"+(statement==="update"?" set reason='x'":"")),/append-only/);
  }
});

test("Old owner clients cannot mint currencies or levels. Existing award reversals are audited", { timeout:90000 }, async t=>{
  const { db, owner, customer, one, call } = await setup(t);
  const revoke = randomUUID();
  await db.query("insert into public.level_thresholds(track,level,required_points) values('user',2,100) on conflict do nothing");
  await db.query("alter table private.owner_grants disable trigger guard_owner_awards");
  await db.query("insert into private.owner_grants(request_id,owner_id,recipient_id,kind,amount,reason) values($1,$2,$3,'coins',50,'Earlier grant')",[revoke,owner,customer]);
  await db.query("alter table private.owner_grants enable trigger guard_owner_awards");
  await asUser(db,customer,async()=>{
    await assert.rejects(db.query("select public.owner_revoke_reward($1,'Untrusted caller')",[revoke]),/Owner access/);
    await assert.rejects(db.query("select public.owner_reward_history($1)",[customer]),/Owner access/);
  });
  await asUser(db,owner,async()=>{
    await db.query("select public.owner_reward_history($1)",[customer]);
    for (const kind of ["coins","crystals","diamonds","level"]) {
      const payload = {userId:customer,requestId:randomUUID(),amount:100,level:2,track:"user",kind,reason:"Old app"};
      await assert.rejects(db.query("select public.owner_grant('grant',$1)",[JSON.stringify(payload)]),/Manual currency and level/);
    }
    await db.query("select public.owner_revoke_reward($1,'Earlier award in error')",[revoke]);
  });
  const wallet = await one("select coins,crystals,diamonds from public.wallets where user_id=$1",[customer]);
  assert.deepEqual(wallet,{coins:200,crystals:10,diamonds:0});
  const [row] = (await call(owner)).log;
  assert.equal(row.target_user_id,customer);
  assert.equal(row.amount,-50);
  assert.equal(row.currency,"coins");
  assert.equal(row.reason,"Earlier award in error");
});
