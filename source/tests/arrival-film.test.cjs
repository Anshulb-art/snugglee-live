const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const React = require("react");
const { act, create } = require("react-test-renderer");
const ts = require("typescript");
global.IS_REACT_ACT_ENVIRONMENT = true;

const source = fs.readFileSync(require.resolve("../src/components/ArrivalFilm.tsx"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
    target: ts.ScriptTarget.ES2022,
  },
});

async function player(t, { state = "active", count = 16, frames, durationMs, canRecover = false } = {}) {
  let now = 0,
    id = 0,
    app,
    tree;
  const raf = new Map(),
    timers = new Map(),
    events = [];
  const rn = {
    View: "View",
    Image: "Image",
    StyleSheet: { absoluteFill: { position: "absolute" } },
    AppState: {
      currentState: state,
      addEventListener(name, fn) {
        assert.equal(name, "change");
        app = fn;
        return {
          remove() {
            app = null;
          },
        };
      },
    },
  };
  const exports = {};
  new Function(
    "require",
    "exports",
    "Date",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "setTimeout",
    "clearTimeout",
    outputText,
  )(
    (name) => {
      if (name === "react-native") return rn;
      if (name === "react" || name === "react/jsx-runtime") return require(name);
      throw new Error("Unexpected film dependency " + name);
    },
    exports,
    { now: () => now },
    (fn) => {
      raf.set(++id, fn);
      return id;
    },
    (key) => raf.delete(key),
    (fn, delay) => {
      timers.set(++id, { fn, at: now + delay });
      return id;
    },
    (key) => timers.delete(key),
  );
  const sheets = Array.from({ length: count }, (_, n) => ({ uri: "film-" + n + ".jpg" }));
  const view = (tag = "") =>
    React.createElement(exports.ArrivalFilm, {
      sheets, frames,
      durationMs,
      onStart: () => events.push("start" + tag),
      onUnavailable: canRecover ? () => events.push("fallback") : undefined,
      onDecodeError: canRecover ? () => events.push("invalidate") : undefined,
      onComplete: () => events.push("complete" + tag),
      onError: (message) => {
        assert.ok(message);
        events.push("error" + tag);
      },
    });
  const images = () => tree.root.findAllByType("Image");
  const visible = () => {
    const active = images().filter((node) => node.props.style.opacity > 0);
    assert.equal(active.length, 1);
    assert.ok(images().length <= 2);
    return active[0];
  };
  const layout = (width, height) =>
    act(() => {
      tree.root
        .findByProps({ testID: "arrival-film" })
        .props.onLayout({ nativeEvent: { layout: { width, height } } });
    });
  const jump = (ms, render = true) =>
    act(() => {
      now = ms;
      for (const [key, timer] of timers) {
        if (timer.at <= now) {
          timers.delete(key);
          timer.fn();
        }
      }
      if (render) {
        const callbacks = [...raf.values()];
        raf.clear();
        for (const fn of callbacks) fn(now);
      }
    });
  const unmount = () => act(() => tree.unmount());
  const stopped = () => {
    assert.equal(raf.size, 0);
    assert.equal(timers.size, 0);
    assert.ok(!app);
  };
  await act(() => {
    tree = create(view());
  });
  t.after(async () => {
    await unmount();
    stopped();
  });
  if (tree.toJSON()) await layout(350, 240);
  return {
    events,
    images,
    visible,
    layout,
    jump,
    unmount,
    stopped,
    load: (index) => act(() => images()[index].props.onLoad()),
    rerender: () => act(() => tree.update(view("2"))),
    background: () => act(() => app("background")),
  };
}

test("All 192 frames play in row order at 24 fps with only two mounted sheets", async (t) => {
  const p = await player(t);
  await p.jump(900);
  await p.load(1);
  assert.deepEqual(p.events, []);
  await p.load(0);
  await p.load(0);
  const firstOnLoad = p.images()[0].props.onLoad;
  for (let frame = 0; frame < 192; frame++) {
    const incoming = p.images()[1];
    await p.jump(900 + Math.ceil((frame * 1000) / 24));
    const image = p.visible(),
      cell = frame % 12;
    if (frame > 0 && !cell) {
      assert.equal(image, incoming, "promote the decoded component without remounting it");
      if (frame < 180) await p.load(1);
    }
    assert.equal(image.props.source.uri, "film-" + Math.floor(frame / 12) + ".jpg");
    assert.equal(image.props.fadeDuration, 0);
    assert.equal(image.props.style.width, 1050);
    assert.equal(image.props.style.height, 800);
    assert.deepEqual(image.props.style.transform, [
      { translateX: -(cell % 3) * 350 },
      { translateY: -Math.floor(cell / 3) * 200 },
    ]);
    if (frame < 12) assert.equal(image.props.onLoad, firstOnLoad);
    assert.deepEqual(p.events, ["start"]);
  }
  assert.equal(p.images().length, 1);
  await p.jump(8900, false);
  assert.deepEqual(p.events, ["start", "complete"]);
  assert.equal(p.images().length, 0);
  p.stopped();
});

test("A seven-second cut uses all 192 cells and finishes at its own deadline", async (t) => {
  const p = await player(t, { durationMs: 7000 });
  await p.load(0);
  for (let frame = 0; frame < 192; frame++) {
    if (frame % 12 === 0 && frame > 0) await p.load(1);
    await p.jump(Math.ceil((frame * 7000) / 192));
    const image = p.visible(),
      cell = frame % 12;
    assert.equal(image.props.source.uri, "film-" + Math.floor(frame / 12) + ".jpg");
    assert.deepEqual(image.props.style.transform, [
      { translateX: -(cell % 3) * 350 },
      { translateY: -Math.floor(cell / 3) * 200 },
    ]);
  }
  await p.jump(6999);
  assert.deepEqual(p.events, ["start"]);
  await p.jump(7000);
  assert.deepEqual(p.events, ["start", "complete"]);
});

for (const [durationMs, expected] of [
  [NaN, 8000],
  [1, 4000],
  [999999, 12000],
]) {
  test("Invalid or excessive playback duration is bounded at " + expected + "ms", async (t) => {
    const p = await player(t, { durationMs });
    await p.load(0);
    await p.jump(expected - 1, false);
    assert.deepEqual(p.events, ["start"]);
    await p.jump(expected, false);
    assert.deepEqual(p.events, ["start", "complete"]);
  });
}

test("Delayed decodes hold a valid frame, then catch up without changing the deadline", async (t) => {
  const p = await player(t);
  await p.load(0);
  const old = p.visible().props;
  await p.jump(710);
  assert.equal(p.visible().props.source.uri, "film-0.jpg");
  assert.deepEqual(p.visible().props.style.transform, [{ translateX: -700 }, { translateY: -600 }]);
  await p.load(1);
  await p.jump(750);
  assert.equal(p.visible().props.source.uri, "film-1.jpg");
  assert.deepEqual(p.visible().props.style.transform, [{ translateX: -0 }, { translateY: -400 }]);
  await act(() => old.onError());
  await p.jump(3300);
  await p.load(1);
  await p.jump(3310);
  assert.equal(p.images()[1].props.source.uri, "film-6.jpg");
  await p.load(1);
  await p.jump(3320);
  assert.equal(p.visible().props.source.uri, "film-6.jpg");
  await p.rerender();
  await p.layout(510, 160);
  assert.equal(p.visible().props.style.width, 840);
  assert.equal(p.visible().props.style.height, 640);
  assert.deepEqual(p.events, ["start"]);
  await p.jump(8000);
  assert.deepEqual(p.events, ["start", "complete2"]);
  p.stopped();
});

for (const mode of ["missing", "first", "timeout", "next"]) {
  test("Film failures release both sheets and report exactly once · " + mode, async (t) => {
    const p = await player(t, { count: mode === "missing" ? 15 : 16 });
    const first = p.images()[0]?.props;
    if (mode === "next") await p.load(0);
    if (mode === "timeout") await p.jump(4600);
    if (mode === "first" || mode === "next")
      await act(() => p.images()[mode === "first" ? 0 : 1].props.onError());
    await act(() => {
      first?.onLoad();
      first?.onError();
    });
    await p.jump(9000);
    assert.deepEqual(p.events, mode === "next" ? ["start", "error", "complete"] : ["error", "complete"]);
    assert.equal(p.images().length, 0);
    p.stopped();
  });
}

test("An unreadable cached sheet before first paint transfers completion to the local player", async (t) => {
  const p = await player(t, { canRecover: true });
  const image = p.images()[0].props;
  await act(() => image.onError());
  await act(() => { image.onLoad(); image.onError(); });
  await p.jump(9000);
  assert.deepEqual(p.events, ["invalidate", "fallback"]);
  p.stopped();
});

test("A slow first layout falls back inside the room deadline and preserves the cache", async (t) => {
  const p = await player(t, { canRecover: true });
  await p.jump(1200);
  assert.deepEqual(p.events, ["fallback"]);
  p.stopped();
});

test("A broken sheet after playback starts cannot trigger a second animation", async (t) => {
  const p = await player(t, { canRecover: true });
  await p.load(0);
  await act(() => p.images()[1].props.onError());
  assert.deepEqual(p.events, ["start", "invalidate", "error", "complete"]);
  p.stopped();
});

test("A film is never started in the background", async (t) => {
  const p = await player(t, { state: "background" });
  assert.deepEqual(p.events, ["complete"]);
  assert.equal(p.images().length, 0);
  p.stopped();
});

for (const mode of ["background", "unmount"]) {
  test("Pending loads and ticks cannot revive an interrupted entrance · " + mode, async (t) => {
    const p = await player(t);
    await p.load(0);
    const pending = p.images()[1].props;
    await p[mode]();
    p.stopped();
    await act(() => {
      pending.onLoad();
      pending.onError();
    });
    await p.jump(10000);
    assert.deepEqual(p.events, mode === "background" ? ["start", "complete"] : ["start"]);
  });
}

test("The film manifest resolves to complete, distinct, correctly sized royal JPEG and transparent vehicle PNG sheets", () => {
  const { hasArrivalFilm, entranceDurationMs } = require("../src/components/entrancePlayback");
  const path = require("node:path");
  const packs = require("../src/cosmetics/packs.json");
  const films = Object.fromEntries(Object.entries(packs)
    .filter(([key]) => key.startsWith("film/"))
    .map(([key, pack]) => [key.slice(5), pack.files.map(({ path: file }) => path.resolve(__dirname, "../assets", file))]));
  assert.deepEqual(Object.keys(films).sort(), ["blazing_motorcycle", "kings_arrival", "queens_arrival", "red_sports_car"]);
  assert.equal(new Set(Object.values(films).flat()).size, 78);
  const royal = { kings_arrival: "king", queens_arrival: "queen" };
  assert.equal(hasArrivalFilm("not_an_entrance"), false);
  for (const [variant, pages] of Object.entries(films)) {
    assert.equal(hasArrivalFilm(variant), true);
    assert.equal(entranceDurationMs(variant), variant === "blazing_motorcycle" ? 8000 : royal[variant] ? 9000 : 7000);
    assert.equal(pages.length, royal[variant] ? 23 : 16);
    assert.equal(new Set(pages).size, pages.length);
    pages.forEach((file, i) => {
      if (!royal[variant]) {
        const prefix = variant === "red_sports_car" ? "car" : "bike";
        assert.equal(path.basename(file), prefix + "-" + String(i).padStart(2, "0") + ".png");
        const png = fs.readFileSync(file);
        assert.equal(png.readUInt32BE(0), 0x89504e47);
        assert.equal(png.readUInt32BE(16), 672 * 3);
        assert.equal(png.readUInt32BE(20), 384 * 4);
        assert.ok(png[25] === 6 || (png[25] === 3 && png.includes(Buffer.from("tRNS"))));
        return;
      }
      assert.ok(file.endsWith("-" + String(i).padStart(2, "0") + ".jpg"));
      if (royal[variant]) assert.ok(path.basename(file).startsWith(royal[variant] + "-"));
      const jpeg = fs.readFileSync(file);
      assert.equal(jpeg.readUInt16BE(0), 0xffd8);
      assert.equal(jpeg.readUInt16BE(jpeg.length - 2), 0xffd9);
      let offset = 2;
      while (offset < jpeg.length && jpeg.readUInt16BE(offset) !== 0xffc0) {
        assert.equal(jpeg[offset], 255);
        offset += jpeg.readUInt16BE(offset + 2) + 2;
      }
      assert.equal(jpeg.readUInt16BE(offset + 5), 384 * 4);
      assert.equal(jpeg.readUInt16BE(offset + 7), 672 * 3);
    });
  }
});

test("Both coronations use 270 frames without a blank tail or replay", async (t) => {
  const p = await player(t, { durationMs: 9000, count: 23, frames: 270 });
  await p.load(0);
  for (let frame=0; frame<270; frame++) {
    if (frame && frame % 12 === 0) await p.load(1);
    await p.jump(Math.ceil(frame*1000/30));
    const image=p.visible(), cell=frame%12;
    assert.equal(image.props.source.uri, "film-" + Math.floor(frame/12) + ".jpg");
    assert.deepEqual(image.props.style.transform, [
      {translateX: -(cell % 3)*350}, {translateY: -Math.floor(cell/3)*200},
    ]);
  }
  await p.jump(8999);
  assert.deepEqual(p.visible().props.style.transform,[{translateX:-700},{translateY:-200}]);
  await p.jump(9000);
  assert.deepEqual(p.events, ["start","complete"]);
  p.stopped();
});
