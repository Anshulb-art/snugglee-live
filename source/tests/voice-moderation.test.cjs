const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const React = require("react"),
  { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime(options = {}) {
  let value, handler;
  let permissionRequests = 0;
  const calls = [],
    engines = [],
    intervals = [];
  let token = async () => ({
    token: "token",
    appId: "app",
    channel: "room",
    uid: 11,
    rtcRole: "publisher",
    roomRole: "speaker",
    micMuted: false,
    expiresIn: 60,
  });
  const agora = {
    ClientRoleType: { ClientRoleBroadcaster: 1, ClientRoleAudience: 2 },
    ChannelProfileType: { ChannelProfileLiveBroadcasting: 1 },
    createAgoraRtcEngine: () => {
      const engine = new Proxy(
        {
          setSubscribeAudioBlocklist: (ids, count) => {
            calls.push(["playback-filter", ids, count]);
            return options.rejectFilter ? -1 : 0;
          },
          registerEventHandler: (h) => {
            handler = h;
            calls.push(["register"]);
          },
        },
        {
          get: (o, k) =>
            k in o
              ? o[k]
              : (...args) => {
                  calls.push([k, ...args]);
                  if (options.failNative?.(k,...args)) return -1;
                  return 0;
                },
        },
      );
      engines.push(engine);
      return engine;
    },
  };
  const personal = {}, roomVoiceAudio = {};
  new Function("exports", "require", ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/hooks/useRoomVoiceAudioActive.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText)(roomVoiceAudio, require);
  new Function("exports", "require", ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src/hooks/usePersonalRoomMutes.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText)(personal, require);
  const code = ts.transpileModule(
      fs.readFileSync(
        path.join(__dirname, "../src/hooks/useAgoraVoice.ts"),
        "utf8",
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
          target: ts.ScriptTarget.ES2022,
        },
      },
    ).outputText,
    m = { exports: {} };
  new Function(
    "module",
    "exports",
    "require",
    "setInterval",
    "clearInterval",
    code,
  )(
    m,
    m.exports,
    (id) =>
      id === "./usePersonalRoomMutes" ? personal :
      id === "./useRoomVoiceAudioActive" ? roomVoiceAudio :
      id === "../services/microphonePermission" ? { ensureMicrophonePermission: async () => { permissionRequests++; if (options.permissionPromise) await options.permissionPromise; return options.permission !== false; } } : id === "../room/backgroundAudio" ? {backgroundAudio:{onTick:()=>()=>{}}} : id === "react-native"
        ? {
            Platform: { OS: "ios" },
            AppState: {
              addEventListener: () => ({
                remove() {
                  calls.push(["removeListener"]);
                },
              }),
            },
          }
        : id === "react-native-agora"
          ? agora
          : id === "../services/supabase"
            ? {
                supabase: {
                  functions: {
                    invoke: async () => ({
                      data: {
                        appId: "app",
                        uid: 11,
                        channel: "room",
                        expiresIn: 60,
                        ...(await token()),
                      },
                      error: null,
                    }),
                  },
                },
              }
            : require(id),
    (fn) => {
      intervals.push(fn);
      return intervals.length;
    },
    (id) => calls.push(["clearInterval", id]),
  );
  const Component = ({ ready = true, room = "room" }) => {
    value = m.exports.useAgoraVoice(room, ready, options.desiredMuted ?? false);
    return null;
  };
  return {
    Component,
    calls,
    engines,
    intervals,
    get permissionRequests() { return permissionRequests; },
    get voice() {
      return value;
    },
    get handler() {
      return handler;
    },
    setToken: (f) => (token = f),
  };
}
test(
  "voice renewal applies server demotion, stops music/capture, and recovers safely",
  { timeout: 10000 },
  async () => {
    const h = runtime();
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(h.Component));
      });
      assert.equal(h.engines.length, 1);
      await act(() => h.handler.onJoinChannelSuccess());
      assert.equal(h.voice.joined, true);
      h.setToken(async () => ({
        token: "restricted",
        rtcRole: "subscriber",
        roomRole: "speaker",
        micMuted: true,
      }));
      await act(() => h.voice.refreshRole());
      assert.equal(h.voice.isPublisher, false);
      assert.equal(h.voice.muted, true);
      assert.ok(h.calls.some((x) => x[0] === "stopAudioMixing"));
      assert.ok(
        h.calls.some((x) => x[0] === "enableLocalAudio" && x[1] === false),
      );
      h.setToken(async () => {
        throw Error("network");
      });
      await act(async () => {
        await assert.rejects(() => h.voice.refreshRole(), /network/);
      });
      assert.match(h.voice.error, /microphone is off/);
      h.setToken(async () => ({
        token: "restored",
        rtcRole: "publisher",
        roomRole: "speaker",
        micMuted: true,
      }));
      await act(() => h.voice.refreshRole());
      assert.equal(h.voice.error, null);
      assert.equal(
        h.voice.muted,
        true,
        "renewal never overrides server self-mute",
      );
    } finally {
      if (tree) await act(() => tree.unmount());
    }
    assert.ok(h.calls.some((x) => x[0] === "release"));
    assert.ok(h.calls.some((x) => x[0] === "clearInterval"));
  },
);
test(
  "renewal is single-flight and a late response cannot touch a released engine",
  { timeout: 10000 },
  async () => {
    const h = runtime();
    let tree,
      finish,
      count = 0;
    await act(async () => {
      tree = create(React.createElement(h.Component));
    });
    const previousHandler = h.handler;
    h.setToken(() => {
      count++;
      return new Promise((resolve) => (finish = resolve));
    });
    const one = h.voice.refreshRole(),
      two = h.voice.refreshRole();
    assert.equal(count, 1);
    await act(() => tree.unmount());
    const before = h.calls.length;
    await act(async () => {
      finish({ token: "late", rtcRole: "publisher", micMuted: false });
      await Promise.all([one, two]);
      previousHandler.onUserJoined({}, 123);
      previousHandler.onJoinChannelSuccess();
    });
    assert.equal(
      h.calls.length,
      before,
      "stale completion and callbacks do not use native resources",
    );
  },
);

test('unmute uses the freshly authorized publisher role even when the UI callback came from subscriber state',async()=>{
 const h=runtime();let tree;
 try{
  h.setToken(async()=>({token:'listen',rtcRole:'subscriber',roomRole:'host',micMuted:true}));
  await act(()=>{tree=create(React.createElement(h.Component));});await act(()=>h.handler.onJoinChannelSuccess());
  const oldSetMuted=h.voice.setMuted;
  h.setToken(async()=>({token:'speak',rtcRole:'publisher',roomRole:'host',micMuted:false}));
  await act(async()=>{await h.voice.refreshAfterMicChange();await oldSetMuted(false);});
  assert.equal(h.voice.muted,false);assert.ok(h.calls.some(c=>c[0]==='enableLocalAudio'&&c[1]===true));
 }finally{if(tree)await act(()=>tree.unmount());}
});

test("iOS muted room join preserves headphones, tracks actual route, and stays muted after a system call interruption", async () => {
  const h = runtime({ desiredMuted: true }); let tree;
  try {
    await act(async () => { tree = create(React.createElement(h.Component)); });
    assert.equal(h.permissionRequests, 0, "a muted participant should not be prompted to record");
    assert.ok(h.calls.some((x) => x[0] === "setDefaultAudioRouteToSpeakerphone"));
    assert.equal(h.calls.some((x) => x[0] === "setEnableSpeakerphone"), false);
    await act(async () => h.handler.onJoinChannelSuccess());
    await act(async () => h.handler.onAudioRoutingChanged(5)); assert.equal(h.voice.speakerphone, false);
    await act(async () => h.handler.onAudioRoutingChanged(3)); assert.equal(h.voice.speakerphone, true);
    await act(async () => h.voice.setMuted(false)); assert.equal(h.permissionRequests, 1); assert.equal(h.voice.muted, false);
    await act(async () => h.handler.onLocalAudioStateChanged({}, 0, 8));
    assert.equal(h.voice.muted, true); assert.match(h.voice.error, /interrupted/);
    await act(async () => h.voice.refreshRole()); assert.equal(h.voice.muted, true, "token renewal must not reopen the mic after an interruption");
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("a delayed iOS permission answer cannot touch a left room or bypass a new moderation restriction", async () => {
  let finish; const permissionPromise = new Promise((resolve) => { finish = resolve; });
  const h = runtime({ desiredMuted: true, permissionPromise }); let tree;
  await act(async () => { tree = create(React.createElement(h.Component)); });
  const unmute = h.voice.setMuted(false);
  await act(() => tree.unmount()); const count = h.calls.length;
  await act(async () => { finish(); await unmute; });
  assert.equal(h.calls.length, count, "late permission grant must not access the released native engine");

  let approve; const secondPermission = new Promise((resolve) => { approve = resolve; });
  const second = runtime({ desiredMuted: true, permissionPromise: secondPermission });
  await act(async () => { tree = create(React.createElement(second.Component)); });
  const pendingUnmute = second.voice.setMuted(false);
  second.setToken(async () => ({ token: "restricted", rtcRole: "subscriber", micMuted: true }));
  await act(() => second.voice.refreshRole());
  await act(async () => { approve(); await assert.rejects(pendingUnmute, /restricted/); });
  assert.equal(second.voice.muted, true); await act(() => tree.unmount());
});

test("Personal playback filters persist across reconnects and reset when switching rooms", async () => {
  const options = {}, h = runtime(options);
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(h.Component)); });
    await act(() => h.handler.onJoinChannelSuccess());
    assert.equal(h.voice.muted, false);
    await act(() => h.voice.setPersonMuted("a", 2201, true));
    await act(() => h.voice.setPersonMuted("b", 2202, true));
    assert.deepEqual(h.calls.at(-1), ["playback-filter", [2201,2202], 2]);
    assert.equal(h.voice.muted, false);
    await act(async () => { await h.voice.setListening(false); await h.voice.setListening(true); });
    assert.equal(h.voice.personallyMuted.has("a"), true);
    options.rejectFilter = true;
    assert.throws(() => h.voice.setPersonMuted("a", 2201, false), /could not change/);
    assert.equal(h.voice.personallyMuted.has("a"), true);
    options.rejectFilter = false;
    assert.throws(() => h.voice.setPersonMuted("unknown", NaN, true), /audio ID/);
    assert.throws(() => h.voice.setPersonMuted("me", 11, true), /yourself/);
    await act(() => h.voice.setPersonMuted("a", 2201, false));
    assert.deepEqual(h.calls.at(-1), ["playback-filter", [2202], 1]);
    const start = h.calls.length;
    await act(async () => { h.voice.reconnect(); });
    const resume = h.calls.slice(start);
    assert.deepEqual(resume.find(c => c[0] === "playback-filter"), ["playback-filter", [2202], 1]);
    assert.ok(resume.findIndex(c=>c[0]==="playback-filter") < resume.findIndex(c=>c[0]==="joinChannel"));
    const next = h.calls.length;
    await act(async () => tree.update(React.createElement(h.Component,{room:"second"})));
    assert.equal(h.voice.personallyMuted.size,0);
    assert.ok(!h.calls.slice(next).some(c=>c[0]==="playback-filter"));
  } finally { if(tree) await act(()=>tree.unmount()); }
});

test("A later self-mute wins over a delayed capture permission and authorization refresh",async()=>{
  let approve,tree;
  const permissionPromise=new Promise(resolve=>{approve=resolve;});
  const h=runtime({desiredMuted:true,permissionPromise});
  try {
    await act(async()=>{tree=create(React.createElement(h.Component));});
    await act(()=>h.handler.onJoinChannelSuccess());
    const opening=h.voice.setMuted(false);
    await act(async()=>{await h.voice.setMuted(true);approve();await opening;await h.voice.refreshRole();});
    assert.equal(h.voice.muted,true);
    assert.ok(!h.calls.some(c=>c[0]==="enableLocalAudio"&&c[1]===true));
  } finally { if(tree)await act(()=>tree.unmount()); }
});

test("Native capture refusal immediately closes publication and never displays a live microphone",async()=>{
  let tree;
  const h=runtime({desiredMuted:true,failNative:(name,value)=>name==="enableLocalAudio"&&value===true});
  try{
    await act(async()=>{tree=create(React.createElement(h.Component));});
    await act(()=>h.handler.onJoinChannelSuccess());
    await act(async()=>assert.rejects(h.voice.setMuted(false),/start your microphone/));
    assert.equal(h.voice.muted,true);
    assert.ok(!h.calls.some(c=>c[0]==="muteLocalAudioStream"&&c[1]===false));
    assert.deepEqual(h.calls.filter(c=>c[0]==="enableLocalAudio").at(-1),["enableLocalAudio",false]);
  } finally { if(tree)await act(()=>tree.unmount()); }
});

test("A channel leaves if all native mute operations refuse to stop capture and publication",async()=>{
  let fail=false,tree;
  const h=runtime({failNative:name=>fail&&["enableLocalAudio","muteLocalAudioStream","updateChannelMediaOptions"].includes(name)});
  try{
    await act(async()=>{tree=create(React.createElement(h.Component));});
    await act(()=>h.handler.onJoinChannelSuccess());
    assert.equal(h.voice.muted,false);
    fail=true;
    await act(async()=>{await h.voice.setMuted(true);});
    assert.ok(h.calls.some(c=>c[0]==="leaveChannel"));
    assert.equal(h.voice.muted,true);
    assert.equal(h.voice.joined,false);
  } finally{if(tree)await act(()=>tree.unmount());}
});
