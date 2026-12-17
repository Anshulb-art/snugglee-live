const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const free = {
  enabled: true,
  salesEnabled: true,
  pro: false,
  limit: 3,
  remaining: 2,
  resetsAt: "2031-01-01T00:00:00Z",
};
const pro = { ...free, pro: true, limit: 5, remaining: 5, expiresAt: "2031-01-01T00:00:00Z" };
const source = ts.transpileModule(fs.readFileSync("src/components/AssistMembership.tsx", "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;
async function fixture(t, overrides = {}) {
  const service = {
    getAssistPlan: async () => free,
    getAssistOffer: async () => ({ priceString: "₹199", productId: "sample" }),
    purchaseAssist: async () => pro,
    restoreAssist: async () => free,
    ...overrides,
  };
  const calls = [],
    navigation = [],
    opened = [],
    listeners = new Set();
  const modules = {
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Button",
      ActivityIndicator: "Spinner",
      Platform: { OS: "ios" },
      StyleSheet: { create: (x) => x },
      Linking: { openURL: async (url) => opened.push(url) },
      AppState: {
        addEventListener: (_, fn) => {
          listeners.add(fn);
          return {
            remove() {
              listeners.delete(fn);
            },
          };
        },
      },
    },
    "@react-navigation/native": { useNavigation: () => ({ navigate: (route) => navigation.push(route) }) },
    "../theme/appearance": { useAppTheme: () => ({ colors: {} }) },
    "../services/assistPlan": Object.fromEntries(
      Object.entries(service).map(([key, f]) => [
        key,
        (...a) => {
          calls.push([key, ...a]);
          return f(...a);
        },
      ]),
    ),
    "./VoiceIcons": { Sparkles: "Stars", ChevronRight: "Chevron", Crown: "Crown" },
  };
  const exports = {};
  new Function("exports", "require", source)(exports, (id) => modules[id] ?? require(id));
  let tree;
  const element = (uid) => React.createElement(exports.AssistMembership, { uid });
  await act(async () => {
    tree = create(element("viewer"));
  });
  t.after(async () => {
    await act(() => tree.unmount());
    assert.equal(listeners.size, 0);
  });
  const button = (label) =>
    tree.root
      .findAllByType("Button")
      .find(
        (n) =>
          n.props.accessibilityLabel === label ||
          n.findAllByType("Text").some((x) => x.props.children === label),
      );
  const press = (label) =>
    act(async () => {
      const b = button(label);
      assert.ok(b, label);
      assert.ok(!b.props.disabled);
      b.props.onPress();
    });
  return {
    calls,
    navigation,
    opened,
    button,
    press,
    visible: () => JSON.stringify(tree.toJSON()),
    switchTo: (uid) => act(async () => tree.update(element(uid))),
  };
}
test("Free only loads a store offer after expansion, charges only on tap and shows server-confirmed Pro", async (t) => {
  const p = await fixture(t);
  assert.deepEqual(p.calls, [["getAssistPlan", "viewer"]]);
  assert.match(p.visible(), /2 of 3/);
  await p.press("Assist plans");
  assert.match(p.visible(), /₹199/);
  assert.doesNotMatch(p.visible(), /€1\.99/);
  assert.equal(p.calls.length, 2);
  await p.press("Subscribe to Assist Pro for ₹199 per month");
  assert.match(p.visible(), /5 of 5/);
  assert.equal(p.calls.filter((c) => c[0] === "purchaseAssist").length, 1);
  assert.equal(p.button("Subscribe to Assist Pro for ₹199 per month"), undefined);
  await p.press("Manage subscription");
  assert.deepEqual(p.opened, ["https://apps.apple.com/account/subscriptions"]);
  await p.press("Privacy Policy");
  await p.press("Terms of Service");
  assert.deepEqual(p.navigation, ["Privacy", "Terms"]);
});
test("Disabled sales never load a store or enable purchase and restore", async (t) => {
  const p = await fixture(t, { getAssistPlan: async () => ({ ...free, salesEnabled: false }) });
  await p.press("Assist plans");
  assert.equal(p.calls.length, 1);
  assert.doesNotMatch(p.visible(), /Subscribe for|Restore purchases/);
});
test("A pending purchase cannot be repeated from the panel and requires verified restoration", async (t) => {
  const p = await fixture(t, { purchaseAssist: async () => free, restoreAssist: async () => pro });
  await p.press("Assist plans");
  const buy = p.button("Subscribe to Assist Pro for ₹199 per month");
  await act(async () => {
    buy.props.onPress();
    buy.props.onPress();
  });
  assert.equal(p.calls.filter((c) => c[0] === "purchaseAssist").length, 1);
  assert.match(p.visible(), /Waiting for store confirmation/);
  assert.doesNotMatch(p.visible(), /Subscribe for/);
  await p.press("Restore purchases");
  assert.match(p.visible(), /5 of 5/);
});
test("Late account results cannot change the active user's plan", async (t) => {
  let finish;
  const p = await fixture(t, {
    getAssistPlan: (uid) =>
      uid === "viewer"
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : Promise.resolve(free),
  });
  await p.switchTo("second");
  await act(async () => finish(pro));
  assert.match(p.visible(), /2 of 3/);
  assert.doesNotMatch(p.visible(), /5 of 5/);
});
