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
      reservations.push(args);
      return {error: options.limited ? Error("blocked") : null};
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
    assert.deepEqual(t.reservations, [["reserve_provider_usage",{p_scope:"assist"}]]);
    assert.equal(t.calls.length, 1);
    const [{url, init}] = t.calls;
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent");
    assert.equal(init.headers["x-goog-api-key"], "unit-test");
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body.includes(conversationId), false);
    const body = JSON.parse(init.body);
    assert.match(body.systemInstruction.parts[0].text, /Playful/);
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

const allow = "Allow once and ask Gemini";
const basic = "Use basic tools on this device";
async function panel(draft = "", response = () => ({data:{provider:"gemini", text:"Hey!"}})) {
  const calls = [], applied = [];
  const {MessageAssist} = load("src/components/MessageAssist.tsx", {
    "react-native": {ActivityIndicator:"Spinner", Pressable:"Button", View:"View", Text:"Text",
      TextInput:"Input", StyleSheet:{create:x=>x}},
    "lucide-react-native": {Sparkles:"Sparkles"},
    "../services/supabase": {supabase:{functions:{invoke:(...args)=>{calls.push(args);return response();}}}},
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
  await p.press("Highlights");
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
  assert.match(p.visible(), /Gemini · Reply/);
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
