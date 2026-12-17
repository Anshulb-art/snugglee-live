const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, createHash } = require("node:crypto");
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
    "20260918193000_premium_room_arcade.sql",
    "20261217142804_crystal_earning_limits.sql",
  ]) await db.exec(readFileSync(path.join(__dirname, "../supabase/migrations", migration), "utf8"));

  let sequence = 25000;
  async function login(id, device = randomUUID()) {
    const sid = randomUUID();
    await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [sid, id]);
    const hash = createHash("sha256").update(device).digest("hex");
    async function call(sql, args = []) {
      await db.query("select set_config('request.jwt.claim.session_id',$1,false)", [sid]);
      return asUser(db,id,async () => (await db.query("select "+sql+" as result",args)).rows[0].result);
    }
    const register = (h=hash) => call("public.register_device_account($1)",[h]);
    return {
      sid,id,hash,call,register,
      claim: (action="claim")=>call("public.daily_check_in($1)",[action]),
      apply: (code)=>call("public.apply_crystal_referral($1)",[code]),
    };
  }
  async function member(device, role="user") {
    const id = randomUUID();
    const n = ++sequence;
    await db.query("insert into auth.users(id,phone,phone_confirmed_at)values($1,$2,now())",[id,"+49176"+n]);
    await db.query("insert into public.profiles(id,public_id,username,display_name,role)values($1,$2,$3,$3,$4)",[id,n,"test"+n,role]);
    await db.query("insert into public.referral_codes(user_id,code)values($1,$2) on conflict do nothing",[id,"SN"+n]);
    const session = await login(id,device);
    assert.equal((await session.register()).allowed,true);
    return {...session, code:"SN"+n};
  }
  async function roomSeconds(m,seconds) {
    // Simulate accumulated server pulses to cross reward boundaries without a 15-minute delay.
    await db.query(`insert into private.crystal_room_time(user_id,device_hash,day_utc,seconds,last_pulse)
      values($1,$2,(now() at time zone 'UTC')::date,$3,now())
      on conflict(user_id,device_hash,day_utc) do update set seconds=excluded.seconds`, [m.id,m.hash,seconds]);
  }
  return {db,member,login,roomSeconds};
}

test("Crystal check-ins are server-bound and never issue Coins or duplicate XP",async t=>{
  const {db,member,login}=await setup(t);
  const a=await member("shared","super_admin");
  const b=await member("shared");
  const extra=await login(a.id,"other");
  await db.query("insert into public.wallets(user_id,coins,crystals,diamonds)values($1,700,25,11)",[a.id]);
  await db.query("insert into public.vip_tiers(tier,name,required_points,accent,benefit_summary)values(2,'Test',400,'#000000','Test') on conflict do nothing");
  await db.query("insert into public.vip_memberships(user_id,tier,lifetime_points)values($1,2,400)",[a.id]);
  assert.equal((await extra.claim()).eligible,false);
  assert.equal((await a.claim("status")).claimedToday,false);
  assert.equal((await a.claim("unknown")).eligible,false);
  const first=await a.claim();
  assert.equal(first.credited,50);
  assert.equal(first.earnedToday,50);
  assert.equal(first.claimedToday,true);
  assert.deepEqual(first.reward,{crystals:50,user_points:50});
  assert.equal((await a.claim()).alreadyClaimed,true);
  assert.deepEqual((await db.query("select tier,lifetime_points from public.vip_memberships where user_id=$1",[a.id])).rows,[{tier:2,lifetime_points:400}]);
  assert.equal((await db.query("select id from public.notifications where user_id=$1 and title='Daily check-in'",[a.id])).rows.length,1);
  assert.equal((await b.claim()).eligible,false);
  await extra.register();
  assert.equal((await extra.claim()).eligible,false);
  await a.register(extra.hash);
  assert.equal((await a.claim("status")).eligible,true);
  assert.deepEqual((await db.query("select coins,crystals,diamonds,user_points from public.wallets join public.level_progress using(user_id) where user_id=$1",[a.id])).rows,[{coins:700,crystals:75,diamonds:11,user_points:50}]);
  await assert.rejects(a.call("public.claim_room_arcade_reward($1,'fruit_party','coins')",[randomUUID()]),/permission denied/i);
  await assert.rejects(a.call("private.crystal_device()"),/permission denied/i);
  await db.query("delete from auth.sessions where id=$1",[a.sid]);
  assert.equal((await a.claim("status")).eligible,false);
});

test("Only live server heartbeats advance room progress, including the 15-minute boundary",async t=>{
  const {db,member,roomSeconds}=await setup(t);
  const a=await member(),host=await member();
  const room=randomUUID(),visitId=randomUUID();
  await db.query("insert into public.rooms(id,created_by,name,is_live,is_private,seat_count)values($1,$2,'Test live',true,false,8)",[room,host.id]);
  const visit=(action)=>a.call("public.room_session($1,$2,$3)",[room,action,{visitId,activeSeconds:8100,duration:8100}]);
  assert.equal((await visit("join")).ok,true);
  await a.claim();
  assert.equal((await a.claim("room")).credited,0);
  await assert.rejects(asUser(db,a.id,()=>db.query("update public.room_visits set active_seconds=8100 where id=$1",[visitId])),/permission denied/i);
  await db.query("update public.room_visits set last_seen_at=now()-interval '31 seconds' where id=$1",[visitId]);
  assert.equal((await visit("heartbeat")).ok,true);
  const progress=async()=>Number((await db.query("select coalesce(max(seconds),0) as n from private.crystal_room_time where user_id=$1",[a.id])).rows[0].n);
  const counted=await progress();
  const utcSeconds=Number((await db.query("select extract(epoch from (now() at time zone 'UTC')::time) as n")).rows[0].n);
  assert.ok(counted<=30);
  if(utcSeconds>31) assert.equal(counted,30);
  await db.query("update public.room_members set last_seen_at=now()-interval '91 seconds' where visit_id=$1",[visitId]);
  assert.equal((await visit("heartbeat")).ok,false);
  assert.equal(await progress(),counted);
  await roomSeconds(a,899);
  assert.equal((await a.claim("room")).credited,0);
  await roomSeconds(a,900);
  assert.equal((await a.claim("status")).roomAvailable,50);
  assert.equal((await a.claim("room")).credited,50);
  assert.equal((await a.claim("room")).credited,0);
});

test("Referrals require fresh verified members on distinct devices and share the 500/day cap",async t=>{
  const {db,member,roomSeconds}=await setup(t);
  const a=await member("inviter");
  const b=await member("invitee");
  const old=await member();
  await db.query("update auth.users set created_at=now()-interval '8 days' where id=any($1::uuid[])",[[old.id,a.id]]);
  await a.claim();
  assert.equal((await old.apply(a.code)).ok,false);
  assert.equal((await b.apply(a.code)).ok,false);
  await b.claim();
  assert.equal((await b.apply(a.code)).ok,false);
  await roomSeconds(b,900);
  assert.equal((await b.apply(b.code)).ok,false);
  await assert.rejects(asUser(db,b.id,()=>db.query("insert into public.referrals(inviter_id,invitee_id,code,status)values($1,$2,$3,'qualified')",[a.id,b.id,a.code])),/permission denied/i);
  await db.query("insert into public.referrals(inviter_id,invitee_id,code,status)values($1,$2,$3,'qualified')",[a.id,old.id,a.code]);
  assert.equal((await a.claim("referrals")).credited,0);
  assert.equal((await b.apply(a.code.toLowerCase())).ok,true);
  assert.equal((await b.apply(a.code)).alreadyApplied,true);
  assert.equal((await a.claim("status")).referralAvailable,50);
  assert.equal((await a.claim("referrals")).credited,50);
  assert.equal((await a.claim("referrals")).credited,0);
  await roomSeconds(a,8100);
  const capped=await a.claim("room");
  assert.equal(capped.credited,400);
  assert.equal(capped.earnedToday,500);
  assert.equal(capped.remainingToday,0);
  assert.equal(capped.roomAvailable,0);
  assert.equal((await a.claim("room")).credited,0);
  assert.equal((await a.claim()).credited,0);
  assert.deepEqual((await db.query("select currency,sum(amount)::int as amount,count(*)::int as n from public.wallet_ledger where user_id=$1 group by currency",[a.id])).rows,[{currency:'crystals',amount:500,n:3}]);
  const c=await member();
  await c.register(a.hash);
  await c.claim();
  await roomSeconds(c,900);
  assert.equal((await c.apply(a.code)).ok,false);
});

test("Verification trusts Auth, rate limits persist, and legacy rewards cannot be collected twice",async t=>{
  const {db,member}=await setup(t);
  for(const provider of ["google","apple"]){
    const a=await member();
    await db.query(`update auth.users set phone_confirmed_at=null,
      raw_user_meta_data='{"provider":"google","email_verified":true}'::jsonb,email_confirmed_at=now() where id=$1`,[a.id]);
    assert.equal((await a.claim()).eligible,false);
    await db.query("insert into auth.identities(user_id,provider)values($1,$2)",[a.id,provider]);
    assert.equal((await a.claim()).credited,50);
    await db.query("update auth.sessions set not_after=now()-interval '1 minute' where id=$1",[a.sid]);
    assert.equal((await a.claim("status")).eligible,false);
  }
  const b=await member();
  await db.query(`with campaign as (insert into public.reward_campaigns(name)values('Historical')returning id)
    insert into public.daily_reward_claims(user_id,campaign_id,cycle_start,day_number,reward)
    select $1,id,current_date,1,'{"coins":100}'::jsonb from campaign`,[b.id]);
  assert.equal((await b.claim()).credited,0);
  await db.exec("begin");
  try{
    await db.query("update private.request_limits set count=30,window_start=date_trunc('minute',now()) where user_id=$1 and action='crystal_earning'",[b.id]);
    assert.match((await b.apply("INVALID")).reason,/too many/i);
    assert.match((await b.claim("status")).reason,/too many/i);
  }finally{await db.exec("rollback");}
});

// PGlite is single-connection. Exercise real contention when the isolated
// loopback PostgreSQL test database is configured.
if (process.env.SNUGGLEE_TEST_DATABASE_URL) test("Concurrent check-in and room claims credit each reward only once", async t => {
  const {db,member,roomSeconds} = await setup(t);
  const a = await member("concurrent");
  const {Client} = require("pg");
  const url = new URL(process.env.SNUGGLEE_TEST_DATABASE_URL);
  url.pathname = "/" + (await db.query("select current_database() name")).rows[0].name;
  const clients = Array.from({length:6}, () => new Client({connectionString:url.toString()}));
  try {
    await Promise.all(clients.map(async c => {
      await c.connect();
      await c.query("set role authenticated");
      await c.query(`select set_config('request.jwt.claim.sub',$1,false),
        set_config('request.jwt.claim.session_id',$2,false),
        set_config('request.jwt.claim.role','authenticated',false)`,[a.id,a.sid]);
    }));
    async function race(action) {
      const results = await Promise.all(clients.map(c=>c.query("select public.daily_check_in($1) r",[action])));
      const credited = results.map(res=>res.rows[0].r.credited);
      assert.equal(credited.filter(x => x>0).length,1);
      return credited.reduce((sum,n)=>sum+n,0);
    }
    assert.equal(await race("claim"),50);
    await roomSeconds(a,8100);
    assert.equal(await race("room"),450);
    const wallet = (await db.query("select crystals from public.wallets where user_id=$1",[a.id])).rows[0];
    assert.equal(wallet.crystals,500);
    const ledger = await db.query("select amount from public.wallet_ledger where user_id=$1 and reference_type='crystal_reward'",[a.id]);
    assert.equal(ledger.rows.length,2);
  } finally {
    await Promise.all(clients.map(c=>c.end()));
  }
});
