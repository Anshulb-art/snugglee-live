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
    blocked = !!options.blocked,
    following = !!options.following;
  const reads = [];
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
        select(fields, config) {
          if (table === "moments") {
            this.then = (ok) => {
              reads.push([table, ids, fields, config]);
              ok({ count: options.moments ?? null });
            };
          }
          return this;
        },
        async insert(row) {
          calls.push(["insert", table, row]);
          if (options.failFollow) return { error: { message: "Failed to follow" } };
          following = true;
          return {};
        },
        delete() {
          this.then = (ok) => {
            calls.push(["delete", table, ids]);
            following = false;
            ok({});
          };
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
          reads.push([table, ids]);
          if (table === "profile_levels") return { data: options.levels ?? null };
          if (table === "profile_social_stats" && options.readCounts) return options.readCounts();
          if (table === "profile_social_stats") return { data: options.stats ?? null };
          if (table === "follows" && options.failFollowRead) return { error: { message: "offline" } };
          if (table === "follows") return { data: following ? { follower_id: ids.follower_id } : null };
          return { data: table === "profiles" ? { ...target.profiles, bio: options.bio } : null };
        },
      };
    },
    rpc(name, args) {
      if (name === "public_profile_showcase") {
        reads.push([name, args]);
        return Promise.resolve({ data: options.showcase ?? null });
      }
      if (name === "member_badge_levels") {
        reads.push([name, args]);
        return {
          async maybeSingle() {
            return options.readLevels ? options.readLevels(args) : { data: options.levels ?? null };
          },
        };
      }
      return {
        async abortSignal() {
          calls.push(["rpc", name, args]);
          if (name === "get_or_create_direct_conversation") {
            return options.openChat ? options.openChat() : { data: "conversation" };
          }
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
      alert(...args) {
        if (options.alert) return options.alert(...args);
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
      if (id.endsWith("/RoomEntranceBanner"))
        return { RoomEntranceBanner: "EntranceBanner", useEntranceMotionPreference: () => false };
      if (id.endsWith("/AvatarFrame"))
        return { AnimatedSeatFrame: "Frame", resolveFrameVariant: (sku) => sku };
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
        return {
          useAuth: () => ({ session: { user: { id: options.viewer ?? "me" } }, profile: { role: "user" } }),
        };
      if (id.endsWith("/supabase")) return { supabase };
      if (id.endsWith("/appearance")) return require("./appearance-fixture.cjs");
      if (id.endsWith("/Avatar")) return { Avatar: "Avatar" };
      if (id.endsWith("/useFriendship")) return { useFriendship: () => ({ label: "Add friend" }) };
      if (id.endsWith("/LevelBadge")) return { LevelBadge: "LevelBadge" };
      if (id.endsWith("/BadgeCrest")) return { BadgeCrest: "BadgeCrest" };
      if (id.endsWith("/memberDecorations")) return { useMemberDecorations: ids => ({ forUser: user => ids.includes(user) ? options.decorations ?? [] : [] }) };
      if (id.endsWith("/RoomPrivileges")) return { ProfileCardTrim: "ProfileCardTrim" };
      if (id.endsWith("/TierEmblem")) return { MembershipBadge: "MembershipBadge" };
      if (id.endsWith("/mic")) return {};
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
    reads,
    voice,
    snapshot,
    target,
    quick: () =>
      mount(quick, {
        person: target,
        onClose() {
          calls.push(["closed"]);
        },
        onGift(id) {
          calls.push(["gift", id]);
        },
        identity: options.identity,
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
  {
    type: "entrance",
    name: "Thunder Hypercar",
    sku: "entrance_thunder_hypercar",
    equipped: true,
    rarity: "legendary",
  },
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
  } finally {
    await h.close();
  }
});

test("Expired, invalid, inactive and unequipped styles have no profile decoration or replay", async () => {
  const cosmetics = [
    { expires_at: "2020-01-01" },
    { expires_at: "invalid" },
    { equipped: false },
    { active: false },
  ].flatMap((change) => roomStyles.map((style) => ({ ...style, ...change })));
  const h = harness({ showcase: { cosmetics } });
  try {
    await h.quick();
    assert.doesNotMatch(h.text(), /Royal Orbit|Thunder Hypercar|Preview entrance/);
    assert.equal(h.root.findAllByType("Frame").length, 0);
  } finally {
    await h.close();
  }
});

test("Blocked members and unconfirmed block status do not expose a room style preview", async () => {
  for (const options of [{ blocked: true }, { failRead: true }]) {
    const h = harness({ ...options, showcase: { cosmetics: roomStyles } });
    try {
      await h.quick();
      assert.doesNotMatch(h.text(), /Royal Orbit|Thunder Hypercar|Preview entrance/);
      assert.equal(h.root.findAllByType("Frame").length, 0);
    } finally {
      await h.close();
    }
  }
});

test("Retired Sovereign Crown cannot replay or displace the current limousine", async () => {
  const legacy = { ...roomStyles[1], sku: "entrance_sovereign_gate", name: "Sovereign Crown" };
  const h = harness({ showcase: { cosmetics: [legacy, { ...legacy, name: "Sovereign Limousine" }] } });
  try {
    await h.quick();
    assert.doesNotMatch(h.text(), /Sovereign Crown/);
    await h.press("Preview entrance");
    assert.equal(h.root.findByType("EntranceSequence").props.variant, "royal_limo");
  } finally {
    await h.close();
  }
});

const profileData = {
  bio: "I host acoustic nights.",
  stats: { followers_count: 155, following_count: 0 },
  moments: 7,
  levels: { user_id: "peer", user_level: 27, host_level: 19, gifter_level: 61 },
  identity: { vip: 4, aristocracy: 3 },
  showcase: {
    cosmetics: roomStyles,
    badges: [
      { id: "1", artwork_key: "champion", name: "Room Star", equipped: true },
      { id: "2", artwork_key: "verified", name: "Verified", equipped: true },
      { id: "3", artwork_key: "founder", name: "Founder", equipped: false },
      { id: "4", artwork_key: "verified", name: "Rising Host", equipped: true },
    ],
  },
};

test("Room profile renders real tracks, equipped crests, public counts and immediate profile, gift and chat actions", async () => {
  const h = harness({ ...profileData, verified: false });
  try {
    await h.quick();
    assert.match(h.text(), /Mina.*ID 6123.*Full profile.*acoustic nights/);
    assert.deepEqual(
      h.root.findAllByType("LevelBadge").map((n) => [n.props.track, n.props.level, n.props.compact]),
      [
        ["USER", 27, true],
        ["HOST", 19, true],
        ["GIFTER", 61, true],
      ],
    );
    assert.ok(h.reads.some(([name, params]) => name === "member_badge_levels" && params.p_user === "peer"));
    assert.equal(
      h.reads.some(([name]) => name === "profile_levels"),
      false,
    );
    assert.deepEqual(
      h.root.findAllByType("BadgeCrest").map((n) => n.props.name),
      ["Room Star", "Rising Host"],
    );
    assert.deepEqual(
      h.root.findAllByType("MembershipBadge").map((n) => n.props.kind),
      ["vip", "aristocracy"],
    );
    assert.deepEqual(
      h.reads.find(([name]) => name === "moments"),
      ["moments", { user_id: "peer", visibility: "public" }, "id", { count: "exact", head: true }],
    );
    for (const label of ["155 Fans", "0 Following", "7 Public moments"])
      assert.ok(h.root.findByProps({ accessibilityLabel: label }));
    assert.equal(h.root.findByType("Frame").props.variant, "frame_royal_orbit");
    assert.ok(h.button("Add friend"));
    await h.press("View full profile");
    assert.deepEqual(h.calls.slice(-2), [["closed"], ["navigate", "MemberProfile", { userId: "peer" }]]);
    await h.press("Send gift");
    assert.deepEqual(h.calls.slice(-2), [["closed"], ["gift", "peer"]]);
    await h.press("Message");
    assert.deepEqual(h.calls.slice(-2), [
      ["closed"],
      ["navigate", "Conversation", { conversationId: "conversation", title: "Mina", peerId: "peer" }],
    ]);
    h.snapshot.room.gifts_enabled = false;
    await h.quick();
    assert.ok(h.button("Send gift").props.disabled);
  } finally {
    await h.close();
  }
});

test("Follow and unfollow refresh confirmed server counts without optimistic fans", async () => {
  const options = { stats: { followers_count: 15, following_count: 41 } };
  const h = harness(options);
  try {
    await h.quick();
    options.stats = { ...options.stats, followers_count: 22 };
    await h.press("Follow");
    assert.deepEqual(h.calls.at(-1), ["insert", "follows", { follower_id: "me", following_id: "peer" }]);
    assert.ok(h.root.findByProps({ accessibilityLabel: "22 Fans" }));
    options.stats = { ...options.stats, followers_count: 21 };
    await h.press("Following");
    assert.deepEqual(h.calls.at(-1), ["delete", "follows", { follower_id: "me", following_id: "peer" }]);
    assert.ok(h.root.findByProps({ accessibilityLabel: "21 Fans" }));
    options.failFollow = true;
    await h.press("Follow");
    assert.ok(h.button("Follow"));
    assert.ok(h.root.findByProps({ accessibilityLabel: "21 Fans" }));
    assert.equal(h.reads.filter(([name]) => name === "profile_social_stats").length, 3);
  } finally {
    await h.close();
  }
});

test("Self uses owned levels. Failed, absent, malformed and misdirected peer records never invent levels", async () => {
  const self = harness({ target: "me", levels: { ...profileData.levels, user_id: "me" } });
  try {
    await self.quick();
    assert.ok(self.reads.some(([name, ids]) => name === "profile_levels" && ids.user_id === "me"));
    assert.equal(
      self.reads.some(([name]) => name === "member_badge_levels"),
      false,
    );
    assert.equal(self.root.findAllByType("LevelBadge").length, 3);
    assert.equal(self.button("Message"), undefined);
    assert.equal(self.button("Send gift"), undefined);
  } finally {
    await self.close();
  }
  for (const readLevels of [
    () => {
      throw Error("Transport error");
    },
    () => ({ data: null }),
    () => ({ data: { ...profileData.levels, user_id: "someone-else" } }),
    () => ({ data: { user_id: "peer", user_level: 0, host_level: 101, gifter_level: 3.5 } }),
  ]) {
    const h = harness({ readLevels });
    try {
      h.target.profiles.level = 88;
      await h.quick();
      assert.equal(h.root.findAllByType("LevelBadge").length, 0);
      assert.doesNotMatch(h.text(), /Fans|Public moments/);
      assert.equal(
        h.reads.some(([name]) => name === "profile_levels"),
        false,
      );
      assert.ok(h.button("Report"));
      assert.ok(h.button("Follow"));
    } finally {
      await h.close();
    }
  }
});

test("Private block and unconfirmed status suppress profile extras, contact tools and invitations without hiding safety", async () => {
  for (const state of [{ blocked: true }, { failRead: true }]) {
    const h = harness({ ...profileData, ...state, host: true, listener: true });
    try {
      await h.quick();
      assert.deepEqual(h.reads, []);
      assert.doesNotMatch(h.text(), /acoustic nights|Fans|Room Star/);
      for (const view of ["BadgeCrest", "MembershipBadge", "LevelBadge", "Frame"])
        assert.equal(h.root.findAllByType(view).length, 0);
      for (const label of ["Message", "Follow", "Add friend", "Send gift", "Invite to microphone"])
        assert.equal(h.button(label), undefined);
      for (const label of ["Report", "Mute for me", "Kick with duration"]) assert.ok(h.button(label));
    } finally {
      await h.close();
    }
  }
});

test("An account change cancels stale profile loads and a departing target loses all live actions", async () => {
  let finish;
  const options = {
    ...profileData,
    readLevels: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  };
  const h = harness(options);
  try {
    await h.quick();
    assert.match(h.text(), /acoustic nights/);
    assert.equal(h.root.findAllByType("LevelBadge").length, 0);
    options.viewer = "new-viewer";
    h.snapshot.members[0].user_id = "new-viewer";
    options.readLevels = () => ({ data: null });
    options.bio = null;
    options.showcase = null;
    options.stats = null;
    await h.quick();
    await act(async () => finish({ data: profileData.levels }));
    assert.doesNotMatch(h.text(), /acoustic nights|Fans|Room Star/);
    assert.equal(h.root.findAllByType("LevelBadge").length, 0);
    assert.deepEqual(h.calls.at(-1), ["read", { blocker_id: "new-viewer", blocked_id: "peer" }]);
    h.snapshot.members.pop();
    await h.quick();
    assert.match(h.text(), /Left this room/);
    for (const label of ["Message", "Send gift", "Mute for me", "Follow", "Add friend"])
      assert.equal(h.button(label), undefined);
    assert.ok(h.button("Report"));
    assert.ok(h.button("View full profile"));
    assert.equal(h.root.findAllByType("Avatar").length, 0);
  } finally {
    await h.close();
  }
});

test("A departed member cannot trigger delayed direct chat navigation or a stale moderation confirmation", async () => {
  let resolveChat, confirm;
  const h = harness({
    host: true,
    openChat: () =>
      new Promise((resolve) => {
        resolveChat = resolve;
      }),
    alert: (_title, _message, buttons) => {
      confirm = buttons.find((b) => b.text === "Confirm").onPress;
    },
  });
  try {
    await h.quick();
    let pendingChat, pendingKick;
    await act(async () => {
      pendingChat = h.button("Message").props.onPress();
      pendingKick = h.button("Block from room").props.onPress();
    });
    h.snapshot.members.pop();
    await h.quick();
    await act(async () => {
      resolveChat({ data: "old-chat" });
      confirm();
      await Promise.all([pendingChat, pendingKick]);
    });
    assert.equal(
      h.calls.some(([kind]) => kind === "navigate"),
      false,
    );
    assert.deepEqual(
      h.rpc().map((call) => call[1]),
      ["get_or_create_direct_conversation"],
    );
  } finally {
    await h.close();
  }
});

test("A missing conversation response leaves the right member sheet open with a retryable error", async () => {
  const h = harness({ openChat: () => ({ data: null }) });
  try {
    await h.quick();
    await h.press("Message");
    assert.match(h.text(), /Couldn’t open this conversation/);
    assert.ok(h.button("Message"));
    assert.equal(
      h.calls.some(([kind]) => kind === "closed" || kind === "navigate"),
      false,
    );
  } finally {
    await h.close();
  }
});

test("Room card keeps working without optional badge support and retries only a failed follow lookup", async () => {
  const options = {
    ...profileData,
    failFollowRead: true,
    readLevels: () => ({ error: { code: "PGRST202" } }),
  };
  const h = harness(options);
  try {
    await h.quick();
    assert.equal(h.root.findByType("Modal").props.transparent, true);
    assert.ok(h.root.findByType("Frame"));
    assert.equal(h.root.findAllByType("LevelBadge").length, 0);
    assert.doesNotMatch(h.text(), /Some details couldn’t load|PGRST202/);
    assert.match(h.text(), /Whisper/);
    assert.ok(h.button("Message") && h.button("Send gift") && h.button("Report"));
    assert.equal(h.button("Follow"), undefined);
    const reads = h.reads.length;
    options.failFollowRead = false;
    await h.press("Retry follow status");
    assert.ok(h.button("Follow"));
    assert.deepEqual(h.reads.slice(reads).map(([name]) => name), ["follows"]);
    assert.equal(h.calls.some(([kind]) => kind === "insert"), false);
    await h.press("Dismiss member card");
    assert.deepEqual(h.calls.at(-1), ["closed"]);
  } finally {
    await h.close();
  }
});

test("Repeat follow taps write once and a late first read cannot overwrite the confirmed fan count", async () => {
  let first, refreshed, saves;
  const h = harness({
    readCounts: () => new Promise(resolve => {
      if (!first) first = resolve;
      else refreshed = resolve;
    }),
  });
  try {
    await h.quick();
    await act(async () => {
      const follow = h.button("Follow").props.onPress;
      saves = Promise.all([follow(), follow()]);
    });
    assert.equal(h.calls.filter(([kind]) => kind === "insert").length, 1);
    assert.ok(h.button("Follow").props.disabled);
    await act(async () => {
      refreshed({ data: { followers_count: 21, following_count: 2 } });
      await saves;
      first({ data: { followers_count: 20, following_count: 2 } });
    });
    assert.ok(h.button("Following"));
    assert.ok(h.root.findByProps({ accessibilityLabel: "21 Fans" }));
    assert.equal(h.root.findAllByProps({ accessibilityLabel: "20 Fans" }).length, 0);
  } finally {
    await h.close();
  }
});

test("Only readable room cards add an equipped alias and profile trim", async () => {
  for (const options of [{}, {blocked:true}, {failRead:true}]) {
    const h = harness({...options,decorations:[
      {membership_decorations:{category:"custom_id"},settings:{alias:"moonlight"}},
      {membership_decorations:{category:"profile_border"}}
    ]});
    try {
      await h.quick();
      const visible = !options.blocked && !options.failRead;
      assert.equal(h.text().includes("#moonlight"), visible);
      assert.equal(h.root.findAllByType('ProfileCardTrim').length,visible ? 1 : 0);
    } finally {await h.close();}
  }
});
