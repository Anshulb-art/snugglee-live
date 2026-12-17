const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const { randomUUID } = require("node:crypto");
const bytes = s => Uint8Array.from(Buffer.from(s,"latin1")).buffer;
const mp4 = brand => bytes("\0\0\0\x18ftyp"+brand+"audio-or-video");
const input = {
  conversationId: randomUUID(), userId: randomUUID(), uri: "file:///local-note",
  name: "voice-note-82928.m4a", type: "audio", mimeType: "audio/mp4",
};

function fixture(opts={}) {
  const calls = { objects:[], inserts:[], removed:[], rendered:[], deleted:[], signed:[], release:[] };
  const bucket = {
    async upload(path,data,options) {
      calls.objects.push({path,data,options});
      return {error:opts.uploadError};
    },
    async remove(keys) { calls.removed.push(...keys);return {}; },
    async createSignedUrls(keys,ttl) {
      calls.signed.push({keys,ttl});
      if (opts.failGroup && calls.signed.length===1) throw Error("offline");
      return {data:keys.map(path=>path.endsWith("deleted")?{error:"hidden",path}:{path,signedUrl:"https://signed/"+path})};
    },
    async createSignedUrl(path,ttl) {
      calls.signed.push({keys:[path],ttl});return {data:{signedUrl:"https://single/"+path}};
    },
  };
  const supabase = {
    storage: {from(bucketName){assert.equal(bucketName,"message-media");return bucket;}},
    from(table) {
      assert.equal(table,"direct_messages");
      return {
        async insert(row) {
          calls.inserts.push(row);
          return opts.insert?.(row,calls.inserts.length) || {error:null};
        },
        select(){return this;}, eq(){return this;}, is(){return this;},
        async maybeSingle(){return {data:opts.committed?calls.inserts[0]:null};},
      };
    },
  };
  const modules = {
    "expo-crypto":{randomUUID},
    "expo-file-system":{File:class{constructor(path){this.path=path;}delete(){calls.deleted.push(this.path);}}},
    "expo-image-manipulator":{SaveFormat:{JPEG:"jpeg"}, ImageManipulator:{
      manipulate(){return {
        release(){calls.release.push("context");},
        async renderAsync(){return {
          release(){calls.release.push("rendered");},
          async saveAsync(options){calls.rendered.push(options);return {uri:"file:///converted.jpg"};},
        };},
      };},
    }},
    "./media":{async localMediaBytes(uri,limit){
      assert.equal(limit,52428800);
      return uri==="file:///converted.jpg" ? bytes("\xff\xd8\xffimage") : opts.body ?? mp4("M4A ");
    }},
    "./supabase":{supabase},
  };
  const js=ts.transpileModule(readFileSync("src/services/messageMedia.ts","utf8"),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  new Function("exports","require",js)(exports,key=>modules[key]);
  return {...exports,calls};
}

test("A native AAC voice note has a private path, accurate byte length and one insert on double tap",async()=>{
  const f=fixture();
  const post=()=>f.uploadMessageAttachment({...input,size:12345,durationMs:4200,peaks:"0af".repeat(8)});
  const [a,b]=await Promise.all([post(),post()]);
  assert.equal(a,b);
  assert.equal(f.calls.objects.length,1);
  assert.equal(f.calls.inserts.length,1);
  const [row]=f.calls.inserts;
  assert.equal(row.media_name,"Voice note.m4a");
  assert.equal(row.voice_duration_ms,4200);
  assert.equal(row.voice_peaks,"0af".repeat(8));
  assert.equal(row.media_size_bytes,mp4("M4A ").byteLength);
  assert.equal(a,[input.userId,input.conversationId,row.id+".m4a"].join("/"));
  assert.deepEqual(f.calls.objects[0].options,{contentType:"audio/mp4",upsert:false});
});

test("Native photos, video and legacy audio use the real container even if the picker reports an inconsistent name",async()=>{
  for (const [type,body,expected] of [
    ["image",bytes("\xff\xd8\xffimage"),"image/jpeg"],["image",bytes("\x89PNG\r\n\x1a\n"),"image/png"],
    ["image",bytes("RIFF1234WEBP"),"image/webp"], ["video",mp4("mp42"),"video/mp4"],
    ["video",mp4("qt  "),"video/quicktime"],["audio",bytes("ID3track"),"audio/mpeg"],
    ["audio",bytes("RIFF1234WAVE"),"audio/wav"],["audio",bytes("OggSfile"),"audio/ogg"],
  ]) {
    const f=fixture({body});
    await f.uploadMessageAttachment({...input,type,mimeType:"application/octet-stream",name:"PII-local-filename.heic"});
    assert.equal(f.calls.objects[0].options.contentType,expected);
    assert.equal(f.calls.inserts[0].media_mime_type,expected);
    assert.doesNotMatch(JSON.stringify(f.calls.inserts[0]),/PII-local-filename/);
  }
});

test("HEIC is transcoded to JPEG and only the temporary copy is removed",async()=>{
  const f=fixture({body:mp4("heic")});
  await f.uploadMessageAttachment({...input,type:"image"});
  assert.equal(f.calls.objects[0].options.contentType,"image/jpeg");
  assert.equal(f.calls.rendered[0].format,"jpeg");
  assert.deepEqual(f.calls.deleted,["file:///converted.jpg"]);
  assert.deepEqual(f.calls.release,["rendered","context"]);
});

test("Invalid or oversized attachments fail before upload. A rejected upload creates no message.",async()=>{
  const f=fixture({body:bytes("incompatible")});
  await assert.rejects(f.uploadMessageAttachment({...input,size:52428801}),/50 MB/);
  await assert.rejects(f.uploadMessageAttachment(input),/audio file/);
  assert.equal(f.calls.objects.length,0);
  const failed=fixture({uploadError:Error("private diagnostic")});
  await assert.rejects(failed.uploadMessageAttachment(input),/Upload failed/);
  assert.equal(failed.calls.inserts.length,0);
  assert.doesNotMatch(failed.attachmentErrorMessage(new Error("private diagnostic")),/diagnostic/);
});

test("A rejected message releases its object. A lost acknowledgement never deletes a committed attachment.",async()=>{
  const denied=fixture({insert:()=>({status:403,error:Error("unauthorized")})});
  await assert.rejects(denied.uploadMessageAttachment(input),/access/);
  assert.deepEqual(denied.calls.removed,[denied.calls.objects[0].path]);
  const committed=fixture({insert(){throw Error("offline");},committed:true});
  const sent=await committed.uploadMessageAttachment(input);
  assert.equal(sent,committed.calls.objects[0].path);
  assert.equal(committed.calls.removed.length,0);
});

test("An uncertain send can be retried with the same primary key and original upload",async()=>{
  const f=fixture({insert:(row,n)=>n===1?{error:Error("timeout"),status:0}:{error:null}});
  await assert.rejects(f.uploadMessageAttachment(input),/confirm delivery/);
  await f.uploadMessageAttachment(input);
  assert.equal(f.calls.objects.length,1);
  assert.equal(f.calls.removed.length,0);
  assert.deepEqual(f.calls.inserts[0],f.calls.inserts[1]);
});

test("Signed URL batches skip duplicates and missing files. Failed batches allow per-file retry.",async()=>{
  const f=fixture({failGroup:true});
  const paths=Array.from({length:51},(_,i)=>"me/chat/file"+i);
  const urls=await f.createMessageMediaUrls([...paths,...paths,"me/chat/deleted","invalid"]);
  assert.deepEqual(f.calls.signed.map(b=>b.keys.length),[50,2]);
  assert.deepEqual(Object.keys(urls),[paths[50]]);
  assert.equal(await f.createMessageMediaUrl(paths[0]),"https://single/"+paths[0]);
  assert.ok(f.calls.signed.every(b=>b.ttl===3600));
});

test("Inbox distinguishes voice notes and shared media without exposing private filenames",async()=>{
  const senders = ["voice","image","video","audio","gift","text"];
  const rows = senders.map((label,i)=>({
    conversation_id:"thread-"+i, user_id:"friend-"+i,
    profiles:{id:"friend-"+i},last_read_at:null,
    message_type:label==="voice"?"audio":label,media_name:label==="voice"?"Voice note.m4a":"private-file.mp3",
    created_at:new Date(2030000-i*1000).toISOString(),sender_id:"friend-"+i,body:"Hey",
  }));
  const db = {from(table){
    return {data:table==="friendships"?[]:rows,select(){return this;},in(){return this;},eq(){return this;},
      neq(){return this;},is(){return this;},order(){return this;},or(){return this;}};
  }};
  const js=ts.transpileModule(readFileSync("src/services/messaging.ts","utf8"),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  new Function("exports","require",js)(exports,key=>key==="./supabase"?{supabase:db}:{});
  const inbox=await exports.listInbox("self");
  assert.deepEqual(inbox.map(t=>t.lastMedia),["voice","image","video","audio","gift",undefined]);
  assert.deepEqual(inbox.map(t=>t.lastMessage),["Voice note","Photo","Video","Audio message","Gift","Hey"]);
});
