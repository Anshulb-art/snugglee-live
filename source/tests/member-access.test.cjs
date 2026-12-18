const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, modules, clocks = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "require", ...Object.keys(clocks), code)(
    m, m.exports, id => modules[id] ?? require(id), ...Object.values(clocks));
  return m.exports;
}

// Scope fake timers to the transpiled modules. React and the test runner use real time.
const now = Date.parse("2026-02-01T10:15:00Z");
const seen = (user_id, age = 0) => ({ user_id, last_seen_at: new Date(now - age).toISOString() });
function runtime() {
  const listeners = new Set(), channels = new Set(), timers = new Set(), calls = [];
  const AppState = {
    currentState: "active",
    addEventListener(event, callback) {
      assert.equal(event, "change");
      listeners.add(callback);
      return { remove: () => listeners.delete(callback) };
    },
  };
  function schedule(once) {
    return (callback, ms) => {
      const item = { callback, ms, once };
      timers.add(item);
      return item;
    };
  }
  const clock = {
    Date: class extends Date { static now() { return now; } },
    setTimeout: schedule(true), clearTimeout: item => timers.delete(item),
    setInterval: schedule(false), clearInterval: item => timers.delete(item),
  };
  // Allow a superseded request to return data after abort to simulate a late transport.
  function query(params) {
    return {
      select(columns) { params.columns = columns; return this; },
      in(column, ids) { Object.assign(params, { column, ids }); return this; },
      abortSignal(signal) {
        return new Promise((resolve, reject) => {
          calls.push({ ...params, signal, resolve, reject });
        });
      },
    };
  }
  const supabase = {
    from: table => query({ table }),
    rpc: (name, args) => query({ name, args }),
    channel(name) {
      return {
        name,
        on(event, options, trigger) { Object.assign(this, { event, options, trigger }); return this; },
        subscribe() { channels.add(this); return this; },
      };
    },
    removeChannel: channel => channels.delete(channel),
  };
  const modules = { "react-native": { AppState }, "../services/supabase": { supabase } };
  modules["../room/api"] = load("src/room/api.ts", modules, clock);
  return {
    ...load("src/hooks/useAccountStatus.ts", modules, clock),
    ...load("src/hooks/useOnlineUsers.ts", modules, clock),
    channels, calls, timers, listeners,
    change: state => act(async () => {
      AppState.currentState = state;
      for (const listener of listeners) listener(state);
    }),
    tick: ms => act(async () => {
      for (const item of [...timers]) {
        if (item.ms !== ms) continue;
        if (item.once) timers.delete(item);
        item.callback();
      }
    }),
    answer: (i, data, error = null) => act(async () => { calls[i].resolve({ data, error }); }),
    fail: i => act(async () => { calls[i].reject(new Error("network down")); }),
  };
}

async function probe(t, useHook, input) {
  let tree;
  const renders = [];
  function Probe({ value }) { renders.push(useHook(value)); return null; }
  const ui = value => React.createElement(Probe, { value });
  await act(async () => { tree = create(ui(input)); });
  const unmount = async () => {
    if (tree) await act(async () => { tree.unmount(); tree = null; });
  };
  t.after(unmount);
  return {
    get value() { return renders.at(-1); }, renders, unmount,
    switchTo: value => act(async () => { tree.update(ui(value)); }),
  };
}

test("account checks isolate the very first render after switching, including a late previous suspension", async t => {
  const r = runtime(), p = await probe(t, r.useAccountStatus, "first");
  assert.equal(p.value.status, "checking");
  assert.deepEqual([r.calls[0].name, r.calls[0].args], ["live_account_state", {}]);
  const first = [...r.channels][0];
  assert.equal(first.options.table, "live_account_versions");
  assert.equal(first.options.filter, "user_id=eq.first");
  await r.answer(0, { status: "suspended", reason: "first only" });
  assert.equal(p.value.reason, "first only");
  await act(async () => { first.trigger(); });
  const cut = p.renders.length;
  await p.switchTo("second");
  assert.equal(p.renders[cut].status, "checking");
  assert.equal(r.channels.has(first), false);
  assert.equal([...r.channels][0].options.filter, "user_id=eq.second");
  await r.answer(2, { status: "active", reason: "obsolete" });
  await r.answer(1, { status: "suspended", reason: "stale" });
  assert.equal(p.value.status, "active");
  assert.ok(p.renders.slice(cut).every(state => state.reason === undefined));
  await p.switchTo(undefined);
  assert.equal(r.calls.length, 3);
  assert.equal(r.channels.size + r.listeners.size + r.timers.size, 0);
});

test("failed, malformed and unknown responses cannot grant initial access, retry recovers", async t => {
  const r = runtime(), p = await probe(t, r.useAccountStatus, "member");
  await r.fail(0);
  assert.equal(p.value.status, "unavailable");
  await act(async () => { p.value.retry(); });
  await r.answer(1, { status: " ", reason: "bad row" });
  assert.equal(p.value.status, "unavailable");
  assert.equal(p.value.reason, undefined);
  await r.tick(15000);
  await r.answer(2, { status: "deletion_pending", startsAt: "invalid", expiresAt: 123 });
  assert.equal(p.value.status, "restricted");
  assert.equal(p.value.startsAt, undefined);
  assert.equal(p.value.expiresAt, undefined);
  await act(async () => { p.value.retry(); });
  await r.answer(3, { status: "active" });
  assert.equal(p.value.status, "active");
  await r.tick(15000);
  await r.fail(4);
  assert.equal(p.value.status, "active", "transient failure should not tear down an admitted call");
});

test("foreground and realtime rechecks coalesce, retain a suspension through errors and require confirmed release", async t => {
  const r = runtime(), p = await probe(t, r.useAccountStatus, "member");
  await r.answer(0, { status: "suspended", reason: "  Case 42  ", expiresAt: "2025-01-01T00:00:00Z" });
  assert.equal(p.value.reason, "Case 42");
  await r.change("background");
  await r.tick(15000);
  assert.equal(r.calls.length, 1);
  await r.change("active");
  await r.answer(1, null, { message: "temporarily unreachable" });
  assert.equal(p.value.status, "suspended");
  await r.tick(15000);
  const channel = [...r.channels][0];
  await act(async () => { channel.trigger(); channel.trigger(); });
  assert.equal(r.calls.length, 3);
  const cut = p.renders.length;
  await r.answer(2, { status: "active" });
  assert.equal(r.calls.length, 4);
  assert.equal(p.value.status, "suspended");
  await r.answer(3, { status: "suspended", reason: "New decision" });
  assert.ok(p.renders.slice(cut).every(state => state.status === "suspended"));
  await act(async () => { channel.trigger(); });
  await r.answer(4, { status: "active" });
  assert.equal(p.value.status, "active");
  assert.equal(p.value.reason, undefined);
  await p.unmount();
  assert.equal(r.channels.size + r.listeners.size + r.timers.size, 0);
});

test("presence only classifies visible timestamps, keeps missing rows unknown and batches duplicate IDs", async t => {
  const r = runtime(), p = await probe(t, r.useOnlineUsers, ["hidden", "stale", "fresh", "bad", undefined, "fresh"]);
  const { table, columns, column, ids } = r.calls[0];
  assert.deepEqual([table, columns, column, ids],
    ["visible_user_presence", "user_id,last_seen_at", "user_id", ["bad", "fresh", "hidden", "stale"]]);
  await r.answer(0, [seen("fresh", 119999), seen("stale", 120000), { user_id: "bad", last_seen_at: "invalid" }]);
  assert.deepEqual([...p.value], ["fresh"]);
  assert.deepEqual([...p.value.offline], ["stale"]);
  await p.switchTo(["stale", "bad", "fresh", "hidden"]);
  assert.equal(r.calls.length, 1);
  await r.tick(30000);
  await r.answer(1, [seen("fresh")], { message: "not available" });
  assert.equal(p.value.size + p.value.offline.size, 0);
});

test("switching targets cancels older reads, including a quick return to a previously visible person", async t => {
  const r = runtime(), p = await probe(t, r.useOnlineUsers, ["a"]);
  await r.answer(0, [seen("a")]);
  assert.ok(p.value.has("a"));
  await p.switchTo(["b"]);
  assert.equal(p.value.size, 0);
  await p.switchTo(["a"]);
  assert.equal(r.calls[1].signal.aborted, true);
  assert.equal(p.value.size, 0, "the previous sample must not reappear before a new visibility check");
  await r.answer(2, [seen("a", 200000)]);
  await r.answer(1, [seen("b")]);
  assert.equal(p.value.size, 0);
  assert.deepEqual([...p.value.offline], ["a"]);
  await p.switchTo([]);
  assert.equal(p.value.offline.size, 0);
  assert.equal(r.listeners.size + r.timers.size, 0);
});

test("background clears presence and stops polling, foreground refreshes, late and timed-out reads are ignored", async t => {
  const r = runtime(), p = await probe(t, r.useOnlineUsers, ["a"]);
  await r.answer(0, [seen("a")]);
  await r.tick(30000);
  await r.change("background");
  assert.equal(r.calls[1].signal.aborted, true);
  assert.equal(p.value.size, 0);
  await r.tick(30000);
  assert.equal(r.calls.length, 2);
  await r.change("active");
  await r.answer(2, [seen("a", 121000)]);
  await r.answer(1, [seen("a")]);
  assert.ok(p.value.offline.has("a"));
  await r.tick(30000);
  await r.tick(12000);
  assert.equal(r.calls[3].signal.aborted, true);
  await r.answer(3, [seen("a")]);
  assert.equal(p.value.size + p.value.offline.size, 0);
  await r.tick(30000);
  await r.fail(4);
  assert.equal(p.value.size + p.value.offline.size, 0);
  await p.unmount();
  assert.equal(r.listeners.size + r.timers.size, 0);
});

test("restricted view leaves minimized voice, distinguishes unknown and indefinite access, and retains review and exit controls", async t => {
  const events = [];
  const leave = () => events.push("leave");
  const { RestrictedAccountScreen } = load("src/screens/RestrictedAccountScreen.tsx", {
    "react-native": { View: "View", Text: "Text" },
    "@react-navigation/native": { useNavigation: () => ({ navigate: route => events.push(route) }) },
    "lucide-react-native": { CloudOff: "CloudOff", LockKeyhole: "Lock", Timer: "Timer" },
    "../components/ScreenKit": { Button: "Button", Page: "Page" },
    "../context/AuthContext": { useAuth: () => ({ signOut: async () => { events.push("sign-out"); } }) },
    "../room/LiveRoomProvider": { useLiveRoom: () => ({ leave }) },
    "../theme/appearance": { useAppTheme: () => ({ colors: {} }) },
  });
  const screen = state => React.createElement(RestrictedAccountScreen, {
    account: { ...state, retry: () => events.push("retry") },
  });
  let tree;
  await act(async () => { tree = create(screen({ status: "unavailable" })); });
  t.after(async () => { await act(async () => { tree.unmount(); }); });
  const title = () => tree.root.findByProps({ accessibilityRole: "alert" }).props.children;
  const press = name => act(async () => { tree.root.findByProps({ title: name }).props.onPress(); });
  assert.match(title(), /check account access/i);
  assert.deepEqual(events, ["leave"]);
  await press("Try again");
  await act(async () => { tree.update(screen({ status: "suspended", reason: "Review pending" })); });
  assert.match(title(), /access restricted/i);
  assert.match(JSON.stringify(tree.toJSON()), /Review pending/);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Scheduled end|temporarily/);
  await act(async () => { tree.update(screen({
    status: "suspended", startsAt: "2026-02-01T10:00:00Z", expiresAt: "2026-02-01T11:00:00Z",
  })); });
  assert.match(title(), /temporarily suspended/i);
  assert.match(JSON.stringify(tree.toJSON()), /Scheduled end/);
  assert.match(JSON.stringify(tree.toJSON()), /Started/);
  await press("Check access again");
  await press("Contact support");
  await press("Continue account deletion");
  await press("Sign out");
  await act(async () => { tree.root.findByType("Page").props.onBack(); });
  assert.deepEqual(events, ["leave", "retry", "retry", "Support", "DeleteAccount", "sign-out", "sign-out"]);
});

test("restricted access exits a minimized call once, preserves support, distinguishes a connection issue", async t => {
  const calls = [];
  const leave = () => calls.push("leave");
  const { RestrictedAccountScreen } = load("src/screens/RestrictedAccountScreen.tsx", {
    "react-native": { Text: "Text", View: "View" },
    "@react-navigation/native": { useNavigation: () => ({ navigate: name => calls.push(name) }) },
    "lucide-react-native": { CloudOff: "CloudOff", Timer: "Timer", LockKeyhole: "LockKeyhole" },
    "../components/ScreenKit": { Button: "Button", Page: "Page" },
    "../context/AuthContext": { useAuth: () => ({ signOut: () => calls.push("exit") }) },
    "../room/LiveRoomProvider": { useLiveRoom: () => ({ leave }) },
    "../theme/appearance": { useAppTheme: () => ({ colors: {} }) },
  });
  const view = account => React.createElement(RestrictedAccountScreen, {account: {...account, retry: () => calls.push("retry")}});
  let tree;
  await act(() => { tree = create(view({status:"unavailable"})); });
  t.after(() => act(async () => tree.unmount()));
  const text = () => tree.root.findAllByType("Text").map(n => n.children.join("")).join(" ");
  const press = name => tree.root.findAllByType("Button").find(n => n.props.title === name).props.onPress();
  assert.match(text(), /status is unknown/);
  assert.doesNotMatch(text(), /suspended/);
  press("Try again");
  await act(() => tree.update(view({status:"suspended",reason:"Review underway",expiresAt:"2026-03-01T10:00:00Z"})));
  assert.match(text(), /temporarily suspended.*Review underway.*Scheduled end/);
  press("Contact support");
  press("Continue account deletion");
  press("Sign out");
  assert.deepEqual(calls, ["leave","retry","Support","DeleteAccount","exit"]);
});
