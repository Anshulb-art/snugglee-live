const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, dependencies) {
  const full = path.resolve(__dirname, "../src", file + ".tsx");
  const { outputText } = ts.transpileModule(fs.readFileSync(full, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const result = {};
  new Function("exports", "require", outputText)(result, id => {
    if (id === "react" || id === "react/jsx-runtime") return require(id);
    if (/\.(png|jpg)$/.test(id)) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(full), id)), id);
      return id;
    }
    assert.ok(Object.hasOwn(dependencies, id), "Unexpected dependency " + id);
    return dependencies[id];
  });
  return result;
}

async function setup(t, width = 390) {
  let profile = { id: "one", display_name: "Mira", avatar_url: "test://mira" };
  let focused = true, changeState, tree;
  const calls = [];
  const ui = {
    "react-native": {
      View: "View", Image: "Image", ScrollView: "Scroll", Pressable: "Button", Text: "Text",
      KeyboardAvoidingView: "Keyboard", Platform: { OS: "ios" }, TextInput: "Input", ActivityIndicator: "Spinner",
      Modal: ({ visible, children }) => visible ? children : null,
      StyleSheet: { create: styles => styles, absoluteFill: {} },
      useWindowDimensions: () => ({ width, height: 812, fontScale: 1 }),
      AppState: { currentState: "active", addEventListener: (_, cb) => { changeState = cb; return { remove() {} }; } },
    },
    "lucide-react-native": new Proxy({}, { get: (_, key) => String(key) }),
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 44, bottom: 20, left: 0, right: 0 }) },
  };
  const studio = load("components/FrameStudio", {
    ...ui, "expo-linear-gradient": { LinearGradient: "Gradient" }, "./Avatar": { Avatar: "Portrait" },
    "./AvatarFrame": { AnimatedSeatFrame: "Seat" }, "./HonorPortrait": { DuoPortrait: "Pair" },
  });
  const query = { select: () => query, eq: () => query, in: () => query, order: () => query, data: [] };
  const { CosmeticsScreen } = load("screens/CosmeticsScreen", {
    ...ui, "../components/FrameStudio": studio,
    "@react-navigation/native": { useIsFocused: () => focused, useFocusEffect: fn => React.useEffect(fn, [fn]) },
    "../components/entranceCatalog": {}, "../room/EntranceStylePicker": { usePresentation: () => ({}), EntranceStylePicker: "Entrances" },
    "../components/MembershipDecorations": { MembershipDecorations: () => null }, "../components/CosmeticPreview": {},
    "../room/RoomStyleCard": { useEquippedStyle: () => ({}) }, "../context/AuthContext": { useAuth: () => ({ profile }) },
    "../services/customization": {},
    "../services/supabase": { supabase: {
      rpc: key => calls.push(key),
      from: table => { calls.push(table); return query; },
    } },
  });
  const render = () => React.createElement(CosmeticsScreen, { navigation: {} });
  await act(async () => { tree = create(render()); });
  t.after(() => act(async () => tree.unmount()));
  const find = type => tree.root.findAllByType(type);
  function button(label) {
    return find("Button").find(n => n.props.accessibilityLabel === label ||
      n.findAllByType("Text").some(x => x.children.join("") === label));
  }
  return {
    calls, find, button, press: label => act(async () => button(label).props.onPress()),
    focus: value => act(async () => { focused = value; tree.update(render()); }),
    changeUser: () => act(async () => { profile = { id: "two", display_name: "Sam" }; tree.update(render()); }),
    background: () => act(async () => changeState("background")),
    resume: () => act(async () => changeState("active")),
  };
}

test("Frame Studio tries all six private designs without an active listing or a server action", async t => {
  const { calls, find, button, press } = await setup(t);
  const initialCalls = calls.slice();
  assert.equal(find("Seat").length, 0);
  await press("Open Frame Studio");
  for (const label of ["Victory Laurel", "Frost Regalia", "Sakura Blush", "Jade Guardian", "Amethyst Orbit", "Ruby Phoenix"]) {
    await press(label);
    assert.ok(button(label).props.accessibilityState.checked);
    for (const motion of [true, false]) {
      await press(motion ? "Motion" : "Static");
      const [art] = find("Seat");
      assert.equal(find("Seat").length, 1);
      assert.equal(art.props.variant, "frame_" + label.toLowerCase().replace(" ", "_") + (motion ? "_motion" : "_still"));
      assert.equal(art.props.motionEnabled, motion);
      assert.equal(find("Portrait")[0].props.uri, "test://mira");
    }
  }
  await press("Seat size");
  assert.equal(find("Seat")[0].props.size + 24, 68);
  await press("Full size");
  assert.ok(find("Seat")[0].props.size > 140);
  await press("Close Frame Studio");
  assert.equal(find("Seat").length, 0);
  assert.deepEqual(calls, initialCalls);
  await press("Style shop");
  assert.ok(button("Open Frame Studio"));
  await press("Entrances");
  assert.equal(button("Open Frame Studio"), undefined);
});

test("Duo uses initials only and leaves no portrait or monogram open across account or visibility changes", async t => {
  const r = await setup(t, 320);
  const initialCalls = r.calls.slice();
  async function tryDuo() {
    await r.press("Open Frame Studio");
    await r.press("Duo");
    assert.equal(r.find("Seat").length, 0);
    assert.equal(r.find("Input")[0].props.value, "");
    await act(async () => r.find("Input")[0].props.onChangeText("a b c"));
    const [pair] = r.find("Pair");
    assert.deepEqual(pair.props.right, { name: "A B" });
    assert.ok(pair.props.size <= 288);
    await r.press("Seat size");
    await r.press("Static");
    assert.equal(r.find("Pair")[0].props.size, 112);
    assert.equal(r.find("Pair")[0].props.motionEnabled, false);
    return pair.props.left.name;
  }
  assert.equal(await tryDuo(), "Mira");
  await r.press("Close Frame Studio");
  await tryDuo();
  await r.background();
  await r.resume();
  assert.equal(r.find("Pair").length, 0);
  await tryDuo();
  await r.focus(false);
  await r.focus(true);
  assert.equal(r.find("Pair").length, 0);
  assert.deepEqual(r.calls, initialCalls);
  await tryDuo();
  await r.changeUser();
  assert.equal(r.find("Pair").length, 0);
  assert.equal(await tryDuo(), "Sam");
});

test("A room backdrop change in Frame Studio is local and preserves the selected design", async t => {
  const { calls, find, button, press } = await setup(t, 390);
  const initialCalls = calls.slice();
  await press("Open Frame Studio");
  const variant = find("Seat")[0].props.variant;
  assert.equal(button("Lantern Room").props.accessibilityState.checked,true);
  await press("Sky Loft");
  assert.equal(button("Sky Loft").props.accessibilityState.checked,true);
  assert.equal(find("Seat")[0].props.variant,variant);
  await press("Lantern Room");
  assert.deepEqual(calls,initialCalls);
});
