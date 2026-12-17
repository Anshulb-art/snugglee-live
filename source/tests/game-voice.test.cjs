const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const React = require("react"), { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const matchId = "11000000-0000-4000-8000-000000000001", userId = "22000000-0000-4000-8000-000000000001";
const transpile = (file) => ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;

function hookRuntime(options = {}) {
  const calls = [], timeouts = new Map(), intervals = new Map();
  let latest, audioActive, renderer, appChange, permissionChange, nativeHandler, timerId = 0, allowPublish = true, promptCount = 0;
  const engines = [];
  const sdk = { ChannelProfileType: { ChannelProfileLiveBroadcasting: 1 }, ClientRoleType: { ClientRoleBroadcaster: 1, ClientRoleAudience: 2 }, createAgoraRtcEngine: () => {
    const rtc = { registerEventHandler: (h) => { nativeHandler = h; }, joinChannel: (...args) => { calls.push(["join", ...args]); nativeHandler.onJoinChannelSuccess(); return 0; } };
    for (const method of ["initialize", "unregisterEventHandler", "enableAudio", "enableLocalAudio", "muteLocalAudioStream", "setDefaultAudioRouteToSpeakerphone", "setClientRole", "renewToken", "updateChannelMediaOptions", "leaveChannel", "release"])
      rtc[method] = (...args) => { calls.push([method, ...args]); return 0; };
    engines.push(rtc); return rtc;
  } };
  const supabase = {
    functions: { invoke: async (_, { body }) => {
      calls.push(["token", body]);
      if (options.deferToken) await options.deferToken;
      return { data: { token: "scoped-token", appId: "configured-app", channel: "match-channel", uid: 1001, expiresIn: 30, canPublish: allowPublish, rtcRole: body.publish && allowPublish ? "publisher" : "subscriber" } };
    } },
    channel: () => { const channel = { on: (_, __, cb) => { permissionChange = cb; return channel; }, subscribe: () => channel }; return channel; },
    removeChannel: async () => {},
  };
  const module = { exports: {} };
  new Function("require", "exports", "setInterval", "clearInterval", "setTimeout", "clearTimeout", transpile("src/gaming/useGameVoice.ts"))((id) => {
    if (id === "react") return React;
    if (id === "react-native") return { Platform: { OS: options.os || "android" }, AppState: { currentState: "active", addEventListener: (_, cb) => { appChange = cb; return { remove() {} }; } }, PermissionsAndroid: { PERMISSIONS: { RECORD_AUDIO: "microphone" }, RESULTS: { GRANTED: "granted" }, request: async () => { promptCount++; return options.denyMic ? "denied" : "granted"; } } };
    if (id === "react-native-agora") return sdk;
    if (id.endsWith("microphonePermission")) return { ensureMicrophonePermission: async () => { promptCount++; return !options.denyMic; } };
    if (id.endsWith("/services/supabase")) return { supabase };
    throw new Error(id);
  }, module.exports, (cb) => { intervals.set(++timerId, cb); return timerId; }, (id) => intervals.delete(id), (cb) => { timeouts.set(++timerId, cb); return timerId; }, (id) => timeouts.delete(id));
  function Host(props) { latest = module.exports.useGameVoice({ matchId, userId, available: true, blocked: false, ...props }); audioActive = module.exports.useGameVoiceAudioActive(); return null; }
  return {
    calls, engines, get value() { return latest; }, get audioActive() { return audioActive; }, get promptCount() { return promptCount; },
    mount: async (props = {}) => act(async () => { renderer = create(React.createElement(Host, props)); }),
    update: async (props = {}) => act(async () => { renderer.update(React.createElement(Host, props)); }),
    action: async (name) => act(async () => { await latest[name](); }),
    background: async (state) => act(async () => { appChange(state); }),
    restrict: async () => act(async () => { allowPublish = false; permissionChange(); }),
    expire: async () => act(async () => { [...timeouts.values()].forEach((cb) => cb()); }),
    unmount: async () => act(async () => renderer.unmount()),
  };
}

test("game voice is opt-in, joins listening without permission, and separately authorizes microphone", async () => {
  const r = hookRuntime(); await r.mount();
  assert.equal(r.engines.length, 0);
  assert.equal(r.audioActive, false);
  await r.action("toggle");
  assert.equal(r.value.state, "connected"); assert.equal(r.value.muted, true); assert.equal(r.promptCount, 0);
  assert.equal(r.audioActive, true);
  const join = r.calls.find((x) => x[0] === "join"); assert.equal(join[4].publishMicrophoneTrack, false);
  await r.action("toggleMic"); assert.equal(r.value.muted, false); assert.equal(r.promptCount, 1);
  assert.ok(r.calls.some((x) => x[0] === "token" && x[1].publish === true));
  await r.action("toggleMic"); assert.equal(r.value.muted, true);
  await r.action("toggle"); assert.equal(r.value.state, "off"); assert.ok(r.calls.some((x) => x[0] === "release"));
  assert.equal(r.audioActive, false);
  await r.unmount();
});

test("global restriction closes capture before reauthorization and prevents self-unmute", async () => {
  const r = hookRuntime(); await r.mount(); await r.action("toggle"); await r.action("toggleMic");
  r.calls.length = 0; await r.restrict();
  assert.equal(r.calls[0][0], "muteLocalAudioStream"); assert.equal(r.calls[0][1], true);
  assert.equal(r.value.muted, true); assert.equal(r.value.canSpeak, false);
  await r.action("toggleMic"); assert.match(r.value.error, /restricted/); assert.equal(r.value.muted, true);
  await r.unmount();
});

test("game voice releases on background, resumes muted, and never competes with an active room", async () => {
  const r = hookRuntime(); await r.mount(); await r.action("toggle"); await r.action("toggleMic");
  await r.background("background"); assert.equal(r.value.state, "off"); assert.equal(r.value.muted, true);
  assert.equal(r.audioActive, false);
  await r.background("active"); assert.equal(r.value.state, "connected"); assert.equal(r.value.muted, true);
  assert.equal(r.audioActive, true);
  assert.equal(r.engines.length, 2);
  await r.update({ blocked: true }); assert.equal(r.value.state, "off");
  await r.action("toggle"); assert.equal(r.engines.length, 2);
  await r.unmount();
});

test("iOS permission-dialog inactive state keeps game voice alive and respects headphone default routing", async () => {
  const r = hookRuntime({ os: "ios" }); await r.mount(); await r.action("toggle");
  assert.ok(r.calls.some((x) => x[0] === "setDefaultAudioRouteToSpeakerphone"));
  assert.equal(r.calls.some((x) => x[0] === "setEnableSpeakerphone"), false);
  await r.background("inactive"); assert.equal(r.value.state, "connected");
  assert.equal(r.calls.some((x) => x[0] === "release"), false);
  await r.action("toggleMic"); assert.equal(r.value.muted, false); await r.unmount();
});

test("turning voice off during token fetch never creates a late native engine", async () => {
  let resolve; const promise = new Promise((done) => { resolve = done; });
  const r = hookRuntime({ deferToken: promise }); await r.mount(); await r.action("toggle");
  assert.equal(r.audioActive, true, "reserve audio before a pending connection can initialize Agora");
  await r.action("toggle"); assert.equal(r.audioActive, false);
  await act(async () => resolve()); assert.equal(r.engines.length, 0); assert.equal(r.value.state, "off"); await r.unmount();
});

test("expired voice authorization releases audio, and web never opens native voice", async () => {
  const r = hookRuntime(); await r.mount(); await r.action("toggle"); await r.expire();
  assert.equal(r.value.state, "error"); assert.equal(r.value.muted, true); assert.ok(r.calls.some((x) => x[0] === "release")); await r.unmount();
  assert.equal(r.audioActive, false);
  const web = hookRuntime({ os: "web" }); await web.mount(); await web.action("toggle"); assert.equal(web.value.supported, false); assert.equal(web.engines.length, 0); await web.unmount();
});

function endpoint({ canPublish = true, deny = false, configured = true } = {}) {
  let handler; const minted = [], rpcCalls = [];
  const http = {
    headers: {}, json: (body, status = 200) => new Response(JSON.stringify(body), { status }), readBody: (req) => req.json(),
    requestUser: async () => ({ user: { id: userId } }),
    serviceClient: () => ({ rpc: async (name, args) => { rpcCalls.push([name, args]); return deny ? { error: new Error("not a member") } : { data: { uid: 1001, canPublish } }; } }),
  };
  new Function("require", "exports", "Deno", transpile("supabase/functions/game-voice-token/index.ts"))((id) => id.endsWith("http.ts") ? http : { RtcRole: { PUBLISHER: 1, SUBSCRIBER: 2 }, RtcTokenBuilder: { buildTokenWithUid: (...args) => { minted.push(args); return "signed-token"; } } }, {}, { serve: (fn) => { handler = fn; }, env: { get: (key) => configured ? key === "AGORA_COHOST_AUTH_ENABLED" ? "true" : "configured" : undefined } });
  return { minted, rpcCalls, call: (body) => handler(new Request("https://example.invalid/game-voice-token", { method: "POST", body: JSON.stringify(body) })) };
}
test("voice tokens bind the authenticated match member and use subscriber privileges by default", async () => {
  const e = endpoint(); const response = await e.call({ matchId, userId: "forged", uid: 5, rtcRole: "publisher" });
  assert.equal(response.status, 200); const body = await response.json();
  assert.equal(e.rpcCalls[0][1].p_user, userId); assert.equal(body.uid, 1001); assert.equal(body.rtcRole, "subscriber");
  assert.equal(e.minted[0][2], "snugglee_game_" + matchId.replaceAll("-", ""));
  assert.deepEqual(e.minted[0].slice(-2), [30, 30]); assert.equal(body.state, undefined);
});
test("restricted players cannot mint publishing tokens; nonmembers cannot mint any token", async () => {
  const restricted = endpoint({ canPublish: false }); const response = await restricted.call({ matchId, publish: true });
  assert.equal((await response.json()).rtcRole, "subscriber"); assert.equal(restricted.minted[0][4], 2);
  const denied = endpoint({ deny: true }); assert.equal((await denied.call({ matchId, publish: true })).status, 403); assert.equal(denied.minted.length, 0);
  const configured = endpoint({ configured: false }); assert.equal((await configured.call({ matchId })).status, 503); assert.equal(configured.minted.length, 0);
  const invalid = endpoint(); assert.equal((await invalid.call({ matchId: "wrong" })).status, 400); assert.equal(invalid.rpcCalls.length, 0);
});

test("room voice off self-mutes through existing room authority before deafening without leaving", async () => {
  const calls = [], module = { exports: {} };
  const me = {canPublish: true, moderationMuted: false, micRestricted: false};
  const voice = {
    listening: true, joined: true, joining: false, muted: false, isPublisher: true, error: null,
    toggleMute: async () => { calls.push("server-self-mute"); }, setListening: async (value) => { calls.push(["listen", value]); },
  };
  new Function("require", "exports", transpile("src/gaming/GameVoiceControls.tsx"))((id) => {
    if (id === "react" || id === "react/jsx-runtime") return require(id);
    if (id === "react-native") return { View: "View", Text: "Text", Pressable: "Button", ActivityIndicator: "Spinner", StyleSheet: { create: (x) => x } };
    if (id === "lucide-react-native") return new Proxy({}, { get: (_, key) => String(key) });
    if (id.endsWith("AuthContext")) return { useAuth: () => ({ session: { user: { id: userId } } }) };
    if (id.endsWith("LiveRoomProvider")) return { useLiveRoom: () => ({ active: { roomId: "active-room" }, snapshot: {me} }), useRoomVoice: () => voice };
    if (id === "./useGameVoice") return { useGameVoice: (args) => { assert.equal(args.blocked, true); return { state: "off", busy: false, supported: true }; } };
    throw new Error(id);
  }, module.exports);
  let renderer;
  await act(async () => { renderer = create(React.createElement(module.exports.GameVoiceControls, { matchId })); });
  const button = renderer.root.findAllByType("Button").find((b) => b.props.accessibilityLabel.includes("Turn off voice"));
  assert.ok(button);
  await act(async () => button.props.onPress());
  assert.deepEqual(calls, ["server-self-mute", ["listen", false]]);
  const render = () => act(() => renderer.update(React.createElement(module.exports.GameVoiceControls, { matchId })));
  const mic = () => renderer.root.findAllByType("Button").find(b => b.props.accessibilityLabel.endsWith("microphone"));
  voice.isPublisher = false;
  voice.muted = true;
  voice.toggleMute = async muted => { calls.push(["mute", muted]); };
  await render();
  assert.equal(mic().props.disabled, false);
  await act(async () => mic().props.onPress());
  assert.deepEqual(calls.at(-1), ["mute", false]);
  me.moderationMuted = true;
  await render();
  assert.equal(mic().props.disabled, true);
  voice.muted = false;
  await render();
  assert.equal(mic().props.disabled, false, "local mute remains available while a restriction takes effect");
  await act(async () => mic().props.onPress());
  assert.deepEqual(calls.at(-1), ["mute", true]);
  await act(async () => renderer.unmount());
});
