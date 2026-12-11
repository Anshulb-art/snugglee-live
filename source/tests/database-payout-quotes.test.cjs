const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {makeDatabase,asUser,action,seedPayoutPolicy}=require('./database-harness.cjs');
const A='12000000-0000-4000-8000-000000000001',B='12000000-0000-4000-8000-000000000002';
test('withdrawal quotes: exact server amounts, consent, expiry, ownership, retries and changed rates',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 for(const[id,num]of[[A,100021],[B,100022]]){
  await db.query('insert into auth.users(id)values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)',[id,num,'quote'+num]);
  await db.query('insert into public.wallets(user_id,diamonds)values($1,100000)',[id]);
  await db.query("insert into public.verification_requests(user_id,status)values($1,'approved')",[id]);
 }
 await db.exec('update public.release_settings set payouts_enabled=true');
 await asUser(db,A,()=>assert.rejects(()=>action(db,'payout_quote',{diamonds:10000,destination:'account_1'}),/not configured/));
 await seedPayoutPolicy(db);
 let quote;
 await asUser(db,A,async()=>{
  await assert.rejects(()=>action(db,'payout_request',{requestKey:randomUUID(),diamonds:10000,destination:'account_1'}),/quote first/);
  quote=await action(db,'payout_quote',{diamonds:10001,destination:'account_1'});
  assert.equal(quote.gross_minor,1000);assert.equal(quote.fee_minor,35);assert.equal(quote.net_minor,965);
  assert.equal((await db.query('select diamonds from public.wallets where user_id=$1',[A])).rows[0].diamonds,100000);
  await assert.rejects(()=>action(db,'payout_request',{requestKey:randomUUID(),quoteId:quote.id}),/Accept/);
  await assert.rejects(()=>db.query('select private.release_action_v370($1,$2)',['payout_request',{}]),/permission denied/);
  await assert.rejects(()=>db.query('update public.payout_quotes set net_minor=1 where id=$1',[quote.id]),/permission denied/);
 });
 await asUser(db,B,async()=>{
  assert.equal((await db.query('select * from public.payout_quotes where id=$1',[quote.id])).rows.length,0);
  await assert.rejects(()=>action(db,'payout_request',{requestKey:randomUUID(),quoteId:quote.id,accepted:true,termsVersion:quote.terms_version}),/quote first/);
 });
 await db.query("update public.payout_quotes set expires_at=now()-interval '1 second' where id=$1",[quote.id]);
 await asUser(db,A,async()=>{
  await assert.rejects(()=>action(db,'payout_request',{requestKey:randomUUID(),quoteId:quote.id,accepted:true,termsVersion:quote.terms_version}),/expired/);
  quote=await action(db,'payout_quote',{diamonds:10000,destination:'account_1'});
 });
 await db.exec('update public.payout_policy set fixed_fee_minor=20');
 await asUser(db,A,async()=>{
  await assert.rejects(()=>action(db,'payout_request',{requestKey:randomUUID(),quoteId:quote.id,accepted:true,termsVersion:quote.terms_version}),/rates changed/);
  quote=await action(db,'payout_quote',{diamonds:10000,destination:'account_1'});
  const key=randomUUID(),payload={requestKey:key,quoteId:quote.id,accepted:true,termsVersion:quote.terms_version};
  const request=await action(db,'payout_request',payload);
  assert.equal(request.quote_snapshot.net_minor,955);assert.equal(request.quote_snapshot.user_id,undefined);
  assert.equal((await action(db,'payout_request',payload)).id,request.id);
  assert.equal((await action(db,'payout_request',{...payload,requestKey:randomUUID()})).id,request.id);
  await assert.rejects(()=>action(db,'payout_request',{...payload,quoteId:randomUUID()}),/another quote/);
 });
 assert.equal((await db.query('select diamonds from public.wallets where user_id=$1',[A])).rows[0].diamonds,90000);
 assert.equal((await db.query("select count(*) n from public.wallet_ledger where user_id=$1 and reason='payout_reserved'",[A])).rows[0].n,1);
});
