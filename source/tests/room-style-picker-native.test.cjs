const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
const tones = require("./room-tone-harness.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function compile(file) {
  return ts.transpileModule(fs.readFileSync(__dirname + "/../src/room/" + file + ".tsx", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
}
const code = compile("RoomStylePicker"),
  seatCode = compile("RoomSeat");
async function mount(t, config = {}) {
  const calls = [],
    room = {
      id: "A",
      created_by: "host",
      theme_key: "library",
      background_url: "photo",
      style_key: "radio",
      seat_style: "normal",
      ...config.room,
    };
  const state = {
    user: config.user || "host",
    balance: config.balance ?? 1500,
    owned: new Set(),
    price: 500,
    fail: false,
    walletReads: 0,
  };
  const mocks = {
    "react-native": {
      Image: "Image",
      Pressable: "Press",
      Text: "Text",
      View: "View",
      StyleSheet: { create: (x) => x },
      useWindowDimensions: () => ({ width: 360, fontScale: 1 }),
    },
    "react-native-svg": { __esModule: true, default: "Svg", Path: "Path" },
    "expo-linear-gradient": { LinearGradient: "Gradient" },
    "../components/VoiceIcons": { LockKeyhole: "Lock" },
    "../components/LiveRoomBackdrop": { LiveRoomBackdrop: "Backdrop" },
    "../context/AuthContext": {
      useAuth: () => ({
        profile: { id: config.profile ?? state.user },
        session: { user: { id: state.user } },
        wallet: { coins: state.balance },
        refreshAccount: async () => state.walletReads++,
      }),
    },
    "./RoomTone": tones,
    "./roomThemes": tones.themes,
    "./api": {
      checkedRpc: async (name, args) => {
        if (name === "room_seat_catalog") {
          if (config.noOffers) throw new Error("offline");
          return (
            config.offers ||
            ["sofa", "lotus", "race"].map((key) => ({
              key,
              owned: state.owned.has(key),
              price: state.price,
            }))
          );
        }
        calls.push({ name, args });
        if (name === "purchase_room_seat") {
          assert.equal(args.p_expected_user, state.user);
          if (args.p_expected_price !== state.price) throw new Error("Seat price changed.");
          if (config.pause) await config.pause;
          assert(!state.owned.has(args.p_seat));
          state.owned.add(args.p_seat);
          state.balance -= state.price;
          return {
            key: args.p_seat,
            charged: state.price,
            balance: state.balance,
            already_owned: false,
          };
        }
        assert.equal(name, "set_live_room_style");
        if (state.fail) throw new Error("not admitted");
        return {
          style_key: args.p_style,
          seat_style: args.p_seat,
          theme_key: args.p_background ?? room.theme_key,
          background_url: args.p_background ? null : room.background_url,
        };
      },
    },
  };
  function load(compiled) {
    const mod = { exports: {} };
    new Function("module", "exports", "require", compiled)(mod, mod.exports, (id) =>
      id.endsWith(".png") ? id : (mocks[id] ?? require(id)),
    );
    return mod.exports;
  }
  mocks["./RoomSeat"] = load(seatCode);
  const { RoomStylePicker } = load(code);
  const view = () => React.createElement(RoomStylePicker, { room, refresh: async () => {} });
  let tree;
  await act(async () => {
    tree = create(view());
  });
  t.after(async () => act(() => tree.unmount()));
  const text = (n) =>
    n
      .findAllByType("Text")
      .map((t) => t.children.join(""))
      .join("");
  const button = (label) =>
    tree.root
      .findAllByType("Press")
      .find((n) => n.props.accessibilityLabel === label || text(n) === label);
  const tap = async (label) => {
    const el = button(label);
    assert(el, label);
    assert(!el.props.disabled, label);
    await act(async () => {
      await el.props.onPress();
    });
  };
  const preview = () => tree.root.findByProps({ testID: "room-look-preview" });
  return {
    tree,
    state,
    calls,
    tap,
    button,
    room,
    preview,
    rerender: () => act(async () => tree.update(view())),
  };
}

test("Free themes preserve uploaded photos by default. Matching the background needs a deliberate action.", async (t) => {
  const { tree, tap, calls, preview } = await mount(t);
  await tap("Jade Pavilion theme");
  assert.equal(tree.root.findAllByType("Backdrop").filter((n) => n.props.preview).length, 3);
  const scene = () => preview().findByType("Backdrop").props;
  assert.equal(scene().backgroundUrl, "photo");
  assert.equal(preview().findAllByProps({ testID: "room-mic-motif-pavilion" }).length, 3);
  assert.equal(preview().findAllByType("Path").filter(node => node.props.d === "M12 4v16M4 12h16").length, 3);
  assert.equal(preview().findAllByType("Image").length, 0);
  await tap("Apply room style");
  assert.deepEqual(calls[0], {
    name: "set_live_room_style",
    args: { p_room: "A", p_style: "moon", p_seat: "normal", p_background: null },
  });
  await tap("Use matching background");
  assert.equal(scene().backgroundUrl, null);
  assert.equal(scene().themeKey, "pavilion");
  await tap("Apply room style");
  assert.equal(calls[1].args.p_background, "pavilion");
});

test("Preview, cancelled review, confirmation, return to Normal and re-equipping require exactly one debit", async (t) => {
  const { state, tap, button, calls, room, rerender, preview } = await mount(t);
  await tap("Studio sofa · 500 coins");
  assert.equal(preview().findAllByType("Image").length, 3);
  await tap("Review purchase");
  assert(button("Confirm · 500 coins"));
  await tap("Cancel purchase");
  assert.equal(calls.length, 0);
  await tap("Review purchase");
  await tap("Confirm · 500 coins");
  assert.equal(state.balance, 1000);
  assert.equal(state.walletReads, 1);
  assert.deepEqual(calls[0].args, { p_expected_user: "host", p_seat: "sofa", p_expected_price: 500 });
  assert.equal(calls[1].args.p_seat, "sofa");
  room.seat_style = "sofa";
  await rerender();
  await tap("Normal · Free");
  await tap("Apply room style");
  assert.equal(calls[2].args.p_seat, "normal");
  room.seat_style = "normal";
  await rerender();
  await tap("Slipstream theme");
  await tap("Studio sofa · Owned");
  await tap("Apply room style");
  assert.deepEqual(calls[3].args, {
    p_room: "A",
    p_style: "drift",
    p_seat: "sofa",
    p_background: null,
  });
  assert.equal(state.balance, 1000);
});

test("Unconfirmed prices refresh without a second automatic request", async (t) => {
  const { tap, button, calls, state } = await mount(t);
  await tap("Race seat · 500 coins");
  await tap("Review purchase");
  state.price = 750;
  await tap("Confirm · 500 coins");
  assert(button("Race seat · 750 coins"));
  assert(!button("Confirm · 500 coins"));
  assert.equal(calls.length, 1);
  assert.equal(state.balance, 1500);
});

test("Double confirmation is serialized and a failed room update can be retried without another purchase", async (t) => {
  let done;
  const pause = new Promise((resolve) => {
    done = resolve;
  });
  const { state, tap, calls, button } = await mount(t, { pause });
  await tap("Lotus cushion · 500 coins");
  await tap("Review purchase");
  const confirm = button("Confirm · 500 coins").props.onPress;
  state.fail = true;
  await act(async () => {
    const p = confirm();
    await confirm();
    done();
    await p;
  });
  assert.equal(calls.length, 2);
  assert(button("Lotus cushion · Owned"));
  state.fail = false;
  await tap("Apply room style");
  assert.equal(calls.filter((x) => x.name === "purchase_room_seat").length, 1);
});

test("An unavailable catalog, invalid offers or insufficient funds prevent spending", async (t) => {
  const offline = await mount(t, { noOffers: true, room: { seat_style: "race" } });
  await offline.tap("Normal · Free");
  await offline.tap("Apply room style");
  assert.equal(offline.calls.length, 1);
  const low = await mount(t, { balance: 3 });
  await low.tap("Studio sofa · 500 coins");
  assert(low.button("Review purchase").props.disabled);
  const bad = await mount(t, {
    offers: [
      { key: "sofa", owned: false, price: 0 },
      { key: "lotus", owned: false, price: 200 },
      { key: "lotus", owned: true, price: 300 },
    ],
  });
  await bad.tap("Studio sofa · Unavailable");
  assert(bad.button("Seat unavailable").props.disabled);
  await bad.tap("Lotus cushion · Unavailable");
  assert(bad.button("Seat unavailable").props.disabled);
  assert.equal(bad.calls.length, 0);
});

test("Guests, old servers and account changes cannot use the purchase dialog", async (t) => {
  for (const config of [
    { user: "guest" },
    { profile: "other" },
    { room: { style_key: undefined, seat_style: undefined } },
  ]) {
    const hidden = await mount(t, config);
    assert.equal(hidden.tree.toJSON(), null);
  }
  const viewer = await mount(t);
  await viewer.tap("Race seat · 500 coins");
  await viewer.tap("Review purchase");
  const stale = viewer.button("Confirm · 500 coins").props.onPress;
  viewer.state.user = "other";
  await viewer.rerender();
  await stale();
  assert.equal(viewer.calls.length, 0);
});

test("All 29 backgrounds support each independent control theme and Quiet view always takes priority", () => {
  assert.equal(tones.themes.ROOM_THEME_CHOICES.length, 29);
  for (const scene of tones.themes.ROOM_THEME_CHOICES) {
    for (const style of tones.themes.roomLooks) {
      assert.equal(tones.getRoomTone(scene.key, null, false, style.key).key, style.scene);
      assert.equal(tones.getRoomTone(scene.key, "photo", false, style.key).key, style.scene);
      assert.equal(tones.getRoomTone(scene.key, "photo", true, style.key).key, "quiet");
    }
  }
});
