const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, mocks) {
  const script = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function("exports", "require", script)(exports, (id) => mocks[id] ?? require(id));
  return exports;
}

const people = ["Ada", "Bibi", "Cai", "Dani", "Elio"];
const scores = people.map((name, i) => ({ user_id: name, points: 100 - i }));
const supporters = scores.map((s) => ({ ...s, display_name: s.user_id, coins: s.points }));

async function mount(t, { room = false, quiet = false, focused = true, viewer = "viewer", respond } = {}) {
  const requests = [], actions = [];
  const snapshot = { room: { id: "sky" }, members: [{ user_id: "Bibi", profiles: { verified: true } }] };
  function query(table, params) {
    const builder = {
      select(columns) { this.columns = columns; return this; },
      order(column) { (this.orders ??= []).push(column); return this; },
      gt(column, min) { this.filter = [column, min]; return this; },
      limit(count) { this.count = count; return this; },
      in(field, values) { this.ids = values; return this; },
      abortSignal(signal) {
        const request = { ...this, table, params, signal };
        requests.push(request);
        if (table === "profiles") {
          return Promise.resolve({ data: this.ids.slice().reverse().map((id) => ({ id, display_name: id, verified: id === "Bibi" })) });
        }
        return respond ? respond(request) : Promise.resolve({ data: room ? { rows: supporters } : scores });
      },
    };
    return builder;
  }
  const mocks = {
    "react-native": {
      View: "View", Pressable: "Press", Text: "Text", Image: "Image", ActivityIndicator: "Spinner",
      useWindowDimensions: () => ({ width: 360, height: 740, fontScale: 1 }),
      StyleSheet: { create: (s) => s, absoluteFill: {}, hairlineWidth: 0.5 },
      FlatList: ({ data, ListHeaderComponent, renderItem }) => React.createElement("List", null,
        ListHeaderComponent, ...data.map((item, index) => renderItem({ item, index }))),
    },
    "react-native-svg": { __esModule: true, default: "Svg", Defs: "Defs", Path: "Path", Stop: "Stop",
      LinearGradient: "Linear", RadialGradient: "Radial", Ellipse: "Ellipse" },
    "expo-linear-gradient": { LinearGradient: "Gradient" },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "@react-navigation/native": { useIsFocused: () => focused },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 24, left: 0, right: 0, bottom: 20 }) },
    "lucide-react-native": { ArrowLeft: "Back", RefreshCw: "Refresh", Trophy: "Trophy", ChevronRight: "Arrow" },
    "../theme/appearance": { useAppTheme: () => ({ colors: {} }) },
    "../services/supabase": { supabase: { from: query, rpc: query } },
    "../context/AuthContext": { useAuth: () => ({ session: { user: { id: viewer } } }) },
    "../components/Avatar": { Avatar: "Avatar" },
    "./HonorPortrait": { HonorPortrait: "Crest" },
    "../../assets/room-scenes/skyloft.jpg": 1,
    "./LiveRoomProvider": { useLiveRoom: () => ({ snapshot }) },
    "./RoomSurface": { roomStyles: {} },
    "./RoomTone": { useRoomTone: () => ({ key: quiet ? "quiet" : "skyloft" }) },
  };
  mocks["../components/RankingPodium"] = load("src/components/RankingPodium.tsx", mocks);
  const component = room ? load("src/room/ContributionPanel.tsx", mocks).ContributionPanel
    : load("src/screens/RankingsScreen.tsx", mocks).RankingsScreen;
  const props = { navigation: { navigate: (...args) => actions.push(args) }, onPerson: (p) => actions.push(p.user_id) };
  let tree;
  await act(async () => { tree = create(React.createElement(component, props)); });
  t.after(() => act(async () => tree.unmount()));
  const button = (label) => tree.root.findByProps({ accessibilityLabel: label }).props;
  return { requests, actions, tree, button,
    press: (label) => act(async () => button(label).onPress()),
    crests: () => tree.root.findAllByType("Crest").map((node) => [node.props.rank, node.props.name]),
    ranks: () => tree.root.findAllByType("Press").map((n) => n.props.accessibilityLabel).filter((label) => label?.startsWith("Rank ")),
  };
}

test("Rankings preserve point order through a shuffled profile response, center the winner and start the list at four", async (t) => {
  const r = await mount(t);
  const q = r.requests[0];
  assert.equal(q.columns, "user_id,points:user_points");
  assert.deepEqual(q.orders, ["user_points", "user_id"]);
  assert.deepEqual(q.filter, ["user_points", 0]);
  assert.equal(q.count, 50);
  assert.deepEqual(r.crests(), [[2, "Bibi"], [1, "Ada"], [3, "Cai"]]);
  assert.equal(r.ranks().length, 5);
  assert.equal(r.ranks()[3], "Rank 4, Dani, 97 points");
  await r.press("Rank 2, Bibi, verified, 99 points");
  await r.press("Rank 4, Dani, 97 points");
  assert.deepEqual(r.actions, [["MemberProfile", { userId: "Bibi" }], ["MemberProfile", { userId: "Dani" }]]);
});

test("Switching tracks aborts stale work and late results cannot replace the selected score", async (t) => {
  let late;
  const r = await mount(t, { respond: (q) => q.columns.endsWith("user_points") ? new Promise((resolve) => { late = resolve; })
    : { data: scores.slice(1, 3) } });
  assert.equal(r.tree.root.findAllByType("Spinner").length, 1);
  await r.press("Hosts");
  assert.equal(r.requests[0].signal.aborted, true);
  assert.equal(r.requests[1].columns, "user_id,points:host_points");
  await act(async () => late({ data: scores }));
  assert.deepEqual(r.crests(), [[2, "Cai"], [1, "Bibi"]]);
  assert.equal(r.requests.filter((q) => q.table === "profiles").length, 1);
});

test("An account-only response shows personal progress without a misleading first place", async (t) => {
  const r = await mount(t, { viewer: "Ada", respond: () => ({ data: [scores[0]] }) });
  assert.deepEqual(r.crests(), []);
  assert.equal(r.tree.root.findByProps({ children: "Your points" }).type, "Text");
});

test("A failed read can be retried and an empty track does not invent champions", async (t) => {
  let failure = true;
  const r = await mount(t, { respond: () => failure ? { error: new Error("offline") } : { data: [] } });
  failure = false;
  await r.press("Retry");
  await r.press("Gifters");
  assert.equal(r.requests.at(-1).columns, "user_id,points:gifter_points");
  assert.deepEqual(r.crests(), []);
  assert.equal(r.tree.root.findByProps({ children: "No scores to show yet" }).type, "Text");
});

test("Room supporters respect server periods and allow opening only people currently in the room", async (t) => {
  const r = await mount(t, { room: true });
  assert.deepEqual(r.crests(), [[2, "Bibi"], [1, "Ada"], [3, "Cai"]]);
  assert.equal(r.ranks().length, 5);
  assert.equal(r.button("Rank 1, Ada, 100 coins").disabled, true);
  await r.press("Rank 2, Bibi, verified, 99 coins");
  assert.deepEqual(r.actions, ["Bibi"]);
  await r.press("This week");
  await r.press("All time");
  assert.ok(r.requests.every((q) => q.table === "room_contribution_ranking" && q.params.p_room === "sky"));
  assert.deepEqual(r.requests.map((q) => q.params.p_period), ["day", "week", "all"]);
});

test("Quiet mode keeps the complete ranked supporter list without animated crests", async (t) => {
  const r = await mount(t, { room: true, quiet: true });
  assert.deepEqual(r.crests(), []);
  assert.deepEqual(r.ranks().map((label) => label.slice(0, 6)), ["Rank 1", "Rank 2", "Rank 3", "Rank 4", "Rank 5"]);
});

test("Navigating away leaves all three portraits still", async (t) => {
  const r = await mount(t, { focused: false });
  assert.equal(r.crests().length, 3);
  assert.ok(r.tree.root.findAllByType("Crest").every((node) => node.props.still));
});
