const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const { getRoomTone, RoomToneProvider } = require("./room-tone-harness.cjs");
const ts = require("typescript"),
  path = require("node:path"),
  fs = require("node:fs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function harness(options = {}) {
  const calls = [],
    cache = new Map();
  let renderer,
    blocked = !!options.blocked;
  const target = {
    user_id: options.target ?? "peer",
    room_role: options.guestRole ?? "speaker",
    seat_number: options.listener ? null : 2,
    mic_muted: !!options.micMuted,
    moderation_muted: !!options.restricted,
    profiles: {
      display_name: "Mina",
      public_id: 6123,
      verified: options.verified ?? true,
      role: options.role ?? "user",
    },
  };
  const snapshot = {
    room: { id: "room", created_by: options.host ? "me" : "host", seat_count: 8 },
    members:
      target.user_id === "me"
        ? [target]
        : [
            { user_id: "me", room_role: options.host ? "host" : options.cohost ? "cohost" : "listener" },
            target,
          ],
    seats: [{ seat_number: 2, locked: !!options.locked, muted_by_host: !!options.seatMuted }],
    settings: { mute_all: !!options.muteAll },
  };
  const voice = {
    personallyMuted: new Map(),
    joined: options.joined !== false,
    joining: false,
    setPersonMuted(id, publicId, muted) {
      calls.push(["listen", id, publicId, muted]);
      if (options.failMute) throw Error("transport failure");
      if (muted) this.personallyMuted.set(id, publicId);
      else this.personallyMuted.delete(id);
    },
  };
  const nav = {
    navigate: (...args) => calls.push(["navigate", ...args]),
    goBack: () => calls.push(["back"]),
  };
  const supabase = {
    functions: {
      async invoke(name) {
        calls.push(["invoke", name]);
      },
    },
    from(table) {
      const ids = {};
      return {
        select() {
          return this;
        },
        abortSignal() {
          return this;
        },
        eq(col, val) {
          ids[col] = val;
          return this;
        },
        async maybeSingle() {
          if (table === "user_blocks") {
            calls.push(["read", ids]);
            if (options.failRead) return { error: { message: "offline" } };
            return { data: blocked ? { blocked_id: target.user_id } : null };
          }
          return { data: table === "profiles" ? target.profiles : null };
        },
      };
    },
    rpc(name, args) {
      if (name === "public_profile_showcase") return Promise.resolve({ data: options.showcase ?? null });
      return {
        async abortSignal() {
          calls.push(["rpc", name, args]);
          if (name === "live_moderation" && options.moderate) return options.moderate(args);
          if (options.missingReceipt) return { data: null };
          if (options.failWrite) return { error: { message: "Please retry." } };
          if (args.p_action === "block") blocked = args.p_payload.blocked;
          return { data: args.p_action === "report" ? { id: "saved" } : { ok: true } };
        },
      };
    },
  };
  const rn = {
    StyleSheet: { create: (x) => x },
    View: "View",
    Text: "Text",
    Modal: "Modal",
    Pressable: "Pressable",
    TextInput: "Input",
    ActivityIndicator: "Spinner",
    ScrollView: "Scroll",
    Alert: {
      alert() {
        throw Error("unexpected native dialog");
      },
    },
  };
  function load(file) {
    const base = path.resolve(file),
      name = [base, base + ".tsx", base + ".ts", base + ".js"].find((p) => fs.existsSync(p));
    if (!name) throw Error("Module missing " + file);
    if (name.endsWith(".js")) return require(name);
    if (cache.has(name)) return cache.get(name);
    const mod = { exports: {} };
    cache.set(name, mod.exports);
    const code = ts.transpileModule(fs.readFileSync(name, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    new Function("exports", "module", "require", code)(mod.exports, mod, (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context")
        return { useSafeAreaInsets: () => ({ bottom: 10, top: 15 }) };
      if (id === "@react-navigation/native") return { useNavigation: () => nav };
      if (id === "lucide-react-native" || id.endsWith("/VoiceIcons"))
        return new Proxy({}, { get: (_, key) => String(key) });
      if (id.endsWith("/AnimatedEntranceSequence")) return { AnimatedEntranceSequence: "EntranceSequence" };
      if (id.endsWith("/RoomEntranceBanner")) return { RoomEntranceBanner: "EntranceBanner", useEntranceMotionPreference: () => false };
      if (id.endsWith("/AvatarFrame")) return { AnimatedSeatFrame: "Frame", resolveFrameVariant: sku => sku };
      if (id === "./RoomTone") return require("./room-tone-harness.cjs");
      if (id.endsWith("/LiveRoomProvider"))
        return {
          useLiveRoom: () => ({
            snapshot,
            refresh: async () => {
              calls.push(["refresh"]);
            },
          }),
          useRoomVoice: () => voice,
        };
      if (id.endsWith("/AuthContext"))
        return { useAuth: () => ({ session: { user: { id: "me" } }, profile: { role: "user" } }) };
      if (id.endsWith("/supabase")) return { supabase };
      if (id.endsWith("/appearance")) return require("./appearance-fixture.cjs");
      if (id.endsWith("/Avatar")) return { Avatar: "Avatar" };
      if (id.endsWith("/useFriendship")) return { useFriendship: () => ({ label: "Add friend" }) };
      if (["/mic", "/TierEmblem"].some((s) => id.endsWith(s))) return {};
      return id.startsWith(".") ? load(path.resolve(path.dirname(name), id)) : require(id);
    });
    return mod.exports;
  }
  const quick = load(path.resolve(__dirname, "../src/room/UserQuickProfile")).UserQuickProfile;
  const safety = load(path.resolve(__dirname, "../src/screens/SafetyScreen")).SafetyScreen;
  const mount = async (type, properties) =>
    act(async () => {
      const child = React.createElement(
        RoomToneProvider,
        { value: getRoomTone(options.theme) },
        React.createElement(type, properties),
      );
      if (renderer) renderer.update(child);
      else renderer = create(child);
    });
  const button = (label) =>
    renderer.root
      .findAllByType("Pressable")
      .find(
        (n) =>
          n.props.accessibilityLabel === label ||
          n.findAllByType("Text").some((t) => t.props.children === label),
      );
  return {
    calls,
    voice,
    snapshot,
    target,
    quick: () =>
      mount(quick, {
        person: target,
        onClose() {
          calls.push(["closed"]);
        },
        onGift() {},
      }),
    safety: (params) => mount(safety, { route: { params }, navigation: nav }),
    text: () =>
      renderer.root
        .findAllByType("Text")
        .flatMap((n) => n.children.filter((v) => typeof v === "string"))
        .join(" "),
    button,
    press: async (label) => {
      const b = button(label);
      assert.ok(b, "missing " + label);
      assert.ok(!b.props.disabled, label + " disabled");
      await act(async () => {
        await b.props.onPress();
      });
    },
    get root() {
      return renderer.root;
    },
    rpc: () => calls.filter((c) => c[0] === "rpc"),
    close: async () => {
      if (renderer) await act(() => renderer.unmount());
    },
  };
}

test("A listener can mute only one voice, report the correct member and block or undo personal contact", async () => {
  const h = harness();
  try {
    await h.quick();
    assert.deepEqual(h.calls[0], ["read", { blocker_id: "me", blocked_id: "peer" }]);
    assert.doesNotMatch(h.text(), /Official|ROOM MODERATION/);
    assert.match(h.text(), /Verified profile/);
    assert.equal(h.root.findByType("Avatar").props.verified, true);
    await h.press("Mute for me");
    await h.quick();
    assert.match(h.text(), /Muted for you until you leave/);
    assert.deepEqual(h.calls.at(-1), ["listen", "peer", 6123, true]);
    await h.press("Unmute for me");
    assert.deepEqual(h.calls.at(-1), ["listen", "peer", 6123, false]);
    await h.press("Block");
    assert.match(h.text(), /direct messages/);
    await h.press("Cancel");
    assert.deepEqual(h.rpc(), []);
    await h.press("Block");
    const save = h.button("Confirm block").props.onPress;
    await act(async () => {
      await Promise.all([save(), save()]);
    });
    assert.deepEqual(h.rpc(), [
      ["rpc", "release_action", { p_action: "block", p_payload: { userId: "peer", blocked: true } }],
    ]);
    assert.equal(h.button("Message"), undefined);
    await h.press("Unblock");
    await h.press("Confirm unblock");
    assert.equal(h.rpc()[1][2].p_payload.blocked, false);
    assert.ok(h.button("Message"));
    await h.press("Report");
    assert.deepEqual(h.calls.slice(-2), [
      ["closed"],
      ["navigate", "Safety", { userId: "peer", roomId: "room" }],
    ]);
  } finally {
    await h.close();
  }
});

test("Safety works for privileged targets, self actions are absent, and a disconnected member never claims a mute", async () => {
  for (const options of [
    { role: "owner", joined: false },
    { host: true, failMute: true },
    { target: "me" },
  ]) {
    const h = harness(options);
    try {
      await h.quick();
      if (options.target === "me") {
        for (const label of ["Mute for me", "Report", "Block"]) assert.equal(h.button(label), undefined);
        assert.equal(h.calls.length, 0);
      } else if (!options.host) {
        assert.ok(h.button("Mute for me").props.disabled);
        assert.ok(h.button("Block") && h.button("Report"));
        assert.equal(h.button("Block from room"), undefined);
        assert.match(h.text(), /Official account/);
        assert.doesNotMatch(h.text(), /Muted for you/);
      } else {
        assert.ok(h.button("Block from room"));
        await h.press("Mute for me");
        assert.match(h.text(), /Couldn’t change playback/);
        assert.doesNotMatch(h.text(), /Muted for you/);
        assert.deepEqual(h.rpc(), []);
      }
    } finally {
      await h.close();
    }
  }
});

test("Lost block status, failed saves and missing acknowledgments never show an unconfirmed change", async () => {
  const options = { failRead: true, missingReceipt: true },
    h = harness(options);
  try {
    await h.quick();
    assert.match(h.text(), /Couldn’t check your block list/);
    await h.press("Block");
    await h.press("Confirm block");
    assert.match(h.text(), /Couldn’t confirm the change/);
    assert.equal(h.button("Unblock"), undefined);
    options.failRead = false;
    options.missingReceipt = false;
    await h.press("Check block status again");
    await h.press("Block");
    await h.press("Confirm block");
    assert.ok(h.button("Unblock"));
    assert.ok(h.button("Report"));
  } finally {
    await h.close();
  }
});

test("A report requires reason and review, preserves the room message target, and submits once", async () => {
  const h = harness({ blocked: true });
  try {
    const params = { roomId: "room", userId: "peer", messageId: "message" };
    await h.safety(params);
    assert.ok(h.button("Review report").props.disabled);
    assert.ok(h.button("Unblock this account"));
    assert.equal(h.button("Block this account"), undefined);
    await h.press("Child safety");
    assert.ok(h.button("Child safety").props.accessibilityState.checked);
    assert.match(h.text(), /Do not upload/);
    const field = h.root.findByType("Input");
    assert.equal(field.props.maxLength, 650);
    await act(() => field.props.onChangeText(" My report "));
    await h.press("Review report");
    assert.match(h.text(), /excerpt/);
    assert.deepEqual(h.rpc(), []);
    await h.press("Edit report");
    await h.press("Review report");
    const submit = h.button("Submit report").props.onPress;
    await act(async () => {
      submit();
      submit();
    });
    assert.equal(h.rpc().length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(h.rpc()[0])), [
      "rpc",
      "release_action",
      { p_action: "report", p_payload: { ...params, category: "child_safety", note: "My report" } },
    ]);
    assert.match(h.text(), /submitted for review/);
    assert.equal(h.button("Submit report"), undefined);
    await h.safety({ roomId: "new-room" });
    assert.doesNotMatch(h.text(), /My report|submitted for review/);
    assert.ok(h.button("Review report").props.disabled);
    assert.equal(h.button("Block this account"), undefined);
  } finally {
    await h.close();
  }
});

test("When no report receipt arrives the member can edit or retry without a false success", async () => {
  const options = { missingReceipt: true },
    h = harness(options);
  try {
    await h.safety({ userId: "peer", roomId: "room" });
    await h.press("Harassment");
    await h.press("Review report");
    await h.press("Submit report");
    assert.match(h.text(), /couldn’t confirm whether your report arrived/);
    assert.doesNotMatch(h.text(), /submitted for review/);
    options.missingReceipt = false;
    await h.press("Submit report");
    assert.match(h.text(), /submitted for review/);
  } finally {
    await h.close();
  }
});

test("An unverified role alone cannot show an official identity or a verified profile", async () => {
  const h = harness({ role: "official", verified: false });
  try {
    await h.quick();
    assert.doesNotMatch(h.text(), /Official account|Verified profile/);
  } finally {
    await h.close();
  }
});

test("Host mic controls appear before personal playback and match the room scene", async () => {
  for (const theme of ["coast", "library"]) {
    const h = harness({ host: true, theme });
    try {
      await h.quick();
      assert.match(h.text(), /Room microphone Mic on Mute for everyone.*Mute for me/);
      const primary = h.button("Mute for everyone");
      const style = Object.assign({}, ...primary.props.style({ pressed: false }));
      assert.equal(style.backgroundColor, getRoomTone(theme).accent);
      assert.ok(style.minHeight >= 44);
      await h.press("Mute for everyone");
      assert.ok(h.button("5 minutes").props.accessibilityState.checked);
      assert.ok(h.button("Until lifted"));
      await h.press("Cancel mute");
      assert.deepEqual(h.rpc(), []);
      assert.equal(h.button("Mute for 5 minutes"), undefined);
    } finally {
      await h.close();
    }
  }
});

test("Timed guest mute and permission release use the correct room and never start capture", async () => {
  const h = harness({ host: true, blocked: true });
  try {
    await h.quick();
    await h.press("Mute for everyone");
    await h.press("30 minutes");
    const reason = h.root.findByProps({ accessibilityLabel: "Reason for microphone mute" });
    await act(async () => reason.props.onChangeText("  Background noise  "));
    const submit = h.button("Mute for 30 minutes").props.onPress;
    await act(async () => {
      await Promise.all([submit(), submit()]);
    });
    assert.deepEqual(h.rpc(), [
      [
        "rpc",
        "live_moderation",
        {
          p_room: "room",
          p_action: "restrict",
          p_payload: { userId: "peer", scope: "ROOM_MIC_MUTE", minutes: 30, reason: "Background noise" },
        },
      ],
    ]);
    assert.ok(h.button("Refresh mic status"));
    await h.press("Refresh mic status");
    assert.equal(h.rpc().length, 1);
    assert.equal(h.button("Allow self-unmute"), undefined);
    h.target.mic_muted = true;
    h.target.moderation_muted = true;
    await h.quick();
    assert.match(h.text(), /Muted for everyone.*Only they can turn it on/);
    assert.equal(h.button("Mute for everyone"), undefined);
    const lift = h.button("Allow self-unmute").props.onPress;
    await act(async () => {
      await Promise.all([lift(), lift()]);
    });
    assert.deepEqual(h.rpc().slice(1), [
      ["rpc", "live_moderation", { p_room: "room", p_action: "release_mic", p_payload: { userId: "peer" } }],
    ]);
    h.target.moderation_muted = false;
    await h.quick();
    assert.equal(h.button("Allow self-unmute"), undefined);
    assert.match(h.text(), /Mic off.*They can turn their mic back on/);
    assert.ok(h.button("Mute for everyone"));
    assert.deepEqual(
      h.calls.filter((c) => c[0] === "listen"),
      [],
    );
    assert.equal(h.calls.filter((c) => c[0] === "refresh").length, 3);
    assert.equal(h.calls.filter((c) => c[0] === "invoke" && c[1] === "apply-room-moderation").length, 2);
  } finally {
    await h.close();
  }
});

test("Staff hierarchy, seat status and a guest leaving are respected while choosing a mute", async () => {
  for (const options of [
    {},
    { host: true, target: "me" },
    { host: true, listener: true },
    { host: true, role: "owner" },
    { host: true, role: "super_admin" },
    { cohost: true, guestRole: "cohost" },
  ]) {
    const h = harness(options);
    try {
      await h.quick();
      assert.doesNotMatch(h.text(), /Room microphone|Allow self-unmute/);
      assert.deepEqual(h.rpc(), []);
    } finally {
      await h.close();
    }
  }
  const h = harness({ cohost: true });
  try {
    await h.quick();
    await h.press("Mute for everyone");
    assert.equal(h.button("Until lifted"), undefined);
    h.snapshot.members[0].room_role = "listener";
    await h.quick();
    assert.equal(h.button("Mute for 5 minutes"), undefined);
    assert.doesNotMatch(h.text(), /Room microphone|ROOM MODERATION/);
    h.snapshot.members[0].room_role = "cohost";
    await h.quick();
    await h.press("Mute for everyone");
    h.snapshot.members.pop();
    await h.quick();
    assert.equal(h.button("Mute for 5 minutes"), undefined);
    assert.match(h.text(), /Left this room/);
    assert.deepEqual(h.rpc(), []);
  } finally {
    await h.close();
  }
});

test("Room and seat overrides prevent misleading permission switches", async () => {
  for (const [option, status] of [
    ["muteAll", "Room muted"],
    ["locked", "Seat locked"],
    ["seatMuted", "Seat muted"],
  ]) {
    const h = harness({ host: true, restricted: true, [option]: true });
    try {
      await h.quick();
      assert.ok(h.text().includes(status));
      assert.equal(h.button("Allow self-unmute"), undefined);
      assert.equal(h.button("Mute for everyone"), undefined);
      assert.ok(h.button("Mute for me"));
    } finally {
      await h.close();
    }
  }
});

test("A refused release or missing server receipt never displays a false mic change", async () => {
  for (const [response, warning] of [
    [{ error: { message: "A higher authority must release this restriction" } }, /higher authority/],
    [{ data: null }, /confirm the mic change/],
  ]) {
    const h = harness({ host: true, restricted: true, moderate: async () => response });
    try {
      await h.quick();
      await h.press("Allow self-unmute");
      assert.match(h.text(), warning);
      assert.match(h.text(), /Muted for everyone/);
      assert.ok(h.button("Allow self-unmute"));
      assert.equal(h.button("Refresh mic status"), undefined);
      assert.equal(h.calls.filter((c) => c[0] === "refresh").length, 0);
    } finally {
      await h.close();
    }
  }
});

const roomStyles = [
  { type: "frame", sku: "frame_royal_orbit", name: "Royal Orbit", equipped: true, rarity: "epic" },
  { type: "entrance", name: "Thunder Hypercar", sku: "entrance_thunder_hypercar", equipped: true, rarity: "legendary" },
];

test("Equipped style is visible on demand and privately replays a single entrance without a new room event", async () => {
  const h = harness({ showcase: { cosmetics: roomStyles } });
  try {
    await h.quick();
    assert.match(h.text(), /Royal Orbit/);
    assert.match(h.text(), /LEGENDARY/);
    assert.equal(h.root.findAllByType("EntranceSequence").length, 0);
    const calls = h.rpc().length;
    await h.press("Preview entrance");
    const sequence = h.root.findByType("EntranceSequence").props;
    assert.equal(sequence.variant, "thunder_hypercar");
    assert.equal(sequence.loop, false);
    assert.equal(sequence.cinematic, true);
    assert.equal(h.root.findByType("EntranceBanner").props.entranceName, "Thunder Hypercar");
    await h.press("Stop entrance preview");
    assert.equal(h.root.findAllByType("EntranceSequence").length, 0);
    await h.press("Preview entrance");
    await act(async () => h.root.findByType("EntranceSequence").props.onComplete());
    assert.equal(h.root.findAllByType("EntranceSequence").length, 0);
    assert.equal(h.rpc().length, calls);
  } finally { await h.close(); }
});

test("Expired, invalid, inactive and unequipped styles have no profile decoration or replay", async () => {
  const cosmetics = [{ expires_at: "2020-01-01" }, { expires_at: "invalid" }, { equipped: false }, { active: false }]
    .flatMap(change => roomStyles.map(style => ({ ...style, ...change })));
  const h = harness({ showcase: { cosmetics } });
  try {
    await h.quick();
    assert.doesNotMatch(h.text(), /Royal Orbit|Thunder Hypercar|Preview entrance/);
    assert.equal(h.root.findAllByType("Frame").length, 0);
  } finally { await h.close(); }
});

test("Blocked members and unconfirmed block status do not expose a room style preview", async () => {
  for (const options of [{ blocked: true }, { failRead: true }]) {
    const h = harness({ ...options, showcase: { cosmetics: roomStyles } });
    try {
      await h.quick();
      assert.doesNotMatch(h.text(), /Royal Orbit|Thunder Hypercar|Preview entrance/);
      assert.equal(h.root.findAllByType("Frame").length, 0);
    } finally { await h.close(); }
  }
});


test("Retired Sovereign Crown cannot replay or displace the current limousine", async () => {
  const legacy = { ...roomStyles[1], sku: "entrance_sovereign_gate", name: "Sovereign Crown" };
  const h = harness({ showcase: { cosmetics: [legacy, {...legacy, name: "Sovereign Limousine"}] } });
  try {
    await h.quick();
    assert.doesNotMatch(h.text(), /Sovereign Crown/);
    await h.press("Preview entrance");
    assert.equal(h.root.findByType("EntranceSequence").props.variant, "royal_limo");
  } finally { await h.close(); }
});
