const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const HOST='11000000-0000-4000-8000-000000000001',A='11000000-0000-4000-8000-000000000002',B='11000000-0000-4000-8000-000000000003',ROOM='31000000-0000-4000-8000-000000000001';
async function setup(t){
 const db=await makeDatabase();t.after(()=>db.close());
 if(!process.env.SNUGGLEE_TEST_DATABASE_URL){
  // PGlite has no OpenSSL pgcrypto. Mock ONLY the crypto boundary; production SQL is unchanged.
  // Real crypt/gen_salt compatibility is checked separately against PostgreSQL; see validation notes.
  await db.exec(`create schema extensions;
   create function extensions.gen_salt(text,integer) returns text language sql as $$select 'test-salt'::text$$;
   create function extensions.crypt(text,text) returns text language sql as $$select case when $1='correct test password' then 'test-hash' else 'wrong-hash' end$$;`);
 }
 for(const [id,n] of [[HOST,100001],[A,100002],[B,100003]]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)',[id,n,'member'+n]);
 }
 await db.query("insert into public.rooms(id,created_by,name,is_live,is_private)values($1,$2,'Private test',true,true)",[ROOM,HOST]);
 return db;
}
const call=(db,u,action,p={})=>asUser(db,u,async()=>(await db.query('select public.room_session($1,$2,$3) result',[ROOM,action,p])).rows[0].result);
test('room admission: invitations, locks, bans, role spoofing and stale-device cleanup',{timeout:60000},async t=>{
 const db=await setup(t),first=randomUUID(),second=randomUUID();
 assert.equal((await call(db,A,'join',{visitId:first})).code,'access');
 await asUser(db,A,()=>assert.rejects(()=>db.query("insert into public.room_members(room_id,user_id,room_role)values($1,$2,'host')",[ROOM,A]),/permission denied/));
 await assert.rejects(()=>call(db,A,'invite',{publicId:'100003'}),/Host access/);
 await call(db,HOST,'invite',{publicId:'100002'});
 assert.equal((await db.query("select count(*) n from public.notifications where user_id=$1 and type='room_invite'",[A])).rows[0].n,1);
 assert.equal((await call(db,A,'join',{visitId:first})).ok,true);
 assert.equal((await db.query('select room_role from public.room_members where user_id=$1',[A])).rows[0].room_role,'listener');
 assert.equal((await call(db,A,'join',{visitId:first})).ok,true);
 assert.equal((await db.query('select count(*) n from public.room_visits where user_id=$1',[A])).rows[0].n,1);
 assert.equal((await call(db,A,'join',{visitId:second})).ok,true);
 await call(db,A,'leave',{visitId:first});
 assert.equal((await db.query('select visit_id from public.room_members where user_id=$1',[A])).rows[0].visit_id,second);
 await assert.rejects(()=>call(db,B,'leave',{visitId:second}),/Invalid visit/);
 await call(db,HOST,'revoke',{publicId:'100002'});
 assert.equal((await call(db,A,'heartbeat',{visitId:second})).ok,true);
 await call(db,A,'leave',{visitId:second});
 assert.equal((await call(db,A,'join',{visitId:randomUUID()})).code,'access');
 await call(db,HOST,'invite',{publicId:'100002'});
 await db.query('insert into public.room_live_settings(room_id,is_locked)values($1,true)',[ROOM]);
 assert.equal((await call(db,A,'join',{visitId:randomUUID()})).code,'locked');
 await db.query('update public.room_live_settings set is_locked=false where room_id=$1',[ROOM]);
 await db.query('insert into public.room_bans(room_id,user_id,blocked_by)values($1,$2,$3)',[ROOM,A,HOST]);
 assert.equal((await call(db,A,'join',{visitId:randomUUID()})).code,'blocked');
 assert.equal((await call(db,HOST,'join',{visitId:randomUUID()})).ok,true);
});
test('expired presence loses content/game access, caps time, and cannot renew a kicked visit',{timeout:60000},async t=>{
 const db=await setup(t),visit=randomUUID();
 await db.query('update public.rooms set is_private=false where id=$1',[ROOM]);
 await call(db,A,'join',{visitId:visit});
 await db.query("update public.room_visits set last_seen_at=now()-interval '45 seconds' where id=$1",[visit]);
 await db.query("update public.room_members set last_seen_at=now()-interval '45 seconds' where visit_id=$1",[visit]);
 await call(db,A,'heartbeat',{visitId:visit});
 assert.equal((await db.query('select active_seconds from public.room_visits where id=$1',[visit])).rows[0].active_seconds,30);
 await db.query("insert into public.room_messages(room_id,user_id,body)values($1,$2,'Member message')",[ROOM,HOST]);
 await db.query("update public.room_members set last_seen_at=now()-interval '100 seconds' where visit_id=$1",[visit]);
 await db.query("update public.room_visits set last_seen_at=now()-interval '100 seconds' where id=$1",[visit]);
 await asUser(db,A,async()=>{
  assert.equal((await db.query('select * from public.room_members where user_id=$1',[A])).rows.length,0);
  assert.equal((await db.query('select * from public.room_messages where room_id=$1',[ROOM])).rows.length,0);
  await assert.rejects(()=>db.query("select public.room_game_action($1,'get','{}')",[ROOM]),/Join a live room/);
  await assert.rejects(()=>db.query('select public.sweep_room_presence()'),/permission denied/);
 });
 assert.equal((await call(db,A,'heartbeat',{visitId:visit})).code,'expired');
 const next=randomUUID();await call(db,A,'join',{visitId:next});
 await db.query('delete from public.room_members where visit_id=$1',[next]);
 assert.equal((await call(db,A,'heartbeat',{visitId:next})).code,'removed');
 assert.equal((await call(db,A,'join',{visitId:next})).code,'removed');
 const fresh=randomUUID();await call(db,B,'join',{visitId:fresh});
 await db.query("update public.room_members set last_seen_at=now()-interval '100 seconds'");
 await db.query("update public.room_visits set last_seen_at=now()-interval '100 seconds' where ended_at is null");
 await db.query("update public.rooms set updated_at=now()-interval '3 minutes' where id=$1",[ROOM]);
 const sweep=(await db.query('select public.sweep_room_presence() result')).rows[0].result;
 assert.equal(sweep.expired,1);assert.equal(sweep.closed,1);
 await assert.rejects(()=>call(db,A,'analytics'),/Host access/);
 assert.equal((await call(db,HOST,'analytics')).activeSeconds,30);
});
test('denied admission attempts persist across calls and enforce the fixed window',{timeout:60000},async t=>{
 const db=await setup(t);
 for(let i=0;i<10;i++)assert.equal((await call(db,A,'join',{visitId:randomUUID()})).code,'access');
 assert.equal((await call(db,A,'join',{visitId:randomUUID()})).code,'limited');
 assert.equal((await db.query('select attempts from private.room_join_limits where user_id=$1',[A])).rows[0].attempts,11);
});
test('password admission keeps hashes private and uses the configured pgcrypto boundary',{timeout:60000},async t=>{
 const db=await setup(t);

 await call(db,HOST,'configure',{private:true,password:'correct test password'});
 await asUser(db,A,async()=>{
  assert.equal((await db.query('select password_hash from public.rooms where id=$1',[ROOM])).rows[0].password_hash,null);
  await assert.rejects(()=>db.query('select * from private.room_access'),/permission denied/);
 });
 assert.equal((await call(db,A,'join',{visitId:randomUUID(),password:'incorrect'})).code,'access');
 assert.equal((await call(db,A,'join',{visitId:randomUUID(),password:'correct test password'})).ok,true);
 await assert.rejects(()=>call(db,HOST,'configure',{password:'short'}),/at least 8/);
 await call(db,HOST,'configure',{password:''});
 assert.equal((await call(db,B,'join',{visitId:randomUUID(),password:'correct test password'})).code,'access');
 const create=await asUser(db,HOST,async()=>(await db.query("select public.room_session(null,'create',$1) result",[{name:'My primary',private:true,password:'correct test password',seats:8}])).rows[0].result);
 assert.ok(create.roomId);
 assert.equal((await db.query('select is_live from public.rooms where id=$1',[ROOM])).rows[0].is_live,false);
});
