const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');const {makeDatabase,asUser}=require('./database-harness.cjs');
const HOST='12000000-0000-4000-8000-000000000001',A='12000000-0000-4000-8000-000000000002',B='12000000-0000-4000-8000-000000000003',ADMIN='12000000-0000-4000-8000-000000000004',SUPER='12000000-0000-4000-8000-000000000005',OWNER='12000000-0000-4000-8000-000000000006',ROOM='32000000-0000-4000-8000-000000000001';
async function setup(t){const db=await makeDatabase();t.after(()=>db.close());if(!process.env.SNUGGLEE_TEST_DATABASE_URL)await db.exec(`create schema extensions;create function extensions.gen_salt(text,integer) returns text language sql as $$select 'test-salt'::text$$;create function extensions.crypt(text,text) returns text language sql as $$select case when $1='correct test password' then 'test-hash' else 'wrong-hash' end$$;`);await db.exec(fs.readFileSync(__dirname+'/../supabase/migrations/0005_profile_level_progress_details.sql','utf8'));for(const file of ['20260918200411_room_share_links.sql','20260918201612_live_room_control_system.sql'])await db.exec(fs.readFileSync(__dirname+'/../supabase/migrations/'+file,'utf8'));
for(const [id,n,role] of [[HOST,100001,'user'],[A,100002,'user'],[B,100003,'user'],[ADMIN,100004,'user'],[SUPER,1001,'super_admin'],[OWNER,1000,'owner']]){await db.query('insert into auth.users(id) values($1)',[id]);await db.query('insert into public.profiles(id,public_id,display_name,username,role,unlimited_system_spend)values($1,$2,$3,$3,$4,$5)',[id,n,'Member'+n,role,role==='owner']);}
await db.query("insert into public.rooms(id,room_id,created_by,name,is_live)values($1,839274,$2,'Late night lounge',true)",[ROOM,HOST]);
for(const id of [HOST,A,ADMIN])await call(db,id,'room_session',{p_room_id:ROOM,p_action:'join',p_payload:{visitId:randomUUID()}});
await db.query("update public.room_members set room_role='cohost' where user_id=$1",[ADMIN]);await db.query('insert into public.follows(follower_id,following_id) values($1,$2)',[A,B]);return db;}
async function call(db,user,name,payload){return asUser(db,user,async()=>{const names=Object.keys(payload);return(await db.query(`select public.${name}(${names.map((k,i)=>k+' => $'+(i+1)).join(',')}) result`,Object.values(payload))).rows[0].result;});}
const share=(db,user,action,p={})=>call(db,user,'room_share',{p_room_id:ROOM,p_action:action,p_payload:p});
const live=(db,user,action,p={})=>call(db,user,'live_room',{p_room:ROOM,p_action:action,p_payload:p});
const mod=(db,user,action,p={},room=ROOM)=>call(db,user,'live_moderation',{p_room:room,p_action:action,p_payload:p});
const join=(db,user,p={})=>call(db,user,'room_session',{p_room_id:ROOM,p_action:'join',p_payload:{visitId:randomUUID(),...p}});
test('room links target the host room; audience shares, notification dedup and successful-join analytics',{timeout:60000},async t=>{const db=await setup(t);assert.equal((await share(db,A,'details')).publicId,'839274');await share(db,A,'record',{channel:'copy',requestKey:randomUUID()});await share(db,A,'record',{channel:'copy',requestKey:randomUUID()});
assert.equal((await share(db,A,'invite',{recipients:[B]})).sent,1);assert.equal((await share(db,A,'invite',{recipients:[B]})).sent,0);assert.equal((await db.query("select count(*) n from public.notifications where user_id=$1 and type='room_invite'",[B])).rows[0].n,1);
const key=randomUUID(),resolved=await call(db,B,'resolve_room_link',{p_public_id:'839274',p_open_key:key});assert.equal(resolved.roomId,ROOM);assert.equal((await db.query('select status from private.room_invitations where user_id=$1',[B])).rows[0].status,'opened');
const visitId=randomUUID();assert.equal((await join(db,B,{shareOpenKey:key,visitId})).ok,true);await join(db,B,{shareOpenKey:key,visitId});const stats=await share(db,HOST,'analytics');assert.equal(stats.shares,1);assert.equal(stats.joins,1);assert.equal(stats.uniqueJoiners,1);assert.equal(stats.inviteJoins,1);await assert.rejects(()=>share(db,A,'analytics'),/Host access/);
assert.equal((await db.query('select created_by from public.rooms where id=$1',[ROOM])).rows[0].created_by,HOST);
assert.equal((await db.query("select count(*) n from public.room_messages where body ilike '%joined%'",[])).rows[0].n,0);
});
test('public previews reveal no internal IDs; private sharing and bans remain server enforced',{timeout:60000},async t=>{const db=await setup(t);const preview=(await db.query("select public.room_link_preview('839274') r")).rows[0].r;assert.equal(preview.hostName,'Member100001');assert.ok(!JSON.stringify(preview).includes(HOST));assert.ok(!JSON.stringify(preview).includes(ROOM));
await db.query('update public.rooms set is_private=true where id=$1',[ROOM]);assert.deepEqual((await db.query("select public.room_link_preview('839274') r")).rows[0].r,{state:'private',name:'Private room'});await assert.rejects(()=>share(db,A,'details'),/Only the host/);assert.equal((await join(db,B)).code,'access');
await db.query('insert into public.room_bans(room_id,user_id,blocked_by)values($1,$2,$3)',[ROOM,B,HOST]);assert.equal((await join(db,B)).code,'blocked');assert.equal((await call(db,B,'resolve_room_link',{p_public_id:'839274',p_open_key:randomUUID()})).state,'blocked');
await asUser(db,A,()=>assert.rejects(()=>db.query('select * from private.room_share_events'),/permission denied/));
});
test('mic invitation consent, self mute, protected hierarchy and expiring scoped restrictions',{timeout:60000},async t=>{const db=await setup(t);await live(db,HOST,'invite_mic',{userId:A,seat:3});assert.equal((await db.query('select seat_number from public.room_members where user_id=$1',[A])).rows[0].seat_number,null);
const id=(await db.query('select id from public.room_mic_invites where user_id=$1',[A])).rows[0].id;await assert.rejects(()=>live(db,ADMIN,'accept_invite',{id}),/belongs/);await live(db,A,'accept_invite',{id});assert.equal((await db.query('select seat_number from public.room_members where user_id=$1',[A])).rows[0].seat_number,3);
await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}});assert.equal((await live(db,A,'snapshot')).me.micMuted,false);
const mute=await mod(db,HOST,'restrict',{userId:A,scope:'ROOM_MIC_MUTE',minutes:30});await assert.rejects(()=>call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}}),/restricted/);
await db.query("update private.live_restrictions set expires_at=now()-interval '1 second' where id=$1",[mute.id]);await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}});assert.equal((await live(db,A,'snapshot')).me.micMuted,false);
await mod(db,SUPER,'restrict',{userId:A,scope:'GLOBAL_CHAT',minutes:5},null);await asUser(db,A,()=>assert.rejects(()=>db.query("insert into public.room_messages(room_id,user_id,body)values($1,$2,'blocked')",[ROOM,A]),/chat access/));assert.equal((await live(db,A,'snapshot')).me.canPublish,true);
await assert.rejects(()=>mod(db,HOST,'restrict',{userId:SUPER,scope:'ROOM_ACCESS',minutes:5}),/PROTECTED_ACCOUNT/);await assert.rejects(()=>mod(db,OWNER,'restrict',{userId:SUPER,scope:'GLOBAL_ACCOUNT',minutes:5},null),/PROTECTED_ACCOUNT/);await assert.rejects(()=>mod(db,ADMIN,'restrict',{userId:A,scope:'ROOM_ACCESS',minutes:null}),/Only the host/);
await assert.rejects(()=>live(db,SUPER,'end'),/Join this live room|Only the host/);await assert.rejects(()=>live(db,ADMIN,'end'),/Only the host/);
});
test('capacity, age/region policies, suspension, room ban expiry and restricted microphone requests',{timeout:60000},async t=>{const db=await setup(t);await db.query('insert into private.room_entry_policy(room_id,capacity)values($1,2)',[ROOM]);assert.equal((await join(db,B)).code,'full');await db.query('update private.room_entry_policy set capacity=100,minimum_age=21,allowed_regions=ARRAY[\'DE\'] where room_id=$1',[ROOM]);assert.equal((await join(db,B)).code,'restricted');await db.query("insert into private.room_access_claims(user_id,verified_age,verified_region,expires_at)values($1,25,'DE',now()+interval '1 day')",[B]);assert.equal((await join(db,B)).ok,true);
const mic=await mod(db,SUPER,'restrict',{userId:B,scope:'GLOBAL_MIC',minutes:5},null);await assert.rejects(()=>call(db,B,'room_mic_action',{p_room:ROOM,p_action:'request',p_payload:{}}),/restricted/);await mod(db,SUPER,'revoke',{id:mic.id});await call(db,B,'room_mic_action',{p_room:ROOM,p_action:'request',p_payload:{}});
await mod(db,SUPER,'restrict',{userId:B,scope:'GLOBAL_ACCOUNT',minutes:5},null);assert.equal((await call(db,B,'live_account_state',{})).status,'suspended');await assert.rejects(()=>join(db,B),/Account access restricted/);await db.query("update private.live_restrictions set expires_at=now()-interval '1 second' where target_user_id=$1",[B]);assert.equal((await call(db,B,'live_account_state',{})).status,'active');
});
test('old entry points cannot bypass protected accounts; admins persist; hearts are bounded and idempotent',{timeout:60000},async t=>{const db=await setup(t);
 await join(db,SUPER);await asUser(db,HOST,()=>assert.rejects(()=>db.query("insert into public.room_bans(room_id,user_id,blocked_by)values($1,$2,$3)",[ROOM,SUPER,HOST]),/PROTECTED_ACCOUNT|permission|policy/));
 await call(db,HOST,'room_admin',{p_room:ROOM,p_target:A,p_enabled:true});const visit=(await db.query('select visit_id from public.room_members where room_id=$1 and user_id=$2',[ROOM,A])).rows[0].visit_id;await call(db,A,'room_session',{p_room_id:ROOM,p_action:'leave',p_payload:{visitId:visit}});await join(db,A);assert.equal((await live(db,A,'snapshot')).me.roomRole,'cohost');
 await call(db,HOST,'room_admin',{p_room:ROOM,p_target:A,p_enabled:false});assert.equal((await live(db,A,'snapshot')).me.roomRole,'listener');
 const key=randomUUID(),pulse=()=>call(db,A,'room_reaction_burst',{p_room:ROOM,p_count:20,p_key:key});assert.equal((await pulse()).total,20);assert.equal((await pulse()).total,20);assert.equal((await db.query('select count(*) n from public.room_messages')).rows[0].n,0);
 await live(db,HOST,'settings',{reactions:false,name:'Late night conversations',freeMic:true});await assert.rejects(()=>pulse(),/paused/);assert.equal((await live(db,A,'snapshot')).room.name,'Late night conversations');
 await mod(db,SUPER,'note',{userId:A,note:'Reviewed participant report'},null);assert.equal((await mod(db,SUPER,'notes',{userId:A},null))[0].body,'Reviewed participant report');await assert.rejects(()=>mod(db,A,'notes',{userId:A},null),/Staff access/);
 await live(db,HOST,'invite_mic',{userId:B,seat:3}).catch(e=>assert.match(e.message,/listener/));
});
test('moderation release preserves consent, blocks direct writes, and creates durable RTC work',{timeout:60000},async t=>{const db=await setup(t);await live(db,HOST,'settings',{freeMic:true});await live(db,A,'join_mic',{seat:4});await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}});
 await mod(db,HOST,'restrict',{userId:A,scope:'ROOM_MIC_MUTE',minutes:30});assert.equal((await live(db,A,'snapshot')).me.moderationMuted,true);await mod(db,HOST,'release_mic',{userId:A});const state=(await live(db,A,'snapshot')).me;assert.equal(state.moderationMuted,false);assert.equal(state.micMuted,true,'releasing a moderator mute must not activate capture');
 await mod(db,SUPER,'restrict',{userId:A,scope:'GLOBAL_ACCOUNT',minutes:30},null);await asUser(db,A,()=>assert.rejects(()=>db.query("insert into public.room_messages(room_id,user_id,body)values($1,$2,'bypass')",[ROOM,A]),/restricted|policy/));
 await db.exec('set role service_role');const jobs=(await db.query('select public.claim_room_audio_jobs() r')).rows[0].r;await db.exec('reset role');assert.ok(jobs.some(j=>j.user_id===A&&j.block_join));
 await asUser(db,A,()=>assert.rejects(()=>db.query('select public.claim_room_audio_jobs()'),/permission denied/));
});
test('RTC leases fence stale workers, retain newer changes, and re-evaluate expiry',{timeout:60000},async t=>{
 const db=await setup(t);await live(db,HOST,'settings',{freeMic:true});await live(db,A,'join_mic',{seat:3});await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}});
 const service=async(fn)=>{await db.exec('set role service_role');try{return await fn();}finally{await db.exec('reset role');}};
 const claim=()=>service(async()=> (await db.query('select public.claim_room_audio_jobs(null,$1) r',[A])).rows[0].r[0]);
 const finish=(j,lease=j.lease_token)=>service(()=>db.query('select public.finish_room_audio_job($1,$2,$3,$4,null,null,true)',[ROOM,A,j.version,lease]));
 const first=await claim();assert.equal(first.block_publish,false);assert.equal(await claim(),undefined);
 await assert.rejects(()=>finish(first,randomUUID()),/lease expired/);await mod(db,HOST,'restrict',{userId:A,scope:'ROOM_MIC_MUTE',minutes:5});await finish(first);
 const newer=await claim();assert.equal(newer.block_publish,true);assert.ok(newer.version>first.version);await finish(newer);
 // Expiry is evaluated by the worker even if no client updates a row.
 await db.query("update private.live_restrictions set expires_at=now()-interval '1 second' where target_user_id=$1",[A]);await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'self_mute',p_payload:{muted:false}});assert.equal((await claim()).block_publish,false);
});
test('offline administrators can be removed before rejoining',{timeout:60000},async t=>{
 const db=await setup(t);await call(db,HOST,'room_admin',{p_room:ROOM,p_target:A,p_enabled:true});const visit=(await db.query('select visit_id from public.room_members where room_id=$1 and user_id=$2',[ROOM,A])).rows[0].visit_id;await call(db,A,'room_session',{p_room_id:ROOM,p_action:'leave',p_payload:{visitId:visit}});
 assert.ok((await live(db,HOST,'snapshot')).admins.some(a=>a.user_id===A));await call(db,HOST,'room_admin',{p_room:ROOM,p_target:A,p_enabled:false});await join(db,A);assert.equal((await live(db,A,'snapshot')).me.roomRole,'listener');
});
test('complete post-baseline upgrade and gender privacy',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());await db.exec('alter trigger fixture_private_protect on public.profiles rename to protect_profile_sensitive_fields');await db.exec(fs.readFileSync(__dirname+'/../supabase/migrations/0005_profile_level_progress_details.sql','utf8'));
 // Auth owns this table in hosted Supabase; the isolated baseline fixture must
 // supply it for migrations that validate login recording against live sessions.
 await db.exec('create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz,updated_at timestamptz,not_after timestamptz,ip inet,user_agent text)');
 // The rewards migration reads verified provider identities from Supabase Auth.
 await db.exec(`alter table auth.users add column phone_confirmed_at timestamptz,
   add column email_confirmed_at timestamptz, add column created_at timestamptz default now();
   create table auth.identities(user_id uuid references auth.users(id), provider text);`);
 const dir=__dirname+'/../supabase/migrations/';for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')&&f>'20260915235306_play_launch_safety.sql').sort())await db.exec(fs.readFileSync(dir+f,'utf8'));
 await db.query('insert into auth.users(id)values($1),($2)',[HOST,A]);await db.query("insert into public.profiles(id,public_id,display_name,username,gender,show_gender)values($1,100001,'Host','host','man',true),($2,100002,'Guest','guest','prefer_not_to_say',true)",[HOST,A]);await db.query("insert into public.rooms(id,room_id,created_by,name,is_live)values($1,839274,$2,'Lounge',true)",[ROOM,HOST]);await join(db,HOST);await join(db,A);
 assert.equal((await live(db,HOST,'snapshot')).members.find(m=>m.user_id===A).profiles.gender,null);await db.query("update public.profiles set gender='woman',show_gender=false where id=$1",[A]);assert.equal((await live(db,HOST,'snapshot')).members.find(m=>m.user_id===A).profiles.gender,null);
 await db.query('update public.profiles set show_gender=true where id=$1',[A]);assert.equal((await live(db,HOST,'snapshot')).members.find(m=>m.user_id===A).profiles.gender,'woman');
});
test('mic request approval skips an invited seat and leaves consent intact',{timeout:60000},async t=>{
 const db=await setup(t);await join(db,B);await live(db,HOST,'invite_mic',{userId:B,seat:2});await call(db,A,'room_mic_action',{p_room:ROOM,p_action:'request',p_payload:{preferredSeat:2}});await call(db,HOST,'room_mic_action',{p_room:ROOM,p_action:'accept',p_payload:{targetUserId:A}});
 const member=(await live(db,A,'snapshot')).members.find(m=>m.user_id===A);assert.notEqual(member.seat_number,2);assert.equal(member.mic_muted,true);assert.equal((await live(db,B,'snapshot')).invites.length,1);
});
