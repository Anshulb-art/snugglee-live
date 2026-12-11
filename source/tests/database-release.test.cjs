const {test}=require('node:test'),assert=require('node:assert/strict');
const {makeDatabase,asUser,action,seedPayoutPolicy}=require('./database-harness.cjs');
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',OWNER='10000000-0000-4000-8000-000000000003';
test('release migration: permissions, support, verification and atomic payout lifecycle',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 for(const [id,num,role] of [[A,100001,'user'],[B,100002,'user'],[OWNER,1000,'owner']]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query("insert into public.profiles(id,public_id,role,username,display_name,verified,unlimited_system_spend) values($1,$2,$3,$4,$4,$5,$5)",[id,num,role,'test'+num,role==='owner']);
  await db.query('insert into public.wallets(user_id,diamonds) values($1,50000)',[id]);
 }
 await asUser(db,A,async()=>{
  await assert.rejects(()=>action(db,'admin_overview'),/Admin access/);
  await assert.rejects(()=>action(db,'admin_action',{action:'restore',userId:B,note:'Attempt'}),/Admin access/);
  const ticket=await action(db,'support_create',{subject:'Photo issue',message:'The uploaded image failed to display.'});
  assert.equal(ticket.user_id,A);
  await action(db,'verification_request',{note:'Host application review'});
  try{await db.query('update public.profiles set verified=true where id=$1',[A]);}catch(e){assert.match(e.message,/Protected/);}
  assert.equal((await db.query('select verified from public.profiles where id=$1',[A])).rows[0].verified,false);
 });
 await asUser(db,B,async()=>assert.equal((await action(db,'support_list')).length,0));
 await asUser(db,OWNER,async()=>{await action(db,'admin_action',{action:'verify_approve',userId:A,note:'Reviewed account evidence'});});
 assert.equal((await db.query('select verified from public.profiles where id=$1',[A])).rows[0].verified,true);
 await db.exec('update public.release_settings set payouts_enabled=true');
 await seedPayoutPolicy(db);
 const key='20000000-0000-4000-8000-000000000001';
 let request;
 await asUser(db,A,async()=>{
  const quote=await action(db,'payout_quote',{diamonds:10000,destination:'provider_account_1'});
  request=await action(db,'payout_request',{requestKey:key,quoteId:quote.id,termsVersion:quote.terms_version,accepted:true});
  const retry=await action(db,'payout_request',{requestKey:key,quoteId:quote.id,termsVersion:quote.terms_version,accepted:true});
  assert.equal(retry.id,request.id);
 });
 assert.equal((await db.query('select diamonds from public.wallets where user_id=$1',[A])).rows[0].diamonds,40000);
 await asUser(db,OWNER,async()=>{
  await action(db,'admin_action',{action:'payout_reject',id:request.id,note:'Account reference needs correction'});
  await assert.rejects(()=>action(db,'admin_action',{action:'payout_reject',id:request.id,note:'Duplicate rejection'}),/state transition/);
  await assert.rejects(()=>action(db,'payout_request',{requestKey:key,diamonds:10000,destination:'provider_account_2'}),/not withdrawable/);
 });
 assert.equal((await db.query('select diamonds from public.wallets where user_id=$1',[A])).rows[0].diamonds,50000);
 await asUser(db,A,async()=>await assert.rejects(()=>db.query('select public.process_room_gift($1,$2,null,$3,1)',[B,A,key]),/permission denied/));
});
