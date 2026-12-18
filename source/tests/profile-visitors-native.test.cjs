const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const React = require("react");
const Renderer = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const person = (n = 1) => ({ id: "visitor" + n, display_name: "Visitor " + n, public_id: 20000 + n, username: "visitor" + n, avatar_url: null });
function fixture(respond, contacts) {
  const state = { uid: "owner" }, calls = [], navigations = [];
  const supabase = {
    rpc: async (name, args) => { calls.push({ name, args }); return respond ? respond(name, args, state.uid) : { data: { locked: false, people: [person()] }, error: null }; },
    from: (table) => {
      const query = new Proxy({}, { get: (_, key) => key === "then" ? (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject) : (...args) => { calls.push({ table, method: key, args }); return query; } });
      return query;
    },
  };
  const modules = {
    "../friend/FriendContacts":require("./ai-contacts-fixture.cjs")({initial:contacts}).api,
    "../theme/appearance":require("./appearance-fixture.cjs"),
    react: React,
    "react-native": { ActivityIndicator: "ActivityIndicator", Pressable: "Pressable", Text: "Text", View: "View" },
    "@react-navigation/native": { useFocusEffect: callback => React.useEffect(callback, [callback]) },
    "../context/AuthContext": { useAuth: () => ({ session: state.uid ? { user: { id: state.uid } } : null }) },
    "../services/supabase": { supabase },
    "../components/ScreenKit": Object.fromEntries(["Page", "Button", "Notice"].map(name => [name, name])),
    "../components/Avatar": { Avatar: "Avatar" },
    "../components/OnlineDot": { OnlineDot: "OnlineDot" },
    "../components/OfficialTag": { OfficialTag: "OfficialTag", isOfficialIdentity: () => false },
    "../theme/clean": { clean: {} },
    "../hooks/useOnlineUsers": { useOnlineUsers: () => new Set() },
  };
  function load(file) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, {
      exports, console, Set, Date, Promise,
      require: name => name === "../services/profileRequests" ? load("src/services/profileRequests.ts") : modules[name] ?? {},
    });
    return exports;
  }
  const Screen = load("src/screens/SocialListScreen.tsx").SocialListScreen;
  const props = kind => ({ route: { params: { kind } }, navigation: { goBack() {}, navigate: (...args) => navigations.push(args) } });
  return { Screen, props, state, calls, navigations };
}
const labels = tree => tree.root.findAllByType("Notice").map(node => node.props.text).join("|");
const visible = tree => tree.root.findAllByType("Text").flatMap(node => node.children).filter(value => typeof value === "string").join("|");
async function render(f, kind = "visitors") {
  let tree;
  await Renderer.act(async () => { tree = Renderer.create(React.createElement(f.Screen, f.props(kind))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  return tree;
}
test("visitor list asks only for own identities and opens the selected profile", async () => {
  const f = fixture(), tree = await render(f);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0])), { name: "profile_visitors", args: { p_action: "list", p_target: null, p_page: 0 } });
  assert.match(visible(tree), /Visitor 1/);
  await Renderer.act(async () => tree.root.findByProps({ accessibilityLabel: "View Visitor 1 profile" }).props.onPress());
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations[0])), ["MemberProfile", { userId: "visitor1" }]);
  await Renderer.act(async () => tree.unmount());
});
test("locked visitor response never renders identities and server errors remain retryable", async () => {
  let failure = false;
  const f = fixture(async () => failure ? { data: null, error: { code: "42501", message: "Permission denied" } } : { data: { locked: true, people: [person()] }, error: null });
  const tree = await render(f);
  assert.match(labels(tree), /VIP III or Aristocracy III/);
  assert.doesNotMatch(visible(tree), /Visitor 1/);
  await Renderer.act(async () => tree.root.findByProps({ title: "Explore VIP" }).props.onPress());
  assert.equal(f.navigations[0][0], "VIP");
  failure = true;
  await Renderer.act(async () => {
    tree.update(React.createElement(f.Screen, f.props("friends")));
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
  await Renderer.act(async () => {
    tree.update(React.createElement(f.Screen, f.props("visitors")));
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
  assert.match(labels(tree), /Could not load your visitors/);
  assert.doesNotMatch(labels(tree), /VIP III/);
  assert.equal(tree.root.findAllByProps({ title: "Retry" }).length > 0, true);
  await Renderer.act(async () => tree.unmount());
});
test("visitor pagination restarts for a different list and signed-in account", async () => {
  const f = fixture(async (_name, args) => ({ data: { locked: false, people: args.p_page === 0 ? Array.from({ length: 25 }, (_, i) => person(i + 1)) : [person(26)] }, error: null }));
  const tree = await render(f);
  await Renderer.act(async () => { tree.root.findByProps({ title: "Next" }).props.onPress(); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.equal(f.calls.at(-1).args.p_page, 1);
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, f.props("followers"))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.deepEqual(f.calls.findLast(call => call.method === "range").args, [0, 24]);
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, f.props("visitors"))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.equal(f.calls.at(-1).args.p_page, 0);
  // Another account must also start at zero.
  f.state.uid = "another-owner";
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, f.props("visitors"))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.equal(f.calls.at(-1).args.p_page, 0);
  await Renderer.act(async () => tree.unmount());
});
test("late results cannot reveal the previous account's visitors", async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const f = fixture(async (_name, _args, uid) => uid === "owner" ? held : { data: { locked: false, people: [person(2)] }, error: null });
  const tree = await render(f);
  f.state.uid = "another-owner";
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, f.props("visitors"))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  await Renderer.act(async () => { release({ data: { locked: false, people: [person(1)] }, error: null }); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.match(visible(tree), /Visitor 2/);
  assert.doesNotMatch(visible(tree), /Visitor 1/);
  f.state.uid = null;
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, f.props("visitors"))); for (let i = 0; i < 15; i++) await Promise.resolve(); });
  assert.match(labels(tree), /Sign in/);
  assert.doesNotMatch(visible(tree), /Visitor 2/);
  await Renderer.act(async () => tree.unmount());
});
test("an invalid visitor RPC shape shows an error instead of a false empty list", async () => {
  const f = fixture(async () => ({ data: { people: [] }, error: null })), tree = await render(f);
  assert.match(labels(tree), /Could not load your visitors/);
  assert.doesNotMatch(labels(tree), /No recent visitors/);
  await Renderer.act(async () => tree.unmount());
});

test("Friends lists local AI shortcuts separately from real members and excludes them from other lists", async () => {
  const f = fixture(null, {owner:["Arin"]});
  const tree = await render(f,"friends");
  const button = () => tree.root.findAllByProps({accessibilityLabel:"Open Arin, AI friend on this device"})[0];
  assert.ok(button());
  assert.doesNotMatch(labels(tree), /Nobody here yet/);
  await Renderer.act(async () => button().props.onPress());
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations)), [["PrivateFriend",{friend:"Arin"}]]);
  assert.ok(!JSON.stringify(f.calls).includes("Arin"));
  await Renderer.act(async () => tree.update(React.createElement(f.Screen, f.props("followers"))));
  assert.equal(button(),undefined);
  await Renderer.act(async () => tree.update(React.createElement(f.Screen, f.props("friends"))));
  assert.ok(button());
  await Renderer.act(async () => tree.root.findByProps({accessibilityLabel:"Remove Arin from friends"}).props.onPress());
  assert.equal(button(),undefined);
  await Renderer.act(async () => tree.unmount());
});
