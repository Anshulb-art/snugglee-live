const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, imports) {
  const { outputText } = ts.transpileModule(
    readFileSync(__dirname + "/../src/components/" + file + ".tsx", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2022,
      },
    },
  );
  const result = {};
  new Function("exports", "require", outputText)(result, (id) => imports[id] ?? require(id));
  return result;
}

function runtime() {
  const graphics = load("PremiumFrameArt", {
    "react-native-svg": {
      __esModule: true,
      default: "Svg",
      G: "Group",
      Circle: "Circle",
      Path: "Path",
      Stop: "Stop",
      Defs: "Defs",
      LinearGradient: "Gradient",
    },
  });
  const listeners = new Set(),
    motion = [];
  const rn = {
    View: "View",
    Image: "Image",
    StyleSheet: { absoluteFill: { position: "absolute", inset: 0 } },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => false,
      addEventListener(event, fn) {
        listeners.add(fn);
        return { remove: () => listeners.delete(fn) };
      },
    },
    Animated: {
      Value: class {
        stopAnimation() {}
        setValue() {}
        interpolate(spec) {
          return spec;
        }
      },
      View: "AnimatedView",
      timing(value, config) {
        return config;
      },
      loop(config) {
        return {
          start() {
            motion.push(config);
          },
          stop() {
            motion.push("stop");
          },
        };
      },
    },
  };
  return {
    ...load("AvatarFrame", {
      "react-native": rn,
      "./AvatarDecorationContext": { AvatarDecorationContext: React.createContext(null) },
      "./PremiumFrameArt": graphics,
      "./SovereignArtwork": { SOVEREIGN_FRAME: "sovereign" },
      "./NobilityArt": { NobilityFrame: "NobilityFrame" },
      "./nobilityRanks": require("../src/components/nobilityRanks"),
      "./milestoneFrameLayout": require("../src/components/milestoneFrameLayout"),
    }),
    listeners,
    motion,
  };
}

test("Seven distinct VIP silhouettes, two gradients per frame and transparent portrait rings at seat size", async () => {
  const { AnimatedSeatFrame, resolveFrameVariant, listeners, motion } = runtime();
  const variants = Array.from({ length: 7 }, (_, i) =>
    resolveFrameVariant("membership_vip_" + (i + 1) + "_frame"),
  );
  assert.deepEqual(variants, ["tier1", "tier2", "tier3", "tier4", "tier5", "tier6", "tier7"]);
  assert.equal(resolveFrameVariant("membership_vip_8_frame"), "sovereign");
  assert.equal(resolveFrameVariant("membership_aristocracy_4_frame"), "nobility4");
  let tree;
  await act(async () => {
    tree = create(
      React.createElement(
        React.Fragment,
        null,
        ...[...variants, "tier7", "sovereign", "nobility4"].map((variant, i) =>
          React.createElement(
            AnimatedSeatFrame,
            { variant, size: 34, key: i },
            React.createElement("Portrait"),
          ),
        ),
      ),
    );
  });
  const art = tree.root.findAllByType("Svg");
  assert.equal(art.length, 8);
  assert.equal(tree.root.findByType("Image").props.source, "sovereign");
  assert.equal(tree.root.findByType("NobilityFrame").props.tier, 4);
  const shapes = new Set(),
    ids = new Set();
  for (const frame of art) {
    assert.equal(frame.props.width, 58);
    assert.equal(frame.props.height, 58);
    assert.equal(frame.props.accessible, false);
    assert.equal(frame.props.pointerEvents, "none");
    const gradients = frame.findAllByType("Gradient");
    assert.equal(gradients.length, 2);
    gradients.forEach((g) => ids.add(g.props.id));
    const circles = frame.findAllByType("Circle");
    for (const c of circles) {
      assert.equal(c.props.fill, "none");
      assert.ok(
        Number(c.props.r) - Number(c.props.strokeWidth) / 2 >= 66,
        "the face stays inside the clear opening",
      );
    }
    shapes.add(
      frame
        .findAllByType("Path")
        .map((p) => p.props.d)
        .join(" "),
    );
  }
  assert.equal(shapes.size, 7, "tiers differ in shape even without color");
  assert.equal(ids.size, 16, "two copies of the same frame have independent paints");
  assert.equal(listeners.size, 0);
  assert.deepEqual(motion, []);
  await act(() => tree.unmount());
});

test("Speaking animates only decorative light, honors reduced motion and releases the native loop", async () => {
  const { AnimatedSeatFrame, listeners, motion } = runtime();
  const frame = (speaking) =>
    React.createElement(
      AnimatedSeatFrame,
      { variant: "tier7", size: 45, speaking },
      React.createElement("Portrait"),
    );
  let tree;
  await act(async () => {
    tree = create(frame(true));
  });
  assert.equal(listeners.size, 1);
  assert.equal(motion[0].useNativeDriver, true);
  assert.equal(motion[0].isInteraction, false);
  const portrait = tree.root.findByType("Portrait");
  for (let parent = portrait.parent; parent; parent = parent.parent)
    assert.notEqual(parent.type, "AnimatedView");
  const opening = portrait.parent.props.style;
  assert.equal(opening.width, 69 * 0.755);
  assert.equal(tree.root.findAllByProps({ testID: "frame-speaker-light" }).length, 1);
  await act(async () => {
    for (const listener of listeners) listener(true);
  });
  assert.equal(motion.at(-1), "stop");
  assert.equal(tree.root.findAllByProps({ testID: "frame-speaker-light" }).length, 0);
  assert.equal(tree.root.findByProps({ testID: "frame-speaker-halo" }).props.style.opacity, 0.88);
  assert.deepEqual(tree.root.findByType("Portrait").parent.props.style, opening);
  await act(async () => tree.update(frame(false)));
  assert.equal(listeners.size, 0);
  assert.equal(tree.root.findAllByType("AnimatedView").length, 0);
  await act(() => tree.unmount());
});
