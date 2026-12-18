const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync("src/friend/VoicePicker.tsx", "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;

function load(locale = "de_AT-u-nu-latn") {
  const mockIntl = { DateTimeFormat: () => ({ resolvedOptions: () => ({ locale }) }) };
  const names = { get: (obj, key) => obj[key] ?? key };
  function fakeRequire(id) {
    if (id === "react" || id === "react/jsx-runtime") return require(id);
    if (id === "react-native")
      return new Proxy(
        {
          StyleSheet: { create: (styles) => styles },
          Platform: { OS: "ios" },
          I18nManager: { isRTL: true },
          FlatList: ({ data, renderItem }) =>
            React.createElement(
              "List",
              null,
              data.map((item) =>
                React.createElement(React.Fragment, { key: item.id }, renderItem({ item })),
              ),
            ),
        },
        names,
      );
    if (id === "react-native-safe-area-context" || id === "../components/VoiceIcons")
      return new Proxy({}, names);
    throw Error(id);
  }
  const api = {};
  new Function("exports", "require", "Intl", code)(api, fakeRequire, mockIntl);
  return api;
}

const us = { id: "us", locale: "en-US", name: "Ann", gender: "female" };
const gb = { id: "gb", locale: "en-GB", name: "Lou", gender: "male" };
const unlabeled = { id: "un", locale: "en-GB", name: "Voice 2", gender: "unknown" };
const hindi = { id: "in", locale: "hi-IN", name: "Asha", gender: "female" };
const extra = { id: "extra", locale: "cy-GB", name: "Voice 3", gender: "unknown" };
const voices = [us, gb, unlabeled, hindi, extra];

test("Automatic matching requires an exact region and a known matching gender", () => {
  const { matchVoice } = load();
  assert.equal(matchVoice(voices, "en_GB", "male"), gb);
  assert.equal(matchVoice(voices, "EN-us", "female"), us);
  assert.equal(matchVoice(voices, "en-GB", "female"), undefined);
  assert.equal(matchVoice(voices, "en", "female"), undefined);
  assert.equal(matchVoice(voices, "en-IN", "male"), undefined);
  assert.equal(matchVoice(voices, "cy-GB", "male"), undefined);
  assert.equal(matchVoice(voices, "cy-GB", "female"), undefined);
});

test("Device locale preserves script and region without formatting preferences or online lookups", () => {
  const { defaultLocale, localeLabel } = load();
  assert.equal(defaultLocale(), "de-AT");
  assert.equal(localeLabel(defaultLocale()), "German · Austria");
  assert.equal(load("zh_Hant_TW").defaultLocale(), "zh-Hant-TW");
  assert.equal(load("").defaultLocale(), "en-US");
  assert.equal(localeLabel("cy-GB"), "cy-GB");
});

async function mount(t, options = {}) {
  const api = load();
  const applied = [],
    samples = [];
  const props = {
    visible: true,
    gender: "female",
    locale: "en-GB",
    voices,
    onSelect: (...args) => applied.push(args),
    onSample: (...args) => samples.push(args),
    onClose: () => {},
    ...options,
  };
  const render = () => React.createElement(api.VoicePicker, props);
  let tree;
  await act(async () => {
    tree = create(render());
  });
  t.after(async () => act(async () => tree.unmount()));
  const text = (node) =>
    node
      .findAllByType("Text")
      .map((n) => n.children.join(""))
      .join(" ");
  const find = (label) =>
    tree.root
      .findAllByType("Pressable")
      .find((node) => (node.props.accessibilityLabel ?? text(node)).startsWith(label));
  return {
    applied,
    samples,
    find,
    text: () => text(tree.root),
    press: (label) => act(async () => find(label).props.onPress()),
    query: (value) => act(async () => tree.root.findByType("TextInput").props.onChangeText(value)),
    update: (patch) =>
      act(async () => {
        Object.assign(props, patch);
        tree.update(render());
      }),
  };
}

test("An unlabeled voice is never a default. Preview and manual selection are separate actions", async (t) => {
  const ui = await mount(t);
  assert.equal(ui.find("Text replies only").props.accessibilityState.checked, true);
  assert.match(ui.text(), /Gender unlabeled/);
  assert.equal(ui.find("Lou"), undefined);
  assert.equal(ui.find("Ann"), undefined);
  await ui.press("Preview Voice 2");
  assert.equal(ui.samples[0][0], unlabeled);
  assert.equal(ui.find("Voice 2").props.accessibilityState.checked, false);
  await ui.update({ sampling: unlabeled.id });
  await ui.press("Stop preview of Voice 2");
  assert.deepEqual(ui.samples[0], ui.samples[1]);
  await ui.update({ sampling: undefined });
  await ui.press("Voice 2");
  assert.deepEqual(ui.applied, []);
  await ui.press("Apply");
  assert.deepEqual(ui.applied, [["en-GB", unlabeled]]);
});

test("Language search includes device and installed locales, local names and spoken samples", async (t) => {
  const ui = await mount(t);
  await ui.press("Change language");
  assert.ok(ui.find("German · Austria"));
  assert.ok(ui.find("English · India"));
  assert.ok(ui.find("cy-GB"));
  assert.ok(ui.find("Arabic · Egypt"));
  await ui.query("हिन्दी");
  assert.equal(ui.find("cy-GB"), undefined);
  await ui.press("Hindi · India");
  assert.equal(ui.find("Asha").props.accessibilityState.checked, true);
  await ui.press("Preview Asha");
  assert.equal(ui.samples[0][0], hindi);
  assert.match(ui.samples[0][1], /नमस्ते/);
  await ui.press("Apply");
  assert.deepEqual(ui.applied, [["hi-IN", hindi]]);
});

test("Closing discards draft selections and text replies can replace a matched voice", async (t) => {
  const ui = await mount(t, { gender: "male", selectedId: gb.id });
  await ui.press("Voice 2");
  await ui.update({ visible: false });
  await ui.update({ visible: true });
  assert.equal(ui.find("Lou").props.accessibilityState.checked, true);
  await ui.press("Text replies only");
  await ui.press("Apply");
  assert.deepEqual(ui.applied, [["en-GB", undefined]]);
  assert.deepEqual(ui.samples, []);
});

test("Switching to a region with no matching offline voice clears the prior voice", async (t) => {
  const ui = await mount(t, {
    gender: "male",
    selectedId: gb.id,
    voices: [gb, { ...extra, gender: "female" }],
  });
  await ui.press("Change language");
  await ui.press("cy-GB");
  assert.match(ui.text(), /No matching offline voice/);
  await ui.press("Apply");
  assert.deepEqual(ui.applied, [["cy-GB", undefined]]);
});
