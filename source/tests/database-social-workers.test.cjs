const{test}=require('node:test'),assert=require('node:assert/strict');
const{makeDatabase,asUser,action}=require('./database-harness.cjs');
const A='10000000-0000-4000-8000-000000000021',B='10000000-0000-4000-8000-000000000022',C='10000000-0000-4000-8000-000000000023',OWNER='10000000-0000-4000-8000-000000000024';
const ROOM='30000000-0000-4000-8000-000000000021',GIFT='40000000-0000-4000-8000-000000000021';
async function setup(){
 const db=await makeDatabase();
 for(const[id,num,role]of[[A,100021,'user'],[B,100022,'user'],[C,100023,'user'],[OWNER,1000,'owner']]){
  await db.query('insert into auth.users(id)values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,display_name,username,role,unlimited_system_spend)values($1,$2,$3,$3,$4,$5)',[id,num,'tester'+num,role,role==='owner']);
  await db.query('insert into public.wallets(user_id,coins)values($1,1000)',[id]);
  await db.query("insert into public.user_preferences(user_id,allow_messages_from)values($1,'everyone')",[id]);
 }
 return db;
}
test('social access and gifts: private/friends posts, blocking, message privacy and one-time charging',{timeout:60000},async t=>{
 const db=await setup();t.after(()=>db.close());
 const post=async visibility=>(await db.query('insert into public.moments(user_id,body,visibility)values($1,$2,$3)returning id',[A,visibility+' post',visibility])).rows[0].id;
 const pub=await post('public'),privatePost=await post('private'),friends=await post('friends');
 const read=(user,id)=>asUser(db,user,async()=>(await db.query('select id from public.moments where id=$1',[id])).rows.length);
 assert.equal(await read(B,pub),1);assert.equal(await read(B,privatePost),0);assert.equal(await read(B,friends),0);
 await db.query("insert into public.friendships(user_a,user_b,requested_by,status)values($1,$2,$1,'accepted')",[A,B]);
 assert.equal(await read(B,friends),1);assert.equal(await read(C,friends),0);
 const mediaPath=A+'/friends-photo.jpg';
 await db.query('update public.moments set media_url=$1 where id=$2',[mediaPath,friends]);
 await db.query("insert into storage.objects(bucket_id,name)values('moment-media',$1)",[mediaPath]);
 const readMedia=user=>asUser(db,user,async()=>(await db.query('select name from storage.objects')).rows.length);
 assert.equal(await readMedia(B),1);assert.equal(await readMedia(C),0);
 await asUser(db,B,async()=>{
  await db.query('insert into public.moment_likes(moment_id,user_id)values($1,$2)',[pub,B]);
  await assert.rejects(()=>db.query('insert into public.moment_comments(moment_id,user_id,body)values($1,$2,$3)',[privatePost,B,'private attack']),/row-level security/);
 });
 assert.equal((await db.query('select likes_count from public.moments where id=$1',[pub])).rows[0].likes_count,1);
 await asUser(db,B,()=>action(db,'block',{userId:A,blocked:true}));
 assert.equal(await read(B,pub),0);assert.equal(await read(A,friends),1);
 assert.equal(await readMedia(B),0);
 await asUser(db,B,()=>action(db,'block',{userId:A,blocked:false}));
 const conversation=(await db.query("insert into public.conversations(kind)values('direct')returning id")).rows[0].id;
 await db.query('insert into public.conversation_members(conversation_id,user_id)values($1,$2),($1,$3)',[conversation,A,B]);
 const send=()=>asUser(db,A,()=>db.query("insert into public.direct_messages(conversation_id,sender_id,body)values($1,$2,'hello')",[conversation,A]));
 await send();
 await db.query("update public.user_preferences set allow_messages_from='nobody' where user_id=$1",[B]);
 await assert.rejects(send,/row-level security/);
 await db.query("update public.user_preferences set allow_messages_from='friends' where user_id=$1",[B]);await send();
 await db.query("insert into public.rooms(id,created_by,name,is_live)values($1,$2,'Gift room',true)",[ROOM,A]);
 await db.query('insert into public.room_members(room_id,user_id)values($1,$2)',[ROOM,B]);
 await db.query("insert into public.gift_catalog(id,sku,name,artwork_key,coin_price,diamond_yield)values($1,'test_rose','Rose','rose',100,30)",[GIFT]);
 const key='50000000-0000-4000-8000-000000000021';
 const gift=(user,id=key)=>asUser(db,user,async()=>(await db.query('select public.send_live_gift($1,$2,$3,1,$4)as r',[ROOM,A,GIFT,id])).rows[0].r);
 const first=await gift(B),retry=await gift(B);assert.equal(first.receipt_id,retry.receipt_id);
 assert.equal((await db.query('select coins from public.wallets where user_id=$1',[B])).rows[0].coins,900);
 assert.equal((await db.query('select diamonds from public.wallets where user_id=$1',[A])).rows[0].diamonds,30);
 await assert.rejects(()=>gift(C),/Join an active room/);
 await asUser(db,A,()=>assert.rejects(()=>db.query('select public.process_crystal_redemption($1,$2)',[B,GIFT]),/permission denied/));
 await asUser(db,A,()=>assert.rejects(()=>db.query("insert into public.verification_requests(user_id,status)values($1,'approved')",[A]),/permission denied/));
});
test('worker permissions, push leases, stale moderation results, audited review and account erasure',{timeout:60000},async t=>{
 const db=await setup();t.after(()=>db.close());
 await db.query("insert into public.device_push_tokens(user_id,token,platform)values($1,'ExponentPushToken[testDevice123]','android')",[A]);
 await db.query("insert into public.notifications(user_id,type,title,body)values($1,'activity','New activity','Private message body')",[A]);
 const claim=async receipts=>(await db.query('select public.claim_push_work($1)as jobs',[receipts])).rows[0].jobs;
 await asUser(db,A,()=>assert.rejects(()=>claim(false),/permission denied/));
 const jobs=await claim(false);assert.equal(jobs.length,1);assert.equal((await claim(false)).length,0);
 await db.query("select public.finish_push_work($1,'ticket','ticket-1',null,false)",[jobs[0].id]);
 assert.equal((await claim(true)).length,0);
 await db.exec("update private.push_deliveries set available_at=now()-interval '1 second'");
 const receipts=await claim(true);assert.equal(receipts.length,1);assert.equal(receipts[0].ticketId,'ticket-1');
 await db.query("select public.finish_push_work($1,'sent',null,null,false)",[jobs[0].id]);
 assert.equal((await claim(false)).length,0);
 await db.exec('update public.release_settings set ai_moderation_enabled=true');
 const post=(await db.query("insert into public.moments(user_id,body)values($1,'Text awaiting moderation')returning id",[A])).rows[0].id;
 const moderate=async()=>(await db.query('select public.claim_moderation_jobs()as jobs')).rows[0].jobs;
 const old=(await moderate())[0];
 await db.query("update public.moments set body='Edited text' where id=$1",[post]);
 await db.query('select public.finish_moderation_job($1,$2,$3::text::jsonb)',[old.id,old.revision,JSON.stringify(['harassment'])]);
 assert.equal((await db.query('select id from public.content_moderation_flags')).rows.length,0);
 const fresh=(await moderate())[0];
 await db.query('select public.finish_moderation_job($1,$2,$3::text::jsonb)',[fresh.id,fresh.revision,JSON.stringify(['harassment'])]);
 await db.query('select public.finish_moderation_job($1,$2,$3::text::jsonb)',[fresh.id,fresh.revision,JSON.stringify(['harassment'])]);
 assert.equal((await db.query('select id from public.content_moderation_flags')).rows.length,1);
 await asUser(db,OWNER,async()=>{
  const overview=await action(db,'admin_overview');assert.equal(overview.moderation[0].preview,'Edited text');
  await action(db,'admin_action',{action:'dismiss_moderation',id:overview.moderation[0].id,note:'Human review found no violation'});
 });
 assert.equal((await db.query('select status from public.content_moderation_flags')).rows[0].status,'cleared');
 await asUser(db,A,async()=>{
  await assert.rejects(()=>action(db,'deletion_request'),/Type DELETE/);
  await action(db,'deletion_request',{confirmation:'DELETE'});
  await assert.rejects(()=>db.query('select public.prepare_account_erasure($1)',[A]),/permission denied/);
 });
 await db.query('select public.prepare_account_erasure($1)',[A]);
 await db.query('delete from auth.users where id=$1',[A]);
 assert.equal((await db.query('select id from public.profiles where id=$1',[A])).rows.length,0);
 assert.equal((await db.query('select id from public.moments where user_id=$1',[A])).rows.length,0);
 assert.equal((await db.query('select id from private.deletion_economy_archive')).rows.length,1);
});
