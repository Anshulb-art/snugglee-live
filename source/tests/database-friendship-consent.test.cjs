const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const A='10000000-0000-4000-8000-000000000091',B='10000000-0000-4000-8000-000000000092',C='10000000-0000-4000-8000-000000000093';
test('friendship consent rejects self-accept, spoofed insert, blocked requests and disabled requests',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20260917120000_friendship_consent.sql'),'utf8'));
 for(const [i,id] of [A,B,C].entries()){
  await db.query('insert into auth.users(id)values($1)',[id]);
  await db.query("insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)",[id,10900+i,'friend'+i]);
  await db.query('insert into public.user_preferences(user_id)values($1)',[id]);
 }
 const insert=status=>asUser(db,A,()=>db.query('insert into public.friendships(user_a,user_b,requested_by,status)values($1,$2,$1,$3)',[A,B,status]));
 await assert.rejects(()=>insert('accepted'),/Send a request/);
 await insert('pending');
 const update=(u,status)=>asUser(db,u,()=>db.query('update public.friendships set status=$1 where user_a=$2 and user_b=$3',[status,A,B]));
 await assert.rejects(()=>update(A,'accepted'),/Only the recipient/);
 await update(B,'accepted');
 assert.equal((await db.query('select status from public.friendships where user_a=$1 and user_b=$2',[A,B])).rows[0].status,'accepted');
 await assert.rejects(()=>asUser(db,A,()=>db.query('update public.friendships set user_b=$1 where user_a=$2 and user_b=$3',[C,A,B])),/participants cannot change/);
 await update(A,'removed');
 await db.query('update public.user_preferences set allow_friend_requests=false where user_id=$1',[B]);
 await assert.rejects(()=>asUser(db,A,()=>db.query("update public.friendships set status='pending',requested_by=$1 where user_a=$1 and user_b=$2",[A,B])),/requests unavailable/);
 await db.query('update public.user_preferences set allow_friend_requests=true where user_id=$1',[B]);
 await db.query('insert into public.user_blocks(blocker_id,blocked_id)values($1,$2)',[B,A]);
 await assert.rejects(()=>asUser(db,A,()=>db.query("update public.friendships set status='pending',requested_by=$1 where user_a=$1 and user_b=$2",[A,B])),/action unavailable/);
});
