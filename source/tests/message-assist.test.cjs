const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { create, act } = require("react-test-renderer");
const ts = require("typescript");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, mocks, globals = {}) {
  const js = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "..", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function("require", "exports", ...Object.keys(globals), js)(
    id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), exports, ...Object.values(globals));
  return exports;
}

const conversationId = "01234567-89ab-cdef-0123-456789abcdef";
const request = {
  draft: "hello   there !", consent: "google-gemini-once-v1", conversationId,
  task: "rewrite", tone: "Natural",
};
function edge(options = {}) {
  let serve;
  const reads = [], calls = [], reservations = [];
  const env = { GEMINI_API_KEY: "unit-test", GEMINI_PAID_ASSIST_ENABLED: "true", ...options.env };
  const client = {
    from(table) {
      const row = { filters: {}, table };
      reads.push(row);
      return {
        select() { return this; },
        eq(key, value) { row.filters[key] = value; return this; },
        maybeSingle() {
          if (table === "account_age_confirmations") return {data: {is_adult: !options.minor}};
          if (table === "conversation_members") return {data: options.stranger ? null : {user_id: "me"}};
          throw Error("Unexpected table");
        }
      };
    },
    rpc(...args) {
      if (args[0]==="assist_chat") {
        assert.deepEqual(args[1], {p_action:"use_plan", p_conversation:conversationId,p_fingerprint:"a".repeat(64)});
        return options.limited ? {error:{code:"PT429"}} : {data:options.chat};
      }
      reservations.push(args);
      return {error:options.freeTone?{code:"PT403"}: options.limited ? Error("blocked") : null};
    },
  };
  load("supabase/functions/assist-message/index.ts", {
    "../_shared/http.ts": {
      headers: {}, json: (body, status = 200) => Response.json(body, {status}), readBody: r => r.json(),
      requestUser: async () => {
        if (options.unauthorized) throw Error();
        return {client, user: {id: "me", is_anonymous: options.anonymous}};
      },
    },
  }, {
    Deno: { serve: fn => { serve = fn; }, env: {get: k => env[k]} },
    fetch: async (url, init) => {
      calls.push({url, init});
      if (options.failure) return options.failure();
      return Response.json({candidates: [{finishReason: "STOP", content: {parts: [
        {thought: true, text: "hidden"}, {text: "Hello!"}
      ]}}]});
    },
  });
  return {reads, calls, reservations, send: overrides => serve(new Request("https://example.test", {
    method: "POST", body: JSON.stringify({...request, ...overrides})
  }))};
}

test("Edge accepts consent only with a bounded draft and no chat history", async () => {
  const t = edge();
  for (const invalid of [{consent: undefined}, {mode: "rewrite"}, {history: ["private"]},
    {task: "summarize"}, {tone: "custom"}, {conversationId: "bad"}, {draft: " "}, {draft: "a".repeat(1501)}]) {
    assert.equal((await t.send(invalid)).status, 400);
  }
  assert.equal(t.calls.length + t.reservations.length + t.reads.length, 0);
});

test("Authentication, age, membership, quota and operator controls fail closed", async () => {
  for (const [options, status] of [[{unauthorized:true},401], [{anonymous:true},401],
    [{minor:true},403], [{stranger:true},403], [{limited:true},429],
    [{env:{GEMINI_API_KEY:""}},200], [{env:{GEMINI_PAID_ASSIST_ENABLED:"false"}},200]]) {
    const t = edge(options);
    const res = await t.send();
    assert.equal(res.status, status);
    if (status === 200) assert.deepEqual(await res.json(), {provider:"basic", reason:"disabled"});
    assert.equal(t.calls.length, 0);
    assert.equal(t.reservations.length, options.limited ? 1 : 0);
  }
});

test("Gemini sees only the selected text and tone, never IDs or history", async () => {
  for (const task of ["rewrite", "reply"]) {
    const t = edge();
    const res = await t.send({task, tone:"Playful"});
    assert.deepEqual(await res.json(), {provider:"gemini", text:"Hello!"});
    assert.deepEqual(t.reads, [
      {table:"account_age_confirmations", filters:{user_id:"me"}},
      {table:"conversation_members", filters:{user_id:"me",conversation_id:conversationId}}
    ]);
    assert.deepEqual(t.reservations, [["reserve_provider_usage",{p_scope:"assist_plan"}]]);
    assert.equal(t.calls.length, 1);
    const [{url, init}] = t.calls;
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
    assert.equal(init.headers["x-goog-api-key"], "unit-test");
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body.includes(conversationId), false);
    const body = JSON.parse(init.body);
    assert.match(body.systemInstruction.parts[0].text, /Playful/);
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,"LOW");
    assert.deepEqual(JSON.parse(body.contents[0].parts[0].text),
      task === "reply" ? {notes:request.draft} : {draft:request.draft});
  }
});

test("Timeouts and provider errors are scrubbed, safety blocks never generate fallback", async () => {
  for (const failure of [() => {throw Error("timeout");}, () => new Response("sensitive",{status:503})]) {
    const res = await edge({failure}).send();
    assert.deepEqual(await res.json(), {provider:"basic", reason:"unavailable"});
  }
  for (const finishReason of ["SAFETY", "MAX_TOKENS"]) {
    const res = await edge({failure: () => Response.json({candidates:[{finishReason}]})}).send();
    assert.equal(res.status, 422);
  }
});

const allow = "Allow once and ask Assist";
const summarize = "Allow once and summarize with Assist";
const basic = "Use basic tools on this device";
async function panel(draft = "", response = () => ({data:{provider:"gemini", text:"Hey!"}}), rpc = async()=>({error:true}), options={}) {
  const calls = [], applied = [];
  const {MessageAssist} = load("src/components/MessageAssist.tsx", {
    "react-native": {ActivityIndicator:"Spinner", Pressable:"Button", View:"View", Text:"Text",
      TextInput:"Input", StyleSheet:{create:x=>x}},
    "./VoiceIcons": {Sparkles:"Sparkles"},
    "@react-navigation/native": {useNavigation:()=>({navigate:()=>{}})},
    "./AssistMembership": {AssistPlans:()=>null,useAssistStatus:()=>({plan:{enabled:true,pro:false,remaining:3,...options},refresh:()=>{}})},
    "../theme/appearance": {useAppTheme:()=>({dark:true,colors:{}})},
    "../services/supabase": {supabase:{rpc,functions:{invoke:(...args)=>{calls.push(args);return response();}}}},
    "../theme/tokens": {colors:{}},
  });
  const props = {uid:"me", conversationId, draft, onUse:value=>applied.push(value), messages:[
    {id:"1",sender_id:"friend",message_type:"text",body:"Join our private game?",conversation_id:conversationId},
    {id:"2",sender_id:"other",message_type:"text",body:"Another chat?",conversation_id:"different"}
  ]};
  let tree;
  await act(async()=>{tree=create(React.createElement(MessageAssist, props));});
  const button = name => tree.root.findAllByType("Button").find(n => n.props.accessibilityLabel === name ||
    n.findAllByType("Text").some(t => t.props.children === name));
  return {calls, applied, button, press:name=>act(async()=>{await button(name).props.onPress();}),
    notes:value=>act(async()=>{tree.root.findByType("Input").props.onChangeText(value);}),
    visible:()=>JSON.stringify(tree.toJSON()), close:()=>act(async()=>{tree.unmount();})};
}

test("Local replies and highlights use only the open conversation and never invoke Assist", async () => {
  const p = await panel();
  assert.equal(p.button(allow), undefined);
  await p.press(basic);
  assert.match(p.visible(), /Which room should I join/);
  await p.press("Summarize");
  assert.match(p.visible(), /Join our private game/);
  assert.doesNotMatch(p.visible(), /Another chat/);
  assert.deepEqual([p.calls,p.applied], [[],[]]);
  await p.close();
});

test("Native reply needs user notes and a deliberate tap, then a separate apply step", async () => {
  const p = await panel();
  await p.notes("Say hi");
  await p.press("Playful tone");
  assert.equal(p.calls.length, 0);
  await p.press(allow);
  assert.equal(p.calls[0][0], "assist-message");
  assert.deepEqual(p.calls[0][1].body, {...request,task:"reply",tone:"Playful",draft:"Say hi"});
  assert.match(p.visible(), /Assist · Reply/);
  assert.deepEqual(p.applied, []);
  await p.press("Use as draft");
  assert.deepEqual(p.applied, ["Hey!"]);
  await p.close();
});

test("Unavailable Gemini visibly uses the local editor and preserves the original until applied", async () => {
  const p = await panel(request.draft, () => ({data:{provider:"basic",reason:"disabled"}}));
  await p.press(allow);
  assert.deepEqual(p.calls[0][1].body, request);
  assert.match(p.visible(), /Basic · Tidied draft/);
  assert.deepEqual(p.applied, []);
  await p.press("Replace my draft");
  assert.deepEqual(p.applied, ["Hello there!"]);
  await p.close();
});

test("Double taps send once and changed selections invalidate pending responses", async () => {
  let finish;
  const p = await panel("one", () => new Promise(resolve=>{finish=resolve;}));
  await act(async()=>{const press=p.button(allow).props.onPress; void press(); void press();});
  assert.equal(p.calls.length, 1);
  await p.press("Reply");
  assert.ok(p.calls[0][1].signal.aborted);
  await act(async()=>{finish({data:{provider:"gemini", text:"stale"}});});
  assert.doesNotMatch(p.visible(), /stale/);
  assert.deepEqual(p.applied, []);
  await p.close();
});

const shared = {task:"summarize",draft:"",tone:"Natural",consent:"google-gemini-excerpts-once-v2",fingerprint:"a".repeat(64)};
const approved = {fingerprint:shared.fingerprint, quotaReserved:true, ready:true, approved:true, expiresAt:new Date(Date.now()+600000).toISOString(),
  lines:[{speaker:"them",text:"How about 8?",sender_id:"must-not-send",id:"private id"},{speaker:"me",text:"Maybe 9"}]};

test("A shared summary or reply uses only the approved text and speaker labels", async()=>{
  for (const task of ["summarize","reply"]) {
    const t=edge({chat:approved});
    const response=await t.send({...shared,task});
    assert.equal(response.status,200);
    assert.equal(t.reservations.length,0); // Database handles quota within assist_chat.
    assert.equal(t.calls.length,1);
    const payload=JSON.parse(t.calls[0].init.body);
    assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel,"LOW");
    assert.equal(payload.generationConfig.maxOutputTokens,task==="summarize"?768:512);
    assert.equal(payload.generationConfig.temperature,undefined);
    assert.deepEqual(JSON.parse(payload.contents[0].parts[0].text),{excerpts:[{speaker:"them",text:"How about 8?"},{speaker:"me",text:"Maybe 9"}]});
    assert.doesNotMatch(t.calls[0].init.body,/must-not-send|private id|01234567-89ab-cdef|a{64}/);
    assert.match(payload.systemInstruction.parts[0].text, task==="summarize" ? /tentative/ : /my usual brevity/);
  }
});

test("Changed, unapproved and injected context never reaches provider or spends quota", async()=>{
  for(const chat of [null,{...approved,quotaReserved:undefined},{...approved,ready:false},{...approved,fingerprint:"b".repeat(64)},
    {...approved,lines:[{speaker:"me",text:"x".repeat(401)}]}, {...approved,lines:[]}]) {
    const t=edge({chat});
    assert.equal((await t.send(shared)).status,409);
    assert.equal(t.calls.length+t.reservations.length,0);
  }
  for(const changes of [{task:"rewrite"},{draft:"hidden extra text"},{lines:["private"]},{fingerprint:undefined}]) {
    const t=edge({chat:approved});
    assert.equal((await t.send({...shared,...changes})).status,400);
    assert.equal(t.calls.length+t.reservations.length,0);
  }
});

test("Preview and mutual permission never generate automatically. Summary cannot be sent as a reply", async()=>{
  const actions=[];
  const p=await panel("",undefined,async (method,params)=>{
    assert.equal(method,"assist_chat");
    actions.push(params.p_action);
    return {data:params.p_action==="revoke"?{}:{...approved,approved:actions.length>=2,ready:actions.length>=3}};
  });
  await p.press("Summarize");
  assert.equal(p.button(allow),undefined);
  await p.press("Review texts for Assist");
  assert.match(p.visible(),/How about 8/);
  await p.press("Allow these texts for 10 minutes");
  assert.equal(p.button(allow),undefined);
  await p.press("Check permission");
  assert.deepEqual(actions,["preview","approve","preview"]);
  assert.equal(p.calls.length,0);
  assert.equal(p.button(allow),undefined);
  await p.press(summarize);
  assert.deepEqual(p.calls[0][1].body,{...shared,conversationId});
  assert.match(p.visible(),/Assist · Summary/);
  assert.equal(p.button("Use as draft"),undefined);
  await p.press("Reply");
  await p.press(allow);
  assert.deepEqual(p.calls[1][1].body,{...shared,conversationId,task:"reply"});
  assert.ok(p.button("Use as draft"));
  await p.press("Withdraw permission");
  assert.equal(actions.at(-1),"revoke");
  assert.equal(p.button("Withdraw permission"),undefined);
  assert.equal(p.button(allow),undefined);
  assert.deepEqual(p.applied,[]);
  await p.close();
});

test("A shared quota rejection never retries or contacts Gemini",async()=>{
  const t=edge({chat:approved,limited:true});
  assert.equal((await t.send(shared)).status,429);
  assert.equal(t.calls.length+t.reservations.length,0);
});

test("Withdrawal retry only appears if withdrawal failed, and clears on success",async()=>{
  let failed=false;
  const p=await panel("",undefined,async (_,params)=>{
    if(params.p_action!=="revoke") return {data:approved};
    if(failed) return {data:{approved:false,ready:false}};
    failed=true;
    return {error:true};
  });
  await p.press("Review texts for Assist");
  await p.press("Withdraw permission");
  assert.match(p.visible(),/confirm withdrawal/);
  await p.press("Withdraw permission");
  assert.equal(p.button("Withdraw permission"),undefined);
  assert.match(p.visible(),/Permission withdrawn/);
  await p.close();
});

test("Free counts only Gemini requests and retains on-device editing at the limit",async()=>{
 const p=await panel("say hi",undefined,undefined,{remaining:0});
 assert.equal(p.button(allow),undefined);
 assert.equal(p.button("Warm tone"),undefined);
 await p.press(basic);
 assert.match(p.visible(),/Tidied draft/);
 assert.equal(p.calls.length,0);
 await p.close();
});
test("Pro tones use the verified quota path and cannot be submitted by a free account",async()=>{
 const p=await panel("see you soon",undefined,undefined,{pro:true});
 assert.ok(p.button("Direct tone"));
 await p.press("Warm tone");
 await p.press(allow);
 assert.equal(p.calls[0][1].body.tone,"Warm");
 await p.close();
 const t=edge({freeTone:true});
 assert.equal((await t.send({...request,tone:"Warm"})).status,403);
 assert.deepEqual(t.reservations,[["reserve_provider_usage",{p_scope:"assist_plan_paid"}]]);
 assert.equal(t.calls.length,0);
});

test("Assist has only its own brand and keeps the disclosure and paid tone boundaries visible",async()=>{
 const p=await panel("how are u",undefined,undefined,{tier:"assist",remaining:18,limit:20});
 assert.ok(p.button("Warm tone"));
 assert.ok(p.button("Who processes your text? Read the Privacy Policy"));
 assert.equal(p.button("Witty tone"),undefined);
 assert.match(p.visible(),/external AI service/);
 await p.press(allow);
 assert.match(p.visible(),/Assist · Rewrite/);
 assert.doesNotMatch(p.visible(),/Google|Gemini|RevenueCat|Supabase/i);
 await p.close();
 const p2=await panel("hi",undefined,undefined,{tier:"pro",pro:true,remaining:50,limit:60});
 assert.ok(p2.button("Concise tone"));assert.ok(p2.button("Witty tone"));
 await p2.close();
});
