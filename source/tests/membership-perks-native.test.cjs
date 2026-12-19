const test=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript");
const React=require("react"),{create,act}=require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT=true;
function compile(file, map={}){
  const module={exports:{}};
  const source=ts.transpileModule(fs.readFileSync("src/"+file,"utf8"),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true,
  }}).outputText;
  new Function("require","exports","module",source)(id=>map[id]||require(id),module.exports,module);
  return module.exports;
}
const catalog=compile("components/benefitCatalog.ts");
const roman=["I","II","III","IV","V","VI","VII","VIII"];
const names=["Knight","Baron","Viscount","Count","Marquis","Duke","Prince","Sovereign"];
function fixture({kind="vip",tier=1,owner=false,fail=false,expiry=null}={}){
  const titles=kind==="vip"?roman.map(n=>"VIP "+n):names;
  const tiers=titles.map((name,i)=>({name,tier:i+1,required_points:[1000,5000,15000,40000,100000,250000,600000,1500000][i]}));
  const rows=[],decs=[],owned=[],writes=[],opens=[];
  const profile={id:"test",role:owner?"owner":"user",display_name:"Test"};
  const status={tier,lifetime_points:0,expires_at:expiry};
  for(let n=1;n<=8;n++){
    for (const [type,starts] of Object.entries({frame:n,entrance:n,mic_skin:6,chat_bubble:kind==="vip"?5:4})){
      if(n!==starts)continue;
      const id=type+n;
      rows.push({tier:n,cosmetic_id:id,cosmetics:{active:true,type,sku:id,id,name:id,duration_days:7}});
    }
    for (const [category,starts] of Object.entries({entrance_banner:1,profile_border:2,profile_cover:3,room_aura:4,custom_id:6,custom_theme:7,exclusive_banner:8})){
      if(n>=starts)decs.push({kind,category,tier:n,id:category+n,duration_days:7});
    }
  }
  const database={from(table){
    const q={select:()=>q,eq:()=>q,order:()=>q,then:fn=>Promise.resolve({
      data:table==="membership_cosmetics"?rows:table==="user_cosmetics"?owned.slice():tiers,
      error:fail&&table==="user_cosmetics"?Error():null}).then(fn)};
    return q;
  },async rpc(name,p){writes.push([name,p]);owned.push({cosmetic_id:p.p_item,equipped:false,expires_at:null});return{error:null}}};
  const noop=()=>null;
  const rn={ScrollView:"ScrollView",Pressable:"Pressable",View:"View",Text:"Text",ActivityIndicator:"Spinner",
    StyleSheet:{create:x=>x},PanResponder:{create:()=>({panHandlers:{}})},useWindowDimensions:()=>({width:390,height:844,fontScale:1}),
    RefreshControl:noop,Modal:p=>p.visible?p.children:null};
  const m={react:React,"react-native":rn,"react-native-safe-area-context":{useSafeAreaInsets:()=>({top:24,bottom:40,left:0,right:0})},
    "react-native-svg":{__esModule:true,...Object.fromEntries(["default","Circle","Path","Defs","RadialGradient","Stop"].map(k=>[k,noop]))},
    "expo-linear-gradient":{LinearGradient:"Gradient"},"lucide-react-native":new Proxy({},{get:()=>noop}),
    "@react-navigation/native":{useFocusEffect:f=>React.useEffect(f,[f])},
    "../context/AuthContext":{useAuth:()=>({profile,vip:status,aristocracy:status})},
    "../services/supabase":{supabase:database},"../services/customization":{async setEquippedStyle(k,id,action){writes.push([action,id]);owned[0].equipped=action==="equip"}},
    "../components/entranceCatalog":{isRetiredEntrance:()=>false},
    "../components/CosmeticPreview":{CosmeticPreview:"Preview"},"./PerkArt":{PerkArt:"Illustration"},
    "../components/MembershipDecorations":{MembershipDecorations:p=>p.children({catalog:decs,owned:[],open:d=>opens.push(d.id)})},
    "../components/benefitCatalog":catalog,
  };
  m["../components/TierEmblem"]=m["./TierEmblem"]={TierEmblem:"Emblem",ROMAN:roman,membershipTitle:(k,n)=>titles[n-1]};
  m["../components/MembershipBenefits"]=compile("components/MembershipBenefits.tsx",m);
  const {MembershipScreen}=compile("screens/MembershipScreen.tsx",m);
  const element=React.createElement(MembershipScreen,{kind,navigation:{goBack(){},navigate(){}}});
  return {element,owned,writes,opens,tiers,decs,rows};
}
async function mount(t,opts){
  const f=fixture(opts);let root;
  await act(async()=>{root=create(f.element);await new Promise(setImmediate)});
  t.after(()=>act(async()=>root.unmount()));
  const byID=id=>root.root.findByProps({testID:id});
  const press=async id=>act(async()=>{byID(id).props.onPress();await new Promise(setImmediate)});
  const action=label=>root.root.findAllByType('Pressable').find(p=>p.findAllByType("Text").some(t=>t.props.children===label));
  return {...f,root,byID,press,action};
}
for(const kind of ["vip","aristocracy"])test(kind+" shows real included and future perks, checks current entitlement independently of selected tier",async t=>{
  const x=await mount(t,{kind});
  assert.equal(x.root.root.findAllByType("Illustration").length,11);
  assert.match(x.byID('benefit-custom_id').props.accessibilityLabel,/Locked/);
  await x.press("rank-8");
  await x.press("benefit-custom_id");assert.deepEqual(x.opens,["custom_id8"]);
  await x.press("benefit-frame");assert.ok(x.action("Unlocks at "+(kind==="vip"?"VIP VIII":"Sovereign")).props.disabled);
  assert.equal(x.writes.length,0);
  await x.press("compare-perks");
  assert.ok(x.root.root.findAllByProps({accessibilityLabel:"See "+(kind==="vip"?"VIP V":"Marquis")+" perks"}).length);
});
test("tier grid uses active items, inherits earlier rewards and respects dates, VIP expiry and partial inventory",async t=>{
  const x=await mount(t,{tier:8,expiry:"2000-01-01T00:00:00Z"});
  assert.match(x.byID("benefit-frame").props.accessibilityLabel,/Locked/);
  const items=(tier,kind="vip")=>{
    const f=fixture({kind});
    return catalog.benefitCatalog(tier,f.rows,f.decs,[{cosmetic_id:"frame8",equipped:true,expires_at:"2020-01-01Z"}],[],8,8,Date.now());
  };
  assert.equal(items(8).find(i=>i.type==="frame").state,"Claim");
  assert.equal(items(8).find(i=>i.type==="chat_bubble").shown,5);
  assert.equal(items(8,"aristocracy").find(i=>i.type==="chat_bubble").shown,4);
  assert.equal(items(8).find(i=>i.type==="frame").choices.length,8);
  assert.equal(items(1).filter(i=>i.first===1).length,3);
  assert.equal(catalog.benefitCatalog(1,[],[],[],[],8,8,Date.now()).length,0);
  const y=await mount(t,{fail:true});
  assert.match(y.byID("benefit-frame").props.accessibilityLabel,/Preview/);
});
test("claim, equip and remove from the selected tier, suppress duplicate taps",async t=>{
  const x=await mount(t,{owner:true});
  await x.press("benefit-frame");
  const button=x.action("Claim reward");
  await act(async()=>{button.props.onPress();button.props.onPress();await new Promise(setImmediate)});
  assert.equal(x.writes.length,1);assert.equal(x.writes[0][1].p_item,"frame8");
  await act(async()=>x.action("Equip").props.onPress());
  assert.match(x.byID("benefit-frame").props.accessibilityLabel,/Equipped/);
  await act(async()=>x.action("Unequip").props.onPress());
  assert.deepEqual(x.writes.slice(1),[["equip","frame8"],["unequip","frame8"]]);
});
