const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks, timers = {}) {
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../", file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("module", "exports", "require", "setInterval", "clearInterval", "setTimeout", "clearTimeout", code)(mod, mod.exports, (id) => mocks[id.endsWith('/VoiceIcons') ? 'lucide-react-native' : id] ?? require(id), timers.setInterval ?? (() => 1), timers.clearInterval ?? (() => {}), timers.setTimeout ?? setTimeout, timers.clearTimeout ?? clearTimeout);
  return mod.exports;
}
const stamp = "2026-10-17T11:00:00.000Z";
const message = (id, at = stamp) => ({ id, user_id: "member", body: id, created_at: at, profiles: { display_name: "Member" } });
function chatRuntime() {
  const queries = [], subscriptions = [], intervals = new Map(); let tick = 0, tree;
  const appListeners = new Set();
  const AppState = { currentState: "active", addEventListener(_event, callback) { appListeners.add(callback); return { remove: () => appListeners.delete(callback) }; } };
  const auth = { session: { user: { id: "viewer" } } };
  const supabase = {
    from(table) {
      const query = { table, filters: [] };
      const builder = new Proxy({}, { get(_, method) {
        if (method === "then") return (resolve, reject) => new Promise((finish) => { queries.push({ ...query, resolve: finish }); }).then(resolve, reject);
        return (...args) => { query.filters.push([method, ...args]); return builder; };
      } });
      return builder;
    },
    channel() { const entry = {}; const builder = { on(_kind, _filter, callback) { entry.change = callback; return builder; }, subscribe(callback) { entry.status = callback; subscriptions.push(entry); return builder; } }; return builder; },
    removeChannel: async () => {},
  };
  const FlatList = React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ scrollToEnd() {} })); return React.createElement("List", props); });
  const mod = load("src/room/RoomChat.tsx", {
    "../components/Avatar": {Avatar:"Avatar"},
    "./RoomReactions": { ListenerReactions: () => null, ReactionPicker: () => null, pipStickerFor: () => null, RoomReactionsProvider: ({ children }) => children },
    "react-native": { AppState, Alert: { alert() {} }, View: "View", FlatList, Pressable: "Button", Text: "Text", TextInput: "Input", Platform: { OS: "android" } },
    "lucide-react-native": { Send: "Send", X: "X" },
    "../services/supabase": { supabase }, "../context/AuthContext": { useAuth: () => auth },
    "../hooks/useRoomTranslation": { useRoomTranslation: () => ({ text: () => "", translate: async () => {} }) },
    "./LiveRoomProvider": { useLiveRoom: () => ({ snapshot: { members: [], me: {}, settings: {} } }) },
    "./RoomSurface": { IconButton: "IconButton", ink: {}, roomStyles: { row: {}, muted: {}, error: {} } },
  }, { setInterval: (fn) => { intervals.set(++tick, fn); return tick; }, clearInterval: (id) => intervals.delete(id) });
  const initial = { roomId: "room-a", visitId: "visit-a", startedAt: stamp, onPerson() {}, onReport() {} }; let props = initial;
  return {
    queries, subscriptions, auth, intervals, appListeners,
    appState: async state => act(async () => { AppState.currentState = state; for (const callback of appListeners) callback(state); }),
    poll: async () => act(async () => { for (const callback of intervals.values()) callback(); }),
    get list() { return tree.root.findByType("List"); },
    get input() { return tree.root.findByType("Input"); },
    get send() { return tree.root.findAllByType("IconButton").find((button) => button.props.label === "Send message"); },
    mount: async (patch = {}) => act(async () => { props = { ...initial, ...patch }; tree = create(React.createElement(mod.RoomChat, props)); }),
    update: async (patch) => act(async () => { props = { ...props, ...patch }; tree.update(React.createElement(mod.RoomChat, props)); }),
    finish: async (index, data = [], error = null) => act(async () => queries[index].resolve({ data, error })),
    type: async (text) => act(async () => tree.root.findByType("Input").props.onChangeText(text)),
    sendMessage: async () => act(async () => { tree.root.findAllByType("IconButton").find((b) => b.props.label === "Send message").props.onPress(); }),
    unmount: async () => act(async () => tree.unmount()),
  };
}

test("room chat reads only this server visit and keeps the latest messages above the composer", async () => {
  const r = chatRuntime(); await r.mount();
  assert.deepEqual(r.queries[0].filters.find(([name]) => name === "gte"), ["gte", "created_at", stamp]);
  assert.deepEqual(r.queries[0].filters.find(([name]) => name === "eq"), ["eq", "room_id", "room-a"]);
  await r.finish(0, [message("newer", "2026-10-17T11:02:00Z"), message("boundary"), message("old", "2026-10-17T10:59:59Z")]);
  assert.deepEqual(r.list.props.data.map((m) => m.id), ["boundary", "newer"]);
  assert.equal(r.list.props.contentContainerStyle.justifyContent, "flex-end");
  assert.equal(r.list.props.style.width, "100%");
  await r.unmount(); assert.equal(r.intervals.size, 0);
});

test("a new room or visit clears the transcript and draft while stale queries cannot restore them", async () => {
  const r = chatRuntime(); await r.mount(); await r.type("unsent previous visit");
  await r.update({ roomId: "room-b", visitId: "visit-b", startedAt: "2026-10-17T12:00:00Z" });
  assert.equal(r.input.props.value, ""); assert.deepEqual(r.list.props.data, []);
  await r.finish(0, [message("late old room")]); assert.deepEqual(r.list.props.data, []);
  await r.finish(1, [message("new room", "2026-10-17T12:00:01Z")]);
  assert.deepEqual(r.list.props.data.map((m) => m.id), ["new room"]);
  await r.update({ visitId: "visit-c", startedAt: "2026-10-17T13:00:00Z" });
  assert.deepEqual(r.list.props.data, []); await r.unmount();
});

test("realtime changes during a request trigger a follow-up fetch instead of waiting for polling", async () => {
  const r = chatRuntime(); await r.mount();
  await act(async () => { r.subscriptions[0].change(); r.subscriptions[0].change(); });
  assert.equal(r.queries.length, 1);
  await r.finish(0, [message("first")]); assert.equal(r.queries.length, 2);
  await r.finish(1, [message("latest"), message("first")]);
  assert.deepEqual(r.list.props.data.map((m) => m.id), ["first", "latest"]);
  await r.unmount();
});

test("a successful send refreshes immediately and a late send cannot clear another visit's draft", async () => {
  const r = chatRuntime(); await r.mount(); await r.finish(0);
  await r.type("hello"); await r.sendMessage(); assert.equal(r.queries[1].table, "room_messages");
  assert.equal(r.queries[1].filters[0][0], "insert");
  await r.finish(1, null); assert.equal(r.input.props.value, "");
  assert.equal(r.queries.length, 3, "the inserted message is fetched immediately");
  await r.finish(2, [message("hello")]);
  await r.type("old request"); await r.sendMessage();
  await r.update({ visitId: "new-visit", startedAt: "2026-10-17T13:00:00Z" });
  await r.type("keep this new draft"); await r.finish(3, null);
  assert.equal(r.input.props.value, "keep this new draft");
  await r.unmount();
});

test("room chat waits for a verified visit boundary without requesting historical messages", async () => {
  const r = chatRuntime(); await r.mount({ startedAt: null });
  assert.equal(r.queries.length, 0); assert.equal(r.input.props.editable, false);
  await r.update({ startedAt: stamp }); assert.equal(r.queries.length, 1);
  await r.unmount();
});

test("the visit lookup uses the owned visit row and drops a previous account's late response", async () => {
  const queries = [], intervals = new Map(); let probe, tree, timerId = 0;
  const supabase = { from(table) { const filters = []; const builder = new Proxy({}, { get(_, method) {
    if (method === "maybeSingle") return () => new Promise((resolve) => queries.push({ table, filters, resolve }));
    return (...args) => { filters.push([method, ...args]); return builder; };
  } }); return builder; } };
  const { useRoomVisitStart } = load("src/room/useRoomVisitStart.ts", { "../services/supabase": { supabase } }, {
    setInterval(fn) { intervals.set(++timerId, fn); return timerId; }, clearInterval(id) { intervals.delete(id); },
  });
  function Probe({ user = "viewer", visit = "visit-a" }) { probe = useRoomVisitStart("room", user, visit); return null; }
  await act(async () => { tree = create(React.createElement(Probe)); });
  assert.equal(queries[0].table, "room_visits");
  assert.deepEqual(queries[0].filters.filter(([name]) => name === "eq"), [["eq", "id", "visit-a"], ["eq", "room_id", "room"], ["eq", "user_id", "viewer"]]);
  await act(async () => { tree.update(React.createElement(Probe, { user: "other", visit: "visit-b" })); });
  await act(async () => queries[0].resolve({ data: { started_at: stamp } })); assert.equal(probe.startedAt, null);
  await act(async () => queries[1].resolve({ data: { started_at: "2026-10-17T14:00:00Z" } }));
  assert.equal(probe.startedAt, "2026-10-17T14:00:00Z");
  await act(async () => { for (const retry of intervals.values()) retry(); });
  assert.equal(queries.length, 2, "successful visit lookups are cached for that mounted visit");
  await act(async () => tree.unmount()); assert.equal(intervals.size, 0);
});


test("background and minimized chat pauses reads, preserving its draft and catching up on return", async () => {
  const r = chatRuntime();
  try {
    await r.mount(); await r.finish(0, [message("first")]); await r.type("keep my draft");
    await r.appState("background"); await r.poll();
    await act(async () => r.subscriptions[0].change());
    assert.equal(r.queries.length, 1, "neither polling nor realtime events fetch while backgrounded");
    assert.equal(r.input.props.value, "keep my draft");
    await r.appState("active"); assert.equal(r.queries.length, 2);
    await r.finish(1, [message("latest")]);
    await r.update({ visible: false }); await r.poll();
    await act(async () => r.subscriptions[0].change());
    assert.equal(r.queries.length, 2);
    assert.deepEqual(r.list.props.data.map(x => x.id), ["latest"]);
    await r.update({ visible: true }); assert.equal(r.queries.length, 3);
    assert.equal(r.input.props.value, "keep my draft");
    await r.finish(2, [message("return")]);
  } finally { await r.unmount(); }
  assert.equal(r.appListeners.size, 0);
});

test("a backgrounded in-flight chat response is discarded and resume queues only one catchup", async () => {
  const r = chatRuntime();
  try {
    await r.mount(); await r.appState("background");
    const signal = r.queries[0].filters.find(([name]) => name === "abortSignal")[1];
    assert.equal(signal.aborted, true);
    await r.appState("active"); await r.poll(); await r.poll();
    assert.equal(r.queries.length, 1, "the prior read must settle before a replacement starts");
    await r.finish(0, [message("stale response")]);
    assert.deepEqual(r.list.props.data, []);
    assert.equal(r.queries.length, 2);
    await r.finish(1, [message("caught up")]);
    assert.deepEqual(r.list.props.data.map(x => x.id), ["caught up"]);
    assert.equal(r.queries.length, 2);
  } finally { await r.unmount(); }
});
