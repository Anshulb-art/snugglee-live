const { test } = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const {makeDatabase, asUser} = require('./database-harness.cjs');

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const migration of ['20261211001500_age_confirmation.sql','20261217150144_message_assist_permissions.sql'])
    await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));
  const [a,b,c,conversation] = Array.from({length:4},()=>randomUUID());
  let n = 95001;
  for (const id of [a,b,c]) {
    n++;
    await db.query('insert into auth.users(id) values($1)',[id]);
    await db.query("insert into public.profiles(id,public_id,role,username,display_name) values($1,$2,'user',$3,$3)", [id,n,'test'+n]);
    await db.query("insert into public.user_preferences(user_id,allow_messages_from)values($1,'everyone')",[id]);
    await db.query("insert into public.account_age_confirmations(user_id,is_adult) values($1,true)",[id]);
  }
  await db.query("insert into public.friendships(user_a,user_b,requested_by,status) values($1,$2,$1,'accepted')",[a,b].sort());
  await db.query('insert into public.conversations(id) values($1)',[conversation]);
  await db.query('insert into public.conversation_members(conversation_id,user_id)values($1,$2),($1,$3)',[conversation,a,b]);
  // PGlite can process consecutive inserts within the same clock tick. Give
  // each fixture a distinct time so UUID ordering cannot change the last 12.
  let order = 0;
  const send = (id,body) => db.query("insert into public.direct_messages(conversation_id,sender_id,body,created_at) values($1,$2,$3,timestamptz '2026-01-01 10:00:00+00' + $4::int * interval '1 second')", [conversation,id,body,order++]);
  const action = (id,op='preview',hash=null) => asUser(db,id,async()=>(
    await db.query('select public.assist_chat($1,$2,$3) r',[conversation,op,hash])).rows[0].r);
  await send(a,'Tonight?');
  await send(b,'Could do 8');
  return {a,b,c,db,conversation,action,send};
}

test('Shared Assist requires exact mutual permission, expires, and is invalidated on change', async t=>{
  const {a,b,c,db,conversation,action,send} = await setup(t);
  const usage = async () => Number((await db.query(
    "select coalesce(sum(count),0) n from private.provider_usage where user_id=$1 and scope='assist'",[a]
  )).rows[0].n);
  const view = await action(a), hash = view.fingerprint;
  assert.equal(view.approved,false);
  assert.deepEqual(view.lines,[{speaker:'me',text:'Tonight?'},{speaker:'them',text:'Could do 8'}]);
  assert.equal((await action(b)).fingerprint,hash);
  assert.equal((await action(b)).lines[0].speaker,'them');
  await assert.rejects(action(c), /unavailable/);
  await assert.rejects(action(a,'approve','invented'), /changed/);
  await assert.rejects(asUser(db,a,()=>db.query('select * from private.assist_permissions')),/permission denied/);
  assert.equal((await action(a,'approve',hash)).ready,false);
  await assert.rejects(action(a,'use',hash),/Permission required/);
  assert.equal((await action(b,'approve',hash)).ready,true);
  assert.equal(await usage(),0);
  const result = await action(a,'use',hash);
  assert.equal(result.lines.length,2);
  assert.equal(result.quotaReserved,true);
  assert.equal(await usage(),1);
  await db.query("update private.assist_permissions set expires_at=now()-interval '1 second' where member_id=$1",[a]);
  await assert.rejects(action(b,'use',hash),/Permission required/);
  await action(a,'approve',hash);
  await action(b,'revoke');
  await assert.rejects(action(a,'use',hash),/Permission required/);
  await action(b,'approve',hash);
  await db.query("update public.direct_messages set body='8 or 9' where sender_id=$1",[b]);
  await assert.rejects(action(a,'use',hash),/changed/);
  assert.equal(await usage(),1);
  const next = await action(a);
  assert.equal(next.approved,false);
  await send(b,'How about 10?');
  await assert.rejects(action(a,'approve',next.fingerprint),/changed/);
  await db.query('insert into public.conversation_members(conversation_id,user_id)values($1,$2)',[conversation,c]);
  await assert.rejects(action(b),/unavailable/);
});

test('Chat context excludes attachments, deleted messages and older lines. Age and block checks precede use', async t=>{
  const {a,b,db,conversation,action,send} = await setup(t);
  for(let i=0;i<12;i++) await send(a,'x'.repeat(500));
  await db.query("insert into public.direct_messages(conversation_id,sender_id,message_type,body,media_url) values($1,$2,'image','private filename','private/path')",[conversation,a]);
  await db.query("insert into public.direct_messages(conversation_id,sender_id,body,deleted_at) values($1,$2,'deleted text',now())",[conversation,a]);
  const view = await action(b);
  assert.equal(view.lines.length,12);
  assert.ok(view.lines.every(x=>x.text==='x'.repeat(400)));
  assert.doesNotMatch(JSON.stringify(view), /private|deleted|Tonight/);
  await action(a,'approve',view.fingerprint);
  await action(b,'approve',view.fingerprint);
  await db.query("update public.account_age_confirmations set is_adult=false where user_id=$1",[b]);
  await assert.rejects(action(a,'use',view.fingerprint),/unavailable/);
  await db.query("update public.account_age_confirmations set is_adult=true where user_id=$1",[b]);
  await db.query("delete from public.friendships where user_a=$1 and user_b=$2",[a,b].sort());
  await assert.rejects(action(a,'use',view.fingerprint),/unavailable/);
  await db.query("insert into public.friendships(user_a,user_b,requested_by,status) values($1,$2,$1,'accepted')",[a,b].sort());
  await db.query('insert into public.user_blocks(blocker_id,blocked_id)values($1,$2)',[b,a]);
  await assert.rejects(action(a,'use',view.fingerprint),/unavailable/);
  assert.equal((await action(a,'revoke')).approved,false);
});

test('A shared request at the daily cap returns a quota error without granting excerpts',async t=>{
  const {a,b,db,action} = await setup(t);
  const {fingerprint} = await action(a);
  await action(a,'approve',fingerprint);
  await action(b,'approve',fingerprint);
  await db.query("insert into private.provider_usage values($1,'assist',current_date,50)",[a]);
  await assert.rejects(action(a,'use',fingerprint), e=>e.code==='PT429');
  assert.equal((await db.query("select count from private.provider_usage where user_id=$1",[a])).rows[0].count,50);
  assert.equal((await action(b,'use',fingerprint)).quotaReserved,true);
});
