const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(
  fs.readFileSync(require.resolve("../src/cosmetics/useCosmeticPack.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const load = new Function("exports", "require", code);
const film = "film/kings_arrival";
const scene = "scene/moon-garden";
const music = "music/pool";

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture(t, options = {}) {
  const calls = [], pins = [], released = [], removed = [], history = [];
  let quality = options.quality ?? "high";
  let prefs = { quality: "auto", wifiOnly: true, dataSaver: false };
  const services = {
    "./preferences": {
      useEffectQuality: () => quality,
      useCosmeticPreferences: () => prefs,
      readPreferences: async () => options.read ? options.read() : prefs,
    },
    "./storage": {
      loadPack(id, signal) {
        const job = deferred();
        calls.push({ id, signal, ...job });
        // The resolver can deliberately ignore abort to simulate late I/O.
        return options.load ? options.load(id) : job.promise;
      },
      pinPack(id) {
        pins.push(id);
        return () => released.push(id);
      },
      async removePack(id) {
        removed.push(id);
        if (options.removeFails) throw Error("Storage unavailable");
      },
    },
  };
  const mod = {};
  load(mod, key => {
    if (key === "react") return React;
    if (key in services) return services[key];
    throw Error("Unexpected module " + key);
  });
  let tree;
  function Consumer({ id }) {
    const value = mod.useCosmeticPack(id);
    history.push({ id, ...value });
    return null;
  }
  async function render(id, updates = {}) {
    quality = updates.quality ?? quality;
    prefs = { ...prefs, ...updates.prefs };
    const element = React.createElement(Consumer, { id });
    await act(async () => {
      if (tree) tree.update(element);
      else tree = create(element);
    });
  }
  async function unmount() {
    if (tree) await act(async () => tree.unmount());
    tree = undefined;
  }
  t.after(unmount);
  return {
    render, unmount, history, calls, pins, released, removed,
    get value() { return history.at(-1); },
    finish: (index, uris) => act(async () => calls[index].resolve(uris)),
  };
}

test("a null request has no I/O, pin or active media", async t => {
  const h = fixture(t);
  await h.render(null);
  assert.equal(h.value.status, "fallback");
  assert.equal(h.value.uris, null);
  await act(async () => h.value.invalidate());
  assert.deepEqual(h.calls, []);
  assert.deepEqual(h.removed, []);
  assert.deepEqual(h.pins, []);
});

test("changing IDs masks the previous file immediately, aborts its request and ignores late completion", async t => {
  const h = fixture(t);
  await h.render(scene);
  assert.equal(h.value.status, "loading");
  await h.render(music);
  assert.equal(h.calls[0].signal.aborted, true);
  assert.equal(h.calls[1].signal.aborted, false);
  await h.finish(1, ["file:///pool.m4a"]);
  await h.finish(0, ["file:///old.webp"]);
  assert.deepEqual(h.pins, [music]);
  assert.deepEqual(h.value.uris, ["file:///pool.m4a"]);
  const before = h.history.length;
  await h.render(film);
  for (const snapshot of h.history.slice(before)) {
    assert.equal(snapshot.uris, null);
    assert.equal(snapshot.status, "loading");
  }
  assert.deepEqual(h.released, [music]);
  await h.finish(2, null);
  assert.equal(h.value.status, "fallback");
  assert.deepEqual(h.pins, [music]);
});

test("unmount cancels delivery even if the native job finishes later", async t => {
  const h = fixture(t);
  await h.render(film);
  await h.unmount();
  assert.equal(h.calls[0].signal.aborted, true);
  await h.finish(0, ["file:///cached.jpg"]);
  assert.deepEqual(h.pins, []);
});

test("a pending preference read cannot start a download for a disabled request", async t => {
  const read = deferred();
  const h = fixture(t, { read: () => read.promise });
  await h.render(film);
  await h.render(null);
  await act(async () => read.resolve({ quality: "high" }));
  assert.deepEqual(h.calls, []);
  assert.equal(h.value.status, "fallback");
});

test("standard quality skips film packs, keeps stills and music, and cancels existing film loads", async t => {
  const h = fixture(t, { quality: "standard" });
  await h.render(film);
  assert.equal(h.value.status, "fallback");
  assert.equal(h.calls.length, 0);
  await h.render(scene);
  await h.render(music);
  await h.render(film, { quality: "high" });
  assert.deepEqual(h.calls.map(row => row.id), [scene, music, film]);
  await h.render(film, { quality: "standard" });
  assert.equal(h.calls[2].signal.aborted, true);
  await h.finish(2, ["file:///cancelled.png"]);
  assert.equal(h.value.status, "fallback");
  assert.equal(h.value.uris, null);
});

test("persisted standard quality discovered during hydration resolves to the local player", async t => {
  const h = fixture(t, { read: async () => ({ quality: "standard" }) });
  await h.render(film);
  assert.equal(h.value.status, "fallback");
  assert.equal(h.calls.length, 0);
});

test("data saver can reuse a cached pack and unrelated renders retain the same files and pin", async t => {
  const cached = ["file:///cached.webp"];
  const h = fixture(t, { load: async () => cached });
  await h.render(scene, { prefs: { dataSaver: true } });
  assert.equal(h.value.status, "ready");
  await h.render(scene, { prefs: { roomMotion: false } });
  assert.equal(h.value.uris, cached);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.pins, [scene]);
  assert.deepEqual(h.released, []);
  await h.render(null);
  assert.deepEqual(h.released, [scene]);
  assert.equal(h.value.status, "fallback");
  assert.equal(h.value.uris, null);
  await h.unmount();
  assert.deepEqual(h.released, [scene]);
});

test("a change to Wi-Fi or data saver restarts lookup under the new policy", async t => {
  const h = fixture(t);
  await h.render(music);
  await h.render(music, { prefs: { wifiOnly: false } });
  await h.render(music, { prefs: { dataSaver: true } });
  assert.deepEqual(h.calls.map(row => row.signal.aborted), [true, true, false]);
  await h.finish(2, null);
  assert.equal(h.value.status, "fallback");
});

test("a decode failure hides the pack even when removal fails and releases the pin once", async t => {
  const h = fixture(t, { load: async () => ["file:///broken.png"], removeFails: true });
  await h.render(scene);
  await act(async () => h.value.invalidate());
  assert.equal(h.value.status, "fallback");
  assert.equal(h.value.uris, null);
  assert.deepEqual(h.removed, [scene]);
  await h.unmount();
  assert.deepEqual(h.released, [scene]);
});

test("a late decoder callback for the prior room cannot hide the current room", async t => {
  const h = fixture(t, { load: async id => ["file:///" + id] });
  await h.render(scene);
  const oldError = h.value.invalidate;
  await h.render("scene/coast");
  await act(async () => oldError());
  assert.equal(h.value.status, "ready");
  assert.deepEqual(h.value.uris, ["file:///scene/coast"]);
});

test("late image errors cannot delete valid files after unmount", async t => {
  const h = fixture(t, { load: async () => ["file:///cached.webp"] });
  await h.render(scene);
  const oldError = h.value.invalidate;
  await h.unmount();
  await act(async () => oldError());
  assert.deepEqual(h.removed, []);
  assert.deepEqual(h.released, [scene]);
});

for (const stage of ["read", "load"]) {
  test("a rejected " + stage + " operation settles on the fallback without a stale pin", async t => {
    const h = fixture(t, { [stage]: async () => { throw Error("Unavailable"); } });
    await h.render(music);
    assert.equal(h.value.status, "fallback");
    assert.equal(h.value.uris, null);
    assert.deepEqual(h.pins, []);
  });
}
