const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
const packs = require("../src/cosmetics/packs.json");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function screen(t, overrides = {}) {
  const values = {
    quality: "auto", dataSaver: false, wifiOnly: true, entrances: true, gifts: true, roomMotion: true,
  };
  const writes = [], alerts = [], cached = { "scene/garden": 1_200_000, "music/carrom": 400_000 };
  const storage = {
    getCacheUsage: async () => {
      const groups = {}, items = Object.entries(cached);
      for (const [id, bytes] of items) {
        const key = id.split("/")[0];
        groups[key] = (groups[key] || 0) + bytes;
      }
      return { bytes: items.reduce((sum, [, n]) => sum + n, 0), limit: 250_000_000, groups, packs: { ...cached } };
    },
    clearCosmeticCache: async () => { for (const key of Object.keys(cached)) delete cached[key]; },
    downloadPack: async (id) => {
      cached[id] = packs[id].files.reduce((sum, file) => sum + file.bytes, 0);
      return true;
    },
    removePack: async (id) => { delete cached[id]; },
    ...overrides,
  };
  const mocks = {
    "react-native": {
      View: "View", Pressable: "Pressable", Switch: "Switch", Text: "Text",
      Alert: { alert: (...args) => alerts.push(args) },
      StyleSheet: { create: (s) => s, hairlineWidth: 1 },
    },
    "lucide-react-native": { Check: "Check" },
    "../theme/appearance": require("./appearance-fixture.cjs"),
    "./storage": storage,
    "./packs.json": packs,
    "./preferences": {
      useCosmeticPreferences: () => values,
      useEffectQuality: () => values.quality === "auto" ? "high" : values.quality,
      setCosmeticPreference: async (key, value) => {
        values[key] = value;
        writes.push([key, value]);
      },
    },
  };
  const code = ts.transpileModule(fs.readFileSync("src/cosmetics/CosmeticSettings.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function("exports", "require", code)(exports, (id) => mocks[id] ?? require(id));
  const render = () => React.createElement(exports.CosmeticSettings);
  let tree;
  await act(async () => { tree = create(render()); });
  const unmount = async () => act(async () => { tree?.unmount(); tree = null; });
  t.after(unmount);
  const control = (label) => tree.root.findByProps({ accessibilityLabel: label }).props;
  return {
    alerts, cached, writes, control, unmount,
    rerender: () => act(async () => tree.update(render())),
    press: (label) => act(async () => control(label).onPress()),
    toggle: (label, enabled) => act(async () => control(label).onValueChange(enabled)),
    text: () => tree.root.findAllByType("Text").map((n) => n.children.join("")).join("|"),
    confirm: () => act(async () => alerts.at(-1)[2].find((item) => item.style === "destructive").onPress()),
  };
}

test("Device settings honor persisted preferences and block new downloads when Data saver is on", async (t) => {
  const s = await screen(t);
  assert.equal(s.control("Auto").accessibilityState.checked, true);
  assert.equal(s.control("Wi-Fi only").value, true);
  assert.match(s.text(), /Auto selected High/);
  for (const mode of ["Standard", "High", "Ultra"]) await s.press(mode);
  for (const label of ["Entrance effects", "Gift animations", "Room animations", "Wi-Fi only"]) {
    await s.toggle(label, false);
  }
  await s.toggle("Data saver", true);
  await s.rerender();
  assert.equal(s.control("Download Blazing Motorcycle").disabled, true);
  assert.equal(s.control("Ultra").accessibilityState.checked, true);
  assert.deepEqual(s.writes, [
    ["quality","standard"], ["quality","high"], ["quality","ultra"],
    ["entrances",false], ["gifts",false], ["roomMotion",false], ["wifiOnly",false], ["dataSaver",true],
  ]);
});

test("Cache totals refresh after download, and removal and clear both require confirmation", async (t) => {
  const s = await screen(t);
  assert.match(s.text(), /1.6 MB of 250 MB.*Entrances\|0 MB.*Room backgrounds\|1.2 MB.*Game music\|0.4 MB/);
  await s.press("Download Queen’s Arrival");
  assert.ok(s.cached["film/queens_arrival"] > 0);
  assert.match(s.text(), /Entrance downloaded/);
  await s.press("Remove download of Queen’s Arrival");
  assert.ok(s.cached["film/queens_arrival"] > 0);
  await s.confirm();
  assert.deepEqual(Object.keys(s.cached), ["scene/garden", "music/carrom"]);
  await s.press("Clear cache");
  assert.match(s.alerts.at(-1)[1], /items stay in your account/);
  assert.equal(Object.keys(s.cached).length, 2);
  await s.confirm();
  assert.match(s.text(), /0 MB of 250 MB/);
  assert.ok(s.control("Clear cache").disabled);
});

test("Cancel and closing the panel both abort the active pack request", async (t) => {
  const signals = [];
  const s = await screen(t, {
    downloadPack: (_, signal) => new Promise((resolve) => {
      signals.push(signal);
      signal.addEventListener("abort", () => resolve(false));
    }),
  });
  await s.press("Download King’s Arrival");
  assert.ok(s.control("Clear cache").disabled);
  await s.press("Cancel download of King’s Arrival");
  assert.ok(signals[0].aborted);
  assert.match(s.text(), /Download canceled/);
  await s.press("Download Red Sports Car");
  await s.unmount();
  assert.ok(signals[1].aborted);
});

test("Storage failures stay local and leave a retry path", async (t) => {
  let offline = true;
  const s = await screen(t, {
    getCacheUsage: async () => {
      if (offline) throw Error("not available");
      return { bytes: 0, limit: 250_000_000, groups: {}, packs: {} };
    },
    downloadPack: async () => false,
  });
  assert.match(s.text(), /Couldn’t check storage/);
  offline = false;
  await s.press("Refresh storage");
  await s.press("Download Red Sports Car");
  assert.match(s.text(), /Check your connection/);
  assert.equal(s.control("Download Red Sports Car").disabled, false);
});

test("Turning on Data saver cancels an active download, and a busy file stays visible after attempted removal", async (t) => {
  let signal;
  const s = await screen(t, {
    downloadPack: (id, current) => new Promise((resolve) => {
      signal = current;
      current.addEventListener("abort", () => resolve(false));
    }),
    removePack: async () => {},
  });
  await s.press("Download Red Sports Car");
  await s.toggle("Data saver", true);
  assert.ok(signal.aborted);
  s.cached["film/queens_arrival"] = 8_500_000;
  await s.press("Refresh storage");
  await s.press("Remove download of Queen’s Arrival");
  await s.confirm();
  assert.match(s.text(), /This entrance is still saved/);
  assert.equal(s.control("Remove download of Queen’s Arrival").disabled, false);
});
