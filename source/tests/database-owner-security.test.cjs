const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const OWNER='a1000000-0000-4000-8000-000000000001',SUPER='a1000000-0000-4000-8000-000000000002',USER='a1000000-0000-4000-8000-000000000003';
test('owner security protects sign-in/device data and owner mutations at the database',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 await db.exec('create table auth.sessions(id uuid,user_id uuid,created_at timestamptz,updated_at timestamptz,ip inet,user_agent text,refresh_secret text)');
 for(const [id,num,role] of [[OWNER,1000,'owner'],[SUPER,1001,'super_admin'],[USER,10505,'user']]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,username,display_name,role,unlimited_system_spend) values($1,$2,$3,$3,$4,$5)',[id,num,'security'+num,role,role==='owner']);
 }
 await db.exec(fs.readFileSync('supabase/migrations/20260917125054_owner_account_security.sql','utf8'));
 await db.query("insert into auth.sessions values(gen_random_uuid(),$1,now(),now(),'203.0.113.7','Android test agent','NEVER_RETURN_SECRET')",[USER]);
 await db.query("insert into private.device_accounts(device_hash,user_id) values(repeat('a',64),$1)",[USER]);
 const room='a2000000-0000-4000-8000-000000000001';
 await db.query("insert into public.rooms(id,created_by,name,is_live) values($1,$2,'Security test room',true)",[room,SUPER]);
 for(const id of [OWNER,SUPER])await db.query("insert into public.room_members(room_id,user_id,room_role,last_seen_at) values($1,$2,'listener',now())",[room,id]);
 await asUser(db,SUPER,async()=>{
  for(const verb of ['mute','unmute','kick','room_block','room_unblock']) await assert.rejects(()=>db.query('select public.moderate_room_member($1,$2,$3,null,null)',[room,OWNER,verb]),/cannot moderate|Only the owner/i);
  await assert.rejects(()=>db.query("select public.release_action('admin_action',$1)",[{action:'suspend',userId:OWNER,note:'Attempted forbidden owner action'}]),/authority|owner/i);
 });
 const call=(action,payload)=>db.query('select public.owner_account_security($1,$2) as result',[action,payload]).then(r=>r.rows[0].result);
 const payload={userId:USER,reason:'Investigate a reported account access problem'};
 for(const id of [SUPER,USER])await asUser(db,id,async()=>{
  await assert.rejects(()=>call('detail',payload),/Owner access required/);
  await assert.rejects(()=>call('list',{reason:payload.reason}),/Owner access required/);
  await assert.rejects(()=>db.query("select public.account_support('detail',$1)",[payload]),/Owner access required/);
  await assert.rejects(()=>db.query("select private.account_support_before_owner_security('detail',$1)",[payload]),/permission denied/);
  await assert.rejects(()=>db.query('select * from auth.sessions'),/permission denied/);
 });
 await asUser(db,OWNER,async()=>{
  await assert.rejects(()=>call('detail',{...payload,reason:'short'}),/reason/);
  const d=await call('detail',payload);assert.equal(d.sessions[0].ip_address,'203.0.113.7');assert.equal(d.devices[0].fingerprint,'a'.repeat(16));assert.equal(d.ip_location,null);
  assert.ok(!JSON.stringify(d).includes('NEVER_RETURN_SECRET'));assert.ok(!('id' in d.sessions[0]));
  assert.equal((await call('list',{reason:payload.reason})).length,3);
  assert.equal((await call('list',{reason:payload.reason,search:'10505'}))[0].id,USER);
 });
 assert.equal((await db.query("select count(*)::int n from public.audit_logs where action='owner_security_view'")).rows[0].n,1);
 // Simulate a privileged RPC: the owner guard must still inspect the actual caller.
 await db.exec(`create function public.fixture_owner_update(p_target uuid) returns void language sql security definer as $$update public.profiles set display_name='Changed' where id=p_target$$; grant execute on function public.fixture_owner_update(uuid) to authenticated;`);
 await asUser(db,SUPER,()=>assert.rejects(()=>db.query('select public.fixture_owner_update($1)',[OWNER]),/Only the owner/));
 await asUser(db,OWNER,()=>db.query('select public.fixture_owner_update($1)',[OWNER]));
 await db.exec(`create function public.fixture_owner_control(p_target uuid) returns void language sql security definer as $$insert into public.account_controls(user_id,status) values(p_target,'suspended')$$; grant execute on function public.fixture_owner_control(uuid) to authenticated;`);
 await asUser(db,SUPER,()=>assert.rejects(()=>db.query('select public.fixture_owner_control($1)',[OWNER]),/Only the owner/));
 assert.equal((await db.query('select count(*)::int n from public.account_controls where user_id=$1',[OWNER])).rows[0].n,0);
});
