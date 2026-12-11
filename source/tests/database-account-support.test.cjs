const {test}=require('node:test'),assert=require('node:assert/strict');
const {makeDatabase,asUser,action}=require('./database-harness.cjs');
const A='91000000-0000-4000-8000-000000000001',B='91000000-0000-4000-8000-000000000002';
const OWNER='91000000-0000-4000-8000-000000000003',MOD='91000000-0000-4000-8000-000000000004';
const consent={platform:'android',model:'Test phone',osVersion:'15',appVersion:'3.8.2',noticeVersion:'support-device-v1',accepted:true};
async function call(db,name,payload={}){return (await db.query('select public.account_support($1,$2) as result',[name,payload])).rows[0].result;}
async function setup(t){
 const db=await makeDatabase();t.after(()=>db.close());
 for(const [id,num,role] of [[A,100001,'user'],[B,100002,'user'],[OWNER,1000,'owner'],[MOD,1003,'moderator']]){
  await db.query("insert into auth.users(id,email,phone,raw_user_meta_data) values($1,'private@example.test','+15555550123','{\"secret_test_marker\":true}')",[id]);
  await db.query('insert into public.profiles(id,public_id,role,username,display_name,avatar_url,cover_url,unlimited_system_spend) values($1,$2,$3,$4,$4,$5,$6,$7)',[id,num,role,'support'+num,'https://example.test/avatar.png','https://example.test/cover.png',role==='owner']);
 }
 return db;
}
test('support details require authorization, audit reason and an explicit output allowlist',{timeout:60000},async t=>{
 const db=await setup(t),request={userId:A,reason:'Investigate a profile photo support request'};
 await assert.rejects(()=>call(db,'detail',request),/Sign in/);
 for(const id of [A,B,MOD]) await asUser(db,id,()=>assert.rejects(()=>call(db,'detail',request),/Admin access/));
 await asUser(db,OWNER,async()=>{
  await assert.rejects(()=>call(db,'detail',{userId:A,reason:'short'}),/reason/);
  await assert.rejects(()=>call(db,'detail',{...request,includePasswords:true}),/Unsupported fields/);
  const result=await call(db,'detail',request);
  assert.deepEqual(Object.keys(result).sort(),['account','diagnostics']);
  assert.deepEqual(Object.keys(result.account).sort(),['id','public_id','username','display_name','avatar_url','cover_url','created_at','role','verified','onboarding_completed','status'].sort());
  assert.equal(result.account.id,A);assert.equal(result.account.status,'active');assert.equal(result.diagnostics,null);
  for(const secret of ['private@example.test','+15555550123','secret_test_marker','password','raw_user_meta_data'])assert.ok(!JSON.stringify(result).includes(secret));
 });
 const logs=(await db.query("select * from public.audit_logs where action='account_support_view'")).rows;
 assert.equal(logs.length,1);assert.equal(logs[0].actor_id,OWNER);assert.equal(logs[0].target_id,A);
 assert.deepEqual(logs[0].metadata,{reason:request.reason,device_details_shared:false});
 await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')",[OWNER]);
 await asUser(db,OWNER,()=>assert.rejects(()=>call(db,'detail',request),/restricted/));
 await db.exec('set role anon');
 try {await assert.rejects(()=>call(db,'mine'),/permission denied/);await assert.rejects(()=>db.query('select * from public.support_diagnostics'),/permission denied/);}
 finally{await db.exec('reset role');}
});
test('device sharing is opt-in, scoped to the user, removable and expires before scheduled deletion',{timeout:60000},async t=>{
 const db=await setup(t);
 await asUser(db,A,async()=>{
  assert.equal(await call(db,'mine'),null);
  await assert.rejects(()=>call(db,'share',consent),/Open a support request/);
  await action(db,'support_create',{subject:'Upload problem',message:'My photo does not display.'});
  await assert.rejects(()=>call(db,'share',{...consent,accepted:false}),/Review and accept/);
  await assert.rejects(()=>call(db,'share',{...consent,accepted:'true'}),/Review and accept/);
  await assert.rejects(()=>call(db,'share',{...consent,noticeVersion:'old'}),/Review and accept/);
  for(const key of ['userId','ip','password','chats','deviceId','face'])await assert.rejects(()=>call(db,'share',{...consent,[key]:B}),/Unsupported fields/);
  await assert.rejects(()=>call(db,'share',{...consent,model:{serial:'private'}}),/Complete the device details/);
  const result=await call(db,'share',consent);
  assert.equal(result.model,consent.model);assert.equal(result.notice_version,consent.noticeVersion);
  assert.equal(new Date(result.expires_at)-new Date(result.shared_at),30*24*60*60*1000);
  assert.deepEqual(Object.keys(result).sort(),['platform','model','os_version','app_version','notice_version','shared_at','expires_at'].sort());
  assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,1);
  await assert.rejects(()=>db.query("update public.support_diagnostics set expires_at=now()+interval '100 days'"),/permission denied/);
  await assert.rejects(()=>db.query("insert into public.support_diagnostics(user_id,platform,model,os_version,app_version,notice_version) values($1,'android','forged','15','1','support-device-v1')",[B]),/permission denied/);
  await assert.rejects(()=>db.query('select public.sweep_support_diagnostics()'),/permission denied/);
 });
 for(const id of [B,OWNER])await asUser(db,id,async()=>{
  assert.equal(await call(db,'mine'),null);
  assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,0);
  await db.query('delete from public.support_diagnostics where user_id=$1',[A]);
 });
 assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,1);
 await asUser(db,OWNER,async()=>{
  const result=await call(db,'detail',{userId:A,reason:'Investigate the uploaded photo display problem'});
  assert.equal(result.diagnostics.model,consent.model);
 });
 await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')",[A]);
 await asUser(db,A,async()=>{
  await assert.rejects(()=>call(db,'share',consent),/restricted/);
  await assert.rejects(()=>call(db,'remove',{userId:B}),/Unsupported fields/);
  assert.deepEqual(await call(db,'remove'),{removed:true});assert.equal(await call(db,'mine'),null);
 });
 assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,0);
 await db.query('delete from public.account_controls where user_id=$1',[A]);
 await asUser(db,A,()=>call(db,'share',consent));
 await db.exec("update public.support_diagnostics set shared_at=now()-interval '31 days',expires_at=now()-interval '1 day'");
 await asUser(db,A,async()=>{assert.equal(await call(db,'mine'),null);assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,0);});
 await asUser(db,OWNER,async()=>assert.equal((await call(db,'detail',{userId:A,reason:'Follow up on the photo upload support case'})).diagnostics,null));
 await db.exec('set role service_role');
 try {assert.equal((await db.query('select public.sweep_support_diagnostics() as result')).rows[0].result.removed,1);}
 finally{await db.exec('reset role');}
 assert.equal((await db.query('select * from public.support_diagnostics')).rows.length,0);
 // Successful reads cannot be used as an unbounded account export.
 await db.query("delete from private.request_limits where user_id=$1 and action='account_support_detail'",[OWNER]);
 await asUser(db,OWNER,async()=>{
  for(let i=0;i<30;i++)await call(db,'detail',{userId:A,reason:'Test a bounded support lookup request'});
  await assert.rejects(()=>call(db,'detail',{userId:A,reason:'Test a bounded support lookup request'}),/Too many requests/);
 });
});
