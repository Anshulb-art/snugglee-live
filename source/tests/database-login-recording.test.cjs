const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const OWNER='e3000000-0000-4000-8000-000000000001',USER='e3000000-0000-4000-8000-000000000002',OTHER='e3000000-0000-4000-8000-000000000003',SUPER='e3000000-0000-4000-8000-000000000004';
const SESSION='e4000000-0000-4000-8000-000000000001',EXPIRED='e4000000-0000-4000-8000-000000000002',GATEWAY='e4000000-0000-4000-8000-000000000003';
const DEVICE={platform:'android',manufacturer:'Google',brand:'Google',model_name:'Pixel 10 Pro',model_id:'pixel10pro',os_name:'Android',os_version:'17',app_version:'3.9.6',app_build:'396',application_id:'com.snugglee.app',device_type:'phone',is_physical:true};
const MIGRATION='supabase/migrations/20261008223722_login_activity_device_recording.sql';
async function service(db,fn){await db.exec('set role service_role');await db.query("select set_config('request.jwt.claim.role','service_role',false)");try{return await fn();}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.role','',false)");}}
const record=(db,user=USER,session=SESSION,device=DEVICE,ip='8.8.8.8')=>db.query('select public.record_login_activity($1,$2,$3,$4,$5,$6) as result',[user,session,ip,'Native transport UA','Snugglee/3.9.6 (Android; Pixel 10 Pro)',device]).then(r=>r.rows[0].result);
test('server-only login recording validates live sessions, deduplicates retries, limits device fields and exposes owner-audited fixed allowlists',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 await db.exec('create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz default now(),updated_at timestamptz default now(),not_after timestamptz,ip inet,user_agent text,refresh_secret text)');
 for(const [id,num,role] of [[OWNER,1000,'owner'],[USER,100101,'user'],[OTHER,100102,'user'],[SUPER,100103,'super_admin']]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,username,display_name,role,unlimited_system_spend) values($1,$2,$3,$3,$4,$5)',[id,num,'login'+num,role,role==='owner']);
 }
 await db.query("insert into auth.sessions(id,user_id,ip,user_agent,refresh_secret) values($1,$2,'1.1.1.1','Auth native UA','NEVER_RETURN_REFRESH_SECRET')",[SESSION,USER]);
 await db.query("insert into auth.sessions(id,user_id,not_after) values($1,$2,now()-interval '1 second')",[EXPIRED,USER]);
 await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[GATEWAY,USER]);
 await db.query("insert into public.legal_documents(document_type,version,title,content,effective_at,active) values('privacy','old','Privacy',$1,now(),true)",[JSON.stringify({subtitle:'Preserve me',sections:[['Account','Preserve this section'],['Technical information and permissions','Old technical. Microphone permission lets you speak.']]})]);
 await db.exec(fs.readFileSync('supabase/migrations/20260917125054_owner_account_security.sql','utf8'));
 await db.exec('revoke usage on schema private from service_role');
 await db.exec(fs.readFileSync(MIGRATION,'utf8'));
 for(const id of [USER,OTHER,SUPER,OWNER])await asUser(db,id,async()=>{
  await assert.rejects(()=>record(db),/permission denied/);
  await assert.rejects(()=>db.query('select * from public.user_logins'),/permission denied/);
  await assert.rejects(()=>db.query('insert into public.user_logins(user_id) values($1)',[USER]),/permission denied/);
  await assert.rejects(()=>db.query('select private.record_login_activity($1,$2,null,null,null,$3)',[USER,SESSION,DEVICE]),/permission denied/);
  await assert.rejects(()=>db.query('select public.sweep_login_records()'),/permission denied/);
 });
 await db.exec('set role anon');try{await assert.rejects(()=>record(db),/permission denied/);await assert.rejects(()=>db.query('select * from public.user_logins'),/permission denied/);}finally{await db.exec('reset role');}
 await service(db,async()=>{
  await assert.rejects(()=>record(db,OTHER,SESSION),/Invalid session/);
  await assert.rejects(()=>record(db,USER,EXPIRED),/Invalid session/);
  assert.deepEqual(await record(db),{recorded:true,already_recorded:false});
  assert.deepEqual(await record(db),{recorded:true,already_recorded:true});
  assert.equal((await db.query('select count(*)::int n from public.user_logins')).rows[0].n,1);
  const login=(await db.query('select * from public.user_logins')).rows[0];
  assert.equal(login.ip_address,'1.1.1.1','server Auth connection IP takes precedence');assert.equal(login.ip_source,'auth_session');
  assert.equal(login.model_name,DEVICE.model_name);assert.equal(login.client_user_agent,'Snugglee/3.9.6 (Android; Pixel 10 Pro)');
  assert.equal(login.request_user_agent,'Native transport UA');
  for(const bad of [{...DEVICE,imei:'private'},{...DEVICE,user_id:OTHER},{...DEVICE,model_name:{nested:'evil'}},{...DEVICE,is_physical:'true'},{...DEVICE,platform:'other'},{...DEVICE,device_type:'car'},{...DEVICE,model_id:'a'.repeat(121)},{...DEVICE,os_name:'bad\nvalue'}])await assert.rejects(()=>record(db,USER,SESSION,bad),/Invalid|Unsupported/);
  await assert.rejects(()=>record(db,USER,SESSION,DEVICE,'8.8.8.8/24'),/Invalid gateway/);
  await record(db,USER,GATEWAY,{platform:'ios',is_physical:false},'2606:4700:4700::1111');
  const gateway=(await db.query('select * from public.user_logins where session_id=$1',[GATEWAY])).rows[0];
  assert.equal(gateway.ip_address,'2606:4700:4700::1111');assert.equal(gateway.ip_source,'gateway_forwarded');assert.equal(gateway.is_physical,false);
  for(let i=0;i<27;i++)await record(db,USER,GATEWAY,{platform:'ios',is_physical:false});
  await assert.rejects(()=>record(db,USER,GATEWAY,{platform:'ios'}),/Too many login recording/);
  assert.equal((await db.query('select count(*)::int n from public.user_logins')).rows[0].n,2,'rapid retries stay bounded and never duplicate session records');
 });
 const detail=()=>db.query('select public.owner_account_security($1,$2) as result',['detail',{userId:USER,reason:'Investigate account sign-in security request'}]).then(r=>r.rows[0].result);
 for(const id of [USER,OTHER,SUPER])await asUser(db,id,()=>assert.rejects(detail,/Owner access required/));
 await asUser(db,OWNER,async()=>{
  const d=await detail();assert.equal(d.login_records.length,2);assert.equal(d.sessions.find(s=>s.ip_address==='1.1.1.1').user_agent,'Snugglee/3.9.6 (Android; Pixel 10 Pro)');
  assert.equal(d.login_records.find(l=>l.platform==='android').model_name,'Pixel 10 Pro');
  for(const forbidden of ['NEVER_RETURN_REFRESH_SECRET',SESSION,GATEWAY,'session_id','refresh_secret'])assert.ok(!JSON.stringify(d).includes(forbidden),forbidden);
 });
 assert.equal((await db.query("select count(*)::int n from public.audit_logs where action='owner_security_view'")).rows[0].n,1);
 // Once Auth deletes a logged-out session, stale JWT requests cannot record it;
 // its existing audit record remains available for the fixed retention period.
 await db.query('delete from auth.sessions where id=$1',[SESSION]);
 await service(db,()=>assert.rejects(()=>record(db),/Invalid session/));
 assert.equal((await db.query('select count(*)::int n from public.user_logins')).rows[0].n,2);
 await db.query("update public.user_logins set logged_at=now()-interval '31 days' where session_id=$1",[SESSION]);
 await asUser(db,OWNER,async()=>assert.equal((await detail()).login_records.length,1));
 await service(db,async()=>assert.deepEqual((await db.query('select public.sweep_login_records() as result')).rows[0].result,{removed:1}));
 assert.equal((await db.query('select count(*)::int n from public.user_logins')).rows[0].n,1);
 await db.query('delete from auth.users where id=$1',[USER]);assert.equal((await db.query('select count(*)::int n from public.user_logins')).rows[0].n,0);
 await asUser(db,OTHER,async()=>{
  for(const version of ['2026-09-15.2','2026-10-09.1'])await db.query('select public.accept_launch_policies($1,true,true)',[version]);
  await assert.rejects(()=>db.query('select public.accept_launch_policies(null,true,true)'),/Accept the current/);
  await assert.rejects(()=>db.query("select public.accept_launch_policies('2026-10-09.1',false,true)"),/adult eligibility/);
 });
 const legal=(await db.query("select version,content from public.legal_documents where document_type='privacy' and active")).rows[0];
 assert.equal(legal.version,'2026-10-09.1');const doc=JSON.parse(legal.content);assert.equal(doc.subtitle,'Preserve me');assert.deepEqual(doc.sections[0],['Account','Preserve this section']);
 assert.match(doc.sections[1][1],/retained for 30 days/);assert.match(doc.sections[1][1],/Microphone permission lets you speak/);
});
