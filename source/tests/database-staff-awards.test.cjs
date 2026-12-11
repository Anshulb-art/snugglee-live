const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const A='10000000-0000-4000-8000-000000000001',S='10000000-0000-4000-8000-000000000002',O='10000000-0000-4000-8000-000000000003';
const requestId='20000000-0000-4000-8000-000000000001';
test('staff awards enforce authority, duration, idempotency and owner-only analytics',{timeout:90000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 await db.exec(fs.readFileSync('supabase/migrations/20260917085852_staff_awards_owner_analytics.sql','utf8'));
 for(const [id,num,role] of [[A,100001,'user'],[S,1001,'super_admin'],[O,1000,'owner']]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,role,username,display_name,unlimited_system_spend) values($1,$2,$3,$4,$4,$5)',[id,num,role,'test'+num,role==='owner']);
 }
 const award=async (action,payload={})=>(await db.query('select public.staff_award($1,$2) result',[action,JSON.stringify(payload)])).rows[0].result;
 let catalog;
 await asUser(db,S,async()=>{catalog=await award('catalog');assert.equal(catalog.maxDays,7);});
 const badge=catalog.items.find(i=>i.kind==='badge');assert.ok(badge);
 const payload={userId:A,itemId:badge.id,kind:'badge',requestId,days:7,reason:'Winner of the welcome host event'};
 await asUser(db,A,async()=>{
  await assert.rejects(()=>award('grant',payload),/Owner or super admin/);
  await assert.rejects(()=>db.query('select public.owner_analytics()'),/Owner access/);
  await assert.rejects(()=>db.query('select * from private.staff_awards'),/permission denied/);
 });
 await asUser(db,S,async()=>{
  await assert.rejects(()=>db.query('select public.owner_analytics()'),/Owner access/);
  await assert.rejects(()=>db.query("select public.room_session($1,'analytics','{}')",[A]),/Owner access/);
  await assert.rejects(()=>award('grant',{...payload,days:30}),/duration/);
  await assert.rejects(()=>award('grant',{...payload,userId:S}),/themselves/);
  await assert.rejects(()=>award('grant',{...payload,userId:O}),/regular member/);
  const first=await award('grant',payload);const second=await award('grant',payload);assert.deepEqual(second,first);
  await assert.rejects(()=>award('grant',{...payload,reason:'Different event award reason'}),/different award/);
 });
 assert.equal((await db.query('select count(*)::int n from private.staff_awards')).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int n from public.notifications where type='staff_award'")).rows[0].n,1);
 await db.query('insert into public.user_activity_stats(user_id,rooms_joined) values($1,7) on conflict(user_id) do update set rooms_joined=7',[A]);
 for(const id of [A,S])await asUser(db,id,async()=>assert.equal((await db.query('select * from public.user_activity_stats')).rows.length,0));
 await asUser(db,O,async()=>{const stats=(await db.query('select public.owner_analytics() result')).rows[0].result;assert.equal(stats.users,3);assert.equal(stats.roomsJoined,7);});
 await asUser(db,A,async()=>assert.equal((await db.query("select public.equip_member_style('badge',$1,true) result",[badge.id])).rows[0].result.ok,true));
 const cosmetic=catalog.items.find(i=>i.kind==='cosmetic');assert.ok(cosmetic,'seeded cosmetics present');
 await asUser(db,S,async()=>await assert.rejects(()=>db.query("select private.room_session_before_owner_analytics($1,'analytics','{}')",[A]),/permission denied/));
 const cp={...payload,itemId:cosmetic.id,kind:'cosmetic',requestId:'20000000-0000-4000-8000-000000000002'};
 await asUser(db,S,async()=>assert.ok((await award('grant',cp)).expires_at));
 await asUser(db,A,async()=>assert.equal((await db.query("select public.equip_member_style('cosmetic',$1,true) result",[cosmetic.id])).rows[0].result.ok,true));
 await db.query('update public.user_cosmetics set expires_at=null where user_id=$1 and cosmetic_id=$2',[A,cosmetic.id]);
 await asUser(db,O,async()=>assert.equal((await award('grant',{...cp,days:30,requestId:'20000000-0000-4000-8000-000000000003'})).expires_at,null));
 const room='30000000-0000-4000-8000-000000000001';
 await db.query("insert into public.rooms(id,created_by,name,is_live) values($1,$2,'Host room',true)",[room,A]);
 await asUser(db,A,async()=>{
  const config=await db.query("select public.room_session($1,'configure',$2) result",[room,{private:true}]);assert.ok(config.rows[0].result);
  await assert.rejects(()=>db.query("select public.room_session($1,'analytics','{}')",[room]),/Owner access/);
 });
 await asUser(db,O,async()=>assert.ok((await db.query("select public.room_session($1,'analytics','{}') result",[room])).rows[0].result));
 const help={userId:A,reason:'Welcome! Tap your microphone seat to see the speaking controls.',days:1,requestId:'20000000-0000-4000-8000-000000000004'};
 await asUser(db,A,async()=>await assert.rejects(()=>award('help',help),/Owner or super admin/));
 await asUser(db,S,async()=>{const result=await award('help',help);assert.equal(result.kind,'help');assert.deepEqual(await award('help',help),result);});
 assert.equal((await db.query("select count(*)::int n from public.notifications where type='staff_help'")).rows[0].n,1);
 await db.exec('set role anon');
 await assert.rejects(()=>award('catalog'),/permission denied/);
 await db.exec('reset role');
});
