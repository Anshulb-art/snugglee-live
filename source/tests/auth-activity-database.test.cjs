const {test,before,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
let db;
const OWNER='f1000000-0000-4000-8000-000000000001',USER='f1000000-0000-4000-8000-000000000002',OTHER='f1000000-0000-4000-8000-000000000003';
const FIRST='f2000000-0000-4000-8000-000000000001',SECOND='f2000000-0000-4000-8000-000000000002',OLD='f2000000-0000-4000-8000-000000000003',FOREIGN='f2000000-0000-4000-8000-000000000004',NEW='f2000000-0000-4000-8000-000000000005';
const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const prepare=()=>scalar('select public.prepare_logout_activity($1,$2)',[USER,FIRST]);
const complete=ids=>scalar('select public.complete_logout_activity($1,$2,$3::uuid[])',[USER,FIRST,ids]);
async function role(name,user=USER){await db.exec(`set local role ${name}`);await db.query("select set_config('request.jwt.claim.role',$1,true),set_config('request.jwt.claim.sub',$2,true)",[name,user]);}
async function isolated(fn){await db.exec('begin');try{await fn();}finally{await db.exec('rollback');}}
before(async()=>{
 db=new PGlite();
 await db.exec(`
  create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create schema private;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.role() returns text language sql as $$select current_setting('request.jwt.claim.role',true)$$;
  grant usage on schema auth,private to authenticated,service_role;
  grant execute on function auth.uid(),auth.role() to authenticated,service_role;
  create table auth.users(id uuid primary key,email text);
  create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz not null default now(),updated_at timestamptz,not_after timestamptz,ip inet,user_agent text);
  create table public.profiles(id uuid primary key references auth.users(id),public_id bigint,display_name text,username text,role text,status text,country_code text);
  create table private.request_limits(user_id uuid,action text,window_start timestamptz,count integer,primary key(user_id,action));
  create table private.device_accounts(user_id uuid,device_hash text,created_at timestamptz,last_seen_at timestamptz);
  create table public.audit_logs(actor_id uuid,action text,target_type text,target_id text,metadata jsonb);
  create table public.policy_acceptances(user_id uuid,policy_version text,adult_declared boolean,unique(user_id,policy_version));
  create table public.legal_documents(document_type text,active boolean,content text,version text,effective_at timestamptz);
  create function private.assert_active() returns uuid language plpgsql security definer set search_path='' as $$begin
   if not exists(select 1 from public.profiles where id=auth.uid() and status='active') then raise exception 'Active account required';end if;return auth.uid();end;$$;
  create function private.account_support(text,jsonb) returns jsonb language sql as $$select jsonb_build_object('profile',jsonb_build_object('id',$2->>'userId'))$$;
 `);
 await db.query('insert into public.legal_documents values($1,true,$2,$3,now())',['privacy',JSON.stringify({sections:[['Technical information and permissions','Technical notice. Microphone permission supports voice rooms.'],['Other section','Preserve this wording.']]}),'2026-10-09.1']);
 await db.query('insert into auth.users values($1,$2),($3,$4),($5,$6)',[OWNER,'owner@example.test',USER,'user@example.test',OTHER,'other@example.test']);
 await db.query("insert into public.profiles select id,row_number() over(),email,email,case when id=$1 then 'owner' else 'member' end,'active','DE' from auth.users",[OWNER]);
 await db.query("insert into auth.sessions values($1,$2,now()-interval '2 days',now(),null,'203.0.113.1','Android transport'),($3,$2,now()-interval '10 hours',now(),null,'203.0.113.2','iOS transport'),($4,$2,now()-interval '40 days',now(),null,'203.0.113.3','Old device'),($5,$6,now()-interval '1 day',now(),null,'203.0.113.4','Other account')",[FIRST,USER,SECOND,OLD,FOREIGN,OTHER]);
 await db.exec(fs.readFileSync('supabase/migrations/20261008223722_login_activity_device_recording.sql','utf8'));
 const migrations=fs.readdirSync('supabase/migrations').filter(x=>x.includes('_login_signout_activity_')).sort();assert.equal(migrations.length,5);
 for(const migration of migrations)await db.exec(fs.readFileSync(`supabase/migrations/${migration}`,'utf8'));
 await db.exec("create function public.owner_account_security(text,jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.owner_account_security($1,$2)$$;revoke all on function public.owner_account_security(text,jsonb) from public,anon;grant execute on function public.owner_account_security(text,jsonb) to authenticated;");
});
after(async()=>{await db?.close();});
test('backfill retains genuine session timestamps and excludes history beyond 30 days',async()=>{
 assert.equal(await scalar('select count(*) from public.user_logins'),3);
 assert.equal(await scalar('select count(*) from public.user_logins l join auth.sessions s on s.id=l.session_id where l.logged_at<>s.created_at'),0);
 const summary=(await db.query('select * from private.user_login_activity_summary where user_id=$1',[USER])).rows[0];
 assert.equal(summary.recorded_sign_ins,2);assert.equal(summary.recorded_sign_outs,0);assert.equal(summary.last_sign_out_at,null);assert.equal(summary.window_days,30);
});
test('restoring a session and recording retries never change its sign-in time or add counts',async()=>isolated(async()=>{
 await role('service_role');
 for(let i=0;i<2;i++)await scalar('select public.record_login_activity($1,$2,$3,$4,$5,$6)',[USER,FIRST,'8.8.8.8','transport','Snugglee',JSON.stringify({platform:'android',model_name:'Pixel 9'})]);
 await db.exec('reset role');assert.equal(await scalar('select count(*) from public.user_logins where user_id=$1',[USER]),2);
 assert.equal(await scalar('select l.logged_at=s.created_at from public.user_logins l join auth.sessions s on s.id=l.session_id where s.id=$1',[FIRST]),true);
 assert.equal(await scalar('select ip_address from public.user_logins where session_id=$1',[FIRST]),'203.0.113.1');
}));
test('preparation records no sign-out and snapshots only sessions belonging to the verified user',async()=>isolated(async()=>{
 await role('service_role');const snapshot=await prepare();assert.deepEqual(new Set(snapshot.session_ids),new Set([FIRST,SECOND,OLD]));
 await db.exec('reset role');assert.equal(await scalar('select count(*) from private.user_sign_out_events'),0);assert.equal(await scalar('select count(*) from public.user_logins where signed_out_at is not null'),0);
}));
test('confirmed global sign-out counts one action, updates captured sessions and leaves a later session untouched',async()=>isolated(async()=>{
 await role('service_role');const snapshot=await prepare();await db.exec('reset role');
 await db.query('delete from auth.sessions where user_id=$1',[USER]);
 await db.query("insert into auth.sessions(id,user_id,ip,user_agent) values($1,$2,'203.0.113.5','New connection')",[NEW,USER]);
 await db.query("insert into public.user_logins(user_id,session_id) values($1,$2)",[USER,NEW]);
 await role('service_role');await complete(snapshot.session_ids);await complete(snapshot.session_ids);await db.exec('reset role');
 assert.equal(await scalar('select count(*) from private.user_sign_out_events where user_id=$1',[USER]),1);
 assert.equal(await scalar('select count(*) from public.user_logins where user_id=$1 and signed_out_at is not null',[USER]),3);
 assert.equal(await scalar('select signed_out_at from public.user_logins where session_id=$1',[NEW]),null);
 assert.equal(await scalar('select signed_out_at from public.user_logins where session_id=$1',[FOREIGN]),null);
 const summary=(await db.query('select * from private.user_login_activity_summary where user_id=$1',[USER])).rows[0];assert.equal(summary.recorded_sign_ins,3);assert.equal(summary.recorded_sign_outs,1);
}));
test('Auth session ownership is checked and malformed or foreign snapshots are rejected',async()=>{
 for(const [sql,args] of [
  ['select public.prepare_logout_activity($1,$2)',[USER,FOREIGN]],
  ['select public.complete_logout_activity($1,$2,$3::uuid[])',[USER,FIRST,[FIRST,FOREIGN]]],
  ['select public.complete_logout_activity($1,$2,$3::uuid[])',[USER,FIRST,[FIRST,FIRST]]],
  ['select public.complete_logout_activity($1,$2,$3::uuid[])',[USER,FIRST,[]]],
 ])await isolated(async()=>{await role('service_role');await assert.rejects(db.query(sql,args),/Invalid session/);});
});
test('ordinary and owner clients cannot read/write raw security tables or call service-only RPCs',async()=>{
 for(const user of [USER,OWNER])for(const sql of [
  'select * from public.user_logins','select * from private.user_sign_out_events','select * from private.user_login_activity_summary',
  `select public.prepare_logout_activity('${USER}','${FIRST}')`,`select public.complete_logout_activity('${USER}','${FIRST}',array['${FIRST}']::uuid[])`,
 ])await isolated(async()=>{await role('authenticated',user);await assert.rejects(db.exec(sql),/permission denied/);});
});
test('owner detail includes counts and timestamps, omits session IDs and keeps reason checks and read audit',async()=>isolated(async()=>{
 await role('service_role');const snapshot=await prepare();await complete(snapshot.session_ids);
 await role('authenticated',OWNER);const result=await scalar('select public.owner_account_security($1,$2)',['detail',JSON.stringify({userId:USER,reason:'Investigate account sign-out activity'})]);
 assert.equal(result.login_summary.recorded_sign_ins,2);assert.equal(result.login_summary.recorded_sign_outs,1);assert.equal(result.sign_outs[0].ended_sessions,3);
 assert.equal(result.login_records.length,2);assert.ok(result.login_records.every(x=>x.signed_out_at&&x.sign_out_scope==='global'));
 assert.ok(!JSON.stringify(result).includes(FIRST)&&!JSON.stringify(result).includes(SECOND));
 await db.exec('reset role');assert.equal(await scalar("select count(*) from public.audit_logs where actor_id=$1 and action='owner_security_view'",[OWNER]),1);
}));
test('members and insufficient owner reasons cannot access account security history',async()=>{
 for(const [user,reason,message] of [[USER,'Investigate a security incident',/Owner access required/],[OWNER,'short',/reason/]])await isolated(async()=>{await role('authenticated',user);await assert.rejects(db.query('select public.owner_account_security($1,$2)',['detail',JSON.stringify({userId:USER,reason})]),message);});
});
test('retention removes old sign-out events and old login rows',async()=>isolated(async()=>{
 await role('service_role');const snapshot=await prepare();await complete(snapshot.session_ids);await db.exec('reset role');
 await db.query("update private.user_sign_out_events set signed_out_at=now()-interval '31 days' where user_id=$1",[USER]);
 await role('service_role');assert.deepEqual(await scalar('select public.sweep_login_records()'),{removed:1});await db.exec('reset role');
 assert.equal(await scalar('select count(*) from private.user_sign_out_events'),0);assert.equal(await scalar('select count(*) from public.user_logins where session_id=$1',[OLD]),0);
}));
test('updated security notice explains recorded counts and preserves unrelated privacy sections',async()=>{
 const row=(await db.query("select content,version from public.legal_documents where document_type='privacy'")).rows[0];
 assert.equal(row.version,'2026-10-09.2');const content=JSON.parse(row.content);
 assert.match(content.sections[0][1],/Confirmed sign-out times and counts/);assert.deepEqual(content.sections[1],['Other section','Preserve this wording.']);
});
test('new and earlier policy versions remain accepted only with affirmative adult eligibility',async()=>{
 for(const version of ['2026-09-15.2','2026-10-09.1','2026-10-09.2'])await isolated(async()=>{await role('authenticated');await db.query('select public.accept_launch_policies($1,true,true)',[version]);});
 await isolated(async()=>{await role('authenticated');await assert.rejects(db.query("select public.accept_launch_policies('2026-10-09.2',false,true)"),/adult eligibility/);});
});
