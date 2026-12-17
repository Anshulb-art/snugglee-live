const {test} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {readFileSync} = require("node:fs");
const {makeDatabase,asUser} = require("./database-harness.cjs");

test("Direct media stays attached to its authorized sender and conversation", {timeout:60000}, async t=>{
  const db = await makeDatabase();
  t.after(()=>db.close());
  // Match Supabase's storage service permissions for this private-bucket fixture.
  await db.exec("grant insert,delete on storage.objects to authenticated");
  await db.exec(readFileSync("supabase/migrations/20261217150241_private_message_media_access.sql","utf8"));
  const [a,b,c] = [randomUUID(),randomUUID(),randomUUID()].sort();
  const [ab,ac] = [randomUUID(),randomUUID()];
  for (const [i,id] of [a,b,c].entries()) {
    await db.query("insert into auth.users(id)values($1)",[id]);
    await db.query("insert into public.profiles(id,public_id,username,display_name) values ($1,$2,$3,$3)",[id,15000+i,"tester"+i]);
  }
  for(const [member,room] of [[b,ab],[c,ac]]) {
    await db.query("insert into public.friendships(user_a,user_b,requested_by,status) values($1,$2,$1,'accepted')",[a,member]);
    await db.query("insert into public.conversations(id) values($1)",[room]);
    await db.query("insert into public.conversation_members(conversation_id,user_id) values($1,$2),($1,$3)",[room,a,member]);
  }
  const run = (id,sql,params) => asUser(db,id,()=>db.query(sql,params));
  const read = async(id,path)=>(await run(id,"select * from storage.objects where bucket_id='message-media' and name=$1",[path])).rows.length;
  const upload = (id,path)=>run(id,"insert into storage.objects(bucket_id,name,owner) values('message-media',$1,$2)",[path,id]);
  const attach = (user,room,path,mime="audio/mp4",kind="audio",size=500)=>run(user,
    "insert into public.direct_messages(conversation_id,sender_id,message_type,media_url,media_mime_type,media_size_bytes) values($1,$2,$3,$4,$5,$6)",
    [room,user,kind,path,mime,size]);
  const path = a+"/"+ab+"/note.m4a";
  const denied = /row-level security|permission denied/;
  await assert.rejects(upload(c,path),denied);
  await assert.rejects(upload(c,c+"/"+ab+"/file.m4a"),denied);
  await assert.rejects(upload(a,a+"/invalid/file.mp4"),denied);
  await upload(a,path);
  assert.equal(await read(a,path),1);
  assert.equal(await read(b,path),0);
  await assert.rejects(attach(a,ab,path+"-missing"),denied);
  await assert.rejects(attach(a,ab,path,"audio/mp4","image"),denied);
  await assert.rejects(attach(a,ab,path,"audio/unsupported"),denied);
  await assert.rejects(attach(a,ab,path,"audio/mp4","audio",52428801),denied);
  await assert.rejects(attach(a,ac,path),denied);
  await assert.rejects(attach(b,ab,path),denied);
  const note = (ms,peaks)=>run(a,
    "insert into public.direct_messages(conversation_id,sender_id,message_type,media_url,media_mime_type,media_size_bytes,voice_duration_ms,voice_peaks) values($1,$2,'audio',$3,'audio/mp4',500,$4,$5)",
    [ab,a,path,ms,peaks]);
  await assert.rejects(note(120001,null),/dm_voice_preview/);
  await assert.rejects(note(null,"321".repeat(8)),/dm_voice_preview/);
  await assert.rejects(note(1300,"12345"),/dm_voice_preview/);
  await note(12345,"123abc".repeat(4));
  assert.equal(await read(b,path),1);
  assert.equal(await read(c,path),0);
  assert.equal((await run(b,"delete from storage.objects where name=$1 returning name",[path])).rows.length,0);
  await run(c,"update public.conversation_members set last_read_at=now(),muted=true where user_id=$1",[c]);
  await assert.rejects(run(c,"update public.conversation_members set conversation_id=$1 where user_id=$2",[ab,c]),denied);
  await db.query("update public.direct_messages set deleted_at=now() where media_url=$1",[path]);
  assert.equal(await read(b,path),0);
  for (const [file,kind,mime] of [["photo.jpg","image","image/jpeg"],["video.mp4","video","video/mp4"]]) {
    const key = a+"/"+ab+"/"+file;
    await upload(a,key);
    await attach(a,ab,key,mime,kind);
    assert.equal(await read(b,key),1);
    assert.equal(await read(c,key),0);
  }
  await db.query("insert into public.user_blocks(blocker_id,blocked_id) values ($1,$2)",[b,a]);
  assert.equal(await read(b,a+"/"+ab+"/video.mp4"),0);
  await assert.rejects(upload(a,a+"/"+ab+"/another.mp4"),denied);
  await run(a,"insert into public.direct_messages(conversation_id,sender_id,message_type,body) values ($1,$2,'text','Ready?')",[ac,a]);
});
