const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {makeDatabase,asUser,action}=require('./database-harness.cjs');
test('launch safety records consent privately and reports exact content without trusting the target',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());const a=randomUUID(),b=randomUUID(),outsider=randomUUID(),owner=randomUUID(),moment=randomUUID(),room=randomUUID(),message=randomUUID();
 for(const [id,n,role] of [[a,123111,'user'],[b,123112,'user'],[outsider,123113,'user'],[owner,1000,'owner']]){
  await db.query('insert into auth.users(id)values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,username,display_name,role,unlimited_system_spend)values($1,$2,$3,$3,$4,$5)',[id,n,'launch'+n,role,role==='owner']);
 }
 await asUser(db,a,async()=>{
  for(const args of [['old',true,true],['2026-09-15.2',false,true],['2026-09-15.2',true,false]])await assert.rejects(()=>db.query('select public.accept_launch_policies($1,$2,$3)',args),/Accept/);
  for(let i=0;i<2;i++)await db.query("select public.accept_launch_policies('2026-09-15.2',true,true)");
  assert.equal((await db.query('select * from public.policy_acceptances')).rows.length,1);
  await assert.rejects(()=>db.query("insert into public.policy_acceptances values($1,'fake',now(),true)",[b]),/permission denied/);
  await action(db,'report',{userId:owner,category:'child_safety',note:'Staff safety test'});
  await action(db,'block',{userId:owner,blocked:true});
 });
 await asUser(db,b,async()=>assert.equal((await db.query('select * from public.policy_acceptances')).rows.length,0));
 await db.query("insert into public.moments(id,user_id,body)values($1,$2,'Test report content')",[moment,b]);
 await asUser(db,a,()=>action(db,'report',{userId:owner,momentId:moment,category:'other',note:'Review this'}));
 const report=(await db.query('select * from public.user_reports where reported_user_id=$1',[b])).rows[0];assert.equal(report.reported_user_id,b);assert.match(report.details,/Moment/);assert.ok(report.details.includes(moment));
 await db.query("update public.moments set visibility='private' where id=$1",[moment]);
 await asUser(db,outsider,()=>assert.rejects(()=>action(db,'report',{momentId:moment,category:'other'}),/unavailable/));
 await db.query("insert into public.rooms(id,created_by,name,is_live)values($1,$2,'Safety test',true)",[room,b]);
 await db.query("insert into public.room_members(room_id,user_id,room_role)values($1,$2,'listener')",[room,a]);
 await db.query("insert into public.room_messages(id,room_id,user_id,body)values($1,$2,$3,'Message to review')",[message,room,b]);
 await asUser(db,a,()=>action(db,'report',{messageId:message,category:'child_safety',note:'Review'}));
 await asUser(db,outsider,()=>assert.rejects(()=>action(db,'report',{messageId:message,category:'other'}),/unavailable/));
 await asUser(db,a,()=>assert.rejects(()=>action(db,'report',{userId:b,category:'invented'}),/category/));
});
