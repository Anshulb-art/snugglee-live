const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const compiled = ts.transpileModule(fs.readFileSync("src/screens/MessagesScreen.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
}).outputText;
const friend = { id:"chat-a", isFriend:true, unread:true, unreadCount:120,
  lastMessage:"Voice note", lastMedia:"voice", lastMessageAt:"2026-03-01T10:00:00Z",
  peer:{id:"a",public_id:13071,display_name:"José",username:"swift",role:"user"} };
const other = {id:"chat-b",isFriend:false,unread:false,unreadCount:0,
  lastMessage:"Ready to play", lastMessageAt:null,
  peer:{id:"b",public_id:14082,display_name:"Maya",username:"sky",verified:true,role:"official"}};
const notices=[{title:"Account update",body:"Your new badge arrived",created_at:null,read_at:null}];

async function mount(t, options = {}) {
  const calls=[], channels=[], routes=[];
  const env = { user:"me", list:async()=>[friend,other], ...options };
  const contacts = require("./ai-contacts-fixture.cjs")({initial:env.contacts});
  const nav = { navigate:(...args)=>routes.push(args) };
  const supabase = {
    from(table) {
      assert.equal(table,"notifications");
      return {select(){return this;},eq(_key,id){assert.equal(id,env.user);return this;},
        neq(){return this;},order(){return this;},limit:async()=>({data:notices})};
    },
    channel(name) {
      const c={name,on(_,filter,fn){this.filter=filter;this.notify=fn;return this;},subscribe(){return this;}};
      channels.push(c);return c;
    },
    removeChannel(c){c.removed=true;},
  };
  const FlatList=React.forwardRef(({data,renderItem,ListHeaderComponent,ListEmptyComponent},_ref)=>
    React.createElement("List",null,ListHeaderComponent,
      data.length?data.map(item=>React.createElement(React.Fragment,{key:item.id},renderItem({item}))):ListEmptyComponent));
  const module={exports:{}};
  const mocks=id=>{
    if(id==="../friend/FriendContacts")return contacts.api;
    if(id==="../components/stickerText")return require("./direct-sticker-fixture.cjs").direct(mocks,"stickerText.ts");
    if(id==="../components/PipSticker")return require("./direct-sticker-fixture.cjs").pip;
    if(id==="../theme/appearance") return require("./appearance-fixture.cjs");
    if(id==="react" || id==="react/jsx-runtime") return require(id);
    if(id==="react-native")return new Proxy({ FlatList,StyleSheet:{create:x=>x} },{get:(o,k)=>o[k]||k});
    if(id==="react-native-safe-area-context")return {useSafeAreaInsets:()=>({top:10,bottom:9})};
    if(id==="expo-linear-gradient")return {LinearGradient:"LinearGradient"};
    if(id==="expo-status-bar")return {StatusBar:"StatusBar"};
    if(id==="@react-navigation/native")return {useFocusEffect:cb=>React.useEffect(cb,[cb]),useNavigation:()=>nav};
    if(id==="../components/VoiceIcons")return new Proxy({},{get:(_,key)=>String(key)});
    if(id==="../components/Avatar")return {Avatar:"Avatar"};
    if(id==="../components/OnlineDot")return {OnlineDot:"OnlineDot"};
    if(id==="../components/OfficialTag")return {OfficialTag:"OfficialTag",isOfficialIdentity:p=>p.role==="official"};
    if(id==="../hooks/useOnlineUsers")return {useOnlineUsers:()=>new Set(["a"])};
    if(id==="../context/AuthContext")return {useAuth:()=>({session:env.user?{user:{id:env.user}}:null})};
    if(id==="../services/messaging")return {listInbox:async uid=>{calls.push(uid);return env.list(uid);}};
    if(id==="../services/supabase")return {supabase};
    throw Error(id);
  };
  new Function("module","exports","require",compiled)(module,module.exports,mocks);
  const render=()=>React.createElement(module.exports.MessagesScreen);
  let tree;
  await act(async()=>{tree=create(render());});
  t.after(async()=>act(async()=>tree.unmount()));
  const find=name=>tree.root.findAllByType("Pressable").find(n=>n.props.accessibilityLabel?.startsWith(name));
  return {env,routes,calls,channels,find,contacts,
    text:()=>tree.root.findAllByType("Text").map(x=>x.children.join("")).join(" "),
    count:name=>tree.root.findAllByType(name).length,
    press:async name=>act(async()=>find(name).props.onPress()),
    query:async value=>act(async()=>tree.root.findByType("TextInput").props.onChangeText(value)),
    account:async user=>{env.user=user;await act(async()=>tree.update(render()));},
  };
}

test("Inbox search matches names without accents, handles, IDs and recent previews locally",async t=>{
  const ui=await mount(t);
  for(const [query,name,absent] of [
    ["  JOSE  ","José","Maya"],["@SKY","Maya","José"],["#13071","José","Maya"],["ready","Maya","José"],
  ]){
    await ui.query(query);
    assert.ok(ui.text().includes(name));
    assert.ok(!ui.text().includes(absent));
  }
  await ui.query("not found");
  assert.match(ui.text(),/No matching chats/);
  await ui.press("Clear search");
  assert.match(ui.text(),/Maya/);
  assert.match(ui.text(),/José/);
  assert.deepEqual(ui.calls,["me"]);
});

test("Inbox retains official notices, unread hints, attachment glyphs and four working filters",async t=>{
  const ui=await mount(t);
  assert.equal(ui.count("Mic"),1);
  assert.equal(ui.count("OfficialTag"),1);
  assert.match(ui.text(),/99\+/);
  assert.match(ui.text(),/Your new badge/);
  await ui.press("Friends");
  assert.ok(ui.find("José, Online"));
  assert.ok(!ui.find("Maya"));
  await ui.press("Other chats");
  assert.ok(ui.find("Maya, Official"));
  assert.ok(!ui.find("Snugglee Team"));
  await ui.press("Unread");
  assert.ok(ui.find("Snugglee Team"));
  assert.ok(!ui.find("Maya"));
  await ui.press("All");
  assert.ok(ui.find("Maya"));
});

test("Profiles, chats, composing and notifications have separate navigation targets",async t=>{
  const ui=await mount(t);
  await ui.press("View José");
  await ui.press("José, Online");
  await ui.press("New message");
  await ui.press("Snugglee Team");
  assert.deepEqual(ui.routes,[
    ["MemberProfile",{userId:"a"}],
    ["Conversation",{conversationId:"chat-a",title:"José",peerId:"a"}],
    ["NewMessage"],["Notifications"],
  ]);
});

test("An account switch clears search, removes the old listener and ignores late private data",async t=>{
  let resolve;
  const previous=new Promise(done=>{resolve=done;});
  const ui=await mount(t,{list:async uid=>uid==="me"?previous:[other]});
  await ui.query("swift");
  await ui.account("someone-else");
  assert.ok(ui.channels[0].removed);
  assert.equal(ui.channels[1].filter.filter,"user_id=eq.someone-else");
  await act(async()=>resolve([friend]));
  assert.match(ui.text(),/Maya/);
  assert.doesNotMatch(ui.text(),/José/);
  await ui.account(null);
  assert.ok(ui.channels[1].removed);
  assert.equal(ui.text(),"");
});

test("Inbox failures hide internals and allow retry without losing the account",async t=>{
  const ui=await mount(t,{list:async()=>{throw Error("private diagnostic");}});
  assert.doesNotMatch(ui.text(),/private diagnostic/);
  ui.env.list=async()=>[friend];
  await ui.press("Retry inbox");
  assert.ok(ui.find("José"));
  assert.deepEqual(ui.calls,["me","me"]);
});

test("Inbox resolves exact Pip tokens to searchable, still previews while preserving plain text", async t => {
  const ui = await mount(t, { list: async () => [
    { ...friend, lastMedia: undefined, lastMessage: "[Pip sticker · love]" },
    { ...other, lastMessage: "[Pip sticker · unknown]" },
  ] });
  assert.equal(ui.count("PipSticker"), 1);
  assert.match(ui.text(), /Love · Pip sticker/);
  assert.match(ui.text(), /unknown/);
  await ui.query("love");
  assert.ok(ui.find("José, Online"));
  assert.ok(!ui.find("Maya"));
});

test("AI friend opens its own private screen without conversation or identity parameters",async t=>{
  const ui=await mount(t);
  await ui.press("AI friend");
  assert.deepEqual(ui.routes,[["PrivateFriend"]]);
  await ui.query("Maya");
  assert.ok(!ui.find("AI friend"));
});

test("Only saved AI friends appear in Friends and local search without creating human chats",async t=>{
  const ui=await mount(t,{contacts:{me:["Mira","Arin"]}});
  await ui.press("Friends");
  assert.ok(ui.find("Open Mira, AI friend"));
  assert.ok(ui.find("Open Arin, AI friend"));
  await ui.press("Open Arin");
  assert.deepEqual(ui.routes,[["PrivateFriend",{friend:"Arin"}]]);
  await ui.press("Other chats");
  assert.ok(!ui.find("Open Arin"));
  await ui.press("Unread");
  assert.ok(!ui.find("Open Mira"));
  await ui.press("All");
  await ui.query("@míra");
  assert.ok(ui.find("Open Mira"));
  assert.ok(!ui.find("Open Arin"));
  assert.doesNotMatch(ui.text(),/No matching chats/);
  await ui.press("Remove Mira");
  assert.ok(!ui.find("Open Mira"));
  assert.deepEqual([...ui.contacts.disk.values()],['["Arin"]']);
  assert.deepEqual(ui.calls,["me"]);
  await ui.account("another");
  await ui.press("Friends");
  assert.ok(!ui.find("Open Arin"));
});
