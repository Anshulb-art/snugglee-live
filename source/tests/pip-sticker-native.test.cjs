const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const ts = require("typescript");
const { readFileSync } = require("node:fs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function harness(reduced = false) {
  const clocks = [], tracks = [];
  const clock = { interpolate(config) { tracks.push(config); return config; } };
  const imports = {
    "react-native": { Animated: { View: "AnimatedView" }, View: "View" },
    "react-native-svg": { __esModule: true, default: "Svg", ...Object.fromEntries(
      ["Path", "G", "Circle", "Ellipse", "Defs", "LinearGradient", "Stop"].map(n => [n,n])
    ) },
    "./AvatarFrame": { useFrameClock(duration) { clocks.push(duration); return duration && !reduced ? clock : null; } },
  };
  const source = readFileSync(__dirname + "/../src/components/PipSticker.tsx", "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const mod = {};
  new Function("exports", "require", code)(mod, id => imports[id] || require(id));
  function mount(props) {
    let tree;
    act(() => { tree = create(React.createElement(React.Fragment, null, ...props.map(
      entry => React.createElement(mod.PipSticker, {size: 48, ...entry})))); });
    return {root: tree.root, close: () => act(() => tree.unmount())};
  }
  return { moods: mod.PIP_MOODS, clocks, tracks, mount };
}

test("all eight expressions have distinct still art, accessible names and independent paint servers", () => {
  const {moods, clocks, tracks, mount} = harness();
  assert.deepEqual(moods.map(row => row.id), ["hello","laugh","love","clap","wow","shy","cry","mischief"]);
  const {root, close} = mount(moods.map(entry => ({mood: entry.id, animate: false})));
  const art = root.findAllByType("Svg");
  assert.equal(art.length, 8);
  assert.equal(root.findAllByType("AnimatedView").length, 0);
  assert.ok(clocks.every(duration => duration === 0));
  assert.equal(tracks.length, 0);
  assert.equal(new Set(art.map(svg => svg.findByType("LinearGradient").props.id)).size, 8);
  const silhouettes = new Set(art.map(svg => svg.findAllByType("Path").map(path => path.props.d).join()));
  assert.equal(silhouettes.size, 8);
  root.findAllByType("View").forEach((view, index) => {
    assert.equal(view.props.accessibilityLabel, "Pip · " + moods[index].label);
    assert.equal(view.props.pointerEvents, "none");
  });
  close();
});

test("reduced motion on an active sticker draws one SVG and creates no animated layers", () => {
  const {mount, tracks} = harness(true);
  const {root, close} = mount([{ mood: "hello" }]);
  assert.equal(root.findAllByType("Svg").length, 1);
  assert.equal(tracks.length, 0);
  close();
});

test("every gesture resolves in two seconds and returns continuously to its opening pose", () => {
  const {moods, clocks, tracks, mount} = harness();
  const actions = new Set();
  for (const { id } of moods) {
    const {root, close} = mount([{ mood: id }]);
    assert.ok(clocks.at(-1) > 0 && clocks.at(-1) <= 2000);
    assert.ok(root.findAllByType("AnimatedView").length > 1);
    assert.ok(tracks.length > 1);
    for (const {inputRange, outputRange} of tracks) {
      assert.equal(inputRange.length, outputRange.length);
      assert.equal(inputRange[0], 0);
      assert.equal(inputRange.at(-1), 1);
      assert.ok(inputRange.every((value,i) => !i || value > inputRange[i-1]));
      assert.ok(outputRange.every(value => Number.isFinite(parseFloat(value))));
      assert.equal(outputRange[0], outputRange.at(-1));
    }
    actions.add(JSON.stringify(tracks.splice(0)));
    close();
  }
  assert.equal(actions.size, moods.length);
});
