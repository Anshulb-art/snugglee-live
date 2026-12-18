const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { create, act } = require("react-test-renderer");
const ts = require("typescript");
const source = require("node:fs").readFileSync(
  require("node:path").join(__dirname, "../src/room/LiveRoomProvider.tsx"),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
    target: ts.ScriptTarget.ES2022,
  },
});
global.IS_REACT_ACT_ENVIRONMENT = true;

async function room(t, options = {}) {
  let now = 0,
    id = 0,
    live,
    voice,
    tree,
    session = { admitted: true, busy: false, visitId: "one" };
  const timers = new Map(),
    channels = [],
    reads = [],
    ticks = new Set(),
    foreground = new Set(),
    confirmations = [],
    background = [],
    mic = [];
  const setTimer = (fn, ms, repeat = false) => {
    timers.set(++id, { fn, ms, at: now + ms, repeat });
    return id;
  };
  const clear = (key) => timers.delete(key);
  const appState = {
    currentState: "active",
    addEventListener(event, fn) {
      assert.equal(event, "change");
      foreground.add(fn);
      return { remove: () => foreground.delete(fn) };
    },
  };
  const backgroundAudio = {
    start: async (...args) => { background.push(["start", ...args]); await options.start?.(); },
    stop() { background.push(["stop"]); },
    confirm() {
      confirmations.push(now);
    },
    onTick(fn) {
      ticks.add(fn);
      return () => ticks.delete(fn);
    },
    onStopped: () => () => {},
  };
  const supabase = {
    channel(topic) {
      const ch = {
        topic,
        listeners: {},
        on(event, params, fn) {
          this.listeners[params.table] = fn;
          return this;
        },
        subscribe(fn) {
          this.status = fn;
          fn("SUBSCRIBED");
          return this;
        },
      };
      channels.push(ch);
      return ch;
    },
    removeChannel(ch) {
      ch.removed = true;
    },
  };
  const mocks = {
    "react-native": { AppState: appState },
    "./backgroundAudio": { backgroundAudio },
    "../context/AuthContext": { useAuth: () => ({ session: options.signOut ? null : { user: { id: "me" } } }) },
    "../hooks/useRoomSession": { useRoomSession: () => session },
    "../services/supabase": { supabase },
    "../services/mic": { controlRoomMic: options.controlRoomMic || (() => new Promise((resolve) => mic.push(resolve))) },
    "../hooks/useRoomVoiceEngine": {
      useRoomVoiceEngine: (_roomId,ready,mutedOnJoin) => ({
        joined: options.joined !== false && ready,
        muted: options.muted ?? true,
        musicMixing: options.music || "idle",
        remoteUids: options.remotes || [],
        error: options.voiceError,
        mutedOnJoin,
        requestMicrophonePermission: options.permission || (async () => true),
        refreshRole: async () => {},
        refreshAfterMicChange: options.refreshAfterMicChange || (async () => mic.push("token")),
        setMuted: options.setMuted || (async (value) => mic.push(value)),
      }),
    },
    "./api": {
      liveAction: (room, action) => {
        assert.equal(action, "snapshot");
        return new Promise((resolve, reject) => reads.push({ at: now, room, resolve, reject }));
      },
    },
  };
  const mod = {};
  new Function(
    "exports",
    "require",
    "Date",
    "setInterval",
    "clearInterval",
    "setTimeout",
    "clearTimeout",
    outputText,
  )(
    mod,
    (key) => mocks[key] ?? require(key),
    { now: () => now },
    (fn, ms) => setTimer(fn, ms, true),
    clear,
    setTimer,
    clear,
  );
  function Probe() {
    live = mod.useLiveRoom();
    voice = mod.useRoomVoice();
    return null;
  }
  const app = () => React.createElement(mod.LiveRoomProvider, null, React.createElement(Probe));
  await act(async () => {
    tree = create(app());
  });
  t.after(async () => {
    await act(async () => tree.unmount());
    assert.equal(timers.size + foreground.size + ticks.size, 0);
  });
  await act(async () => live.enter({ roomId: "a" }));
  return {
    reads,
    channels,
    timers,
    confirmations,
    background,
    mic,
    get voice() {
      return voice;
    },
    get live() {
      return live;
    },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [key, timer] = next;
        now = timer.at;
        if (timer.repeat) timer.at += timer.ms;
        else clear(key);
        await act(async () => {
          timer.fn();
        });
      }
      now = end;
    },
    async tick(ms = 0) {
      // Native events can arrive while JS timers are suspended.
      now += ms;
      await act(async () => {
        for (const fn of ticks) fn();
      });
    },
    async resume() {
      await act(async () => {
        appState.currentState = "active";
        for (const fn of foreground) fn("active");
      });
    },
    async appState(value) {
      await act(async () => {
        appState.currentState = value;
        for (const fn of foreground) fn(value);
      });
    },
    async show() {
      await act(async () => live.setVisible(true));
    },
    async begin() {
      await act(async () => { assert.equal(live.beginFriend(), true); });
    },
    async update(patch) {
      session = { ...session, ...patch };
      await act(async () => tree.update(app()));
    },
    async finish(index, name = "Room") {
      const read = reads[index];
      await act(async () => {
        if (name instanceof Error) read.reject(name);
        else
          read.resolve({
            room: { id: read.room, room_id: 23, is_live: true, name, ...options.room },
            me: { micMuted: true, canPublish: true, ...options.me },
            members: options.members ?? [],
            settings: {},
            seats: [],
            requests: [],
            invites: [],
          });
      });
    },
    change() {
      channels.at(-1).listeners.room_live_versions();
    },
    moderate() {
      channels.at(-1).listeners.live_account_versions();
    },
  };
}

test("Regular room changes replace overlapping safety polls and native ticks", async (t) => {
  const r = await room(t);
  // Replay 50 ms RPCs, updates every 4 s and 15 s Android ticks offset by 500 ms.
  // The old fixed poll plus native ticks issued 32 reads for this trace.
  let completed = 0;
  for (let ms = 50; ms <= 60600; ms += 50) {
    await r.advance(50);
    if (ms % 4000 === 0) r.change();
    if (ms > 15000 && ms % 15000 === 500) await r.tick();
    while (completed < r.reads.length && r.reads[completed].at <= ms - 50) {
      await r.finish(completed++);
    }
  }
  assert.deepEqual(
    r.reads.map((q) => q.at),
    [0, ...Array.from({ length: 15 }, (_, i) => (i + 1) * 4000 + 100)],
  );
  assert.equal(r.confirmations.length, 16);
  await r.advance(4499);
  assert.equal(r.reads.length, 16);
  await r.advance(1);
  assert.equal(r.reads.at(-1).at, 65100);
  await r.finish(16);
  await r.tick(15000);
  assert.equal(r.reads.at(-1).at, 80100);
});

test("Changes and explicit refreshes in flight coalesce into one awaited follow-up", async (t) => {
  const r = await room(t);
  for (let i = 0; i < 20; i++) {
    r.change();
    r.moderate();
  }
  await r.advance(100);
  await r.advance(5000);
  assert.equal(r.reads.length, 1);
  let settled = 0;
  const refreshes = Array.from({ length: 5 }, () =>
    r.live.refresh().then(() => {
      settled++;
    }),
  );
  await r.finish(0, new Error("offline"));
  assert.equal(r.reads.length, 2);
  assert.equal(settled, 0);
  await r.finish(1, "Latest");
  await Promise.all(refreshes);
  assert.equal(settled, 5);
  assert.equal(r.live.error, "");
  assert.equal(r.live.snapshot.room.name, "Latest");
  await r.advance(101);
  assert.equal(r.reads.length, 2);
});

test("Realtime changes alone are not lost during slow reads, reconnects or app resume", async (t) => {
  const r = await room(t);
  r.moderate();
  await r.advance(100);
  await r.finish(0);
  assert.equal(r.reads.length, 2);
  await r.finish(1);
  r.channels[0].status("CHANNEL_ERROR");
  r.channels[0].status("SUBSCRIBED");
  r.change();
  r.moderate();
  await r.advance(100);
  assert.equal(r.reads.length, 3);
  await r.finish(2);
  r.change();
  await r.resume();
  await r.advance(100);
  assert.equal(r.reads.length, 4);
  await r.finish(3);
  await r.advance(5000);
  assert.equal(r.reads.length, 5);
});

test("Renewed visits and ejections reject stale reads, events, failures and control callbacks", async (t) => {
  const r = await room(t);
  const oldRefresh = r.live.refresh;
  const oldChannel = r.channels[0];
  r.change();
  await r.advance(100);
  await r.update({ visitId: "two" });
  assert.ok(oldChannel.removed);
  assert.notEqual(oldChannel.topic, r.channels[1].topic);
  assert.equal(r.reads.length, 2);
  await r.finish(1, "Renewed");
  await r.finish(0, "Old");
  oldChannel.listeners.live_account_versions();
  await oldRefresh();
  await r.advance(100);
  assert.equal(r.reads.length, 2);
  assert.equal(r.live.snapshot.room.name, "Renewed");
  assert.equal(r.confirmations.length, 1);
  r.change();
  await r.advance(100);
  assert.equal(r.reads.length, 3);
  r.moderate();
  await r.update({ admitted: false });
  assert.equal(r.live.snapshot, null);
  await r.finish(2, new Error("old membership"));
  await r.advance(10000);
  await r.tick();
  await r.resume();
  assert.equal(r.live.error, "");
  assert.equal(r.reads.length, 3);
  assert.equal(r.timers.size, 0);
});

test("A late unmute cannot publish the microphone in a new visit to the same room", async (t) => {
  const r = await room(t);
  await r.finish(0);
  const toggle = r.voice.toggleMute;
  const old = toggle();
  await Promise.resolve();
  assert.equal(r.mic.length, 1);
  await r.update({ visitId: "renewed" });
  await r.finish(1);
  r.mic[0]();
  await old;
  await assert.rejects(toggle(), /Join a live room/);
  assert.equal(r.mic.length, 1);
  assert.equal(r.reads.length, 2);
});

test("A legacy open host seat starts muted locally and publishes only after consent and fresh authority",async t=>{
  const events=[];
  const opts={
    me:{roomRole:"host",micMuted:false,canPublish:true},
    permission:async()=>{events.push("permission");return true;},
    controlRoomMic:async p=>events.push(p),
    refreshAfterMicChange:async()=>events.push("auth"),
    setMuted:async value=>{events.push(value);return true;},
  };
  const r=await room(t,opts);
  await r.finish(0);
  assert.equal(r.voice.mutedOnJoin,true);
  assert.deepEqual(events,[]);
  await r.voice.toggleMute(false);
  assert.deepEqual(events,["permission",{action:"self_mute",roomId:"a",muted:false},"auth",false]);
  assert.equal(r.reads.length,2,"mic control must not wait on a pending snapshot after going live");
  await r.voice.toggleMute(true);
  assert.deepEqual(events.slice(-3),[true,{action:"self_mute",roomId:"a",muted:true},"auth"]);
});

test("A mute preempts a pending permission dialog before it can request an unmute",async t=>{
  let grant;
  const r=await room(t,{permission:()=>new Promise(res=>{grant=res;})});
  await r.finish(0);
  const old=r.voice.toggleMute(false);
  const safer=r.voice.toggleMute(true);
  assert.deepEqual(r.mic,[true]);
  grant(true);
  await old;
  assert.equal(r.mic.length,2);
  r.mic[1]();
  await safer;
  assert.ok(!r.mic.includes(false));
});

test("Denied device access, disconnected voice, a lost seat or a restriction never request an open microphone",async t=>{
  for(const options of [
    {permission:async()=>false},
    {joined:false},
    {me:{canPublish:false}},
    {me:{micRestricted:true}},
    {me:{moderationMuted:true}},
  ]){
    const r=await room(t,options);
    await r.finish(0);
    await assert.rejects(r.voice.toggleMute(false),/settings|reconnecting|restricted/);
    assert.deepEqual(r.mic,[]);
    const close=r.voice.toggleMute(true);
    assert.deepEqual(r.mic,[true],"local mute always starts first");
    await Promise.resolve();
    r.mic[1]();
    await close;
    assert.ok(!r.mic.includes(false));
  }
});

test("Failed voice grant or failed native capture restores the muted preference without reopening",async t=>{
  for(const fail of ["token","capture"]){
    const sent=[];
    const r=await room(t,{
      controlRoomMic:async p=>sent.push(p.muted),
      refreshAfterMicChange:async()=>{if(fail==="token")throw Error("grant failed");},
      setMuted:async value=>{sent.push(value?"closed":"attempt");return value;},
    });
    await r.finish(0);
    await assert.rejects(r.voice.toggleMute(false),/grant failed|access changed/);
    assert.deepEqual(sent,fail==="token"?[false,"closed",true]:[false,"attempt","closed",true]);
  }
});

const solo = () => [{ user_id: "me" }];
async function soloRoom(t, options = {}) {
  options.members ??= solo();
  const r = await room(t, options);
  await r.show();
  await r.finish(0);
  return r;
}

test("Private sessions reserve audio synchronously, keep membership alive and reconnect muted", async t => {
  const r = await soloRoom(t, { muted: false, me: { micMuted: false } });
  const originalVoice = r.voice;
  assert.equal(originalVoice.joined, true);
  assert.equal(r.live.friendActive, false);
  await act(async () => {
    assert.equal(r.live.beginFriend(), true);
    assert.equal(r.live.beginFriend(), false);
    assert.equal(r.background.at(-1)[0], "stop");
    await assert.rejects(originalVoice.toggleMute(false), /room audio/);
    assert.equal(await originalVoice.setMuted(false), false);
  });
  assert.equal(r.live.friendActive, true);
  assert.equal(r.voice.joined, false);
  assert.deepEqual(r.mic, [true]);
  assert.equal(r.live.active.roomId, "a");
  assert.equal(r.live.session.visitId, "one");
  assert.equal(r.channels.length, 1);
  assert.equal(r.reads.length, 2, "immediate solo recheck");
  await r.finish(1);
  await r.advance(5000);
  assert.equal(r.reads.length, 3, "polling stays active");
  await r.finish(2);
  assert.equal(r.live.friendActive, true);
  assert.equal(r.background.at(-1)[0], "stop");
  await assert.rejects(r.voice.toggleMute(false), /room audio/);
  await act(async () => { r.live.endFriend(); r.live.endFriend(); });
  assert.equal(r.live.friendActive, false);
  assert.equal(r.voice.joined, true);
  assert.equal(r.voice.mutedOnJoin, true);
  assert.ok(!r.mic.includes(false));
  await assert.rejects(originalVoice.toggleMute(false), /room audio/);
  assert.equal(r.channels.length, 1);
});

test("Starting requires a live, foreground, fresh and confirmed sole-self room with idle music", async t => {
  for (const options of [
    { members: [] }, { members: [{ user_id: "other" }] },
    { members: [...solo(), { user_id: "other" }] },
    { room: { is_live: false } }, { joined: false }, { remotes: [90] },
    { music: "playing" }, { music: "paused" }, { voiceError: "offline" },
  ]) {
    const r = await soloRoom(t, options);
    assert.equal(r.live.beginFriend(), false);
  }
  const r = await room(t, { members: solo() });
  await r.finish(0);
  assert.equal(r.live.beginFriend(), false, "minimized");
  await r.show();
  await r.appState("inactive");
  assert.equal(r.live.beginFriend(), false, "system dialog");
  await r.resume();
  assert.equal(r.live.beginFriend(), false, "pending resume check");
  await r.finish(1);
  r.change();
  assert.equal(r.live.beginFriend(), false, "known membership update pending");
  await r.advance(100);
  await r.advance(5100);
  await r.finish(2);
  assert.equal(r.live.beginFriend(), false, "slow reply uses request time");
  await r.advance(4900);
  await r.finish(3, new Error("offline"));
  assert.equal(r.live.beginFriend(), false);
  await r.advance(5000);
  await r.finish(4);
  await r.update({ error: "interrupted" });
  assert.equal(r.live.beginFriend(), false);
  await r.update({ error: "", busy: true });
  assert.equal(r.live.beginFriend(), false);
  await r.update({ busy: false });
  await r.begin();
});

test("Membership events immediately recheck a private room, including a join overtaking another read", async t => {
  const options = {};
  const r = await soloRoom(t, options);
  await r.begin();
  r.change();
  await r.finish(1);
  assert.equal(r.reads.length, 3, "trailing membership check runs immediately");
  await r.finish(2);
  r.change();
  assert.equal(r.reads.length, 4, "no realtime debounce while private");
  options.members = [...solo(), { user_id: "new" }];
  await r.finish(3);
  assert.equal(r.live.friendActive, false);
  assert.equal(r.voice.mutedOnJoin, true);
  assert.equal(r.live.beginFriend(), false);
  options.members = solo();
  r.change();
  await r.advance(100);
  await r.finish(4);
  assert.equal(r.live.friendActive, false, "leaving never automatically restarts a private session");
});

test("A room check failure, stalled read, realtime loss, ejection or identity change ends a private session", async t => {
  for (const reason of ["error", "stall", "channel", "heartbeat", "ejected", "renewed", "switch", "logout", "leave", "minimize", "remote", "voice error"]) {
    const options = {};
    const r = await soloRoom(t, options);
    const stale = r.live.beginFriend;
    await r.begin();
    if (reason === "error") await r.finish(1, new Error("offline"));
    if (reason === "stall") await r.advance(5000);
    if (reason === "channel") await act(async () => r.channels[0].status("CHANNEL_ERROR"));
    if (reason === "heartbeat") await r.update({ error: "retrying" });
    if (reason === "ejected") await r.update({ admitted: false });
    if (reason === "renewed") await r.update({ visitId: "two" });
    if (reason === "switch") await act(async () => r.live.enter({ roomId: "b" }));
    if (reason === "logout") { options.signOut = true; await r.update({}); }
    if (reason === "leave") await act(async () => r.live.leave());
    if (reason === "minimize") await act(async () => r.live.setVisible(false));
    if (reason === "remote") { options.remotes = [98]; await r.update({}); }
    if (reason === "voice error") { options.voiceError = "audio unavailable"; await r.update({}); }
    assert.equal(r.live.friendActive, false, reason);
    assert.equal(stale(), false, reason);
    if (reason !== "error") await r.finish(1);
    assert.equal(r.live.friendActive, false, "late completion after " + reason);
    assert.ok(!r.mic.includes(false));
  }
});

test("A transient inactive state preserves isolation; background ends it without starting background room audio", async t => {
  const r = await soloRoom(t);
  await r.begin();
  await r.finish(1);
  await r.appState("inactive");
  assert.equal(r.live.friendActive, true);
  assert.equal(r.voice.joined, false);
  await r.appState("background");
  assert.equal(r.live.friendActive, false);
  assert.equal(r.voice.joined, false);
  assert.equal(r.background.at(-1)[0], "stop");
  await r.resume();
  assert.equal(r.live.friendActive, false);
  assert.equal(r.voice.mutedOnJoin, true);
  assert.equal(r.voice.joined, true);
});

test("Permission, server grant and token work predating the reservation cannot reopen the mic after release", async t => {
  for (const stage of ["permission", "grant", "token"]) {
    let resolve;
    const pending = new Promise(done => { resolve = done; });
    const attempts = [];
    const r = await soloRoom(t, {
      permission: async () => stage === "permission" ? pending : true,
      controlRoomMic: async () => { if (stage === "grant") await pending; },
      refreshAfterMicChange: async () => { if (stage === "token") await pending; },
      setMuted: async value => { attempts.push(value); return true; },
    });
    const opening = r.voice.toggleMute(false);
    await act(async () => {});
    await r.begin();
    await r.finish(1);
    await act(async () => r.live.endFriend());
    resolve(true);
    await opening;
    assert.deepEqual(attempts, [true], stage);
    assert.equal(r.voice.mutedOnJoin, true);
  }
});

test("A late background start and an older mute failure cannot disturb a new reservation", async t => {
  let started, rejectFirst, attempts = 0;
  const start = new Promise(resolve => { started = resolve; });
  const mute = new Promise((_, reject) => { rejectFirst = reject; });
  const r = await soloRoom(t, {
    start: () => start,
    setMuted: async () => ++attempts === 1 ? mute : true,
  });
  await r.begin();
  await r.finish(1);
  await act(async () => r.live.endFriend());
  await r.begin();
  const count = r.background.length;
  await act(async () => { started(); rejectFirst(new Error("old engine")); });
  assert.ok(r.background.length > count);
  assert.equal(r.background.at(-1)[0], "stop");
  assert.equal(r.live.friendActive, true);
  assert.equal(r.voice.joined, false);
});
