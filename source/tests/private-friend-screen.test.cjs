const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function compile(file) {
  return new Function(
    "exports",
    "require",
    ts.transpileModule(fs.readFileSync("src/friend/" + file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
  );
}
const page = compile("PrivateFriendScreen.tsx");
const logic = compile("FriendSession.ts");
async function mount(t, overrides = {}) {
  const env = {
    owner: "viewer",
    profile: "viewer",
    adult: true,
    room: null,
    game: false,
    rtc: false,
    focused: true,
    ...overrides,
  };
  const calls = [];
  const on = {};
  const app = {
    currentState: "active",
    addEventListener: (event, fn) => {
      on[event] = fn;
      return {
        remove() {
          delete on[event];
        },
      };
    },
  };
  const navigation = {
    addListener: (event, fn) => {
      on[event] = fn;
      return () => delete on[event];
    },
    canGoBack: () => true,
    goBack: () => calls.push("back"),
  };
  const female = { id: "local", locale: "en-IN", gender: "female", name: "One" };
  const engine = {
    status: async () => {
      calls.push("status");
      return "ready";
    },
    voices: async () => [female],
    listen: async () => {
      calls.push("listen");
      return "private words";
    },
    generate: async (rules, prompt, locale) => {
      calls.push("generate");
      assert.equal(locale, "en-IN");
      return "A private reply";
    },
    speak: async () => {
      calls.push("speak");
    },
    stop: async () => {
      calls.push("stop");
    },
  };
  const host = { get: (obj, key) => obj[key] ?? key };
  const mocks = {
    react: React,
    "react/jsx-runtime": require("react/jsx-runtime"),
    "react-native": new Proxy(
      {
        AppState: app,
        BackHandler: {
          addEventListener(event, cb) {
            on.back = cb;
            return {
              remove() {
                delete on.back;
              },
            };
          },
        },
        StyleSheet: { create: (x) => x },
        Platform: { OS: "android" },
        Keyboard: { dismiss() {} },
        PermissionsAndroid: {
          PERMISSIONS: { RECORD_AUDIO: "audio" },
          RESULTS: { GRANTED: "ok" },
          check: async () => false,
          request: async () => {
            calls.push("permission");
            return "ok";
          },
        },
      },
      host,
    ),
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    "expo-status-bar": { StatusBar: "StatusBar" },
    "expo-linear-gradient": { LinearGradient: "LinearGradient" },
    "expo-modules-core": {
      requireOptionalNativeModule: (name) => {
        assert.equal(name, "PrivateFriend");
        return env.absent ? null : engine;
      },
    },
    "@react-navigation/native": { useIsFocused: () => env.focused },
    "../context/AuthContext": {
      useAuth: () => ({
        profile: { id: env.profile, age_confirmed: env.adult, onboarding_completed: true },
        session: { user: { id: env.owner } },
      }),
    },
    "../room/LiveRoomProvider": {
      useLiveRoom: () => ({
        active: env.room,
        visible: true,
        friendActive: env.reserved,
        session: { admitted: true, visitId: "current" },
        snapshot: {
          room: { id: "solo", name: "Blue Lounge" },
          members: env.members || [{ user_id: "viewer" }],
        },
        endFriend: () => {
          if (!env.reserved) return;
          calls.push("endFriend");
          env.reserved = false;
        },
      }),
    },
    "../hooks/useRoomVoiceAudioActive": { useRoomVoiceAudioActive: () => env.rtc },
    "../gaming/useGameVoice": { useGameVoiceAudioActive: () => env.game },
    "../components/PhotoLightbox": {
      acquirePrivateScreen: () => {
        calls.push("protect");
        return { ready: Promise.resolve(), release: async () => calls.push("release") };
      },
    },
    "../components/VoiceIcons": new Proxy({}, host),
    "./VoicePicker": {
      VoicePicker: "VoicePicker",
      defaultLocale: () => "en-IN",
      localeLabel: (x) => x,
      matchVoice: () => female,
    },
    "./FriendPortrait": { FriendPortrait: "Portrait" },
    "./FriendContacts": { FriendContactButton: "FriendContactButton" },
    "./FriendSession": {},
  };
  const resolve = (id) => {
    assert.ok(mocks[id], "unexpected dependency " + id);
    return mocks[id];
  };
  logic(mocks["./FriendSession"], resolve);
  const api = {};
  page(api, resolve);
  const draw = () =>
    env.embedded
      ? React.createElement(api.RoomFriendPanel, { navigation, roomId: "solo" })
      : React.createElement(api.PrivateFriendScreen, { navigation, route: { params: env.params } });
  let tree;
  await act(async () => {
    tree = create(draw());
  });
  t.after(() => act(async () => tree.unmount()));
  const find = (name) => tree.root.findByProps({ accessibilityLabel: name });
  return {
    calls,
    env,
    find,
    tree,
    async toggle(v = true) {
      await act(async () => find("Enable AI friend").props.onValueChange(v));
    },
    async change(values) {
      Object.assign(env, values);
      await act(async () => tree.update(draw()));
    },
    async state(next) {
      await act(async () => {
        app.currentState = next;
        on.change(next);
      });
    },
    async back() {
      await act(async () => {
        on.back();
      });
    },
    async blur() {
      await act(async () => on.blur());
    },
    text: () =>
      tree.root
        .findAllByType("Text")
        .map((n) => n.children.join(" "))
        .join(" "),
    async press(name) {
      await act(async () => find(name).props.onPress());
    },
  };
}

test("No native activity before opt-in. The mic and spoken replies need their own actions", async (t) => {
  const ui = await mount(t);
  assert.deepEqual(ui.calls, []);
  await ui.toggle();
  assert.deepEqual(ui.calls, ["protect", "status"]);
  const input = ui.find("Private message");
  assert.equal(input.props.autoCorrect, false);
  assert.equal(input.props.autoComplete, "off");
  await act(async () => input.props.onChangeText("private words"));
  await ui.press("Send message");
  assert.deepEqual(ui.calls, ["protect", "status", "generate"]);
  await act(async () => ui.find("Read replies aloud").props.onValueChange(true));
  await ui.press("Talk for one turn");
  assert.deepEqual(ui.calls.slice(-4), ["permission", "listen", "generate", "speak"]);
  await ui.toggle(false);
  assert.doesNotMatch(ui.text(), /private words|A private reply/);
  assert.deepEqual(ui.calls.slice(-2), ["stop", "release"]);
});
test("A minimized room, pending RTC teardown or game voice, wrong profile, unconfirmed age and missing native module all block activation", async (t) => {
  for (const entry of [
    { room: { roomId: "a" } },
    { rtc: true },
    { game: true },
    { profile: "stale" },
    { adult: false },
    { absent: true },
    { focused: false },
  ]) {
    const ui = await mount(t, entry);
    assert.ok(ui.find("Enable AI friend").props.disabled);
    await ui.toggle();
    assert.deepEqual(ui.calls, []);
  }
});
test("Background, room, game, account or navigation events erase the session and returning stays off", async (t) => {
  for (const event of ["background", "room", "rtc", "game", "owner", "blur"]) {
    const ui = await mount(t);
    await ui.toggle();
    await ui.press("Talk for one turn");
    assert.match(ui.text(), /A private reply/);
    if (event === "background") {
      await ui.state("background");
      await ui.state("active");
    } else if (event === "blur") await ui.blur();
    else {
      const was = ui.env[event];
      await ui.change({ [event]: event === "owner" ? "other" : true });
      await ui.change({ [event]: was });
    }
    assert.doesNotMatch(ui.text(), /private words|A private reply/);
    assert.equal(ui.find("Enable AI friend").props.value, false);
    assert.deepEqual(ui.calls.slice(-2), ["stop", "release"]);
    assert.equal(ui.calls.filter((op) => op === "status").length, 1);
  }
});

test("An AI contact opens the selected friend with mic, speech and model still off", async (t) => {
  const ui = await mount(t, { params: { friend: "Arin" } });
  assert.equal(ui.find("Arin, male AI friend").props.accessibilityState.checked, true);
  assert.deepEqual(ui.calls, []);
  await ui.toggle();
  assert.equal(ui.find("Private message").props.placeholder, "Message Arin");
  assert.deepEqual(ui.calls, ["protect", "status"]);
});
test("Room chat waits for actual audio teardown, never needs leave and disables in place", async (t) => {
  const ui = await mount(t, { embedded: true, room: { roomId: "solo" }, reserved: true, rtc: true });
  await ui.toggle();
  assert.deepEqual(ui.calls, []);
  await ui.change({ rtc: false });
  assert.match(ui.text(), /Blue Lounge/);
  await ui.toggle();
  await ui.press("Talk for one turn");
  assert.match(ui.text(), /A private reply/);
  await ui.toggle(false);
  assert.deepEqual(ui.calls.slice(-3), ["stop", "release", "endFriend"]);
  assert.ok(!ui.calls.includes("back"));
});
test("Membership changes and hardware back stop the embedded session and erase its messages", async (t) => {
  for (const action of ["join", "back"]) {
    const ui = await mount(t, { embedded: true, room: { roomId: "solo" }, reserved: true });
    await ui.toggle();
    await ui.press("Talk for one turn");
    if (action === "join") await ui.change({ members: [{ user_id: "viewer" }, { user_id: "other" }] });
    else await ui.back();
    assert.doesNotMatch(ui.text(), /A private reply/);
    assert.ok(ui.calls.includes("stop") && ui.calls.includes("endFriend"));
    assert.equal(ui.find("Enable AI friend").props.value, false);
  }
});
