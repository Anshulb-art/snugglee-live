const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
const policies = require("../src/content/legalPolicies.json");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync("src/components/PolicyGate.tsx", "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  },
}).outputText;

async function mount(t, read = async () => ({ data: null, error: null })) {
  const calls = [], filters = [], opened = [];
  let finish;
  const query = {
    select() { return this; },
    eq(column, value) { filters.push([column, value]); return this; },
    maybeSingle: read,
  };
  const modules = {
    "react-native": {
      ActivityIndicator: "Spinner", Linking: { openURL: async url => opened.push(url) },
      View: "View", Pressable: "Pressable", ScrollView: "Scroll", Text: "Text",
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeArea" },
    "../theme/appearance": { useAppTheme: () => ({ colors: { violet: "#6240D5" } }) },
    "../services/supabase": { supabase: {
      from: () => query,
      rpc(name, args) {
        calls.push([name, args]);
        return new Promise(resolve => { finish = resolve; });
      },
    } },
    "./BrandLogo": { BrandLogo: "Logo" },
    "./ScreenKit": { Button: "Button", Notice: "Notice", useScreenStyles: () => ({ root: { flex: 1 } }) },
    "../content/legalPolicies.json": policies,
  };
  const mod = { exports: {} };
  new Function("module", "exports", "require", code)(
    mod, mod.exports, id => id in modules ? modules[id] : require(id),
  );
  const gate = userId => React.createElement(mod.exports.PolicyGate, {
    userId, onSignOut: async () => {}, children: React.createElement("App"),
  });
  let tree;
  await act(async () => { tree = create(gate("a")); });
  t.after(() => act(() => tree.unmount()));
  const button = title => tree.root.findAllByType("Button").find(n => n.props.title === title);
  return {
    tree, calls, opened, filters, button,
    checkbox: () => tree.root.findByProps({ accessibilityRole: "checkbox" }),
    accept: () => button("Accept & continue"),
    hasApp: () => tree.root.findAllByType("App").length === 1,
    error: () => tree.root.findByType("Notice").props.text,
    complete: result => act(async () => finish(result)),
    switchUser: id => act(async () => tree.update(gate(id))),
  };
}

test("policy gate blocks entry until successful server acceptance and guards repeated taps", async t => {
  const screen = await mount(t);
  assert.equal(screen.hasApp(), false);
  assert.equal(screen.accept().props.disabled, true);
  await act(() => screen.accept().props.onPress());
  assert.equal(screen.calls.length, 0);
  await act(() => screen.checkbox().props.onPress());
  await act(() => { screen.accept().props.onPress(); screen.accept().props.onPress(); });
  assert.equal(screen.calls.length, 1);
  assert.equal(screen.checkbox().props.disabled, true);
  assert.equal(screen.hasApp(), false);
  await screen.complete({ error: new Error("network") });
  assert.equal(screen.hasApp(), false);
  assert.match(screen.error(), /connection/);
  await act(() => screen.accept().props.onPress());
  await screen.complete({ error: null });
  assert.equal(screen.hasApp(), true);
  assert.deepEqual(screen.calls[1], ["accept_launch_policies", {
    p_version: policies.version, p_adult: true, p_accepted: true,
  }]);
});

test("safe area contains the scrolling heading and footer including failed-save feedback", async t => {
  const screen = await mount(t);
  await act(() => screen.checkbox().props.onPress());
  await act(() => screen.accept().props.onPress());
  await screen.complete({ error: { code: "P0001", message: "Accept the current terms and confirm adult eligibility" } });
  const safe = screen.tree.root.findByType("SafeArea");
  assert.deepEqual(new Set(safe.props.edges), new Set(["top", "bottom", "left", "right"]));
  assert.equal(safe.props.style.flex, 1);
  const scroll = safe.findByType("Scroll");
  assert.equal(scroll.props.contentInsetAdjustmentBehavior, "never");
  assert.equal(scroll.props.style.flex, 1);
  assert.equal(scroll.findByProps({ accessibilityRole: "header" }).props.children, "Before you join Snugglee");
  assert.ok(scroll.findByProps({ accessibilityLabel: "Sign out" }));
  assert.ok(scroll.findByType("Notice").props.text.includes(policies.version));
  assert.ok(screen.error().includes(policies.email));
  assert.equal(screen.hasApp(), false);
  assert.equal(screen.calls.length, 1);
  assert.equal(screen.calls[0][1].p_version, policies.version);
  const links = scroll.findAllByProps({ accessibilityRole: "link" });
  await act(async () => { for (const link of links) link.props.onPress(); });
  assert.deepEqual(screen.opened, ["terms", "privacy", "community", "child-safety"].map(p => p === "privacy" ? policies.privacy.publishedUrl : policies.domain + "/" + p));
});

test("an interrupted lookup remains closed and retries the current account and version only", async t => {
  let attempts = 0;
  const screen = await mount(t, async () => {
    if (!attempts++) throw Error("offline");
    return { data: { policy_version: policies.version }, error: null };
  });
  assert.equal(screen.hasApp(), false);
  assert.equal(screen.accept(), undefined);
  assert.match(screen.error(), /retry/);
  await act(async () => screen.button("Retry").props.onPress());
  assert.equal(screen.hasApp(), true);
  assert.equal(screen.calls.length, 0);
  assert.deepEqual(screen.filters.slice(-2), [["user_id", "a"], ["policy_version", policies.version]]);
});

test("a late save for one account cannot grant access or check consent for another", async t => {
  const screen = await mount(t);
  await act(() => screen.checkbox().props.onPress());
  await act(() => screen.accept().props.onPress());
  await screen.switchUser("b");
  await screen.complete({ error: null });
  assert.equal(screen.hasApp(), false);
  assert.equal(screen.accept().props.disabled, true);
  assert.equal(screen.checkbox().props.accessibilityState.checked, false);
  assert.deepEqual(screen.filters.slice(-2), [["user_id", "b"], ["policy_version", policies.version]]);
});

test("an older record and an expired session do not grant entry or leak server details", async t => {
  const screen = await mount(t, async () => ({ data: { policy_version: "2026-10-09.2" }, error: null }));
  assert.equal(screen.hasApp(), false);
  await act(() => screen.checkbox().props.onPress());
  await act(() => screen.accept().props.onPress());
  await screen.complete({ error: { code: "PGRST303", message: "private diagnostic" } });
  assert.equal(screen.hasApp(), false);
  assert.match(screen.error(), /Sign out and sign in/);
  assert.doesNotMatch(screen.error(), /private diagnostic/);
});
