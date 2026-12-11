const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
const path=require('node:path');
const snapshot=require('./fixtures/live-schema.json');
const q=s=>'"'+s.replaceAll('"','""')+'"';
async function makeDatabase(options={}){
 let db;
 if(process.env.SNUGGLEE_TEST_DATABASE_URL){
  const {Client,types}=require('pg');types.setTypeParser(20,Number);
  const url=new URL(process.env.SNUGGLEE_TEST_DATABASE_URL);
  if(!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Tests require an isolated loopback database');
  const admin=new Client({connectionString:url.toString()});await admin.connect();
  const database='snugglee_'+require('node:crypto').randomBytes(12).toString('hex');
  await admin.query('create database '+database);url.pathname='/'+database;
  const client=new Client({connectionString:url.toString()});await client.connect();
  db={query:(sql,params)=>client.query(sql,params),exec:sql=>client.query(sql),close:async()=>{await client.end();await admin.query('drop database '+database);await admin.end();}};
  await db.exec('create schema extensions;create extension pgcrypto with schema extensions;');
 }else db=new PGlite();
 await db.exec(`do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;create role authenticated;create role service_role bypassrls;end if;end;$$;
 create schema auth;create schema private;create schema storage;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}',phone text,email text);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid);
 alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated;
 grant select on storage.objects to authenticated;
 create sequence public.room_public_id_seq start 100000;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.role() returns text language sql stable as $$select nullif(current_setting('request.jwt.claim.role',true),'')$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('role',auth.role(),'sub',auth.uid())$$;
 grant usage on schema auth,public,private to authenticated,service_role,anon;
 grant execute on all functions in schema auth to authenticated,service_role,anon;`);
 for(const e of snapshot.enums)await db.exec('create type public.'+q(e.name)+' as enum ('+e.labels.map(v=>"'"+v.replaceAll("'","''")+"'").join(',')+');');
 for(const t of snapshot.tables)await db.exec('create table public.'+q(t.name)+' ('+t.columns+');');
 for(const c of snapshot.constraints.filter(c=>c.type!=='f'))await db.exec('alter table public.'+q(c.table_name)+' add constraint '+q(c.name)+' '+c.definition);
 for(const c of snapshot.constraints.filter(c=>c.type==='f'))await db.exec('alter table public.'+q(c.table_name)+' add constraint '+q(c.name)+' '+c.definition);
 await db.exec('set check_function_bodies=off');
 for(const f of snapshot.functions)await db.exec(f.definition);
 await db.exec('set check_function_bodies=on');
 // Production row policies are restored before applying the upgrade.
 for(const t of snapshot.tables)await db.exec('alter table public.'+q(t.name)+' enable row level security');
 for(const p of snapshot.policies)await db.exec('create policy '+q(p.policyname)+' on public.'+q(p.tablename)+' as '+p.permissive+' for '+p.cmd+' to '+p.roles.map(q).join(',')+(p.qual?' using ('+p.qual+')':'')+(p.with_check?' with check ('+p.with_check+')':''));
 await db.exec('grant select,insert,update,delete on all tables in schema public to authenticated;grant all on all tables in schema public to service_role;grant usage on all sequences in schema public to authenticated,service_role;');
 // Counter and protection triggers used by the changed flows.
 await db.exec(`create trigger fixture_protect before update on public.profiles for each row execute function public.protect_profile_system_fields();
 create trigger fixture_private_protect before update on public.profiles for each row execute function private.protect_profile_sensitive_fields();
 create trigger fixture_likes after insert or delete on public.moment_likes for each row execute function public.sync_moment_like_count();
 create trigger fixture_comments after insert or delete on public.moment_comments for each row execute function public.sync_moment_comment_count();`);
 if(options.baselineOnly)return db;
 const migration=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914123515_launch_candidate.sql'),'utf8');
 await db.exec(migration);
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914195626_room_access_presence_quotes.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914201115_event_editor_reminders.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914213519_account_support_privacy.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914230040_gifts_memberships_room_hearts.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260914234547_crystal_catalog_signup_ids.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915154941_room_profile_moderation.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915161114_membership_collection.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915200844_individual_room_mic_controls.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915221555_premium_room_and_device_accounts.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915232037_staff_rooms_chat_security.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260915235306_play_launch_safety.sql'),'utf8'));
 return db;
}
async function asUser(db,id,fn){
 await db.exec("set role authenticated");
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[id]);
 try{return await fn();}finally{await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false)");}
}
async function action(db,name,payload={}){
 return (await db.query('select public.release_action($1,$2) as result',[name,payload])).rows[0].result;
}
async function seedPayoutPolicy(db){
 await db.exec(`insert into public.payout_policy(currency,currency_decimals,diamonds_per_unit,gross_minor_per_unit,fee_basis_points,fixed_fee_minor,minimum_diamonds,maximum_diamonds,terms_version,terms_url,eligibility_text,enabled) values('USD',2,1000,100,250,10,10000,100000,'TEST-1','https://example.test/payout-terms','TEST FIXTURE ONLY. These are not Snugglee commercial terms.',true)`);
}
module.exports={makeDatabase,asUser,action,seedPayoutPolicy};
