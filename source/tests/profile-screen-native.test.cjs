const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function renderProfile(photos = {}) {
  const calls = [];
  const profile = {
    id: "my-id", username: "aria", display_name: "Aria", role: "user", public_id: 14,
    gender: "female", show_gender: false, bio: "Music after midnight", ...photos,
  };
  const modules = {
    "../theme/appearance":require("./appearance-fixture.cjs"),
    react: React,
    "react/jsx-runtime": require("react/jsx-runtime"),
    "react-native": {
      View: "View", Pressable: "Button", Text: "Text", Image: "Image",
      ScrollView: "ScrollView", RefreshControl: "RefreshControl", StyleSheet: { create: x => x },
    },
    "@react-navigation/native": {
      useNavigation: () => ({ navigate: (...args) => calls.push(args) }),
      useIsFocused: () => true, useFocusEffect() {},
    },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 24 }) },
    "../context/AuthContext": { useAuth: () => ({
      profile, socialStats: { friends_count: 7 }, wallet: { crystals: 43 }, levels: { host_level: 6 },
    }) },
    "../hooks/useUnreadSummary": { useUnreadSummary: () => ({ bagUnread: 2 }) },
    "../services/memberDecorations": { useMemberDecorations: () => ({ forUser: () => [] }), decorationImage: () => null },
    "../components/OfficialTag": { isOfficialIdentity: () => false },
  };
  function load(file) {
    const code = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const exports = {};
    new Function("require", "exports", code)(id =>
      modules[id] ?? new Proxy({}, { get: (_, key) => String(key) }), exports);
    return exports;
  }
  modules["../components/ProfilePresentation"] = load("src/components/ProfilePresentation.tsx");
  const { ProfileScreen } = load("src/screens/ProfileScreen.tsx");
  let tree;
  act(() => { tree = create(React.createElement(ProfileScreen)); });
  const button = label => tree.root.findAllByType("Button").find(b => label.test(b.props.accessibilityLabel));
  return { tree, calls, button, press: label => act(() => { button(label).props.onPress(); }) };
}

test("own profile keeps social lists, levels, belongings and wallet actions distinct", () => {
  const { tree, calls, press, button } = renderProfile();
  const labels = tree.root.findAllByType("Text").map(node => node.children.join(""));
  assert.ok(labels.includes("Aria") && labels.includes("Music after midnight"));
  assert.ok(!labels.includes("female"));
  assert.equal(button(/View cover photo/), undefined);
  press(/Add profile photo/);
  press(/7 Friends/);
  press(/Levels and points, .*host level 6/);
  press(/My Bag, 2 new items/);
  press(/Crystals, 43/);
  press(/Profile settings/);
  press(/View your public profile/);
  assert.deepEqual(calls, [
    ["EditProfile"], ["SocialList", { kind: "friends" }], ["Progression"], ["Cosmetics"],
    ["CrystalCenter"], ["Settings"], ["MemberProfile", { userId: "my-id" }],
  ]);
  act(() => tree.unmount());
});

test("profile and cover photos open separately with capture protection", () => {
  const { tree, press } = renderProfile({ avatar_url: "portrait.jpg", cover_url: "cover.jpg" });
  for (const [label, uri] of [[/View cover photo/, "cover.jpg"], [/View profile photo/, "portrait.jpg"]]) {
    press(label);
    const photo = tree.root.findByType("PhotoLightbox");
    assert.equal(photo.props.uri, uri);
    assert.equal(photo.props.protectCapture, true);
    act(() => photo.props.onClose());
  }
  act(() => tree.unmount());
});
