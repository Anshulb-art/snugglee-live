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
const runtime = require("./support/gifter-runtime.cjs");
const medals = runtime();
const art = load("src/components/LevelBadge.tsx", { "./GifterMedal": medals });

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

test("Gifter milestones cover whole decades while the room still shows the member's exact level", async () => {
  for (const invalid of [undefined, null, NaN, -10, 0, 9, 10.1, "10", 60, 100])
    assert.equal(medals.gifterTier(invalid), null);
  for (const key of ["gifter", "level_host_10", "level_user_20", "level_gifter_15", "level_gifter_60", "level_gifter_010", "level_gifter_50_extra"])
    assert.equal(medals.gifterAward(key), null);

  let tree;
  for (const tier of [10, 20, 30, 40, 50]) {
    assert.equal(medals.gifterAward("level_gifter_" + tier), tier);
    for (let level = tier; level < tier + 10; level++) assert.equal(medals.gifterTier(level), tier);
    const level = tier + 9;
    const chip = React.createElement(art.LevelBadge, { track: "GIFTER", level, compact: true });
    await act(async () => { if (!tree) tree = create(chip); else tree.update(chip); });
    assert.equal(tree.root.findByType("Chip").props.accessibilityLabel, "Gifter level " + level);
    assert.equal(tree.root.findByType("Label").children.join(""), "GLV." + level);
    assert.equal(tree.root.findByType(medals.GifterMedal.type).props.tier, tier);
  }
  for (const [track, level] of [["GIFTER", 9], ["GIFTER", 60], ["USER", 30], ["HOST", 40]]) {
    await act(async () => tree.update(React.createElement(art.LevelBadge, { track, level })));
    assert.equal(tree.root.findAllByType(medals.GifterMedal.type).length, 0);
  }
  await act(() => tree.unmount());
});

test("Five distinct silhouettes render at chat and profile sizes with animation disabled", async () => {
  for (const size of [32, 96]) {
    const r = runtime();
    const badges = [10, 20, 30, 40, 50].map(tier =>
      React.createElement(r.GifterMedal, { key: tier, tier, size, play: "still" }));
    let tree;
    await act(async () => { tree = create(React.createElement(React.Fragment, {}, ...badges)); });
    const designs = tree.root.findAllByType(r.GifterMedal.type).map(n =>
      n.findAllByType("Path").map(p => p.props.d).join("|"));
    assert.ok(designs.every(Boolean));
    assert.equal(new Set(designs).size, 5);
    const all = tree.root.findAllByType("LinearGradient").map(node => node.props.id);
    assert.equal(new Set(all).size, all.length, "overlapping gradients have independent IDs");
    for (const layer of tree.root.findAllByType("Svg")) {
      const gradients = new Set(layer.findAllByType("LinearGradient").map(n => n.props.id));
      for (const node of layer.findAllByType("Path")) {
        const match = /^url\(#(.+)\)$/.exec(node.props.fill);
        if (match) assert.ok(gradients.has(match[1]), "gradient resolves in this SVG layer");
      }
    }
    assert.equal(r.started.length, 0);
    await act(() => tree.unmount());
  }
});

test("Gifter motion respects reduced motion, backgrounding and unmount", async () => {
  for (const options of [{ reduced: true }, { state: "background" }, {}]) {
    const r = runtime(options);
    let tree;
    await act(async () => {
      tree = create(React.createElement(r.GifterMedal, { tier: 50, size: 96, play: "loop" }));
    });
    assert.ok(tree.root.findAllByType("Path").length, "the emblem remains visible without motion");
    if (options.reduced || options.state) {
      assert.equal(r.started.length, 0);
    } else {
      assert.ok(r.started.some(a => a.looped && a.config.useNativeDriver));
      await act(async () => r.emit("change", "background"));
      assert.ok(r.started.every(a => a.stopped));
      await act(async () => r.emit("change", "active"));
      assert.ok(r.started.some(a => !a.stopped));
    }
    await act(() => tree.unmount());
    assert.ok(r.started.every(a => a.stopped));
    assert.equal(r.listeners.size, 0);
  }
});

test("Animated Gifter chips play once per mount and keep tier-specific movement", async () => {
  const r = runtime();
  const levels = load("src/components/LevelBadge.tsx", { "./GifterMedal": r });
  const motion = new Set();
  for (const tier of [10, 20, 30, 40, 50]) {
    const element = () => React.createElement(levels.LevelBadge, {
      track: "GIFTER", level: tier, compact: true, animateGifter: true,
    });
    let tree;
    const before = r.started.length;
    await act(async () => { tree = create(element()); });
    const layers = tree.root.findAllByType("AnimatedView");
    motion.add(JSON.stringify(layers.map(n => n.props.style[1].transform)));
    await act(async () => tree.update(element()));
    assert.equal(r.started.length, before + 1);
    const animation = r.started.at(-1);
    assert.ok(!animation.looped && animation.config.useNativeDriver);
    assert.equal(animation.config.isInteraction, false);
    await act(async () => r.emit("reduceMotionChanged", true));
    assert.equal(animation.stopped, true);
    await act(async () => r.emit("reduceMotionChanged", false));
    assert.equal(r.started.length, before + 1, "an old message does not replay when motion is enabled");
    await act(() => tree.unmount());
    assert.equal(r.listeners.size, 0);
  }
  assert.equal(motion.size, 5);
});
