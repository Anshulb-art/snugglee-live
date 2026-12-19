const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const {act,create} = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, mocks) {
  const code = ts.transpileModule(fs.readFileSync("src/room/" + file,"utf8"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const mod={exports:{}};
  new Function("exports","require",code)(mod.exports,id=>mocks[id] ?? require(id));
  return mod.exports;
}

const stamp = "2026-01-01T10:00:00Z";
const post = (id, author="sender") => ({
  id, body:id, user_id:author, created_at:new Date(Date.parse(stamp)+id.length*1000).toISOString(),
  profiles:{display_name:"Old name",username:"before"}
});
const art = (user_id="sender", expires_at=null) => ({
  user_id, equipped:true, expires_at, cosmetics:{active:true,type:"frame",sku:"frame_crystal_frost"}
});

async function chat(t,{legacy=false,levels=new Map()}={}) {
  let tree, notify, feed=[post("hi")];
  const reports=[], posts=[], scrolled=[], lookups=[];
  const snap={
    room:{id:"room",created_by:"sender"},settings:{},me:{},
    members:["sender","me"].map(user_id=>({
      user_id,profiles:{id:user_id,display_name:"Same",username:user_id,avatar_url:user_id+".jpg"}
    }))
  };
  const db={
    channel(){
      return {on(_event,_props,cb){notify=cb;return this;},subscribe(){return this;}};
    },
    removeChannel(){},
    from(table){
      assert.equal(table,"room_messages");
      return {
        select(){return this;},eq(){return this;},gte(){return this;},order(){return this;},limit(){return this;},
        abortSignal:async()=>({data:feed}),
        insert:async row=>{posts.push(row);return {error:null};}
      };
    },
    rpc(name,args){
      assert.equal(name,"room_member_art");
      lookups.push(args.p_members);
      return {abortSignal:async()=>legacy?{error:{code:"PGRST202"}}:{data:[art()]}};
    }
  };
  const mocks={
    "../services/supabase":{supabase:db},
    "react-native":{
      AppState:{currentState:"active",addEventListener:()=>({remove(){}})},Keyboard:{dismiss(){}},
      Platform:{OS:"android"}, View:"View",Text:"Text",Pressable:"Touch",TextInput:"Input",
      FlatList:React.forwardRef((props,ref)=>{
        React.useImperativeHandle(ref,()=>({scrollToEnd:()=>scrolled.push(true)}));
        return React.createElement("Feed",props,props.data.map(item=>
          React.createElement(React.Fragment,{key:item.id},props.renderItem({item}))));
      })
    },
    "../components/AvatarFrame":{AnimatedSeatFrame:"Frame",resolveFrameVariant:s=>s},
    "../components/LevelBadge":{LevelBadge:"Badge"},
    "../components/Avatar":{Avatar:"Avatar"},
    "../components/VoiceIcons":{Send:"Send",X:"X"},
    "../context/AuthContext":{useAuth:()=>({session:{user:{id:"me"}}})},
    "../hooks/useRoomTranslation":{useRoomTranslation:()=>({text:()=>"",translate:async()=>{}})},
    "./useChatLevels":{useChatLevels:()=>levels,confirmedLevel:()=>undefined},
    "./LiveRoomProvider":{useLiveRoom:()=>({snapshot:snap})},
    "./RoomSurface":{roomStyles:{},IconButton:"IconButton",Sheet:"Sheet"},
    "./RoomTone":require("./room-tone-harness.cjs"),
    "./RoomReactions":{pipStickerFor:()=>null,ListenerReactions:()=>null}
  };
  mocks["./useRoomBubbles"]=load("useRoomBubbles.ts",mocks);
  const {RoomChat}=load("RoomChat.tsx",mocks);
  let props={roomId:"room",visitId:"one",startedAt:stamp,onPerson(){},onReport:m=>reports.push(m.id)};
  const render=async patch=>act(async()=>{
    props={...props,...patch};
    const view=React.createElement(RoomChat,props);
    if(tree) tree.update(view); else tree=create(view);
  });
  await render({});
  t.after(()=>act(async()=>tree.unmount()));
  const list=()=>tree.root.findByType("Feed").props;
  return {
    tree,reports,posts,snap,lookups,scrolled,list,render,
    type:value=>act(()=>tree.root.findByType("Input").props.onChangeText(value)),
    draft:()=>tree.root.findByType("Input").props.value,
    receive:messages=>act(async()=>{feed=messages;notify();}),
    jump:()=>tree.root.findAllByProps({testID:"room-chat-jump"})[0],
    open:()=>act(()=>tree.root.findByProps({accessibilityLabel:"Same. hi"}).props.onLongPress()),
    tap:label=>act(async()=>tree.root.findByProps({accessibilityLabel:label}).props.onPress()),
    send:()=>act(async()=>tree.root.findByProps({label:"Send message"}).props.onPress())
  };
}

test("reading older chat anchors the feed until jump, ignoring duplicate polls and resetting per visit", async t=>{
  const r=await chat(t);
  await act(()=>r.list().onScroll({nativeEvent:{contentOffset:{y:10},contentSize:{height:800},layoutMeasurement:{height:210}}}));
  assert.equal(r.jump(),undefined);
  await r.receive([post("second"),post("hi")]);
  await r.receive([post("second"),post("hi")]);
  assert.match(r.jump().props.accessibilityLabel,/^1 new message\./);
  await r.type("still reading");
  await r.receive([post("another"),post("second"),post("hi")]);
  assert.match(r.jump().props.accessibilityLabel,/^2 new messages/);
  r.list().onLayout(); r.list().onContentSizeChange();
  assert.equal(r.scrolled.length,0);
  await act(()=>r.jump().props.onPress());
  assert.equal(r.scrolled.length,1);
  assert.equal(r.jump(),undefined);
  assert.equal(r.draft(),"still reading");
  await r.render({visitId:"two"});
  assert.equal(r.jump(),undefined);
  assert.equal(r.draft(),"");
});

test("Android message sheet can mention, quote and report without dropping an existing draft",async t=>{
  const r=await chat(t);
  await r.type("keep this");
  await r.open();
  const options=r.tree.root.findByType("Sheet").findAllByType("Touch").map(v=>v.props.accessibilityLabel);
  assert.deepEqual(options,["Reply","Mention @sender","Translate","View member","Report"]);
  await r.tap("Mention @sender");
  assert.equal(r.draft(),"@sender keep this");
  await r.open(); await r.tap("Reply");
  await r.open(); await r.tap("Report");
  assert.deepEqual(r.reports,["hi"]);
  assert.deepEqual(r.posts,[]);
  await r.send();
  assert.deepEqual(r.posts,[{body:"@sender keep this",room_id:"room",user_id:"me",reply_to:"hi"}]);
  r.snap.me.chatRestricted=true;
  await r.open();
  assert.deepEqual(r.tree.root.findByType("Sheet").findAllByType("Touch").map(v=>v.props.accessibilityLabel),
    ["Translate","View member","Report"]);
});

for(const legacy of [false,true])test("member portraits stay visible with "+(legacy?"an older server":"authorized static frames"),async t=>{
  const r=await chat(t,{legacy});
  assert.deepEqual(r.lookups,[["sender"]]);
  assert.equal(r.tree.root.findByType("Avatar").props.uri,"sender.jpg");
  const frames=()=>r.tree.root.findAllByType("Frame");
  assert.equal(frames().length,legacy?0:1);
  if(!legacy) assert.equal(frames()[0].props.motionEnabled,false);
  await r.render({quiet:true});
  assert.equal(frames().length,0);
  await r.receive([{...post("hidden"),profiles:null}]);
  assert.deepEqual(r.list().data,[]);
});

test("chat frames reject stale, unrelated, inactive, unequipped or invalid inventory",()=>{
  const {senderArt}=load("useRoomBubbles.ts",{"../services/supabase":{}});
  const now=Date.now();
  const records=[art(),art("wrong"),art("stale",new Date(now).toISOString()),art("invalid","bad"),
    {...art("inactive"),cosmetics:{...art().cosmetics,active:false}},
    {...art("removed"),equipped:false}];
  const allowed=new Set(records.map(r=>r.user_id).filter(id=>id!=="wrong"));
  const inventory=senderArt(records,allowed,now);
  assert.deepEqual([...inventory.frames],[["sender",{sku:"frame_crystal_frost",until:Infinity}]]);
  assert.equal(inventory.size,0);
});

test("gift history merges only exact receipt IDs, uses server time, never counts animations",async t=>{
  const social=load("../hooks/useRoomSocial.ts",{
    "react-native":{}, "expo-crypto":{}, "../services/supabase":{}
  });
  const mine={id:"receiptA",senderId:"me",recipientId:"sender",giftName:"Rose",quantity:2};
  const verified={id:"receiptA",quantity:2,giftName:"Rose",created_at:stamp,sender:"Leaked",recipient:"Leaked"};
  const r=await chat(t,{legacy:true});
  const rows=()=>r.list().data.filter(m=>m.receipt);
  let receipts=social.mergeRoomReceipts([], [mine]);
  await r.render({giftReceipts:receipts});
  assert.equal(rows().length,0,"a receipt without a server timestamp cannot be placed on a visit");
  receipts=social.mergeRoomReceipts(receipts,[verified,verified,{...verified,quantity:4}]);
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].quantity,2);
  assert.equal(JSON.stringify(receipts).includes("Leaked"),false);
  await r.render({giftReceipts:[...receipts,receipts[0],{...verified,id:"receiptB"},
    {...receipts[0],id:"receiptC",created_at:"2025-01-01T10:00:00Z"}]});
  assert.deepEqual(rows().map(m=>m.receipt),["You sent Rose ×2"]);
  assert.deepEqual(r.list().data.map(m=>m.id),["gift:receiptA","hi"]);
  assert.deepEqual(r.lookups,[["sender"]]);
});

test("third-party receipt names require permitted active portraits and disappear on omission",async t=>{
  const levels=new Map();
  const r=await chat(t,{levels});
  const gift={id:"receipt",senderId:"sender",recipientId:"me",giftName:"Butterfly",quantity:1,created_at:stamp};
  await r.render({giftReceipts:[gift]});
  assert.equal(r.list().data.length,1);
  levels.set("sender",{});
  await r.render({giftReceipts:[gift]});
  assert.equal(r.list().data[0].receipt,"Same sent Butterfly ×1 to you");
  levels.clear();
  await r.render({giftReceipts:[gift]});
  assert.equal(r.list().data.length,1);
});

test("a real snapshot and local confirmation produce one scoped row independent of the animation queue",async t=>{
  const requests=[];
  const supabase={rpc:(method,args)=>new Promise(resolve=>requests.push({method,args,resolve}))};
  const mod=load("../hooks/useRoomSocial.ts",{
    "react-native":{AppState:{currentState:"active",addEventListener:()=>({remove(){}})}},
    "expo-crypto":{},"../services/supabase":{supabase}
  });
  const gift={id:"abc",giftName:"Heart",quantity:3,artwork:"heart",senderId:"me",recipientId:"sender"};
  const snapshot={id:"abc",giftName:"Heart",quantity:3,artwork:"heart",created_at:stamp};
  let view,tree;
  function Probe({visit}){
    view=mod.useRoomSocial("room","me",true,true,visit);
    return null;
  }
  await act(async()=>{tree=create(React.createElement(Probe,{visit:"v1"}));});
  t.after(()=>act(async()=>tree.unmount()));
  await act(async()=>view.rememberGift(gift));
  await act(async()=>requests[0].resolve({data:{serverTime:stamp,events:[snapshot,snapshot]}}));
  assert.equal(view.giftEvents.length,1);
  await act(async()=>view.finishGift());
  assert.equal(view.giftEvents.length,0);
  assert.equal(view.giftReceipts.length,1);
  assert.equal(view.giftReceipts[0].senderId,"me");
  assert.equal(view.giftReceipts[0].created_at,stamp);
  assert.equal(requests.length,1);
  await act(async()=>tree.update(React.createElement(Probe,{visit:"v2"})));
  assert.equal(view.giftReceipts.length,0);
});
