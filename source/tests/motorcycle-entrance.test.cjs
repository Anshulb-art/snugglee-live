const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const React = require("react"),
  Renderer = require("react-test-renderer"),
  ts = require("typescript");
const { resolveEntrance } = require("../src/components/entranceCatalog");
global.IS_REACT_ACT_ENVIRONMENT = true;
function player(reduced = false) {
  const motions = [],
    events = {};
  let removed = 0;
  class Value {
    constructor(v) {
      this.v = v;
    }
    setValue(v) {
      this.v = v;
    }
    interpolate(o) {
      return o;
    }
  }
  const rn = {
    AppState: {
      currentState: "active",
      addEventListener: (_, fn) => {
        events.app = fn;
        return {
          remove() {
            delete events.app;
          },
        };
      },
    },
    View: "View",
    Image: "Image",
    StyleSheet: {
      create: (x) => x,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    },
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => reduced,
      addEventListener: () => ({
        remove() {
          removed++;
        },
      }),
    },
    Easing: { linear: (x) => x },
    Animated: {
      Value,
      View: "AnimatedView",
      timing: (value, config) => {
        const m = {
          config,
          value,
          start(cb) {
            m.callback = cb;
          },
          stop() {
            m.stopped = true;
          },
        };
        motions.push(m);
        return m;
      },
      loop: (x) => x,
    },
  };
  const filename = path.resolve(__dirname, "../src/components/MotorcycleEntrance.tsx");
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const m = { exports: {} };
  new Function("require", "module", "exports", code)(
    (id) =>
      id === "react-native-svg"
        ? {
            __esModule: true,
            default: "Svg",
            Path: "Path",
            LinearGradient: "LinearGradient",
            RadialGradient: "RadialGradient",
            Ellipse: "Ellipse",
            Defs: "Defs",
            Stop: "Stop",
          }
        : id === "./EntranceAtmosphere"
          ? { EntranceAtmosphere: "Atmosphere" }
          : id === "react-native"
            ? rn
            : id.endsWith(".png")
              ? id
              : id === "./entrancePlayback"
                ? require("../src/components/entrancePlayback")
                : require(id),
    m,
    m.exports,
  );
  return { Component: m.exports.MotorcycleEntrance, motions, events, removed: () => removed };
}
test("normal and blazing SKUs select their own artwork without stealing infernal or other entrances", () => {
  assert.equal(resolveEntrance("entrance_motorcycle", "Motorcycle"), "motorcycle");
  assert.equal(resolveEntrance("entrance_blazing_motorcycle", "Blazing Motorcycle"), "blazing_motorcycle");
  assert.equal(resolveEntrance("entrance_infernal_rider", "Infernal Bike"), "infernal_rider");
});
test("motorcycle waits for asset, animates natively, completes once and releases listeners", async () => {
  const p = player();
  let completed = 0,
    tree;
  await Renderer.act(async () => {
    tree = Renderer.create(
      React.createElement(p.Component, { variant: "blazing_motorcycle", onComplete: () => completed++ }),
    );
  });
  assert.equal(p.motions.length, 0);
  assert.equal(tree.root.findByType("View").props.pointerEvents, "none");
  await Renderer.act(() => tree.root.findByType("Image").props.onLoad());
  assert.equal(p.motions.length, 1);
  assert.equal(p.motions[0].config.useNativeDriver, true);
  assert.equal(p.motions[0].config.duration, 8000);
  assert.ok(
    tree.root.findAllByType("AnimatedView").length <= 12,
    "one clock drives a bounded set of native layers",
  );
  assert.ok(tree.root.findByProps({ testID: "motorcycle-front-spin" }));
  assert.ok(tree.root.findByProps({ testID: "motorcycle-rear-spin" }));
  await Renderer.act(() => {
    p.motions[0].callback({ finished: true });
    p.motions[0].callback({ finished: true });
  });
  assert.equal(completed, 1);
  await Renderer.act(() => tree.unmount());
  assert.equal(p.motions[0].stopped, true);
  assert.equal(p.removed(), 1);
});
test("reduced motion preview is static and broken assets complete once instead of wedging the queue", async () => {
  const p = player(true);
  let errors = 0,
    completed = 0,
    tree;
  await Renderer.act(async () => {
    tree = Renderer.create(
      React.createElement(p.Component, {
        variant: "motorcycle",
        compact: true,
        onComplete: () => completed++,
        onError: () => errors++,
      }),
    );
  });
  await Renderer.act(() => tree.root.findByType("Image").props.onLoad());
  assert.equal(p.motions.length, 0);
  assert.deepEqual(tree.root.findByType("AnimatedView").props.style.transform, []);
  await Renderer.act(() => {
    tree.root.findByType("Image").props.onError();
    tree.root.findByType("Image").props.onError();
  });
  assert.equal(errors, 1);
  assert.equal(completed, 1);
  await Renderer.act(() => tree.unmount());
});

test("backgrounding completes a motorcycle entrance once and suppresses late native callbacks", async () => {
  const p = player();
  let completed = 0,
    tree;
  await Renderer.act(async () => {
    tree = Renderer.create(
      React.createElement(p.Component, { variant: "blazing_motorcycle", onComplete: () => completed++ }),
    );
  });
  await Renderer.act(() => tree.root.findByType("Image").props.onLoad());
  await Renderer.act(() => p.events.app("background"));
  assert.equal(completed, 1);
  assert.equal(p.motions[0].stopped, true);
  await Renderer.act(() => {
    p.motions[0].callback({ finished: true });
    p.events.app("active");
  });
  assert.equal(completed, 1);
  assert.equal(p.motions.length, 1);
  await Renderer.act(() => tree.unmount());
  assert.equal(p.events.app, undefined);
});
test("motorcycle reports its first actual start and preserves original source proportions", async () => {
  const p = player();
  let starts = 0,
    tree;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        React.createElement(p.Component, {
          variant: "motorcycle",
          compact: true,
          loop: true,
          onStart: () => starts++,
        }),
      );
    });
    assert.equal(starts, 0);
    await Renderer.act(() =>
      tree.root.findByType("Image").props.onLoad({ nativeEvent: { source: { width: 1200, height: 400 } } }),
    );
    const hero = tree.root.findByType("AnimatedView").props.style;
    assert.equal(hero.width / hero.height, 3);
    assert.equal(starts, 1);
    await Renderer.act(() => p.events.app("background"));
    await Renderer.act(() => p.events.app("active"));
    assert.equal(starts, 1);
  } finally {
    if (tree) await Renderer.act(() => tree.unmount());
  }
});

for (const [width, height, cinematic] of [
  [365, 180, true],
  [190, 170, false],
  [245, 96, true],
]) {
  test(`Blazing Motorcycle follows the source geometry at ${width}×${height} with one timeline`, async () => {
    const p = player();
    let tree;
    try {
      await Renderer.act(async () => {
        tree = Renderer.create(
          React.createElement(p.Component, {
            variant: "blazing_motorcycle",
            cinematic,
            compact: !cinematic,
            loop: false,
          }),
        );
      });
      await Renderer.act(async () =>
        tree.root.findByType("View").props.onLayout({ nativeEvent: { layout: { width, height } } }),
      );
      await Renderer.act(async () =>
        tree.root.findByType("Image").props.onLoad({ nativeEvent: { source: { width: 1774, height: 887 } } }),
      );
      assert.equal(p.motions.length, 1);
      assert.equal(p.motions[0].config.isInteraction, false);
      assert.equal(p.motions[0].config.duration, 8000);
      assert.equal(tree.root.findAllByType("Atmosphere").length, cinematic ? 0 : 1);
      assert.equal(tree.root.findByType("Image").props.resizeMode, "contain");
      const style = (testID) => tree.root.findByProps({ testID }).props.style;
      const ride = style("motorcycle-ride");
      assert.equal(ride.width / ride.height, 2);
      assert.ok(ride.width <= width && ride.height <= height);
      const [x, y, z] = ride.transform;
      const centers = x.translateX.outputRange.map(
        (dx, i) => width / 2 + dx + 0.166 * ride.width * z.scale.outputRange[i],
      );
      assert.ok(centers[0] < 0 && centers.at(-1) > width);
      for (const i of [5, 6, 7, 8, 9, 10, 11]) {
        assert.ok(Math.abs(centers[i] / width - 0.5) < 0.04, "body remains centered during the hero hold");
        const floor =
          height / 2 + y.translateY.outputRange[i] + (0.895 - 0.5) * ride.height * z.scale.outputRange[i];
        assert.ok(floor < height && floor > height * 0.7, "ground contact stays inside the hero region");
      }
      const pitch = style("motorcycle-suspension").transform[0].rotate.outputRange.map(parseFloat);
      assert.ok(pitch[5] > 0 && pitch[12] < 0, "braking compresses the front, then launch lifts it");
      const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01);
      for (const [name, cx, cy, ratio] of [
        ["front", 1542, 597, 136 / 147],
        ["rear", 762, 528, 103 / 132],
      ]) {
        const mask = style("motorcycle-" + name + "-window"),
          spin = style("motorcycle-" + name + "-spin");
        assert.equal(mask.overflow, "hidden");
        close(mask.left + spin.width / 2, (ride.width * cx) / 1774);
        close(mask.top + spin.top + spin.height / 2, (ride.height * cy) / 887);
        close(mask.transform[0].scaleX, ratio);
        const angle = spin.transform[0].rotate.outputRange.map(parseFloat);
        assert.ok(angle.every((value, i) => !i || value >= angle[i - 1]));
        assert.equal(angle[6], angle[9], "wheel stops through center hold");
        assert.ok(angle.at(-1) - angle.at(-2) > 200, "wheel accelerates on exit");
      }
      const lamp = style("motorcycle-headlight");
      close(lamp.left + lamp.width / 2, (ride.width * 1551) / 1774);
      close(lamp.top + lamp.height / 2, (ride.height * 331) / 887);
      for (const name of ["brake", "beam", "heat", "sparks-0", "sparks-1", "sparks-2"]) {
        const { inputRange, outputRange } = style("motorcycle-" + name).opacity;
        assert.ok(inputRange.every((n, i) => n >= 0 && n <= 1 && (!i || n > inputRange[i - 1])));
        assert.ok(outputRange.every((n) => n >= 0 && n <= 1));
      }
    } finally {
      if (tree) await Renderer.act(() => tree.unmount());
    }
  });
}

test("Cinematic reduced motion keeps one static motorcycle with no spinning light, beam, or sparks", async () => {
  const p = player(true);
  let tree;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        React.createElement(p.Component, { variant: "blazing_motorcycle", cinematic: true, loop: true }),
      );
    });
    await Renderer.act(() => tree.root.findByType("Image").props.onLoad());
    assert.equal(p.motions.length, 0);
    assert.equal(tree.root.findAllByType("Image").length, 1);
    assert.equal(tree.root.findAllByType("Atmosphere").length, 0);
    assert.equal(tree.root.findAllByType("AnimatedView").length, 2);
    for (const layer of tree.root.findAllByType("AnimatedView"))
      assert.deepEqual(layer.props.style.transform, []);
  } finally {
    if (tree) await Renderer.act(() => tree.unmount());
  }
});
