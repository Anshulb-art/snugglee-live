const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync("src/screens/ConversationScreen.tsx","utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
    jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
}).outputText;
const photo={fileName:"photo.jpg",uri:"file:///image.jpg",fileSize:2540,mimeType:"image/jpeg"};
const video={fileName:"movie.mp4",uri:"file:///movie.mp4",fileSize:950000,mimeType:"video/mp4"};
const clip={name:"Voice note.m4a",uri:"file:///audio.m4a",durationMs:3456,mimeType:"audio/mp4"};
const attachment={id:"received",conversation_id:"chat",sender_id:"peer",message_type:"audio",media_url:"ref",
  media_name:"Voice note.m4a",media_size_bytes:2018,created_at:"2026-01-21T01:02:00Z"};
function deferred() {
  let resolve;
  const wait=new Promise(done=>{resolve=done;});
  return {resolve,wait};
}

async function mount(t, config = {}) {
  const calls={pick:[],documents:[],uploads:[],texts:[],routes:[],reads:[],channels:[],batches:[],retry:[],alerts:[]};
  const env = {
    user:"me",conversationId:"chat",peerId:"peer",accepted:true,focused:true,rows:[],width:400,
    pick:async opt=>({canceled:false,assets:[opt.mediaTypes[0]==="images"?photo:video]}),
    audio:async()=>({canceled:false,assets:[{uri:"file:///music.mp3",name:"music.mp3",mimeType:"audio/mpeg",size:123}]}),
    upload:async()=>"new-media",send:async()=>{}, ...config,
  };
  const listeners=new Set();
  const supabase={
    from(table) {
      return { select(){return this;},eq(){return this;},neq(){return this;},limit(){return this;},
        async maybeSingle(){return {data:table==="profiles"?{display_name:"Mira",avatar_url:null}:{user_id:"resolved"}};} };
    },
    channel(name) {
      const c={name,on(_,filter,notify){this.filter=filter;this.notify=notify;return this;},subscribe(){return this;}};
      calls.channels.push(c);
      return c;
    },
    removeChannel(c){c.removed=true;},
  };
  const native={
    AppState:{currentState:"active",addEventListener(_,fn){listeners.add(fn);return {remove:()=>listeners.delete(fn)};}},
    Platform:{OS:"ios"},StyleSheet:{create:x=>x},Alert:{alert:(...args)=>calls.alerts.push(args)},
    Modal:({visible,children})=>visible?React.createElement("Modal",null,children):null,
    Keyboard:{dismiss(){}},useWindowDimensions:()=>({width:env.width,height:780}),
  };
  const messages={
    listMessages:async id=>env.rows.filter(row=>row.conversation_id===id),
    markConversationRead:async (...args)=>calls.reads.push(args),
    createMessageMediaUrls:async paths=>{calls.batches.push(paths);return Object.fromEntries(paths.map(x=>[x,"signed-"+x]));},
    createMessageMediaUrl:async path=>{calls.retry.push(path);return "refreshed-"+path;},
    uploadMessageAttachment:async input=>{calls.uploads.push(input);return env.upload(input);},
    sendTextMessage:async (...args)=>{calls.texts.push(args);return env.send(...args);},
    attachmentErrorMessage:()=>"Try the upload again.",
  };
  const req=id=>{
    if(id==="../components/stickerText")return require("./direct-sticker-fixture.cjs").direct(req,"stickerText.ts");
    if(id==="../components/PipSticker")return require("./direct-sticker-fixture.cjs").pip;
    if(id==="../components/DirectSticker")return require("./direct-sticker-fixture.cjs").direct(req);
    if(id==="react" || id==="react/jsx-runtime")return require(id);
    if(id==="react-native")return new Proxy(native,{get:(o,k)=>o[k]||k});
    if(id==="react-native-safe-area-context")return {useSafeAreaInsets:()=>({top:12,bottom:9})};
    if(id==="@react-navigation/native")return {useIsFocused:()=>env.focused};
    if(id==="expo-image-picker")return {
      UIImagePickerPreferredAssetRepresentationMode:{Compatible:"compatible"},
      launchImageLibraryAsync:async opt=>{calls.pick.push(opt);return env.pick(opt);},
    };
    if(id==="expo-document-picker")return {getDocumentAsync:async opt=>{calls.documents.push(opt);return env.audio();}};
    if(id==="../components/VoiceIcons")return new Proxy({},{get:(_,key)=>String(key)});
    if(id==="../components/VoiceNoteRecorder")return {VoiceNoteRecorder:"Recorder"};
    if(id==="../components/ChatAttachment")return {ChatAttachment:"Attachment",mediaSize:n=>n?String(n):""};
    if(id==="../components/MessageAssist")return {MessageAssist:"MessageAssist"};
    if(id==="../components/Avatar")return {Avatar:"Avatar"};
    if(id==="../theme/appearance") return require("./appearance-fixture.cjs");
    if(id==="../components/ScreenKit")return {Button:"Button"};
    if(id==="../hooks/useFriendship")return {useFriendship:()=>({accepted:env.accepted,label:"Become friends to chat"})};
    if(id==="../hooks/useKeyboardVisible")return {useKeyboardVisible:()=>false};
    if(id==="../services/publicError")return {publicError:()=>"Please retry."};
    if(id==="../services/roomLinks")return {roomLinkInText:text=>text==="invite"?{code:"abc"}:null};
    if(id==="../services/release")return {edgeAction:async()=>({text:"Hallo!"})};
    if(id==="../context/AuthContext")return {useAuth:()=>({session:env.user?{user:{id:env.user}}:null})};
    if(id==="../services/messaging")return messages;
    if(id==="../services/supabase")return {supabase};
    throw Error(id);
  };
  const module={exports:{}};
  new Function("module","exports","require",code)(module,module.exports,req);
  const navigation={navigate:(...args)=>calls.routes.push(args),goBack:()=>calls.routes.push(["back"])};
  const render=()=>React.createElement(module.exports.ConversationScreen,{navigation,route:{params:{
    conversationId:env.conversationId,peerId:env.peerId,title:"Friend",
  }}});
  let tree;
  await act(async()=>{tree=create(render());});
  t.after(async()=>act(async()=>tree.unmount()));
  const all=type=>tree.root.findAllByType(type);
  const one=type=>tree.root.findByType(type);
  const button=label=>all("Pressable").find(n=>n.props.accessibilityLabel===label);
  const press=async(label,twice=false)=>{
    const b=button(label);
    assert.ok(b&&!b.props.disabled,"Expected enabled "+label);
    await act(async()=>{b.props.onPress();if(twice)b.props.onPress();});
  };
  return {env,calls,all,one,button,press,
    text:()=>all("Text").map(x=>x.children.join("")).join(" "),
    type:async value=>act(async()=>one("TextInput").props.onChangeText(value)),
    update:async changes=>{Object.assign(env,changes);await act(async()=>tree.update(render()));},
    app:async state=>act(async()=>{native.AppState.currentState=state;listeners.forEach(fn=>fn(state));}),
    open:async()=>press("Add photo, video or audio"),
  };
}

test("Conversation permissions gate the composer and Assist while keeping profile and safety available",async t=>{
  const ui=await mount(t,{accepted:false});
  assert.equal(ui.all("TextInput").length,0);
  assert.equal(ui.one("Button").props.title,"Become friends to chat");
  assert.ok(!ui.button("Record voice note"));
  await ui.press("Open message assist");
  assert.equal(ui.all("MessageAssist").length,0);
  await ui.press("Dismiss Assist");
  await ui.press("View profile");
  await ui.press("Safety and reporting");
  assert.deepEqual(ui.calls.routes,[["MemberProfile",{userId:"peer"}],["Safety",{userId:"peer"}]]);
  await ui.update({accepted:true});
  assert.ok(ui.button("Record voice note"));
});

for(const [kind,asset,action,selected] of [
  ["image",photo,"Choose a photo","images"],["video",video,"Choose a video","videos"],
])test("Separate "+kind+" picker previews before delivery and confirms once",async t=>{
  const ui=await mount(t);
  await ui.press(action,true);
  assert.equal(ui.calls.pick.length,1);
  assert.deepEqual(ui.calls.pick[0].mediaTypes,[selected]);
  assert.equal(ui.one("Attachment").props.uri,asset.uri);
  assert.equal(ui.one("Attachment").props.kind,kind);
  assert.equal(ui.calls.uploads.length,0);
  assert.match(ui.text(),/Send to Mira/);
  await ui.press("Send "+kind,true);
  assert.deepEqual(ui.calls.uploads,[{userId:"me",conversationId:"chat",type:kind,
    uri:asset.uri,name:asset.fileName,mimeType:asset.mimeType,size:asset.fileSize}]);
  assert.equal(ui.all("Attachment").length,0);
  assert.ok(ui.button("Record voice note"));
});

test("Small-screen attachment menu preserves typed messages through dismissal, previews and upload",async t=>{
  const ui=await mount(t,{width:320});
  await ui.type("my draft");
  await ui.open();
  await ui.press("Dismiss attachments");
  assert.equal(ui.calls.pick.length,0);
  await ui.open();
  await ui.press("Attach video");
  await ui.press("Discard attachment");
  assert.equal(ui.one("TextInput").props.value,"my draft");
  assert.equal(ui.calls.uploads.length,0);
  await ui.open();
  await ui.press("Attach audio file");
  assert.equal(ui.calls.documents[0].type,"audio/*");
  await ui.press("Send audio");
  assert.equal(ui.calls.uploads[0].type,"audio");
  assert.equal(ui.one("TextInput").props.value,"my draft");
  assert.deepEqual(ui.calls.texts,[]);
});

test("Cancelled and oversized selections never reach storage",async t=>{
  const ui=await mount(t,{pick:async()=>({canceled:true,assets:null})});
  await ui.press("Choose a photo");
  assert.equal(ui.all("Attachment").length,0);
  ui.env.pick=async()=>({canceled:false,assets:[{...video,fileSize:50*1024*1024+1}]});
  await ui.press("Choose a video");
  assert.match(ui.text(),/50 MB/);
  assert.equal(ui.all("Attachment").length,0);
  assert.deepEqual(ui.calls.uploads,[]);
});

test("Attachment upload failures keep a retryable draft and do not disclose backend errors",async t=>{
  const ui=await mount(t,{upload:async()=>{throw Error("private diagnostic");}});
  await ui.press("Choose a photo");
  await ui.press("Send image");
  assert.match(ui.text(),/Try the upload again/);
  assert.doesNotMatch(ui.text(),/private diagnostic/);
  assert.equal(ui.one("Attachment").props.uri,photo.uri);
  ui.env.upload=async()=>"stored";
  await ui.press("Send image");
  assert.equal(ui.calls.uploads.length,2);
  assert.equal(ui.all("Attachment").length,0);
});

test("Voice note cancellation, failure, retry and delivery use the audio attachment path",async t=>{
  const ui=await mount(t);
  await ui.press("Record voice note");
  await act(async()=>ui.one("Recorder").props.onCancel());
  assert.deepEqual(ui.calls.uploads,[]);
  await ui.press("Record voice note");
  ui.env.upload=async()=>{throw Error("private diagnostic");};
  await act(async()=>{await assert.rejects(ui.one("Recorder").props.onSend(clip),/unsent/i);});
  assert.equal(ui.all("Recorder").length,1);
  ui.env.upload=async()=>"sent";
  await act(async()=>ui.one("Recorder").props.onSend(clip));
  assert.deepEqual(ui.calls.uploads[1],{userId:"me",conversationId:"chat",type:"audio",
    ...clip});
  assert.equal(ui.all("Recorder").length,0);
});

test("Revoked access unmounts capture and reconnecting does not turn the mic on",async t=>{
  const ui=await mount(t);
  await ui.press("Record voice note");
  await ui.update({accepted:false});
  assert.equal(ui.all("Recorder").length,0);
  await ui.update({accepted:true});
  assert.equal(ui.all("Recorder").length,0);
  assert.ok(ui.button("Record voice note"));
  assert.equal(ui.calls.uploads.length,0);
});

test("Assist only fills the input. Duplicate send taps cannot consume a new draft",async t=>{
  const pending=deferred();
  const ui=await mount(t,{send:()=>pending.wait});
  await ui.type("draft");
  await ui.press("Open message assist");
  const assist=ui.one("MessageAssist").props;
  assert.equal(assist.draft,"draft");
  assert.equal(assist.conversationId,"chat");
  await act(async()=>assist.onUse("  starting at 7  "));
  assert.equal(ui.calls.texts.length,0);
  assert.equal(ui.one("TextInput").props.value,"  starting at 7  ");
  await ui.press("Send message",true);
  await ui.type("another thought");
  await act(async()=>pending.resolve());
  assert.deepEqual(ui.calls.texts,[["chat","me","starting at 7"]]);
  assert.equal(ui.one("TextInput").props.value,"another thought");
  await ui.press("Send message");
  assert.equal(ui.one("TextInput").props.value,"");
  assert.ok(ui.calls.reads.some(([id,user])=>id==="chat"&&user==="me"));
});

test("Switching conversations clears local drafts and discards late picker completions",async t=>{
  const pick=deferred();
  const ui=await mount(t,{pick:()=>pick.wait});
  await ui.type("private draft for chat A");
  await ui.open();
  await ui.press("Attach photo");
  await ui.update({conversationId:"other",peerId:"other-peer"});
  await act(async()=>pick.resolve({canceled:false,assets:[photo]}));
  assert.equal(ui.one("TextInput").props.value,"");
  assert.equal(ui.all("Attachment").length,0);
  assert.ok(ui.calls.channels[0].removed);
  assert.equal(ui.calls.channels[1].filter.filter,"conversation_id=eq.other");
  assert.deepEqual(ui.calls.uploads,[]);
});

test("Playback switches between received attachments, pauses on background and supports URL recovery",async t=>{
  const ui=await mount(t,{rows:[attachment,{...attachment,id:"received2",media_url:"ref2"}]});
  assert.deepEqual(ui.calls.batches,[["ref","ref2"]]);
  const active=()=>ui.all("Attachment").filter(x=>x.props.active).map(x=>x.props.uri);
  await act(async()=>ui.all("Attachment")[0].props.onActivate());
  assert.deepEqual(active(),["signed-ref"]);
  await act(async()=>ui.all("Attachment")[1].props.onActivate());
  assert.deepEqual(active(),["signed-ref2"]);
  await ui.app("background");
  assert.deepEqual(active(),[]);
  await ui.app("active");
  await act(async()=>ui.all("Attachment")[1].props.onRetry());
  assert.deepEqual(ui.calls.retry,["ref2"]);
  assert.equal(ui.all("Attachment")[1].props.uri,"refreshed-ref2");
});

test("Translation is requested from a held text message and room links retain their navigation",async t=>{
  const ui=await mount(t,{rows:[{...attachment,media_url:null,message_type:"text",body:"invite"}]});
  const message=ui.all("Pressable").find(x=>x.props.onLongPress);
  await act(async()=>message.props.onLongPress());
  assert.match(ui.text(),/Hallo!/);
  await ui.press("Join shared room");
  assert.deepEqual(ui.calls.routes,[["SharedRoom",{code:"abc"}]]);
});

test("Pip previews never send or erase a draft. Confirmation sends once through the existing text gate", async t => {
  const ui = await mount(t, { width: 320 });
  await ui.type("My unfinished thought");
  await ui.press("Choose a sticker");
  await ui.press("Preview Laugh");
  assert.deepEqual(ui.calls.texts, []);
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 1);
  await ui.press("Close stickers");
  assert.equal(ui.one("TextInput").props.value, "My unfinished thought");
  await ui.press("Choose a sticker");
  await ui.press("Preview Love");
  await ui.press("Send Love sticker", true);
  assert.deepEqual(ui.calls.texts, [["chat", "me", "[Pip sticker · love]"]]);
  assert.equal(ui.one("TextInput").props.value, "My unfinished thought");
  assert.equal(ui.all("Modal").length, 0);
  assert.deepEqual(ui.calls.uploads, []);
});

test("Sticker sending remains gated, closes on revoked access and retains a failed preview for retry", async t => {
  const ui = await mount(t, { accepted: false, send: async () => { throw Error("internal"); } });
  assert.equal(ui.button("Choose a sticker"), undefined);
  await ui.update({ accepted: true });
  await ui.press("Choose a sticker");
  await ui.press("Preview Clap");
  await ui.press("Send Clap sticker");
  assert.match(ui.text(), /Message unsent/);
  assert.doesNotMatch(ui.text(), /internal/);
  assert.ok(ui.button("Send Clap sticker"));
  await ui.update({ accepted: false });
  await ui.update({ accepted: true });
  assert.equal(ui.all("Modal").length, 0);
  assert.equal(ui.calls.texts.length, 1);
});

test("Pip accepts only complete known text messages and replay stays local", async t => {
  const msg = { ...attachment, message_type: "text", media_url: null, body: "[Pip sticker · laugh]" };
  const ui = await mount(t, { rows: [
    msg,
    { ...msg, id: "trailing", body: msg.body + " hello" },
    { ...msg, id: "unknown", body: "[Pip sticker · fire]" },
    { ...msg, id: "system", message_type: "system" },
  ] });
  assert.match(ui.text(), /fire/);
  assert.match(ui.text(), /hello/);
  assert.equal(ui.all("PipSticker").filter(n => n.props.mood === "laugh").length, 1);
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 0);
  await ui.press("Replay Laugh sticker");
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 1);
  await ui.app("background");
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 0);
  assert.deepEqual(ui.calls.texts, []);
});

test("A new sticker plays once on arrival and remains still after a repeated event or resumed session", async t => {
  const ui = await mount(t);
  const msg = { ...attachment, message_type: "text", media_url: null, body: "[Pip sticker · hello]", created_at: new Date().toISOString() };
  ui.env.rows = [msg];
  await act(async () => ui.calls.channels[0].notify());
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 1);
  await ui.app("background");
  await ui.app("active");
  await act(async () => ui.calls.channels[0].notify());
  assert.equal(ui.all("PipSticker").filter(n => n.props.animate).length, 0);
});
