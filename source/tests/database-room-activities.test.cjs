const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const migration=fs.readdirSync(path.join(__dirname,'../supabase/migrations')).find(f=>f.endsWith('_room_pk_and_free_draw.sql'));
const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations',migration),'utf8');
const isNative=Boolean(process.env.SNUGGLEE_TEST_DATABASE_URL);

async function setup(t){
 const db=await makeDatabase();t.after(()=>db.close());
 if(!isNative)await db.exec(`create schema extensions;
  create function extensions.gen_salt(text,integer) returns text language sql as $$select 'test-salt'::text$$;
  create function extensions.crypt(text,text) returns text language sql as $$select 'hash'::text$$;
  -- Isolated test substitute only; production calls real pgcrypto randomness.
  create function extensions.gen_random_bytes(integer) returns bytea language plpgsql as $$
  declare v text:=current_setting('test.random_bytes',true);first text;begin
   if coalesce(v,'')='' then return decode(substr(md5(random()::text),1,$1*2),'hex');end if;
   first:=split_part(v,',',1);perform set_config('test.random_bytes',substr(v,length(first)+2),false);
   return decode(first,'hex');end;$$;`);
 for(const f of ['0005_profile_level_progress_details.sql','20260918200411_room_share_links.sql','20260918201612_live_room_control_system.sql'])await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',f),'utf8'));
 await db.exec(sql);
 for(const f of ['20261217142807_gift_currency_progression.sql','20261217144913_member_only_pk_scores.sql'])
  await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations',f),'utf8'));
 const ids=Object.fromEntries(['host','opponent','listener','admin','outsider','owner'].map(n=>[n,randomUUID()]));
 let publicId=40000;
 for(const [name,id] of Object.entries(ids)){
  await db.query('insert into auth.users(id)values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,username,display_name,role,unlimited_system_spend)values($1,$2,$3,$3,$4,$5)',[id,name==='owner'?1000:publicId++,name,name==='owner'?'owner':'user',name==='owner']);
  await db.query('insert into public.wallets(user_id,coins,crystals)values($1,100,10)',[id]);
 }
 const room=randomUUID();
 await db.query("insert into public.rooms(id,created_by,name,is_live,seat_count,games_enabled)values($1,$2,'Activities test',true,9,true)",[room,ids.host]);
 for(const name of ['host','opponent','listener','admin','owner'])await db.query('insert into public.room_members(room_id,user_id,room_role,seat_number,last_seen_at)values($1,$2,$3,$4,clock_timestamp())',[room,ids[name],name==='host'?'host':name==='admin'?'cohost':name==='opponent'?'speaker':'listener',name==='host'?1:name==='opponent'?2:null]);
 // pg sends JS arrays as SQL array literals, so an empty array would become a JSON object.
 const call=(who,action='get',payload={},roomId=room)=>asUser(db,ids[who]||who,async()=> (await db.query('select public.room_activity($1,$2,$3::text::jsonb) result',[roomId,action,payload===null?null:JSON.stringify(payload)])).rows[0].result);
 const intent=(p={})=>({requestKey:randomUUID(),issuedAt:new Date().toISOString(),...p});
 const start=(p={})=>call('host','start_pk',intent({opponentId:ids.opponent,duration:180,...p}));
 const transition=(who,action,pk)=>call(who,action,intent({pkId:pk.id,version:pk.version}));
 const wallet=async()=> (await db.query('select user_id,coins,crystals from public.wallets order by user_id')).rows;
 const agePK=async()=>db.query("update private.room_pk_sessions set created_at=clock_timestamp()-interval '11 seconds' where room_id=$1",[room]);
 const ageDraw=async()=>db.query("update private.room_free_draws set created_at=clock_timestamp()-interval '11 seconds' where room_id=$1",[room]);
 return {db,ids,room,call,intent,start,transition,wallet,agePK,ageDraw};
}

test('Room activities: authenticated active visible fresh membership and private-table isolation',{timeout:60000},async t=>{
 const {db,ids,room,call,intent}=await setup(t);
 const a=await call('host');assert.equal(a.canManage,true);assert.equal(a.canStartPk,true);assert.equal(a.eligibleCount,5);
 assert.equal((await call('admin')).canManage,true);assert.equal((await call('admin')).canStartPk,false);assert.equal((await call('listener')).canManage,false);
 await assert.rejects(()=>call('outsider'),/Join this live room/);
 await db.query("update public.room_members set last_seen_at=now()-interval '2 minutes' where room_id=$1 and user_id=$2",[room,ids.listener]);
 await assert.rejects(()=>call('listener'),/Join this live room/);
 await db.query('insert into private.room_staff_visibility(room_id,user_id,invisible)values($1,$2,true)',[room,ids.owner]);
 await assert.rejects(()=>call('owner'),/Become visible/);assert.equal((await call('host')).eligibleCount,3);
 await db.query("insert into public.account_controls(user_id,status,reason)values($1,'suspended','test')",[ids.opponent]);
 await assert.rejects(()=>call('opponent'),/restricted/);
 await db.query('update public.rooms set games_enabled=false where id=$1',[room]);await assert.rejects(()=>call('host'),/games enabled/);
 await db.query('update public.rooms set games_enabled=true where id=$1',[room]);
 for(const name of ['room_pk_sessions','room_free_draws','room_activity_requests']){
  await asUser(db,ids.host,async()=>{
   for(const q of [`select * from private.${name}`,`update private.${name} set room_id=room_id`,`delete from private.${name}`])await assert.rejects(()=>db.query(q),/permission denied/);
  });
  const m=(await db.query("select relrowsecurity rls,has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') access from pg_class where oid=$1::regclass",['private.'+name])).rows[0];assert.equal(m.rls,true);assert.equal(m.access,false);
 }
 await db.exec('set role anon');await assert.rejects(()=>db.query('select public.room_activity($1,$2,$3)',[room,'get',{}]),/permission denied/);await db.exec('reset role');
 const f=(await db.query("select prosecdef,proconfig from pg_proc where oid='public.room_activity(uuid,text,jsonb)'::regprocedure")).rows[0];assert.equal(f.prosecdef,false);assert.ok(f.proconfig.some(x=>x.startsWith('search_path=')));
 for(const [action,payload] of [[null,{}],['oops',{}],['get',null],['get',[]],['get',{data:'x'.repeat(2049)}]])await assert.rejects(()=>call('host',action,payload),/Invalid room activity/);
 await assert.rejects(()=>call('host','draw',{requestKey:'bad',issuedAt:new Date().toISOString()}),/request key/);
 await assert.rejects(()=>call('host','draw',intent({issuedAt:'not-a-date'})),/request time/);
});

test('PK: host invitation, explicit seated opponent consent, stale versions and retry results',{timeout:60000},async t=>{
 const {db,ids,room,call,intent,start,transition,agePK,wallet}=await setup(t),before=await wallet();
 await assert.rejects(()=>call('admin','start_pk',intent({opponentId:ids.opponent})),/Only the room host/);
 await assert.rejects(()=>start({opponentId:ids.host}),/Both PK players/);
 await assert.rejects(()=>start({opponentId:ids.listener}),/Both PK players/);
 const payload=intent({opponentId:ids.opponent,duration:60}),a=await call('host','start_pk',payload);
 assert.equal(a.pk.status,'pending');assert.equal(a.pk.duration,60);assert.equal((await call('host','start_pk',payload)).pk.id,a.pk.id);
 await assert.rejects(()=>start(),/already open/);
 await assert.rejects(()=>transition('host','accept_pk',a.pk),/Only the invited opponent/);
 const accept=intent({pkId:a.pk.id,version:a.pk.version}),b=await call('opponent','accept_pk',accept);assert.equal(b.pk.status,'active');
 assert.equal(Date.parse(b.pk.endsAt)-Date.parse(b.pk.startsAt),60000);
 assert.equal((await call('opponent','accept_pk',accept)).pk.version,b.pk.version);
 await assert.rejects(()=>transition('opponent','decline_pk',a.pk),/PK changed/);
 await assert.rejects(()=>transition('listener','cancel_pk',b.pk),/Only the PK players/);
 assert.equal((await transition('host','cancel_pk',b.pk)).pk.status,'cancelled');
 await agePK();const next=await start();assert.notEqual(next.pk.id,b.pk.id);
 assert.equal((await call('host','start_pk',payload)).pk.id,a.pk.id,'delayed retry returns original session');
 await assert.rejects(()=>call('host','start_pk',{...payload,duration:300}),/already used/);
 assert.deepEqual(await wallet(),before);
 assert.equal((await db.query('select count(*)::int n from private.room_pk_sessions where room_id=$1',[room])).rows[0].n,2);
});

test('PK: consent rechecks current seating; expiry, decline and departed players are server-bound',{timeout:60000},async t=>{
 const {db,ids,room,call,start,transition,agePK}=await setup(t);
 let a=await start();await db.query('update public.room_members set seat_number=null where room_id=$1 and user_id=$2',[room,ids.opponent]);
 await assert.rejects(()=>transition('opponent','accept_pk',a.pk),/Both PK players/);
 await db.query('update public.room_members set seat_number=2 where room_id=$1 and user_id=$2',[room,ids.opponent]);
 assert.equal((await transition('opponent','decline_pk',a.pk)).pk.status,'declined');
 await agePK();a=await start();await db.query("update private.room_pk_sessions set expires_at=clock_timestamp()-interval '1 second' where id=$1",[a.pk.id]);
 assert.equal((await call('host')).pk.status,'expired');await assert.rejects(()=>transition('opponent','accept_pk',a.pk),/PK changed/);
 await agePK();a=await start();await db.query('delete from public.room_members where room_id=$1 and user_id=$2',[room,ids.opponent]);
 assert.equal((await call('host')).pk.status,'cancelled');
});

test('PK: only verified same-room coin gifts in accepted time window count; final score freezes',{timeout:60000},async t=>{
 const {db,ids,room,call,start,transition,wallet}=await setup(t),before=await wallet();let a=await start();a=await transition('opponent','accept_pk',a.pk);
 await db.query("update private.room_pk_sessions set starts_at=clock_timestamp()-interval '60 seconds',ends_at=clock_timestamp()+interval '10 seconds' where id=$1",[a.pk.id]);
 const gift=randomUUID(),otherRoom=randomUUID();
 await db.query("insert into public.gift_catalog(id,sku,name,artwork_key,coin_price)values($1,'activity-test','Gift','rose',10)",[gift]);
 await db.query("insert into public.rooms(id,created_by,name,is_live)values($1,$2,'Other',true)",[otherRoom,ids.host]);
 for(const [recipient,coin,crystal,system,where,offset] of [
  [ids.host,10,0,false,room,-20],[ids.opponent,20,0,false,room,-15],[ids.host,999,0,true,room,-10],
  [ids.opponent,0,9,false,room,-10],[ids.listener,100,0,false,room,-10],[ids.host,200,0,false,otherRoom,-10],
  [ids.host,300,0,false,room,-80],[ids.opponent,400,0,false,room,20]
 ])await db.query('insert into public.gift_receipts(sender_id,recipient_id,gift_id,quantity,coin_value,crystal_value,system_spend,room_id,created_at)values($1,$2,$3,1,$4,$5,$6,$7,clock_timestamp()+make_interval(secs=>$8))',[ids.listener,recipient,gift,coin,crystal,system,where,offset]);
 await db.query("insert into public.gift_receipts(sender_id,recipient_id,gift_id,coin_value,room_id,staff_send,created_at)values($1,$2,$3,900,$4,true,clock_timestamp()-interval '10 seconds')",[ids.admin,ids.host,gift,room]);
 let result=await call('host');assert.equal(result.pk.host.score,10);assert.equal(result.pk.opponent.score,20);assert.equal(result.pk.status,'active');
 await db.query("update private.room_pk_sessions set ends_at=clock_timestamp()-interval '1 second' where id=$1",[a.pk.id]);
 result=await call('host');assert.equal(result.pk.status,'completed');assert.equal(result.pk.host.score,10);assert.equal(result.pk.opponent.score,20);
 await db.query("insert into public.gift_receipts(sender_id,recipient_id,gift_id,coin_value,room_id,created_at)values($1,$2,$3,500,$4,clock_timestamp()-interval '5 seconds')",[ids.listener,ids.host,gift,room]);
 const frozen=await call('opponent');assert.equal(frozen.pk.host.score,10);assert.equal(frozen.pk.version,result.pk.version);
 assert.deepEqual(await wallet(),before);
});

test('Free draw: permissions, shared winner, full eligible set, cooldown and delayed retry safety',{timeout:60000},async t=>{
 const {db,ids,room,call,intent,ageDraw,wallet}=await setup(t),before=await wallet();
 await assert.rejects(()=>call('listener','draw',intent()),/Only the room host or an admin/);
 await db.query('insert into private.room_staff_visibility(room_id,user_id,invisible)values($1,$2,true)',[room,ids.owner]);
 await db.query("update public.room_members set last_seen_at=now()-interval '2 minutes' where room_id=$1 and user_id=$2",[room,ids.listener]);
 const request=intent(),a=await call('admin','draw',request);assert.equal(a.draw.participantCount,3);assert.ok([ids.host,ids.opponent,ids.admin].includes(a.draw.winner.id));
 assert.equal((await call('opponent')).draw.id,a.draw.id);assert.equal((await call('admin','draw',request)).draw.id,a.draw.id);
 await assert.rejects(()=>call('host','draw',intent()),/Wait 10 seconds/);
 await ageDraw();const b=await call('host','draw',intent());assert.notEqual(b.draw.id,a.draw.id);
 assert.equal((await call('admin','draw',request)).draw.id,a.draw.id,'a delayed retry never chooses another winner');
 await ageDraw();await db.query('delete from public.room_members where room_id=$1 and user_id<>$2',[room,ids.host]);
 await assert.rejects(()=>call('host','draw',intent()),/At least two/);assert.deepEqual(await wallet(),before);
});

test('Free draw: rejection sampling excludes upper biased tail and reaches first/last candidate',{timeout:60000},async t=>{
 const {db,ids,room,call,intent,ageDraw}=await setup(t);
 await db.query('delete from public.room_members where room_id=$1 and user_id not in($2,$3,$4)',[room,ids.host,ids.opponent,ids.listener]);
 const sorted=[ids.host,ids.opponent,ids.listener].sort();
 if(!isNative){
  await db.query("select set_config('test.random_bytes','ffffffff,00000000',false)");
  assert.equal((await call('host','draw',intent())).draw.winner.id,sorted[0]);
  assert.equal((await db.query("select current_setting('test.random_bytes',true) value")).rows[0].value,'','ffffffff must be rejected for three candidates');
  await ageDraw();await db.query("select set_config('test.random_bytes','00000002',false)");
  assert.equal((await call('host','draw',intent())).draw.winner.id,sorted[2]);
 }else assert.ok(sorted.includes((await call('host','draw',intent())).draw.winner.id));
});

test('Room activities: PK invite throttles and fresh request timestamp policy',{timeout:60000},async t=>{
 const {db,ids,room,call,intent,start,transition,agePK}=await setup(t);
 let a=await start();await transition('host','cancel_pk',a.pk);await assert.rejects(()=>start(),/Wait 10 seconds/);
 await agePK();
 for(let i=0;i<19;i++)await db.query("insert into private.room_pk_sessions(room_id,host_id,opponent_id,status,duration,created_at,expires_at)values($1,$2,$3,'cancelled',60,clock_timestamp()-interval '20 seconds',clock_timestamp()+interval '60 seconds')",[room,ids.host,ids.opponent]);
 await assert.rejects(()=>start(),/20 PK invitations/);
 await db.query("update private.room_pk_sessions set created_at=now()-interval '61 minutes' where room_id=$1",[room]);
 assert.equal((await start()).pk.status,'pending');
 for(const issuedAt of [new Date(Date.now()-25*3600000).toISOString(),new Date(Date.now()+6*60000).toISOString()])await assert.rejects(()=>call('host','draw',intent({issuedAt})),/request expired/);
});

test('Room activities: bounded lazy retention preserves latest/referenced results and rejects expired nonce replay',{timeout:60000},async t=>{
 const {db,ids,room,call,intent}=await setup(t),oldRequest=intent({issuedAt:new Date(Date.now()-31*86400000).toISOString()});
 const referenced=randomUUID(),latest=randomUUID();
 await db.query("insert into private.room_free_draws(id,room_id,drawn_by,winner_id,participant_count,created_at)values($1,$3,$4,$4,5,now()-interval '32 days'),($2,$3,$4,$4,5,now()-interval '31 days')",[referenced,latest,room,ids.host]);
 await db.query("insert into private.room_activity_requests(room_id,actor_id,request_key,action,payload,draw_id,created_at)values($1,$2,$3,'draw',$4,$5,now())",[room,ids.host,randomUUID(),{issuedAt:new Date().toISOString()},referenced]);
 await db.query("insert into private.room_activity_requests(room_id,actor_id,request_key,action,payload,draw_id,created_at)values($1,$2,$3,'draw',$4,$5,now()-interval '31 days')",[room,ids.host,oldRequest.requestKey,{issuedAt:oldRequest.issuedAt},latest]);
 await db.query("insert into private.room_activity_requests(room_id,actor_id,request_key,action,payload,created_at)select $1,$2,gen_random_uuid(),'draw','{}',now()-interval '31 days' from generate_series(1,205)",[room,ids.host]);
 await db.query("insert into private.room_free_draws(room_id,drawn_by,winner_id,participant_count,created_at)select $1,$2,$2,5,now()-interval '33 days' from generate_series(1,25)",[room,ids.host]);
 assert.equal((await db.query("select count(*)::int n from private.room_activity_requests where created_at<now()-interval '30 days'")).rows[0].n,206);
 await call('host','get');assert.equal((await db.query("select count(*)::int n from private.room_activity_requests where created_at<now()-interval '30 days'")).rows[0].n,206,'ordinary snapshot performs no cleanup');
 await call('host','draw',intent());
 assert.equal((await db.query("select count(*)::int n from private.room_activity_requests where created_at<now()-interval '30 days'")).rows[0].n,6,'cleanup batch limited to 200');
 assert.equal((await db.query('select count(*)::int n from private.room_free_draws where id=$1',[referenced])).rows[0].n,1,'referenced old result preserved');
 assert.ok((await db.query("select count(*)::int n from private.room_free_draws where created_at<now()-interval '30 days'")).rows[0].n>=7,'draw purge batch limited to 20');
 await assert.rejects(()=>call('host','draw',oldRequest),/request expired/);
 assert.equal((await call('opponent')).draw.participantCount,5);
});

test('Room activities: bounded profile response still draws from every eligible member',{timeout:60000},async t=>{
 const {db,ids,room,call,intent}=await setup(t);let num=50000;
 for(let i=0;i<120;i++){
  const id=`ffffffff-ffff-4fff-8fff-${String(i).padStart(12,'0')}`;
  await db.query('insert into auth.users(id)values($1)',[id]);await db.query('insert into public.profiles(id,public_id,username,display_name)values($1,$2,$3,$3)',[id,num++,'ActivityAudience'+i]);
  await db.query('insert into public.room_members(room_id,user_id,last_seen_at)values($1,$2,clock_timestamp())',[room,id]);
 }
 const snap=await call('host');assert.equal(snap.eligibleCount,125);assert.ok(snap.eligible.length<=113);assert.equal(snap.eligible.some(p=>p.id===ids.host&&p.seated),true);assert.equal(snap.eligible.some(p=>p.id===ids.opponent&&p.seated),true);
 if(!isNative)await db.query("select set_config('test.random_bytes','0000007c',false)");
 const result=await call('host','draw',intent());assert.equal(result.draw.participantCount,125);
 if(!isNative)assert.equal(result.draw.winner.id,'ffffffff-ffff-4fff-8fff-000000000119','last audience member remains eligible beyond profile response cap');
 assert.ok(sql.includes('extensions.gen_random_bytes(4)'));
});
