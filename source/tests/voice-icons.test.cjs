const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const icons = {};
new Function(
  "exports",
  "require",
  ts.transpileModule(fs.readFileSync("src/components/VoiceIcons.tsx", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText,
)(icons, (id) =>
  id === "react-native-svg" ? { __esModule: true, default: "Svg", Path: "Path" } : require(id),
);

test("The room, inbox and navigation glyphs share the same grid and leave touches and accessibility to the button", async () => {
  const drawings = Array.from(new Set(Object.values(icons)));
  assert.ok(drawings.length >= 40);
  let tree;
  try {
    await act(() => {
      tree = create(
        React.createElement(
          React.Fragment,
          null,
          drawings.map((icon, key) =>
            React.createElement(icon, { key, size: 27, color: "#fff", accent: "#fe7" }),
          ),
        ),
      );
    });
    const figures = tree.root.findAllByType("Svg");
    assert.equal(figures.length, drawings.length);
    for (const [i, svg] of figures.entries()) {
      assert.equal(svg.props.width, 27);
      assert.equal(svg.props.height, 27);
      assert.equal(svg.props.viewBox, "0 0 28 28");
      assert.equal(svg.props.pointerEvents, "none");
      assert.equal(svg.props.accessible, false);
      const paths = svg.findAllByType("Path");
      assert.ok(paths.length);
      for (const path of paths) {
        assert.match(path.props.d, /^[Mm]/);
        assert.doesNotMatch(path.props.d, /NaN|undefined/);
      }
      if ([icons.Users, icons.JoinSeat, icons.Gift, icons.Ludo, icons.Dice].includes(drawings[i])) {
        assert.ok(paths.length >= 2);
      }
    }
  } finally {
    await act(() => tree?.unmount());
  }
});
