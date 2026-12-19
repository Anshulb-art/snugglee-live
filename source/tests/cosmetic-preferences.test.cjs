const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { act, create } = require("react-test-renderer");
const ts = require("typescript");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(
  fs.readFileSync(path.resolve(__dirname, "../src/cosmetics/preferences.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } },
).outputText;
const load = new Function("exports", "require", code);
const storageKey = "snugglee.media.v1";
const defaults = {
  quality: "auto", wifiOnly: true, dataSaver: false,
  entrances: true, gifts: true, roomMotion: true,
};

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

// One isolated module instance per test or simulated app restart. Exercise the
// actual store, write queue, parser and hooks with only native services mocked.
function runtime(options = {}) {
  const reads = [], writes = [], motionListeners = new Set();
  const storage = {
    async getItem(key) {
      reads.push(key);
      return options.read ? options.read() : options.raw ?? null;
    },
    async setItem(key, value) {
      const row = { key, value: JSON.parse(value) };
      writes.push(row);
      if (options.write) await options.write(row.value, writes.length);
    },
  };
  const AccessibilityInfo = {
    isReduceMotionEnabled: options.queryMotion ?? (async () => false),
    addEventListener(event, callback) {
      assert.equal(event, "reduceMotionChanged");
      motionListeners.add(callback);
      return { remove() { motionListeners.delete(callback); } };
    },
  };
  const api = {};
  load(api, (id) => {
    if (id === "react") return React;
    if (id === "react-native") return { AccessibilityInfo };
    if (id === "@react-native-async-storage/async-storage") return { __esModule: true, default: storage };
    if (id === "expo-device") {
      if (options.missingDevice) throw Error("No native device module");
      return { totalMemory: options.bytes ?? null };
    }
    throw Error("Unexpected import " + id);
  });
  return { ...api, reads, writes, motionListeners };
}

test("a fresh install starts on Wi-Fi only, reads once, and never writes just to open settings", async () => {
  const h = runtime();
  assert.equal(h.reads.length, 0);
  const a = await Promise.all([h.readPreferences(), h.readPreferences()]);
  assert.deepEqual(a[0], defaults);
  assert.strictEqual(a[1], a[0]);
  assert.strictEqual(await h.readPreferences(), a[0]);
  assert.deepEqual(h.reads, [storageKey]);
  assert.deepEqual(h.writes, []);
});

test("saved options are validated by field and unknown fields cannot survive rewrites", async () => {
  const h = runtime({ raw: JSON.stringify({
    quality: "turbo", wifiOnly: "false", dataSaver: true, entrances: 0,
    gifts: false, roomMotion: null, unsupported: true,
  }) });
  const expected = { ...defaults, dataSaver: true, gifts: false };
  assert.deepEqual(await h.readPreferences(), expected);
  await h.setCosmeticPreference("quality", "high");
  assert.deepEqual(h.writes, [{ key: storageKey, value: { ...expected, quality: "high" } }]);
  const restarted = runtime({ raw: JSON.stringify(h.writes[0].value) });
  assert.deepEqual(await restarted.readPreferences(), { ...expected, quality: "high" });
});

test("malformed JSON or an unreadable policy conservatively blocks downloads without writing defaults", async () => {
  for (const options of [{ raw: "{" }, { read: async () => { throw Error("Read failed"); } }]) {
    const h = runtime(options);
    assert.deepEqual(await h.readPreferences(), { ...defaults, dataSaver: true });
    assert.equal(h.writes.length, 0);
    await h.setCosmeticPreference("gifts", false);
    assert.deepEqual(h.writes[0].value, { ...defaults, dataSaver: true, gifts: false });
  }
});

test("rapid edits wait for hydration and persist one at a time without losing unrelated fields", async () => {
  const original = { ...defaults, quality: "standard", wifiOnly: false };
  const hydrate = deferred(), started = deferred(), finish = deferred();
  const h = runtime({
    read: () => hydrate.promise,
    write: (_, n) => {
      if (n === 1) { started.resolve(); return finish.promise; }
    },
  });
  const opening = h.readPreferences();
  const a = h.setCosmeticPreference("dataSaver", true);
  const b = h.setCosmeticPreference("quality", "ultra");
  const c = h.setCosmeticPreference("dataSaver", false);
  assert.equal(h.writes.length, 0);
  hydrate.resolve(JSON.stringify(original));
  await started.promise;
  assert.deepEqual(await opening, original);
  assert.deepEqual(await h.readPreferences(), original, "uncommitted choices remain private");
  assert.equal(h.writes.length, 1, "later writes cannot race the pending write");
  finish.resolve();
  await Promise.all([a, b, c]);
  assert.deepEqual(h.reads, [storageKey]);
  assert.deepEqual(h.writes.map(row => row.value), [
    { ...original, dataSaver: true },
    { ...original, dataSaver: true, quality: "ultra" },
    { ...original, quality: "ultra" },
  ]);
  assert.deepEqual(await h.readPreferences(), { ...original, quality: "ultra" });
});

test("a rejected write leaves the last saved policy intact, and later writes and unsubscribe work", async () => {
  const h = runtime({ write: (_, n) => { if (n === 1) throw Error("No space"); } });
  const before = await h.readPreferences();
  let changes = 0;
  const unsubscribe = h.subscribePreferences(() => { changes += 1; });
  await assert.rejects(h.setCosmeticPreference("wifiOnly", false), /No space/);
  assert.strictEqual(await h.readPreferences(), before);
  assert.equal(changes, 0);
  await h.setCosmeticPreference("roomMotion", false);
  assert.equal(changes, 1);
  assert.deepEqual(await h.readPreferences(), { ...defaults, roomMotion: false });
  unsubscribe();
  await h.setCosmeticPreference("entrances", false);
  assert.equal(changes, 1);
  assert.deepEqual(h.writes.at(-1), {
    key: storageKey, value: { ...defaults, roomMotion: false, entrances: false },
  });
});

test("auto quality uses conservative tiers at memory boundaries, with manual choice and Reduce Motion precedence", () => {
  const { resolveQuality } = runtime();
  for (const [bytes, tier] of [
    [null, "standard"], [0, "standard"], [3_799_999_999, "standard"],
    [3_800_000_000, "high"], [7_499_999_999, "high"], [7_500_000_000, "ultra"],
  ]) {
    assert.equal(resolveQuality(defaults, bytes, false), tier);
    for (const quality of ["auto", "standard", "high", "ultra"]) {
      const saved = { ...defaults, quality };
      if (quality !== "auto") assert.equal(resolveQuality(saved, bytes, false), quality);
      assert.equal(resolveQuality(saved, bytes, true), "standard");
    }
  }
});

async function observe(t, h) {
  let tree, quality, preferences;
  function Probe() {
    preferences = h.useCosmeticPreferences();
    quality = h.useEffectQuality();
    return null;
  }
  await act(async () => { tree = create(React.createElement(Probe)); });
  const close = async () => act(async () => { tree?.unmount(); tree = null; });
  t.after(close);
  return {
    close,
    get quality() { return quality; },
    get preferences() { return preferences; },
    motion: (enabled) => act(async () => { h.motionListeners.forEach(fn => fn(enabled)); }),
  };
}

test("live hooks share hydration, respond to system and app changes, and remove listeners on unmount", async (t) => {
  const h = runtime({
    bytes: 8_000_000_000, raw: JSON.stringify({ gifts: false }),
    queryMotion: async () => true,
  });
  const screen = await observe(t, h);
  assert.equal(h.motionListeners.size, 1);
  assert.deepEqual(h.reads, [storageKey]);
  assert.equal(screen.preferences.gifts, false);
  assert.equal(screen.quality, "standard");
  await screen.motion(false);
  assert.equal(screen.quality, "ultra");
  await act(async () => h.setCosmeticPreference("quality", "high"));
  assert.equal(screen.quality, "high");
  await screen.motion(true);
  assert.equal(screen.quality, "standard");
  assert.equal(screen.preferences.quality, "high", "accessibility override must not rewrite the saved choice");
  await screen.close();
  assert.equal(h.motionListeners.size, 0);
});

test("a missing memory module and an unavailable motion query do not crash the room", async (t) => {
  const h = runtime({ missingDevice: true, queryMotion: async () => { throw Error("Unavailable"); } });
  const screen = await observe(t, h);
  assert.equal(screen.quality, "standard");
});

test("a late initial Reduce Motion query cannot undo a newer system event", async (t) => {
  const query = deferred();
  const h = runtime({ bytes: 8_000_000_000, queryMotion: () => query.promise });
  const screen = await observe(t, h);
  await screen.motion(true);
  await act(async () => { query.resolve(false); });
  assert.equal(screen.quality, "standard");
  await screen.motion(false);
  assert.equal(screen.quality, "ultra");
});
