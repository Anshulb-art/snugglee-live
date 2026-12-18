const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");

// Loads the emoticon files with plain stand-ins for the phone's building blocks.
// Every drawn box, shape, button and animation link is written down so the tests can look at it.
function runtime() {
  const seen = { boxes: [], shapes: 0, buttons: [], links: [] }, cache = new Map();
  const flat = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  const box = (props) => { seen.boxes.push({ style: flat(props.style), label: props.accessibilityLabel }); return React.createElement("div", null, props.children); };
  class Value { constructor(v) { this.v = v; } setValue(v) { this.v = v; } interpolate(config) { seen.links.push(config); return { link: config }; } }
  const run = () => ({ start(done) { done?.({ finished: true }); }, stop() {} });
  const rn = {
    View: box, Text: ({ children }) => React.createElement("span", null, children),
    Pressable: (props) => { seen.buttons.push(props); return React.createElement("div", null, typeof props.children === "function" ? props.children({ pressed: false }) : props.children); },
    StyleSheet: { create: (v) => v },
    Animated: { Value, View: box, timing: run, loop: run, sequence: run, delay: run },
    Easing: { linear: (t) => t, quad: (t) => t, back: () => (t) => t, in: (f) => f, out: (f) => f },
    AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) },
  };
  const shape = () => (props) => { seen.shapes++; return React.createElement("g", null, props.children); };
  const svg = { __esModule: true, default: shape() };
  for (const name of ["Circle", "Defs", "Ellipse", "G", "LinearGradient", "Path", "RadialGradient", "Rect", "Stop"]) svg[name] = shape();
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
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", code)(m, m.exports, req);
    return m.exports;
  }
  const file = (name) => load(path.resolve(__dirname, "../src/room/emotes", name));
  const draw = (element) => { seen.boxes = []; seen.shapes = 0; seen.buttons = []; seen.links = []; renderToStaticMarkup(element); return { boxes: seen.boxes, shapes: seen.shapes, buttons: seen.buttons, links: seen.links }; };
  return { file, draw };
}

const r = runtime();
const motion = r.file("emoteMotion.ts"), catalog = r.file("emoteCatalog.ts"), figure = r.file("EmoteFigure.tsx");
const { EMOTES } = catalog;
// Every moving piece of an emoticon, with a note of whether it is a floating effect.
const tracksOf = (emote) => [
  ["body", emote.body, false], ["eyes", emote.eyeTracks, false], ["mouth", emote.mouthTracks, false],
  ["left ear", emote.ears[0], false], ["right ear", emote.ears[1], false],
  ...emote.layers.map((layer, i) => [`${layer.part} ${i}`, layer.tracks, !layer.rides]),
].filter(([, tracks]) => tracks);

test("There are twelve emoticons with their own names and short codes that fit the room record", () => {
  assert.equal(EMOTES.length, 12);
  assert.equal(new Set(EMOTES.map((e) => e.id)).size, 12);
  assert.equal(new Set(EMOTES.map((e) => e.name)).size, 12);
  for (const emote of EMOTES) {
    assert.match(emote.id, /^[a-z]{2,10}$/);
    const code = catalog.emoteCode(emote.id);
    assert.ok(code.length <= 12, `${code} is longer than the reaction record allows`);
    assert.equal(catalog.emoteFromCode(code), emote);
    assert.equal(catalog.emoteById(emote.id), emote);
    const time = catalog.emotePlayTime(emote);
    assert.ok(time >= 2400 && time <= 4500, `${emote.name} plays for ${time} ms`);
    assert.ok(emote.pose >= 0 && emote.pose < 1);
  }
  assert.equal(catalog.emoteFromCode("❤️"), null, "An old heart reaction is not an emoticon");
  assert.equal(catalog.emoteFromCode("e:nothing"), null);
  assert.equal(catalog.emoteFromCode(null), null);
});

test("No two emoticons share a face and effects: each has its own identity", () => {
  const looks = EMOTES.map((e) => [e.eyes, e.mouth, [...new Set(e.layers.map((l) => l.part))].sort().join("+")].join("|"));
  assert.equal(new Set(looks).size, EMOTES.length, looks.join("\n"));
  for (const emote of EMOTES) assert.ok(Object.keys(emote.body).length >= 1 && emote.layers.length >= 1, `${emote.name} needs body movement and an effect`);
});

test("Every movement is safe to play and stays within sensible limits", () => {
  const limits = { opacity: [0, 1], scale: [0, 2], scaleX: [0.5, 1.5], scaleY: [0.05, 1.5], translateX: [-60, 60], translateY: [-60, 60], rotate: [-360, 360] };
  for (const emote of EMOTES) for (const [name, tracks] of tracksOf(emote)) for (const [channel, track] of Object.entries(tracks)) {
    assert.deepEqual(motion.trackProblems(track), [], `${emote.name} ${name} ${channel}`);
    for (const [, value] of track) assert.ok(value >= limits[channel][0] && value <= limits[channel][1], `${emote.name} ${name} ${channel} = ${value}`);
  }
  assert.deepEqual(motion.trackProblems([[0, 1], [0.5, 2]]), ["must end at 1"]);
  assert.ok(motion.trackProblems([[0, 1], [0.6, 2], [0.4, 3], [1, 1]]).length > 0);
});

test("Loops repeat without a visible jump", () => {
  for (const emote of EMOTES) for (const [name, tracks, floating] of tracksOf(emote)) {
    const hidden = floating && tracks.opacity && tracks.opacity[0][1] === 0 && tracks.opacity[tracks.opacity.length - 1][1] === 0;
    for (const [channel, track] of Object.entries(tracks)) {
      const start = track[0][1], end = track[track.length - 1][1];
      const same = start === end || (channel === "rotate" && Math.abs(end - start) % 360 === 0);
      assert.ok(same || hidden, `${emote.name} ${name} ${channel} jumps from ${end} back to ${start} while visible`);
    }
  }
});

test("A track is read correctly between its keys and wraps around", () => {
  const track = [[0, 0], [0.5, 10], [1, 0]];
  assert.equal(motion.sample(track, 0), 0);
  assert.equal(motion.sample(track, 0.25), 5);
  assert.equal(motion.sample(track, 0.5), 10);
  assert.equal(motion.sample(track, 0.75), 5);
  assert.equal(motion.sample(track, 1.25), 5, "The loop wraps");
  assert.equal(motion.sample([[0, 3], [1, 3]], 0.9), 3);
  assert.deepEqual(motion.ranges(track), { inputRange: [0, 0.5, 1], outputRange: [0, 10, 0] });
});

test("Every emoticon draws at any moment and visibly moves", () => {
  for (const emote of EMOTES) {
    const frames = [0, 0.2, 0.4, 0.6, 0.8].map((phase) => r.draw(React.createElement(figure.EmoteStill, { emote, size: 80, phase })));
    for (const frame of frames) {
      assert.ok(frame.shapes >= 12, `${emote.name} drew only ${frame.shapes} shapes`);
      for (const box of frame.boxes) for (const part of box.style.transform ?? []) for (const value of Object.values(part)) assert.ok(typeof value === "string" ? /^-?[\d.]+deg$/.test(value) : Number.isFinite(value), `${emote.name}: ${JSON.stringify(part)}`);
    }
    const poses = new Set(frames.map((frame) => JSON.stringify(frame.boxes.map((box) => [box.style.transform, box.style.opacity]))));
    assert.ok(poses.size >= 4, `${emote.name} shows only ${poses.size} different poses in five moments`);
    assert.equal(frames[0].boxes[0].style.width, 80);
  }
});

test("The live figure uses the same pieces as the still and only native-driven links", () => {
  for (const emote of EMOTES) {
    const still = r.draw(React.createElement(figure.EmoteStill, { emote, size: 72 }));
    const live = r.draw(React.createElement(figure.EmotePlayer, { emote, size: 72 }));
    assert.equal(live.shapes, still.shapes, `${emote.name}: same artwork`);
    assert.equal(live.boxes.length, still.boxes.length + 1, `${emote.name}: the still's pieces plus the pop-in wrapper`);
    assert.equal(live.boxes[0].label, `${emote.name} emoticon`);
    const moving = tracksOf(emote).reduce((n, [, tracks]) => n + Object.keys(tracks).length, 0);
    assert.equal(live.links.length, moving + 1, `${emote.name}: one link per moving channel plus the pop-in`);
    for (const link of live.links) {
      assert.equal(link.inputRange.length, link.outputRange.length);
      for (let i = 1; i < link.inputRange.length; i++) assert.ok(link.inputRange[i] > link.inputRange[i - 1]);
      assert.ok(link.outputRange.every((v) => (typeof v === "string" ? /^-?[\d.]+deg$/.test(v) : Number.isFinite(v))));
    }
  }
  const source = fs.readFileSync(path.resolve(__dirname, "../src/room/emotes/EmoteFigure.tsx"), "utf8");
  assert.equal((source.match(/Animated\.timing\(/g) || []).length, (source.match(/useNativeDriver: true/g) || []).length, "Every animation runs on the native thread");
  assert.doesNotMatch(source, /useNativeDriver: false/);
  assert.match(source, /isReduceMotionEnabled/, "Honours the phone's reduce-motion setting");
});

test("The picker offers every emoticon as a labelled button", () => {
  const picked = [];
  const tray = r.draw(React.createElement(figure.EmotePicker, { onPick: (emote) => picked.push(emote.id) }));
  assert.deepEqual(tray.buttons.map((b) => b.accessibilityLabel), EMOTES.map((e) => `Send ${e.name} emoticon`));
  for (const button of tray.buttons) { assert.equal(button.accessibilityRole, "button"); button.onPress(); }
  assert.deepEqual(picked, EMOTES.map((e) => e.id));
  const off = r.draw(React.createElement(figure.EmotePicker, { onPick() {}, disabled: true }));
  assert.ok(off.buttons.every((b) => b.disabled && b.accessibilityState.disabled));
});

test("The artwork is drawn, not typed: no emoji characters stand in for art", () => {
  for (const name of ["EmoteArt.tsx", "EmoteFigure.tsx", "emoteCatalog.ts"]) {
    const source = fs.readFileSync(path.resolve(__dirname, "../src/room/emotes", name), "utf8");
    assert.doesNotMatch(source, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, name);
    assert.doesNotMatch(source, /require\(|\.png|\.jpg|\.webp/, `${name} needs no image files`);
  }
});
