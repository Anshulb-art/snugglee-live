const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync("src/components/VoiceNoteRecorder.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
function gate() {
  let resolve;
  const wait = new Promise(done => { resolve = done; });
  return { wait, resolve };
}

async function setup(t, overrides = {}) {
  const calls = [], sent = [], removed = [], lifecycle = new Set(), ticks = new Set();
  const env = { os:"ios", room:false, game:false, focused:true, send:async()=>{},
    permission:{granted:true}, time:0, prepare:null, size:30000, ...overrides };
  const uri = "file:///cache/Recording-1.m4a";
  const app = {
    currentState:"active",
    addEventListener(_key,fn) { lifecycle.add(fn); return {remove:()=>lifecycle.delete(fn)}; },
  };
  class Recorder {
    uri = uri;
    constructor(options) { calls.push("created"); env.recorder = this; env.options = options; }
    addListener(event, callback) {
      assert.equal(event,"recordingStatusUpdate");
      this.emit = callback;
      return {remove:()=>{this.emit = () => {}; }};
    }
    async prepareToRecordAsync() { calls.push("prepare"); if(env.prepare) await env.prepare.wait; }
    record(opts) { calls.push("record"); env.limit = opts.forDuration; }
    getStatus() { return { isRecording:true,durationMillis:env.time,metering:-18, url:uri }; }
    async stop() { calls.push("stop"); }
    release() { calls.push("release"); }
  }
  const player = { pause() { calls.push("pause"); }, play() { calls.push("play"); },
    seekTo:async time=>calls.push("seek "+time) };
  const sdk = {
    AudioModule:{AudioRecorder:Recorder},
    RecordingPresets:{HIGH_QUALITY:{extension:".m4a",ios:{outputFormat:"aac "},android:{audioEncoder:"aac"}}},
    async setAudioModeAsync(opts) { calls.push("session "+opts.allowsRecording); },
    async getRecordingPermissionsAsync() { calls.push("permission"); return env.permission; },
    async requestRecordingPermissionsAsync() { calls.push("request"); return env.request.wait; },
    useAudioPlayer(path,opts) { assert.equal(path,uri); assert.ok(opts.keepAudioSessionActive); return player; },
    useAudioPlayerStatus() { return {isLoaded:true,playing:false,currentTime:0,...env.playback}; },
  };
  const module = {exports:{}};
  const mockRequire = id => {
    if(id==="../theme/appearance") return require("./appearance-fixture.cjs");
    if (id === "react" || id === "react/jsx-runtime") return require(id);
    if (id === "react-native") return {
      AppState:app, Platform:{OS:env.os}, Text:"Text", Pressable:"Pressable", View:"View",
      ActivityIndicator:"ActivityIndicator", StyleSheet:{create:x=>x}, Linking:{openSettings:async()=>calls.push("settings")},
    };
    if (id === "expo-audio") return sdk;
    if (id === "expo-file-system") return {File:class {
      constructor(path) { this.path=path; }
      get exists() {return !removed.includes(this.path);}
      get size() {return env.size;}
      delete() {removed.push(this.path);}
    }};
    if (id === "lucide-react-native" || id === "./VoiceIcons") return new Proxy({},{get:(_,key)=>String(key)});
    if (id === "@react-navigation/native") return {useIsFocused:()=>env.focused};
    if (id === "../room/LiveRoomProvider") return {useLiveRoom:()=>({active:env.room})};
    if (id === "../gaming/useGameVoice") return {useGameVoiceAudioActive:()=>env.game};
    throw Error(id);
  };
  new Function("module","exports","require","setInterval","clearInterval",code)(
    module,module.exports,mockRequire,fn=>{ticks.add(fn);return fn;},fn=>ticks.delete(fn));
  const render = () => React.createElement(module.exports.VoiceNoteRecorder,{
    onCancel:()=>calls.push("cancel"),
    onSend:async clip=>{sent.push(clip);await env.send(clip);},
  });
  let tree;
  await act(async()=>{tree=create(render());});
  const close=async()=>{if(tree) {await act(async()=>tree.unmount());tree=null;}};
  t.after(close);
  const button = name=>tree.root.findAllByType("Pressable").find(x=>x.props.accessibilityLabel===name);
  const press = async(name,twice=false) => {
    const b = button(name);
    assert.ok(b && !b.props.disabled,"Expected enabled "+name);
    await act(async()=>{b.props.onPress();if(twice)b.props.onPress();});
  };
  const tick = async ms=>{env.time=ms;await act(async()=>ticks.forEach(fn=>fn()));};
  return {env, calls,sent,removed,uri,ticks,close,press,button,tick,
    text:()=>tree.root.findAllByType("Text").map(x=>x.children.join("")).join(" "),
    update:async changes=>{Object.assign(env,changes);await act(async()=>tree.update(render()));},
    state:async state=>{app.currentState=state;await act(async()=>lifecycle.forEach(fn=>fn(state)));},
    event:async event=>act(async()=>env.recorder.emit(event))};
}

for (const os of ["ios","android"]) test(os+" captures a capped mono AAC note with local review and explicit single send",async t=>{
  const ui=await setup(t,{os});
  assert.equal(ui.env.limit,120);
  assert.equal(ui.env.options.numberOfChannels,1);
  assert.equal(ui.env.options.isMeteringEnabled,true);
  assert.equal(ui.env.options.extension,".m4a");
  await ui.tick(3210);
  assert.match(ui.text(),/0:03/);
  await ui.press("Stop and review voice note",true);
  assert.equal(ui.calls.filter(c=>c==="stop").length,1);
  assert.deepEqual(ui.calls.filter(x=>x.startsWith("session")),os==="ios"?["session true","session false"]:[]);
  assert.equal(ui.ticks.size,0);
  assert.equal(ui.sent.length,0);
  await ui.press("Play preview");
  assert.ok(ui.calls.includes("play"));
  await ui.update({playback:{playing:true,currentTime:1}});
  await ui.press("Pause preview");
  await ui.update({playback:{didJustFinish:true,currentTime:3.21}});
  await ui.press("Play preview");
  assert.ok(ui.calls.includes("seek 0"));
  await ui.press("Send voice note",true);
  assert.equal(ui.sent.length,1);
  assert.equal(ui.sent[0].uri,ui.uri);
  assert.equal(ui.sent[0].mimeType,"audio/mp4");
  assert.equal(ui.sent[0].name,"Voice note.m4a");
  assert.equal(ui.sent[0].durationMs,3210);
  assert.equal(ui.sent[0].peaks,"b".repeat(24));
  assert.deepEqual(ui.removed,[ui.uri]);
});

test("An active room or game blocks capture without interrupting voice or auto-starting later",async t=>{
  for (const context of [{room:true},{game:true}]) {
    const ui=await setup(t,context);
    assert.deepEqual(ui.calls,[]);
    await ui.update({room:false,game:false});
    assert.deepEqual(ui.calls,[]);
    await ui.press("Record again");
    await ui.update(context);
    assert.ok(ui.calls.includes("stop"));
    assert.ok(ui.calls.includes("release"));
    assert.ok(!ui.calls.includes("session false"));
    assert.deepEqual(ui.removed,[ui.uri]);
    await ui.close();
  }
});

test("Permission errors are actionable. Delayed grants after dismissal never open a mic",async t=>{
  const denied=await setup(t,{permission:{granted:false,canAskAgain:false}});
  await denied.press("Open microphone settings");
  assert.deepEqual(denied.calls,["permission","cancel","settings"]);
  const request = gate();
  const slow=await setup(t,{request,permission:{granted:false,canAskAgain:true}});
  await slow.press("Discard recording");
  await act(async()=>request.resolve({granted:true}));
  assert.deepEqual(slow.calls,["permission","request","cancel"]);
});

test("Background, blur and cancellation stop capture and remove the unsent file",async t=>{
  for (const close of [u=>u.state("background"),u=>u.update({focused:false}),u=>u.press("Discard recording"),u=>u.close()]) {
    const ui=await setup(t);
    await ui.tick(5800);
    await close(ui);
    assert.ok(ui.calls.includes("stop"));
    assert.ok(ui.calls.includes("release"));
    assert.deepEqual(ui.removed,[ui.uri]);
    assert.deepEqual(ui.sent,[]);
    assert.equal(ui.ticks.size,0);
  }
});

test("Leaving during prepare releases the recorder without starting capture",async t=>{
  const prepare=gate(),ui=await setup(t,{prepare});
  await ui.state("background");
  await act(async()=>prepare.resolve());
  assert.equal(ui.calls.includes("record"),false);
  assert.ok(ui.calls.includes("release"));
  assert.ok(ui.calls.includes("session false"));
  assert.deepEqual(ui.removed,[ui.uri]);
});

test("Native duration completion opens a preview and deleting it never sends",async t=>{
  const ui=await setup(t);
  await ui.tick(120000);
  await ui.event({isFinished:true,url:ui.uri});
  assert.ok(ui.button("Play preview"));
  assert.equal(ui.calls.includes("stop"),false);
  await ui.press("Discard voice note");
  assert.deepEqual(ui.removed,[ui.uri]);
  assert.deepEqual(ui.sent,[]);
});

test("Short, empty and interrupted takes cannot be sent",async t=>{
  for (const failure of ["short","empty","reset"]) {
    const ui=await setup(t,{size:failure==="empty"?0:100});
    await ui.tick(failure==="short"?750:1700);
    if(failure==="reset") await ui.event({isFinished:true,mediaServicesDidReset:true,url:null});
    else await ui.press("Stop and review voice note");
    assert.ok(!ui.button("Send voice note"));
    assert.ok(ui.button("Record again"));
    assert.deepEqual(ui.removed,[ui.uri]);
    assert.deepEqual(ui.sent,[]);
  }
});

test("A failed upload stays reviewable and cleanup waits for an in-flight retry", async t=>{
  const ui=await setup(t,{send:async()=>{throw Error("internal details");}});
  await ui.tick(4100);
  await ui.press("Stop and review voice note");
  await ui.press("Send voice note");
  assert.match(ui.text(),/retry/);
  assert.doesNotMatch(ui.text(),/internal details/);
  assert.deepEqual(ui.removed,[]);
  const pending=gate();
  ui.env.send=()=>pending.wait;
  await ui.press("Send voice note");
  assert.ok(ui.button("Send voice note").props.disabled);
  await ui.close();
  assert.deepEqual(ui.removed,[]);
  await act(async()=>pending.resolve());
  assert.equal(ui.sent.length,2);
  assert.deepEqual(ui.removed,[ui.uri]);
});
