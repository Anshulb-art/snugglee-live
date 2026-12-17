const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const daily = {
  reward:{crystals:50,user_points:50}, eligible:true, claimedToday:false, reason:"",
  dailyCap:500, earnedToday:0, remainingToday:500, roomMinutes:15, roomAvailable:50,
  referralAvailable:50, credited:0,
};
const frame = {id:"frame",name:"Sea frame",category:"frame",crystal_price:80};
const response = data => ({data,error:null});
const pending = () => {
  let resolve;
  const promise = new Promise(done=>{resolve=done;});
  return {resolve,promise};
};

// Mount the actual screens. Replace the native views, navigation and Supabase boundary.
async function mount(name, options = {}) {
  const calls = [], invokes = [], alerts = [], visits = [], shared = [], copied = [];
  let tree, active, refreshes = 0;
  const auth = {
    session:{user:{id:"viewer"}}, wallet:{crystals:100},
    refreshAccount:async()=>{refreshes++;},
  };
  const supabase = {
    rpc:async (...args) => { calls.push(args); return options.rpc(...args); },
    functions:{invoke:async (...args) => { invokes.push(args); return options.invoke(...args); }},
    from(table) {
      const row = table === "referral_codes" ? {code:"MYCODE12"} : [{status:"qualified"}];
      const result = () => options.read ? options.read(table) : response(row);
      return {
        select() { return this; },
        order() { return options.shop || response([frame]); },
        eq() { return this; },
        maybeSingle:result, single:result,
        then(resolve,reject) { return Promise.resolve(result()).then(resolve,reject); },
      };
    },
  };
  const mocks = {
    "../theme/appearance":require("./appearance-fixture.cjs"),
    "react-native":{
      ActivityIndicator:"Spinner", RefreshControl:"Refresh", View:"View", Text:"Text",
      ScrollView:"Scroll", Pressable:"Button", TextInput:"Input", StyleSheet:{create:x=>x},
      Alert:{alert:(...args)=>alerts.push(args)},
      Share:{share:async value=>{shared.push(value);}},
      AppState:{addEventListener:(_event,cb)=>{active=cb;return {remove(){active=null;}};}},
    },
    "@react-navigation/native":{useFocusEffect:cb=>React.useEffect(cb,[cb])},
    "lucide-react-native":new Proxy({}, {get:(_,key)=>key}),
    "expo-clipboard":{setStringAsync:async value=>{copied.push(value);}},
    "../components/PremiumHeader":{PremiumHeader:"Header"},
    "../components/SafeRNChild":{safeRNChild:value=>value},
    "../services/supabase":{supabase},
    "../context/AuthContext":{useAuth:()=>auth},
    "../theme/tokens":{colors:{},spacing:{}},
  };
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname,"../src/screens",name+".tsx"),"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const exports = {};
  new Function("require","exports",code)(id=>Object.hasOwn(mocks,id)?mocks[id]:require(id),exports);
  const navigation = {navigate:screen=>visits.push(screen),goBack:()=>visits.push("back")};
  await act(async()=>{tree=create(React.createElement(exports[name],{navigation}));});
  const button = prefix => tree.root.findAllByType("Button").find(n=>
    n.props.accessibilityLabel?.startsWith(prefix) ||
    n.findAllByType("Text").some(t=>String(t.props.children).startsWith(prefix)));
  return {
    calls, invokes, alerts, visits, copied, shared, button, get refreshes(){return refreshes;},
    text:()=>tree.root.findAllByType("Text").map(n=>n.children.join("")).join("\n"),
    progress:()=>tree.root.findByProps({accessibilityRole:"progressbar"}).props.accessibilityValue,
    press:(prefix,count=1)=>act(async()=>{
      const b=button(prefix);
      assert.ok(b, "Missing control "+prefix);
      assert.ok(!b.props.disabled, "Unexpectedly disabled "+prefix);
      for(let i=0;i<count;i++) void b.props.onPress();
    }),
    input:value=>act(async()=>{tree.root.findByType("Input").props.onChangeText(value);}),
    foreground:()=>act(async()=>{active("active");}),
    close:()=>act(async()=>{tree.unmount();}),
  };
}

test("Crystal Center only checks status on entry, serializes check-in, and displays the actual credit",async()=>{
  const claim = pending();
  const ui = await mount("CrystalCenterScreen",{rpc:(_,{p_action})=>p_action==="status"?response(daily):claim.promise});
  assert.deepEqual(ui.calls,[["daily_check_in",{p_action:"status"}]]);
  assert.deepEqual(ui.progress(),{min:0,max:500,now:0});
  assert.ok(ui.button("Room time").props.disabled);
  assert.ok(ui.button("Invite friends").props.disabled);
  await ui.press("Daily check-in, Claim 50",2);
  assert.ok(ui.button("Daily check-in").props.disabled);
  await ui.foreground();
  assert.deepEqual(ui.calls,[["daily_check_in",{p_action:"status"}],["daily_check_in",{p_action:"claim"}]]);
  await act(async()=>{claim.resolve(response({...daily,claimedToday:true,earnedToday:50,remainingToday:450,credited:50}));});
  assert.match(ui.text(),/\+50 Crystals added/);
  assert.equal(ui.refreshes,1);
  assert.ok(ui.button("Daily check-in, Claimed").props.disabled);
  assert.ok(!ui.button("Room time").props.disabled);
  await ui.press("Share or enter");
  assert.deepEqual(ui.visits,["Referral"]);
  await ui.close();
});

test("Locked reward reasons, exhausted daily caps and status refresh stay server-authoritative",async()=>{
  let state = {...daily,eligible:false,reason:"Verify your account first."};
  const ui=await mount("CrystalCenterScreen",{rpc:()=>response(state)});
  assert.match(ui.text(),/Verify your account first/);
  for(const name of ["Daily check-in","Room time","Invite friends"]) assert.ok(ui.button(name+", Locked").props.disabled);
  state={...daily,claimedToday:true,earnedToday:500,remainingToday:0,roomAvailable:0,referralAvailable:0};
  await ui.foreground();
  assert.deepEqual(ui.progress(),{min:0,max:500,now:500});
  assert.match(ui.text(),/Daily limit reached.*00:00 UTC/);
  assert.ok(ui.button("Invite friends, At limit").props.disabled);
  assert.ok(ui.button("Room time, At limit").props.disabled);
  assert.deepEqual(ui.calls.map(([,p])=>p.p_action),["status","status"]);
  await ui.close();
});

test("Room time and eligible invitations share the same final 50 Crystals of headroom",async()=>{
  for(const [name,action] of [["Room time","room"],["Invite friends","referrals"]]){
    const state={...daily,claimedToday:true,earnedToday:450,remainingToday:50,roomAvailable:100,referralAvailable:100};
    const ui=await mount("CrystalCenterScreen",{rpc:(_,{p_action})=>response(p_action==="status"?state:{
      ...state,earnedToday:500,remainingToday:0,credited:50,roomAvailable:0,referralAvailable:0})});
    await ui.press(name+", Claim 50",2);
    assert.deepEqual(ui.calls,[["daily_check_in",{p_action:"status"}],["daily_check_in",{p_action:action}]]);
    assert.ok(ui.button("Room time").props.disabled && ui.button("Invite friends").props.disabled);
    assert.equal(ui.refreshes,1);
    await ui.close();
  }
});

test("Unavailable or legacy status never enables a claim and hides internal details",async()=>{
  for(const rpc of [()=>{throw Error("private diagnostic");},()=>response({claimedToday:false,reward:daily.reward}),
    ()=>response({...daily,earnedToday:501}),()=>({error:{message:"private diagnostic"}})]){
    const ui=await mount("CrystalCenterScreen",{rpc});
    assert.match(ui.text(),/Rewards are unavailable/);
    assert.doesNotMatch(ui.text(),/private diagnostic/);
    assert.equal(ui.button("Daily check-in"),undefined);
    assert.deepEqual(ui.calls,[["daily_check_in",{p_action:"status"}]]);
    await ui.close();
  }
});

test("Ambiguous reward and shop failures direct users to verify the balance, without optimistic credit or duplicate spends",async()=>{
  const fail=()=>{throw Error("private diagnostic");};
  const ui=await mount("CrystalCenterScreen",{rpc:(_,{p_action})=>p_action==="status"?response(daily):fail(), invoke:fail});
  await ui.press("Daily check-in",2);
  assert.match(ui.text(),/check your latest balance/);
  assert.doesNotMatch(ui.text(),/private diagnostic|Crystals added/);
  assert.equal(ui.progress().now,0);
  await ui.press("Redeem Sea frame",2);
  assert.deepEqual(ui.invokes,[["redeem-crystal-item",{body:{itemId:"frame"}}]]);
  assert.equal(ui.alerts.length,1);
  assert.match(JSON.stringify(ui.alerts),/wallet history/);
  assert.doesNotMatch(JSON.stringify(ui.alerts),/private diagnostic/);
  assert.equal(ui.refreshes,0);
  await ui.close();
});

test("Only an explicit tap copies or shares the signed-in member's code",async()=>{
  const ui=await mount("ReferralScreen");
  assert.match(ui.text(),/MYCODE12/);
  assert.match(ui.text(),/1 qualified.*0 rewarded/);
  assert.deepEqual([ui.calls,ui.shared,ui.copied],[[],[],[]]);
  await ui.press("Copy");
  assert.deepEqual(ui.copied,["MYCODE12"]);
  assert.match(ui.text(),/Code copied/);
  await ui.press("Share");
  assert.equal(ui.shared.length,1);
  assert.match(ui.shared[0].message,/MYCODE12/);
  await ui.press("Open Crystal Center");
  assert.deepEqual(ui.visits,["CrystalCenter"]);
  await ui.close();
});

test("Submitting a friend's code is deliberate, normalized, single-flight and locked after acceptance",async()=>{
  const apply=pending();
  const ui=await mount("ReferralScreen",{rpc:()=>apply.promise});
  await ui.input("  ");
  assert.ok(ui.button("Apply code").props.disabled);
  await ui.input("  fRiEnD12  ");
  assert.equal(ui.calls.length,0);
  await ui.press("Apply code",2);
  assert.ok(ui.button("Checking").props.disabled);
  assert.deepEqual(ui.calls,[["apply_crystal_referral",{p_code:"FRIEND12"}]]);
  const reason="Your friend can collect 50 Crystals in the Crystal Center.";
  await act(async()=>{apply.resolve(response({ok:true,alreadyApplied:false,reason}));});
  assert.ok(ui.button("Code applied").props.disabled);
  assert.ok(ui.text().includes(reason));
  assert.equal(ui.refreshes,0);
  assert.equal(ui.invokes.length,0);
  await ui.close();
});

test("Referral gate explains missing eligibility and allows a retry, but a used account stays locked",async()=>{
  let result={ok:false,alreadyApplied:false,reason:"Check in on this device today before using a code."};
  const ui=await mount("ReferralScreen",{rpc:()=>response(result)});
  await ui.input("FRIEND12");
  await ui.press("Apply code");
  assert.ok(ui.text().includes(result.reason));
  assert.ok(!ui.button("Apply code").props.disabled);
  result={ok:false,alreadyApplied:true,reason:"An invitation has already been used on this account or device."};
  await ui.press("Apply code");
  assert.ok(ui.text().includes(result.reason));
  assert.ok(ui.button("Code applied")?.props.disabled || ui.button("Already used")?.props.disabled);
  assert.equal(ui.calls.length,2);
  await ui.close();
});

test("Failed code lookup and ambiguous invitation responses disclose no backend details",async()=>{
  const fail=()=>{throw Error("private diagnostic");};
  for(const rpc of [fail,()=>response({ok:true}),()=>({error:{message:"private diagnostic"}})]){
    const ui=await mount("ReferralScreen",{read:fail,rpc});
    assert.match(ui.text(),/Invite code unavailable/);
    assert.ok(ui.button("Copy").props.disabled && ui.button("Share").props.disabled);
    await ui.input("FRIEND12");
    await ui.press("Apply code");
    assert.match(ui.text(),/confirm the code/);
    assert.doesNotMatch(ui.text(),/private diagnostic|Code applied/);
    assert.ok(!ui.button("Apply code").props.disabled);
    await ui.close();
  }
});
