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
    mic = [];
  const setTimer = (fn, ms, repeat = false) => {
    timers.set(++id, { fn, ms, at: now + ms, repeat });
    return id;
  };
  const clear = (key) => timers.delete(key);
  const appState = {
    addEventListener(event, fn) {
      assert.equal(event, "change");
      foreground.add(fn);
      return { remove: () => foreground.delete(fn) };
    },
  };
  const backgroundAudio = {
    start: async () => {},
    stop() {},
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
    "../context/AuthContext": { useAuth: () => ({ session: { user: { id: "me" } } }) },
    "../hooks/useRoomSession": { useRoomSession: () => session },
    "../services/supabase": { supabase },
    "../services/mic": { controlRoomMic: options.controlRoomMic || (() => new Promise((resolve) => mic.push(resolve))) },
    "../hooks/useRoomVoiceEngine": {
      useRoomVoiceEngine: (_roomId,ready,mutedOnJoin) => ({
        joined: options.joined !== false && ready,
        muted: options.muted ?? true,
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
        for (const fn of foreground) fn("active");
      });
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
            room: { id: read.room, room_id: 23, is_live: true, name },
            me: { micMuted: true, canPublish: true, ...options.me },
            members: [],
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
