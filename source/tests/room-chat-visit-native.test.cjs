const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks, timers = {}) {
  mocks['../components/PremiumArt'] = { BadgeArtwork: 'BadgeArtwork' };
  mocks['./useRoomBubbles'] = { useRoomBubbles: () => new Map() };
  mocks['../components/LevelBadge'] = { LevelBadge: 'LevelBadge' };
  mocks['../components/GifterMedal'] = require('./support/gifter-runtime.cjs')();
  if (file === 'src/room/RoomChat.tsx') mocks['./useChatLevels'] = load('src/room/useChatLevels.ts', mocks, timers);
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
  const levelCalls = [];
  const snapshot = { room: { id: "room-a", created_by: "host" }, members: [], me: {}, settings: {} };
  const supabase = {
    rpc(name, payload) {
      return { abortSignal(signal) {
        return new Promise((resolve, reject) => levelCalls.push({ name, payload, signal, resolve, reject }));
      } };
    },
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
    "./LiveRoomProvider": { useLiveRoom: () => ({ snapshot }) },
    "./RoomSurface": { IconButton: "IconButton", ink: {}, roomStyles: { row: {}, muted: {}, error: {} } },
  }, { setInterval: (fn) => { intervals.set(++tick, fn); return tick; }, clearInterval: (id) => intervals.delete(id) });
  const initial = { roomId: "room-a", visitId: "visit-a", startedAt: stamp, onPerson() {}, onReport() {} }; let props = initial;
  return {
    queries, subscriptions, auth, intervals, appListeners, snapshot, levelCalls,
    finishLevels: async (index, data, error = null) => act(async () => levelCalls[index].resolve({ data, error })),
    row: id => {
      const feed = tree.root.findByType("List").props;
      return feed.renderItem({ item: feed.data.find(m => m.id === id) }).props;
    },
    appState: async state => act(async () => { AppState.currentState = state; for (const callback of appListeners) callback(state); }),
    poll: async () => act(async () => { for (const callback of intervals.values()) callback(); }),
    get list() { return tree.root.findByType("List"); },
    get announcements() { return tree.root.findAllByProps({ accessibilityLiveRegion: "polite" }).map(n => n.props.accessibilityLabel); },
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

const member = (user_id, level = 35) => ({
  user_id, room_role: user_id === "host" ? "host" : "listener",
  profiles: { id: user_id, display_name: "Same name", level },
});
const post = (user_id, id = user_id) => ({ ...message(id), user_id });
const badges = user_id => ({ user_id, user_level: 23, host_level: 14, gifter_level: 17 });

test("only current authors get room badges, duplicate names never share a level and replies reuse the batch", async () => {
  const r = chatRuntime(), opened = [];
  r.snapshot.members = ["viewer", "host", "guest", "silent", "blocked"].map(id => member(id));
  try {
    await r.mount({ onPerson: profile => opened.push(profile) });
    assert.equal(r.levelCalls.length, 0);
    const feed = [post("guest"), post("host"), post("guest", "another"), post("blocked"), post("left")];
    await r.finish(0, feed);
    assert.deepEqual(r.levelCalls[0].payload, {
      p_room_id: "room-a", p_members: ["blocked", "guest", "host"],
    });
    assert.equal(r.levelCalls[0].name, "room_member_levels");
    assert.equal(r.row("guest").level, undefined, "wait for visibility before using any snapshot fallback");
    await r.finishLevels(0, [badges("guest"), { ...badges("host"), user_level: null }, badges("left")]);
    assert.equal(r.row("guest").level, 23);
    assert.equal(r.row("guest").gifterLevel, 17);
    assert.equal(r.row("another").level, 23);
    assert.equal(r.row("host").level, 35, "authorized snapshot fallback");
    assert.equal(r.row("host").hostLevel, 14);
    assert.equal(r.row("blocked").level, undefined, "an omitted member stays undecorated");
    assert.equal(r.row("left").level, undefined);
    r.row("host").onProfile();
    assert.equal(opened[0], r.snapshot.members[1]);
    await r.type("room draft");
    await act(async () => r.subscriptions[0].change());
    await r.finish(1, [post("guest", "third"), ...feed]);
    assert.equal(r.levelCalls.length, 1, "typing and messages from known authors reuse their levels");
    await act(async () => r.subscriptions[0].change());
    await r.finish(2, [post("silent"), ...feed]);
    assert.deepEqual(r.levelCalls[1].payload.p_members, ["silent"]);
    await r.finishLevels(1, [badges("silent")]);
    r.snapshot.members = r.snapshot.members.filter(m => m.user_id !== "guest");
    await r.update({});
    assert.equal(r.row("guest").level, undefined);
    await r.poll();
    await r.finishLevels(2, [], { message: "no longer visible" });
    assert.equal(r.row("host").level, undefined, "a refresh failure clears stale badges");
    assert.equal(r.input.props.value, "room draft");
  } finally { await r.unmount(); }
  assert.equal(r.intervals.size, 0);
});

test("chat badge reads are bounded and stopped on minimize, quiet view, account, room and visit transitions", async () => {
  const r = chatRuntime();
  const users = Array.from({ length: 42 }, (_, i) => "person-" + i);
  const feed = users.map(id => post(id));
  r.snapshot.members = [...users, "viewer", "next"].map(id => member(id));
  try {
    await r.mount();
    await r.finish(0, feed);
    assert.equal(r.levelCalls[0].payload.p_members.length, 40);
    await r.finishLevels(0, users.map(badges));
    assert.equal(r.levelCalls[1].payload.p_members.length, 2);
    await r.update({ visible: false });
    assert.equal(r.levelCalls[1].signal.aborted, true);
    assert.equal(r.row(users[0]).level, undefined);
    await r.finishLevels(1, users.map(badges));
    await r.update({ visible: true, quiet: true });
    assert.equal(r.levelCalls.length, 2);
    await r.update({ quiet: false });
    assert.equal(r.levelCalls.length, 3);
    await r.update({ visitId: "visit-b" });
    assert.equal(r.levelCalls[2].signal.aborted, true);
    await r.finishLevels(2, users.map(badges));
    assert.equal(r.levelCalls.length, 3, "new visit must never request the previous transcript's authors");
    await r.finish(2, [post(users[0])]);
    assert.equal(r.row(users[0]).level, undefined);
    r.auth.session.user.id = "next";
    await r.update({});
    assert.equal(r.levelCalls[3].signal.aborted, true);
    await r.finishLevels(3, [badges(users[0])]);
    await r.finish(3, [post(users[0])]);
    assert.equal(r.row(users[0]).level, undefined);
    await r.update({roomId:"room-b"});
    assert.equal(r.levelCalls[4].signal.aborted, true);
    await r.finish(4, [post(users[0])]);
    assert.equal(r.levelCalls.length, 5, "a mismatched room snapshot cannot supply levels");
  } finally { await r.unmount(); }
});

test("Inspecting a Gifter badge is local to this visit and only the five latest rows animate", async () => {
  const r = chatRuntime();
  r.snapshot.members = [member("viewer"), member("guest")];
  try {
    await r.mount();
    await r.finish(0, Array.from({ length: 7 }, (_, i) => post("guest", "m" + i)));
    await r.finishLevels(0, [{ ...badges("guest"), gifter_level: 42 }]);
    const rows = r.list.props.data.map(item => r.row(item.id));
    assert.deepEqual(rows.map(row => row.animateGifter), [false, false, true, true, true, true, true]);
    await r.type("keep this draft");
    assert.deepEqual(r.announcements, []);
    await act(async () => rows[0].onInspect(50));
    assert.deepEqual(r.announcements, ["Member, Gifter level 42, Twin Comets"], "the server determines the actual level");
    assert.equal(r.input.props.value, "keep this draft");
    assert.equal(r.queries.length, 1);
    assert.equal(r.levelCalls.length, 1);
    await r.update({ visitId: "visit-b" });
    assert.deepEqual(r.announcements, []);
    await act(async () => rows[0].onInspect(50));
    assert.deepEqual(r.announcements, []);
  } finally { await r.unmount(); }
});
