const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, extra = {}) {
  const mocks = {
    "react-native": { StyleSheet: { create: x => x }, Text: "Label", Image: "Image",
      View: "Panel", ActivityIndicator: "Spinner", Pressable: "Button", ScrollView: "Scroll" },
    "react-native-svg": { __esModule: true, default: "Svg", Path: "Path", Circle: "Circle" },
    "expo-linear-gradient": { LinearGradient: "Chip" },
    ...extra,
  };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  new Function("exports", "require", code)(exports, id =>
    id.startsWith("../../assets/") ? id : mocks[id] ?? require(id));
  return exports;
}
const art = load("src/components/LevelBadge.tsx");

test("room chips give each track a distinct label, tier palette and emblem", async () => {
  const shades = new Set();
  for (const [track, label, prefix] of [["USER", "Listener", "LV."], ["HOST", "Host", "HLV."], ["GIFTER", "Gifter", "GLV."]]) {
    let tree;
    for (const level of [1, 10, 25, 50, 80, 100]) {
      const item = React.createElement(art.LevelBadge, { track, level, compact: true });
      await act(() => { if (!tree) tree = create(item); else tree.update(item); });
      const chip = tree.root.findByType("Chip");
      assert.equal(chip.props.accessibilityLabel, label + " level " + level);
      assert.equal(chip.findByType("Label").children.join(""), prefix + level);
      assert.equal(chip.findByType(art.LevelEmblem.type).props.level, level);
      assert.equal(chip.findByType(art.LevelEmblem.type).props.inline, true);
      assert.equal(shades.has(chip.props.colors.join()), false);
      shades.add(chip.props.colors.join());
    }
    await act(() => tree.unmount());
  }
});

test("unknown and out-of-range levels never become earned ranks", async () => {
  for (const level of [undefined, null, NaN, -2, 0, 0.1, 1.5, 101, "2"]) {
    let tree;
    await act(() => { tree = create(React.createElement(art.LevelBadge, { track: "HOST", level })); });
    assert.equal(tree.toJSON(), null);
    await act(() => tree.unmount());
  }
});

test("switching tracks changes the progress emblem, points and unlocked milestones together", async () => {
  const levels = { user_level: 1, host_level: 10, gifter_level: 20,
    user_points: 0, host_points: 120, gifter_points: 230 };
  const rows = ["user", "host", "gifter"].flatMap(track => [1, 10, 20].map(level =>
    ({ track, level, required_points: level === 1 ? 0 : level * 10 })));
  const { ProgressionScreen } = load("src/screens/ProgressionScreen.tsx", {
    "../components/LevelBadge": art, "../components/PremiumHeader": { PremiumHeader: "Header" },
    "../theme/tokens": { spacing: {} },
    "../theme/appearance": { useAppTheme: () => ({ tokens: {} }), useThemeStyles: () => ({}) },
    "../context/AuthContext": { useAuth: () => ({ levels }) },
    "../services/supabase": { supabase: { from: table => ({
      select() { return this; }, eq() { return this; },
      order: async () => ({ data: table === "level_thresholds" ? rows : [] }),
    }) } },
    "lucide-react-native": new Proxy({}, { get: (_, k) => String(k) }),
  });
  let tree;
  await act(async () => { tree = create(React.createElement(ProgressionScreen, { navigation: {} })); });
  for (const [i, track, level, detail] of [[0, "USER", 1, "100 XP to reach level 10"],
    [1, "HOST", 10, "80 XP to reach level 20"], [2, "GIFTER", 20, "Highest level reached"]]) {
    await act(() => tree.root.findAllByProps({ accessibilityRole: "tab" })[i].props.onPress());
    const marks = tree.root.findAllByType(art.LevelEmblem.type);
    assert.deepEqual(marks.map(m => m.props.level), [level, 1, 10, 20]);
    assert.ok(marks.every(m => m.props.track === track));
    assert.ok(tree.root.findAllByType("Label").some(n => n.children.join("") === detail));
    assert.equal(tree.root.findAll(n => n.props.accessibilityLabel?.endsWith(", reached")).length, i + 1);
  }
  await act(() => tree.unmount());
});
