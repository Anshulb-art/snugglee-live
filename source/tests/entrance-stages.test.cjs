const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
const playback = require("../src/components/entrancePlayback");

global.IS_REACT_ACT_ENVIRONMENT = true;
const base = path.resolve(__dirname, "../src/room");
const nativeModules = {
  "react-native-svg": {
    __esModule: true,
    default: "Svg",
    ...Object.fromEntries(
      "Defs Stop Path Ellipse Circle G Rect LinearGradient RadialGradient".split(" ").map((el) => [el, el]),
    ),
  },
  "react-native": {
    StyleSheet: { absoluteFill: { position: "absolute" } },
    View: "View",
    Image: "Image",
    Animated: { View: "Animated" },
  },
  "../components/entrancePlayback": playback,
};
function load(name) {
  const file = path.resolve(base, name);
  const src = fs.readFileSync(file, "utf8");
  const js = ts.transpileModule(src, {
    fileName: name,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const mod = { exports: {} };
  const get = (id) => (id.endsWith(".jpg") ? path.resolve(base, id) : (nativeModules[id] ?? require(id)));
  new Function("module", "exports", "require", js)(mod, mod.exports, get);
  return mod.exports;
}
nativeModules["./entranceStages"] = load("entranceStages.ts");
nativeModules["./StageLighting"] = load("StageLighting.tsx");
const { EntranceLandscape } = load("EntranceLandscape.tsx");
const { FilmMatte } = load("ArrivalAccents.tsx");
const { entranceStage } = nativeModules["./entranceStages"];
const variants = [
  "angelic_ascension",
  "private_jet",
  "blossom_love",
  "flight_supercar",
  "gilded_hypercar",
  "gold_convertible",
  "midnight_motorcycle",
  "motor_trike",
  "obsidian_supercar",
  "pearl_roadster",
  "rosso_wings",
  "dragon_rider",
  "galaxy_portal",
  "heavenly_pegasus",
  "infernal_rider",
  "motorcycle",
  "phoenix_rebirth",
  "royal_yacht",
  "shadow_reaper",
  "royal_limo",
  "star_cruiser",
  "storm_titan",
  "thunder_hypercar",
  "hypercar",
  "celestial_sovereign",
  "red_sports_car",
  "blazing_motorcycle",
];
const settings = [
  ...variants.map((v) => [v, undefined]),
  ["thunder_hypercar", "entrance_eclipse_run"],
  ["dragon_rider", "entrance_dragon_crown"],
  ["phoenix_rebirth", "level_50_signature_entrance"],
  ["blazing_motorcycle", "entrance_phoenix_pursuit"],
];
function clock() {
  return {
    interpolate({ inputRange, outputRange }) {
      assert.equal(inputRange.length, outputRange.length);
      assert.ok(inputRange.every((n, i) => n >= 0 && n <= 1 && (!i || n > inputRange[i - 1])));
      assert.ok(outputRange.every((n) => Number.isFinite(typeof n === "number" ? n : parseFloat(n))));
      return { inputRange, outputRange };
    },
  };
}
test("31 transparent presentations carry distinct local lighting without loading scenery", () => {
  const keys = new Set();
  for (const [v, sku] of settings) {
    const s = entranceStage(v, sku);
    assert.ok(s, v);
    assert.equal(s.source, undefined);
    assert.match(s.tint, /^#[0-9a-f]{6}$/i);
    assert.match(s.light, /^#[0-9a-f]{6}$/i);
    keys.add(JSON.stringify(s));
  }
  assert.equal(keys.size, 31);
  for (const v of ["kings_arrival", "queens_arrival", "unknown", "constructor"]) {
    assert.equal(entranceStage(v), undefined);
    assert.equal(entranceStage(v, "entrance_phoenix_pursuit"), undefined);
  }
  assert.equal(
    entranceStage("angelic_ascension", "entrance_dragon_crown"),
    entranceStage("angelic_ascension"),
  );
});
const flares = {
  entrance_phoenix_pursuit: "pursuit-afterburn",
  entrance_dragon_crown: "dragon-crown",
  entrance_eclipse_run: "eclipse-corona",
  level_50_signature_entrance: "solar-plumes",
};
test("a scene uses its own clock for all accents and never remounts the lead when playback starts", async () => {
  for (const [variant, sku] of settings) {
    let tree,
      mounts = 0;
    function Hero() {
      React.useEffect(() => {
        mounts++;
      }, []);
      return React.createElement("Hero");
    }
    const render = (phase, width) =>
      React.createElement(EntranceLandscape, { phase, width, variant, sku }, React.createElement(Hero));
    await act(() => {
      tree = create(render(null, 135));
    });
    assert.equal(tree.root.findAllByType("Animated").length, 0);
    const phase = clock();
    for (const width of [135, 390]) {
      await act(() => tree.update(render(phase, width)));
      assert.equal(tree.root.findAllByType("Hero").length, 1);
      assert.equal(tree.root.findAllByType("Image").length, 0, "no painting underneath " + variant);
      assert.equal(tree.root.findAllByType("Rect").length, 0, "no rectangular grade on " + variant);
      const shell = tree.root.findByProps({ testID: "entrance-overlay" });
      assert.equal(shell.props.pointerEvents, "none");
      for (const view of tree.root.findAllByType("View")) {
        assert.ok(!Object.assign({}, ...[view.props.style].flat()).backgroundColor);
      }
      for (const [key, testID] of Object.entries(flares)) {
        assert.equal(tree.root.findAllByProps({ testID }).length, Number(sku === key), key);
      }
      assert.ok(tree.root.findAllByType("Animated").length <= 10);
    }
    await act(() => tree.update(render(null, 390)));
    assert.equal(tree.root.findAllByType("Animated").length, 0);
    assert.equal(mounts, 1, sku || variant);
    await act(() => tree.unmount());
  }
});
test("the royal matte stays a passive film edge with no pursuit tint or second film", async () => {
  let t;
  await act(() => {
    t = create(React.createElement(FilmMatte, { horizontal: false }));
  });
  assert.equal(t.root.findAllByType("Rect").length, 2);
  assert.equal(t.root.findAllByType("Animated").length, 0);
  assert.equal(t.root.findAllByType("Image").length, 0);
  await act(() => t.unmount());
});
