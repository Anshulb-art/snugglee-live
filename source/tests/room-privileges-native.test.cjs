const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const {act,create} = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function fixture() {
  const calls = [], listeners = new Set(), timers = new Set();
  const app = {
    currentState: "active",
    addEventListener(_type,listener) {listeners.add(listener);return { remove:()=>listeners.delete(listener) };},
  };
  const modules = {
    react: React, "react/jsx-runtime":require("react/jsx-runtime"),
    "react-native": {AppState: app, Image:"Image", View:"View",Text:"Text",StyleSheet:{absoluteFill:{}}},
    "expo-linear-gradient":{LinearGradient:"Gradient"},
    "@react-navigation/native": {useFocusEffect:cb=>React.useEffect(cb,[cb])},
    "../components/TierEmblem": {TierEmblem:"Emblem",membershipTitle:()=> "VIP VIII",membershipTone:()=>"#EEEFFF"},
    "../components/MemberDecorationArt":{DecorationBorder:"Border"},
    "./supabase": {supabase:{
      storage:{from: bucket=>({getPublicUrl: path => ({data:{publicUrl:bucket+"/"+path}})})},
      from(table) {
        const job={table};calls.push(job);
        const q={select:()=>q,in:(_,ids)=>{job.ids=ids;return q;},eq:()=>q,gt:()=>q,
          abortSignal(signal) {job.signal=signal;return new Promise(resolve=>job.resolve=resolve);}};
        return q;
      },
    }},
  };
  function load(file) {
    const e={};
    const compiled=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
    }}).outputText;
    new Function("exports","require","setInterval","clearInterval",compiled)(
      e,k=>modules[k],fn=>{timers.add(fn);return fn;},fn=>timers.delete(fn));
    return e;
  }
  const api=modules["../services/memberDecorations"]=load("src/services/memberDecorations.ts");
  const art=load("src/room/RoomPrivileges.tsx");
  return {api,art,calls,timers,listeners,setApp:async state=>act(async()=>{
    app.currentState=state;listeners.forEach(callback=>callback(state));
  })};
}
function row(member,overrides={}) {
  return {user_id:member,decoration_id:"theme",equipped:true,expires_at:"2099-01-01",
    settings:{accent:"#DDAA77",image_path:member+"/membership-29.jpg"},
    membership_decorations:{id:"theme",kind:"vip",category:"custom_theme",tier:7},...overrides};
}
test("One public decoration batch per visible roster filters foreign rows, stale visits and expired items",async()=>{
  const {api,calls,timers,listeners,setApp}=fixture();
  let current,tree;
  function Probe({ids,scope}) {current=api.useMemberDecorations(ids,scope);return null;}
  const mount=async(ids,scope)=>act(async()=>{
    const probe=React.createElement(Probe,{ids,scope});
    if(tree) tree.update(probe);else tree=create(probe);
  });
  await mount([], "visitor");
  assert.equal(calls.length,0);
  assert.equal(listeners.size,0);
  await mount(["host","visitor","host"],"visitor");
  assert.deepEqual(calls[0].ids,["host","visitor"]);
  await mount(["visitor","host"],"visitor");
  assert.equal(calls.length,1);
  await act(async()=>calls[0].resolve({data:[
    row("host"),row("unknown"),row("visitor",{equipped:false}),
    row("visitor",{expires_at:"2001-01-01"}), row("visitor",{membership_decorations:null}),
  ]}));
  assert.deepEqual(current.rows.map(r=>r.user_id),["host"]);
  await mount(["host"],"other");
  assert.equal(current.rows.length,0);
  await setApp("background");
  assert.equal(calls[1].signal.aborted,true);
  await act(async()=>{timers.forEach(fn=>fn());calls[1].resolve({data:[row("host")]});});
  assert.equal(calls.length,2);
  assert.equal(current.rows.length,0);
  await setApp("active");
  assert.equal(calls.length,3);
  await act(async()=>calls[2].resolve({data:[row("host")]}));
  assert.equal(current.rows.length,1);
  await act(async()=>tree.unmount());
  assert.equal(listeners.size,0);
  assert.equal(timers.size,0);
});
test("A room fetches only its host and up to eight current visitors from this visit",()=>{
  const {art}=fixture();
  const startedAt="2026-01-02";
  const members=Array.from({length:20},(_,i)=>({user_id:"p"+i}));
  const snapshot={room:{created_by:"host"},members};
  const joins=members.map(member=>({...member,kind:"joined",created_at:startedAt}));
  assert.deepEqual(art.roomDecorationIds(snapshot,joins,startedAt,false),["host"]);
  assert.deepEqual(art.roomDecorationIds(snapshot,joins,null,true),["host"]);
  assert.deepEqual(art.roomDecorationIds(snapshot,joins,startedAt,true),["host",...members.slice(-8).map(m=>m.user_id)]);
  assert.deepEqual(art.roomDecorationIds(snapshot,[{...joins[0],created_at:"2000-01-01"},{...joins[1],user_id:"absent"}],startedAt,true),["host"]);
});
test("Only the owner's own membership cover may decorate the default room",async()=>{
  const {art,api}=fixture();
  for(const image_path of ["other/membership-29.jpg","host/membership-../x.jpg","https://external.test/a.png"]){
    assert.equal(api.decorationImage(row("host",{settings:{image_path}})),null);
  }
  const layer=useImage=>React.createElement(art.HostThemeLayer,{rows:[row("host")],useImage});
  let tree;await act(async()=>{tree=create(layer(true));});
  assert.equal(tree.root.findByType("Image").props.source.uri,"covers/host/membership-29.jpg");
  await act(async()=>tree.update(layer(false)));
  assert.equal(tree.root.findAllByType("Image").length,0);
  await act(async()=>tree.unmount());
});

test('personal perks require a current equipped public item, never another member’s title or expired grant',()=>{
  const {art}=fixture();
  const valid={type:'mic_skin',sku:'mic_royal_throne',active:true,equipped:true,expires_at:'2030-01-01T00:00:00Z'};
  const now=Date.parse('2029-01-01T00:00:00Z');
  const current=art.myAppearance('me',[valid,{...valid,type:'chat_bubble',sku:'bubble_royal_glass'},
      {...valid,type:'frame',sku:'frame_sovereign',expires_at:null}],now);
  assert.equal(current.look.glass,true);
  assert.equal(current.look.royalMic,true);
  assert.equal(current.look.frame,'frame_sovereign');
  assert.equal(current.expires,Date.parse(valid.expires_at));
  for (const change of [{active:false},{sku:'random'},{equipped:false},{expires_at:'2000-01-01'},{expires_at:undefined},{user_id:'other'}])
    assert.equal(art.myAppearance('me',[{...valid,...change}],now).look.royalMic,false);
});
