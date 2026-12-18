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
  new Function("exports", "require", outputText)(result, (id) => id.endsWith(".png") ? id : imports[id] ?? require(id));
  return result;
}

function runtime(platform = "android") {
  const svgMocks = {
    "react-native-svg": {
      __esModule: true,
      default: "Svg",
      G: "Group",
      Circle: "Circle",
      Path: "Path",
      Stop: "Stop",
      Defs: "Defs",
      LinearGradient: "Gradient",
      RadialGradient: "Radial",
    },
  };
  const graphics = load("PremiumFrameArt", svgMocks);
  const listeners = new Set(),
    appListeners = new Set(),
    motion = [];
  const rn = {
    Platform: { OS: platform },
    Easing: { linear: (x) => x },
    AppState: {
      currentState: "active",
      addEventListener(event, fn) {
        appListeners.add(fn);
        return { remove: () => appListeners.delete(fn) };
      },
    },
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
      Image: "AnimatedImage",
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
      "./JewelFrameArt": load("JewelFrameArt", { ...svgMocks, "react-native": rn,
        "./SignatureFrame": load("SignatureFrame", { "react-native": rn, "./signatureFrameMotion": require("../src/components/signatureFrameMotion") }),
      }),
      "./SovereignArtwork": { SOVEREIGN_FRAME: "sovereign" },
      "./NobilityArt": { NobilityFrame: "NobilityFrame" },
      "./nobilityRanks": require("../src/components/nobilityRanks"),
      "./milestoneFrameLayout": require("../src/components/milestoneFrameLayout"),
    }),
    listeners,
    appListeners,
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

const jewelry = ["luna_moth", "pearl_tide", "solar_regalia", "ember_plume"];

test("each jewelry pair uses identical art and portrait fit, with zero loops on stills and thumbnails", async () => {
  const { AnimatedSeatFrame, resolveFrameVariant, listeners, appListeners, motion } = runtime();
  const skus = jewelry.flatMap((style) => ["still", "motion"].map((mode) => "frame_" + style + "_" + mode));
  for (const sku of skus) assert.equal(resolveFrameVariant(sku, "Translated Royal Level 80"), sku);
  assert.equal(resolveFrameVariant("frame_fake_motion"), "aurora");
  const render = (sku, size) =>
    React.createElement(
      AnimatedSeatFrame,
      { variant: sku, size, speaking: sku.endsWith("_still"), motionEnabled: !sku.endsWith("_motion") },
      React.createElement("Photo"),
    );
  for (const size of [34, 118]) {
    const signatures = new Set();
    for (const style of jewelry) {
      let tree;
      await act(async () => {
        tree = create(render("frame_" + style + "_still", size));
      });
      try {
        const shapes = () =>
          tree.root
            .findAllByType("Path")
            .map((p) => p.props.d)
            .join(" ");
        const art = shapes();
        signatures.add(art);
        const fit = tree.root.findByType("Photo").parent.props.style;
        assert.ok(fit.width > (size + 24) * 0.66 && fit.width < (size + 24) * 0.68);
        assert.equal(fit.width, fit.height);
        await act(async () => tree.update(render("frame_" + style + "_motion", size)));
        assert.equal(shapes(), art);
        assert.deepEqual(tree.root.findByType("Photo").parent.props.style, fit);
        assert.equal(listeners.size, 0);
        assert.equal(appListeners.size, 0);
        assert.deepEqual(motion, []);
      } finally {
        await act(async () => tree.unmount());
      }
    }
    assert.equal(signatures.size, jewelry.length);
  }
});

test("four motion styles run distinct native timelines, pause on background and preserve the still portrait", async () => {
  const { AnimatedSeatFrame, listeners, appListeners, motion } = runtime();
  const design = (style, speaking = false) =>
    React.createElement(
      AnimatedSeatFrame,
      { variant: "frame_" + style + "_motion", size: 96, speaking },
      React.createElement("Photo"),
    );
  const durations = new Set();
  for (const style of jewelry) {
    const initial = motion.length;
    let tree;
    await act(async () => {
      tree = create(design(style));
    });
    try {
      assert.equal(listeners.size, 1);
      assert.equal(appListeners.size, 1);
      assert.equal(motion.length, initial + 1);
      assert.equal(motion.at(-1).useNativeDriver, true);
      assert.equal(motion.at(-1).isInteraction, false);
      durations.add(motion.at(-1).duration);
      if (style === "luna_moth")
        assert.ok(tree.root.findByProps({ testID: "luna_moth-left" }).props.style.transform[1].scaleX);
      if (style === "pearl_tide")
        assert.ok(tree.root.findByProps({ testID: "pearl-current" }).props.style.transform[0].rotate);
      if (style === "solar_regalia")
        assert.equal(tree.root.findAllByProps({ testID: "frame-reflection" }).length, 6);
      if (style === "ember_plume") assert.ok(tree.root.findAllByProps({ testID: "plume-ember" }).length > 2);
      await act(async () => tree.update(design(style, true)));
      assert.equal(motion.length, initial + 1, "speaking reuses the embellishment clock");
      for (let p = tree.root.findByType("Photo").parent; p; p = p.parent)
        assert.notEqual(p.type, "AnimatedView");
      await act(async () => appListeners.forEach((fn) => fn("background")));
      assert.equal(motion.at(-1), "stop");
      assert.equal(tree.root.findAllByProps({ testID: "frame-reflection" }).length, 0);
      await act(async () => appListeners.forEach((fn) => fn("active")));
      assert.equal(motion.length, initial + 3);
      await act(async () => listeners.forEach((fn) => fn(true)));
      assert.equal(motion.at(-1), "stop");
      await act(async () => tree.update(design(style)));
      assert.equal(tree.root.findAllByProps({ testID: "frame-reflection" }).length, 0);
    } finally {
      await act(async () => tree.unmount());
    }
    assert.equal(listeners.size, 0);
    assert.equal(appListeners.size, 0);
  }
  assert.equal(durations.size, 4);
});

test("web motion uses the repeating browser driver and releases it on unmount", async () => {
  const { AnimatedSeatFrame, motion } = runtime("web");
  let tree;
  await act(async () => {
    tree = create(React.createElement(AnimatedSeatFrame, { variant: "frame_luna_moth_motion" },
      React.createElement("Photo")));
  });
  try {
    assert.equal(motion.length, 1);
    assert.equal(motion[0].useNativeDriver, false);
  } finally { await act(() => tree.unmount()); }
  assert.equal(motion.at(-1), "stop");
});

const signature = ["victory_laurel","frost_regalia","sakura_blush","jade_guardian","amethyst_orbit","ruby_phoenix"];
test("All twelve signature variants preserve their own calibrated portrait and share the seat clock",async()=>{
  for(const key of signature) {
    const {AnimatedSeatFrame,resolveFrameVariant,listeners,motion,appListeners}=runtime();
    const render=(mode,enabled=true)=>{
      const sku="frame_"+key+"_"+mode;
      assert.equal(resolveFrameVariant(sku,"Translated Royal Level 60"),sku);
      return React.createElement(AnimatedSeatFrame,{variant:sku,size:78,motionEnabled:enabled},React.createElement("Photo"));
    };
    let tree;
    await act(async()=>{tree=create(render("still"))});
    try{
      const cover=()=>tree.root.findByType("Image").props.source;
      const fit=()=>tree.root.findByType("Photo").parent.props.style;
      const opening=fit(), art=cover();
      assert.equal(art,"../../assets/frames/"+key+".png");
      assert.ok(opening.width>48 && opening.width<65);
      assert.equal(opening.width,opening.height);
      assert.equal(opening.left,opening.top);
      assert.deepEqual(motion,[]);
      await act(async()=>tree.update(render("motion",false)));
      assert.equal(cover(),art);
      assert.deepEqual(motion,[]);
      await act(async()=>tree.update(render("motion")));
      assert.equal(cover(),art);
      assert.deepEqual(opening,fit());
      assert.equal(motion.length,1);
      assert.equal(motion[0].useNativeDriver,true);
      assert.ok(tree.root.findAllByType('AnimatedImage').length>=6);
      await act(async()=>{for(const listener of listeners)listener(true)});
      assert.equal(tree.root.findAllByType('AnimatedImage').length,0);
      assert.equal(cover(),art);
      assert.equal(motion.at(-1),"stop");
    }finally{await act(async()=>tree.unmount())}
    assert.equal(appListeners.size,0);
    assert.equal(listeners.size,0);
  }
});
test("Signature frame light paths loop on transparent keys with no missing resources",()=>{
  const {signatureFrameMotion}=require("../src/components/signatureFrameMotion");
  const distinct=new Set();
  for(const name of signature){
    const layers=signatureFrameMotion(name);
    distinct.add(JSON.stringify(layers));
    for(const {sprite,frames} of layers){
      const texture=sprite==="light"?name+"-light":sprite;
      assert.ok(readFileSync(__dirname+"/../assets/frames/"+texture+".png").length>0);
      assert.equal(frames[0][5],0);assert.equal(frames.at(-1)[5],0);
      for(let i=0;i<frames.length;i++){
        const [t,x,y,size,angle,alpha]=frames[i];
        assert.ok(frames[i].every(Number.isFinite));
        assert.ok(t>=0&&t<=1&&(!i||t>frames[i-1][0]));
        assert.ok(x>=0&&x<=1&&y>=0&&y<=1&&size>0&&alpha>=0&&alpha<=1);
      }
    }
  }
  assert.equal(distinct.size,6);
});
