const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
const { appearance, resolveTheme } = require("./appearance-fixture.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("The native app permits automatic appearance. Explicit modes ignore phone changes", () => {
  assert.equal(require("../app.json").expo.userInterfaceStyle, "automatic");
  for (const phone of ["dark", "light", null]) {
    assert.equal(resolveTheme("dark", phone).colors.background, "#000000");
    assert.equal(resolveTheme("light", phone).colors.background, "#FFFFFF");
    assert.equal(resolveTheme("system", phone).dark, phone === "dark");
  }
});

async function settings(t, opts = {}) {
  let phone = "light",
    tree,
    writes = [];
  const theme = appearance({
    phone: () => phone,
    getItem: opts.getItem,
    setItem: async (key, value) => {
      writes.push([key, value]);
      await opts.setItem?.(key, value);
    },
  });
  const accountWrites = [];
  const db = {
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq() {
      return this;
    },
    single: async () => ({ data: null }),
    update(value) {
      accountWrites.push(value);
      return this;
    },
  };
  const modules = {
    "react-native": {
      StyleSheet: { create: (x) => x },
      ScrollView: "Scroll",
      Pressable: "Button",
      View: "View",
      Text: "Text",
      Switch: "Switch",
      ActivityIndicator: "Spinner",
    },
    "lucide-react-native": new Proxy({}, { get: (_, key) => String(key) }),
    "../theme/appearance": theme,
    "../theme/tokens": { spacing: {}, radius: {} },
    "@react-navigation/native": { useNavigation: () => ({ goBack() {} }) },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    "../context/AuthContext": { useAuth: () => ({ session: { user: { id: "me" } } }) },
    "../components/SafeRNChild": { safeRNChild: (x) => x },
    "../components/ScreenKit": { Button: "Action" },
    "../components/AssistMembership": { AssistMembership: "Plans" },
    "../services/supabase": { supabase: db },
    "../services/notifications": {},
    "../services/publicError": {},
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync("src/screens/SettingsScreen.tsx", "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  new Function("exports", "require", source)(exports, (id) => modules[id] ?? require(id));
  const render = () =>
    React.createElement(theme.AppearanceProvider, null, React.createElement(exports.SettingsScreen));
  await act(async () => {
    tree = create(render());
  });
  t.after(async () => act(async () => tree.unmount()));
  const radio = (label) =>
    tree.root.findByProps({ accessibilityLabel: label, accessibilityRole: "radio" }).props;
  return {
    writes,
    tree,
    accountWrites,
    color: () => tree.root.findByType("Scroll").props.style.backgroundColor,
    choose: (label) => act(async () => radio(label).onPress()),
    checked: (label) => radio(label).accessibilityState.checked,
    async phone(next) {
      phone = next;
      await act(async () => tree.update(render()));
    },
  };
}

test("Settings changes immediately, persists to this device and keeps account Save independent", async (t) => {
  const h = await settings(t);
  assert.equal(h.tree.root.findByType("Plans").props.uid, "me");
  assert.equal(h.checked("Follow phone"), true);
  await h.phone("dark");
  assert.equal(h.color(), "#000000");
  await h.choose("White");
  assert.equal(h.checked("White"), true);
  assert.equal(h.color(), "#FFFFFF");
  await h.choose("Black");
  await h.phone("light");
  assert.equal(h.color(), "#000000");
  await h.choose("Follow phone");
  assert.equal(h.color(), "#FFFFFF");
  assert.deepEqual(
    h.writes.map((row) => row[1]),
    ["light", "dark", "system"],
  );
  assert.deepEqual(h.accountWrites, []);
  const save = h.tree.root
    .findAllByType("Button")
    .find((n) => n.findAllByType("Text").some((x) => x.children.join("") === "Save"));
  await act(async () => save.props.onPress());
  assert.equal(h.accountWrites.length, 1);
  assert.ok(!("theme_key" in h.accountWrites[0]));
  assert.ok(!("smart_reply_enabled" in h.accountWrites[0]));
});

test("Restoring a preference after launch respects a newer tap and tolerates invalid storage", async (t) => {
  const black = await settings(t, { getItem: async () => "dark" });
  assert.equal(black.checked("Black"), true);
  const invalid = await settings(t, { getItem: async () => "legacy" });
  assert.equal(invalid.checked("Follow phone"), true);
  let finish;
  const h = await settings(t, {
    getItem: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  await h.choose("White");
  await act(async () => finish("dark"));
  assert.equal(h.checked("White"), true);
});

test("A failed preference write stays visible and a retry clears the notice", async (t) => {
  let failed = true;
  const h = await settings(t, {
    setItem: async () => {
      if (failed) throw Error("disk");
    },
  });
  await h.choose("Black");
  assert.equal(h.color(), "#000000");
  const warnings = () => h.tree.root.findAllByProps({ accessibilityLiveRegion: "polite" }).length;
  assert.equal(warnings(), 1);
  failed = false;
  await h.choose("Black");
  assert.equal(warnings(), 0);
});
