const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const React = require("react"),
  { create, act } = require("react-test-renderer");
const { initialState, applyMove, publicState } = require("./game-engine-loader.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

// Screen side of game-party-absent-player.test.cjs: the controls that let a
// table carry on when one player has stopped responding.
const clock = Date.now();
function runtime() {
  const cache = new Map();
  const rn = { View: "View", Text: "Text", TextInput: "TextInput", Pressable: "Button", StyleSheet: { create: (s) => s } };
  const svg = { __esModule: true, default: "Svg" };
  for (const n of ["Circle", "Defs", "G", "LinearGradient", "Line", "Path", "RadialGradient", "Rect", "Stop", "Polyline"]) svg[n] = n;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-svg") return svg;
      if (id.startsWith(".")) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of [".ts", ".tsx"]) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    // A fixed clock and inert timers keep the countdown text deterministic.
    new Function("module", "exports", "require", "setInterval", "clearInterval", "Date", code)(
      m,
      m.exports,
      req,
      () => 0,
      () => {},
      class extends Date {
        static now() {
          return clock;
        }
      },
    );
    return m.exports;
  }
  return load(path.resolve(__dirname, "../src/gaming/SocialBoards.tsx")).SocialBoards;
}
const players = [
  { id: "a", name: "Alice" },
  { id: "b", name: "Bob" },
  { id: "c", name: "Cara" },
  { id: "d", name: "Dan" },
];
const tableFor = (key, state, viewer) => ({
  id: "social",
  game_key: key,
  status: state.result ? "finished" : "running",
  version: 1,
  players,
  state: publicState(key, state, viewer, true),
});
const label = (tree, name) =>
  tree.root.findAllByProps({ accessibilityLabel: name }).find((n) => typeof n.type === "string");
const text = (tree) =>
  tree.root
    .findAllByType("Text")
    .map((n) => n.children.filter((c) => typeof c === "string" || typeof c === "number").join(""))
    .join("\n");

test("Spy offers a vote count to seated players only once the discussion time is over", async () => {
  const SocialBoards = runtime(),
    state = initialState("spy");
  state.extra.deadline = clock + 140000;
  const viewer = 0,
    moves = [];
  let tree;
  const render = (v = viewer, busy = false) =>
    React.createElement(SocialBoards, {
      table: tableFor("spy", state, v),
      uid: v < 0 ? "watcher" : players[v].id,
      busy,
      onMove: (m) => moves.push(m),
    });
  try {
    await act(() => {
      tree = create(render());
    });
    assert.equal(label(tree, "Count the votes"), undefined, "Voting cannot be cut short");
    state.extra.deadline = clock - 1000;
    await act(() => tree.update(render()));
    await act(() => label(tree, "Count the votes").props.onPress());
    assert.deepEqual(moves, [{ action: "tally" }]);
    assert.doesNotThrow(() => applyMove("spy", state, viewer, moves[0]));
    await act(() => tree.update(render(viewer, true)));
    assert.equal(label(tree, "Count the votes").props.disabled, true);
    await act(() => tree.update(render(-1)));
    assert.equal(label(tree, "Count the votes"), undefined, "Spectators cannot settle the table");
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});

test("Drawing lets the rest of the table continue shortly after the word is revealed", async () => {
  const SocialBoards = runtime(),
    state = initialState("draw");
  state.extra.phase = "reveal";
  state.extra.deadline = clock + 6000;
  const drawer = state.turn,
    other = (drawer + 1) % 4,
    moves = [];
  let tree;
  const render = (v) =>
    React.createElement(SocialBoards, {
      table: tableFor("draw", state, v),
      uid: v < 0 ? "watcher" : players[v].id,
      busy: false,
      onMove: (m) => moves.push(m),
    });
  try {
    await act(() => {
      tree = create(render(other));
    });
    assert.equal(label(tree, "Next drawing round"), undefined, "The word stays on screen first");
    assert.match(text(tree), /You can continue in 6s/);
    await act(() => tree.update(render(drawer)));
    assert.ok(label(tree, "Next drawing round"), "The drawer never waits");
    state.extra.deadline = clock - 1;
    await act(() => tree.update(render(other)));
    await act(() => label(tree, "Next drawing round").props.onPress());
    assert.deepEqual(moves, [{ action: "next" }]);
    assert.doesNotThrow(() => applyMove("draw", state, other, moves[0]));
    await act(() => tree.update(render(-1)));
    assert.equal(label(tree, "Next drawing round"), undefined, "Spectators cannot move the table on");
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});
