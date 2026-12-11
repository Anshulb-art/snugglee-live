const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  ts = require("typescript");
const React = require("react"),
  Renderer = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
function fixture(options = {}) {
  const navigations = [],
    alerts = [],
    writes = [], calls = [];
  let visits = 0;
  const native = new Proxy(
    {
      StyleSheet: {
        create: (x) => x,
        absoluteFill: {},
        absoluteFillObject: {},
      },
      Alert: { alert: (...args) => alerts.push(args) },
    },
    { get: (o, k) => o[k] ?? String(k) },
  );
  const member = {
    id: "member",
    display_name: "Luna",
    username: "luna",
    public_id: 1004,
    avatar_url: null,
    cover_url: null,
    bio: "Music and good company.",
    verified: false,
    role: "user",
    country_code: "IN",
    languages: ["English"],
    gender: "female",
    show_gender: false,
  };
  const supabase = {
    from(table) {
      let selection = "",
        method = "select", filters = {};
      const q = {
        select(s) {
          selection = s;
          return q;
        },
        eq(key, value) {
          filters[key] = value;
          return q;
        },
        in() {
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return q;
        },
        maybeSingle() {
          return q;
        },
        delete() {
          method = "delete";
          writes.push({ table, method });
          return q;
        },
        insert(value) {
          method = "insert";
          writes.push({ table, method, value });
          return q;
        },
        then(resolve, reject) {
          const data =
            table === "profiles"
              ? selection === "gender,show_gender"
                ? { gender: "female", show_gender: false }
                : selection.includes("id,display_name,username,avatar_url")
                  ? [{ id: "gifter", display_name: "Alex", avatar_url: null }]
                  : { ...member, id: filters.id ?? member.id, ...(options.members?.[filters.id] ?? {}) }
              : table === "profile_social_stats"
                ? {
                    following_count: 8,
                    followers_count: 20,
                    friends_count: 3,
                    visitors_count: 19 + visits,
                    gifts_received_count: 42,
                  }
                : table === "profile_levels"
                  ? { user_level: 12, host_level: 3, gifter_level: 6 }
                  : table === "follows"
                    ? { follower_id: "viewer" }
                    : table === "gift_receipts"
                      ? [
                          {
                            id: "gift",
                            quantity: 4,
                            gift_catalog: { name: "Rose", artwork_key: "rose" },
                          },
                        ]
                      : table === "gift_supporter_totals"
                        ? [
                            {
                              sender_id: "gifter",
                              gifts_count: 4,
                              total_coin_value: 116,
                            },
                          ]
                        : [];
          calls.push({ table, selection, filters });
          return Promise.resolve().then(() => options.respond?.({ table, selection, filters, data }) ?? { data, error: null }).then(resolve, reject);
        },
      };
      return q;
    },
    // Match PostgREST's lazy query builder: the request executes when awaited.
    rpc: (name, args) => ({ then: (resolve, reject) => Promise.resolve().then(async () => {
      calls.push({ rpc: name, args });
      const override = await options.rpc?.(name, args);
      if (override !== undefined) return override;
      if (name === "profile_visitors" && args.p_action === "record") { visits++; return { data: { ok: true }, error: null }; }
      return ({
      data:
        name === "public_profile_showcase"
          ? {
              badges: [
                {
                  id: "badge",
                  name: "Champion",
                  rarity: "rare",
                  artwork_key: "champion",
                  equipped: true,
                },
              ],
              cosmetics: [],
            }
          : name === "get_or_create_direct_conversation"
            ? "conversation"
            : null,
      error: null,
    }); }).then(resolve, reject) }),
    storage: {
      from: () => ({
        createSignedUrl: async () => ({ data: null, error: null }),
      }),
    },
  };
  const cache = {};
  const modules = {
    react: React,
    "react-native": native,
    "react-native-safe-area-context": {
      useSafeAreaInsets: () => ({ top: 20, bottom: 24 }),
    },
    "../context/AuthContext": {
      useAuth: () => ({ profile: { id: options.uid ?? "viewer", role: "user" } }),
    },
    "../hooks/useFriendship": {
      useFriendship: () => ({
        row: { status: "accepted" },
        accepted: true,
        label: "Friends",
        loading: false,
        error: false,
        remove: async () => {
          writes.push({ method: "removeFriend" });
        },
      }),
    },
    "../hooks/useOnlineUsers": { useOnlineUsers: () => new Set(["member"]) },
    "../services/supabase": { supabase },
    "../components/OfficialTag": {
      isOfficialIdentity: () => false,
      OfficialTag: "OfficialTag",
    },
    "../components/AvatarFrame": {
      resolveFrameVariant: () => null,
      AnimatedSeatFrame: "AnimatedSeatFrame",
    },
    "../components/GiftArtwork": {
      resolveGiftArt: (x) => x,
      GiftArtwork: "GiftArtwork",
    },
    "./GiftArtwork": { resolveGiftArt: (x) => x, GiftArtwork: "GiftArtwork" },
  };
  function load(file) {
    if (cache[file]) return cache[file];
    const exports = {};
    vm.runInNewContext(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          jsx: ts.JsxEmit.React,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
        },
      }).outputText,
      {
        exports,
        console,
        Date,
        Map,
        Set,
        Promise,
        __DEV__: false,
        require: (n) =>
          n === "../services/profileRequests" ? load("src/services/profileRequests.ts") : n === "../components/ProfilePresentation"
            ? load("src/components/ProfilePresentation.tsx")
            : (modules[n] ?? new Proxy({}, { get: (_, k) => String(k) })),
      },
    );
    return (cache[file] = exports);
  }
  return {
    Screen: load("src/screens/MemberProfileScreen.tsx").MemberProfileScreen,
    navigations,
    alerts,
    writes,
    calls,
    props: {
      route: { params: { userId: "member" } },
      navigation: {
        goBack() {},
        navigate: (...args) => navigations.push(args),
        push: (...args) => navigations.push(args),
      },
    },
  };
}
const text = (root) =>
  root
    .findAllByType("Text")
    .map((node) => node.children.filter((x) => typeof x === "string").join(""))
    .join("|");
test("public profile preserves gender privacy and opens real supporter and gift details", async () => {
  const f = fixture();
  let tree;
  await Renderer.act(async () => {
    tree = Renderer.create(React.createElement(f.Screen, f.props));
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
  const root = tree.root;
  assert.match(text(root), /Luna/);
  assert.match(text(root), /Online now/);
  assert.match(text(root), /Visitors/);
  assert.doesNotMatch(text(root), /female/);
  await Renderer.act(async () =>
    root
      .findByProps({ accessibilityLabel: "View Alex's profile" })
      .props.onPress(),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations[0])), [
    "MemberProfile",
    { userId: "gifter" },
  ]);
  await Renderer.act(async () =>
    root
      .findByProps({ accessibilityLabel: "Rose, 4 received" })
      .props.onPress(),
  );
  assert.equal(
    root.findAllByType("GiftArtwork").some((node) => node.props.size === 180),
    true,
  );
  await Renderer.act(async () => tree.unmount());
});
test("profile overflow and message controls retain concrete navigation and friend confirmation", async () => {
  const f = fixture();
  let tree;
  await Renderer.act(async () => {
    tree = Renderer.create(React.createElement(f.Screen, f.props));
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
  const root = tree.root;
  await Renderer.act(async () =>
    root.findByProps({ accessibilityLabel: "Profile actions" }).props.onPress(),
  );
  const remove = root
    .findAllByType("Pressable")
    .find((node) =>
      node
        .findAllByType("Text")
        .some((n) => n.children.includes("Remove friend")),
    );
  await Renderer.act(async () => remove.props.onPress());
  assert.equal(f.alerts[0][0], "Remove friend?");
  assert.equal(f.writes.length, 0);
  await Renderer.act(async () =>
    root.findByProps({ accessibilityLabel: "Message Luna" }).props.onPress(),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations[0])), [
    "Conversation",
    { conversationId: "conversation", title: "Luna", peerId: "member" },
  ]);
  await Renderer.act(async () => tree.unmount());
});
async function mount(f) {
  let tree;
  await Renderer.act(async () => {
    tree = Renderer.create(React.createElement(f.Screen, f.props));
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  return tree;
}
test("member visit refreshes the server count once and explains another member's private list", async () => {
  const f = fixture(), tree = await mount(f);
  const visitor = tree.root.findByProps({ accessibilityLabel: "20 Visitors" });
  await Renderer.act(async () => visitor.props.onPress());
  assert.equal(f.alerts[0][0], "Private visitor list");
  assert.equal(f.navigations.length, 0);
  await Renderer.act(async () => {
    tree.root.findAllByType("ScrollView").find(node => node.props.refreshControl).props.refreshControl.props.onRefresh();
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.equal(f.calls.filter(call => call.rpc === "profile_visitors").length, 1);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "20 Visitors" }).length > 0, true);
  await Renderer.act(async () => tree.unmount());
});
test("your public profile opens your visitor list without recording a self visit", async () => {
  const f = fixture({ uid: "member" }), tree = await mount(f);
  await Renderer.act(async () => tree.root.findByProps({ accessibilityLabel: "19 Visitors" }).props.onPress());
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations[0])), ["SocialList", { kind: "visitors" }]);
  assert.equal(f.calls.some(call => call.rpc === "profile_visitors"), false);
  await Renderer.act(async () => tree.unmount());
});
test("a failed showcase and rejected gift request retain identity and successful supporters", async () => {
  const f = fixture({
    rpc: async (name) => { if (name === "public_profile_showcase") throw Error("Missing RPC"); },
    respond: ({ table }) => { if (table === "gift_receipts") throw Error("Transport failed"); },
  }), tree = await mount(f);
  assert.match(text(tree.root), /Luna/);
  assert.match(text(tree.root), /Gifts could not load/);
  assert.match(text(tree.root), /Badges and style could not load/);
  assert.doesNotMatch(text(tree.root), /Some collections could not load|Could not load this profile|No gifts received yet/);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "View Alex's profile" }).length > 0, true);
  await Renderer.act(async () => tree.unmount());
});
test("failed visit recording has an explicit retry and updates count only after confirmation", async () => {
  let fail = true;
  const f = fixture({ rpc: async (name) => name === "profile_visitors" && fail ? { data: null, error: { message: "Offline" } } : undefined });
  const tree = await mount(f);
  assert.match(text(tree.root), /visit could not be recorded/);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "19 Visitors" }).length > 0, true);
  fail = false;
  await Renderer.act(async () => {
    tree.root.findByProps({ accessibilityLabel: "Retry recording profile visit" }).props.onPress();
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.doesNotMatch(text(tree.root), /visit could not be recorded/);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "20 Visitors" }).length > 0, true);
  await Renderer.act(async () => tree.unmount());
});
test("slow old profile requests cannot replace a newly opened member", async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const f = fixture({
    members: { newer: { display_name: "New member" } },
    respond: ({ table, selection, filters }) => table === "profiles" && filters.id === "member" && selection.startsWith("id,display_name,username,public_id") ? held : undefined,
  });
  const tree = await mount(f);
  await Renderer.act(async () => {
    tree.update(React.createElement(f.Screen, { ...f.props, route: { params: { userId: "newer" } } }));
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.match(text(tree.root), /New member/);
  await Renderer.act(async () => {
    release({ data: { id: "member", display_name: "Old member" }, error: null });
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.match(text(tree.root), /New member/);
  assert.doesNotMatch(text(tree.root), /Old member/);
  await Renderer.act(async () => tree.unmount());
});
test("a slow optional showcase never blocks the member identity", async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const f = fixture({ rpc: (name) => name === "public_profile_showcase" ? held : undefined });
  const tree = await mount(f);
  assert.match(text(tree.root), /Luna/);
  assert.doesNotMatch(text(tree.root), /Loading profile/);
  await Renderer.act(async () => tree.unmount());
  release({ data: { badges: [], cosmetics: [] }, error: null });
});
test("refresh while a visit is in flight reuses the record request", async () => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const f = fixture({ rpc: (name) => name === "profile_visitors" ? held : undefined });
  const tree = await mount(f);
  await Renderer.act(async () => {
    tree.root.findAllByType("ScrollView").find(node => node.props.refreshControl).props.refreshControl.props.onRefresh();
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.equal(f.calls.filter(call => call.rpc === "profile_visitors").length, 1);
  await Renderer.act(async () => { release({ data: { ok: true }, error: null }); for (let i = 0; i < 25; i++) await Promise.resolve(); });
  await Renderer.act(async () => tree.unmount());
});

test("collections show item artwork without embedding the member portrait, including detail previews", async () => {
  const f = fixture({
    members: { member: { avatar_url: "https://photos.invalid/luna.jpg", verified: true } },
    rpc: name => name === "public_profile_showcase" ? { data: {
      badges: [{ id: "verified", name: "Verified", rarity: "epic", artwork_key: "verified", equipped: true }],
      cosmetics: [{ id: "frame", sku: "amethyst_halo", name: "Amethyst Halo", type: "frame", rarity: "epic", equipped: true }, { id: "entrance", sku: "storm_titan", name: "Storm Titan", type: "entrance", rarity: "mythic", equipped: false }],
    }, error: null } : undefined,
  }), tree = await mount(f);
  assert.match(text(tree.root), /Collections/);
  const collections = tree.root.findAllByType("FlatList").flatMap(list => list.props.data ?? []);
  for (const id of ["frame", "entrance"]) {
    const item = collections.find(row => row.id === id);
    assert.equal(item.art.props.artworkOnly, true);
    assert.equal(item.art.props.uri, undefined);
    await Renderer.act(async () => item.onPress());
    const previews = tree.root.findAllByType("CosmeticPreview");
    assert.ok(previews.length > 0);
    for (const preview of previews) { assert.equal(preview.props.artworkOnly, true); assert.equal(preview.props.uri, undefined); }
  }
  assert.equal(collections.find(row => row.id === "verified").meta, "Account verification · Featured");
  assert.equal(tree.root.findAllByType("VerificationBadge").some(node => node.props.size === 16), true);
  await Renderer.act(async () => tree.unmount());
});

test("member avatar and cover use the protected full photo viewer and never open fallback pictures", async () => {
  const f = fixture({ members: { member: { avatar_url: "https://photos.invalid/avatar.jpg", cover_url: "https://photos.invalid/cover.jpg" } } });
  const tree = await mount(f), root = tree.root;
  await Renderer.act(async () => root.findByProps({ accessibilityLabel: "View profile photo" }).props.onPress());
  assert.equal(root.findByType("PhotoLightbox").props.uri, "https://photos.invalid/avatar.jpg");
  assert.equal(root.findByType("PhotoLightbox").props.protectCapture, true);
  await Renderer.act(async () => root.findByProps({ accessibilityLabel: "View cover photo" }).props.onPress());
  assert.equal(root.findByType("PhotoLightbox").props.uri, "https://photos.invalid/cover.jpg");
  await Renderer.act(async () => {
    tree.update(React.createElement(f.Screen, { ...f.props, route: { params: { userId: "newer" } } }));
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
  assert.equal(root.findByType("PhotoLightbox").props.uri, null);
  assert.equal(root.findAllByProps({ accessibilityLabel: "View cover photo" }).length, 0);
  assert.equal(root.findAllByProps({ accessibilityLabel: "View profile photo" }).length, 0);
  await Renderer.act(async () => tree.unmount());
});

test("public top-gifter section opens the 50-person leaderboard for the viewed recipient", async () => {
  const f = fixture(), tree = await mount(f);
  await Renderer.act(async () => tree.root.findByProps({ label: "See all" }).props.onPress());
  assert.deepEqual(JSON.parse(JSON.stringify(f.navigations[0])), ["TopGifters", { userId: "member" }]);
  await Renderer.act(async () => tree.unmount());
});

test("recent gift receipts share one artwork tile per catalog gift and restricted gifters are omitted", async () => {
  const f = fixture({ respond: ({ table, selection }) => table === "gift_receipts" ? {
    data: [{ id: "receipt-1", quantity: 2, gift_catalog: { id: "rose", name: "Rose", artwork_key: "rose" } }, { id: "receipt-2", quantity: 3, gift_catalog: [{ id: "rose", name: "Rose", artwork_key: "rose" }] }], error: null,
  } : table === "profiles" && selection.includes("id,display_name,username,avatar_url") ? { data: [], error: null } : undefined });
  const tree = await mount(f);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "Rose, 5 received" }).length, 1);
  assert.equal(tree.root.findAllByProps({ accessibilityLabel: "View Member's profile" }).length, 0);
  assert.equal(tree.root.findAllByType("GiftArtwork").length, 1);
  await Renderer.act(async () => tree.unmount());
});

test("changing the signed-in viewer clears the same member until visibility is rechecked", async () => {
  let hold = false, release;
  const pending = new Promise(resolve => { release = resolve; });
  const options = { uid: "viewer", respond: ({ table, selection }) => hold && table === "profiles" && selection.startsWith("id,display_name,username,public_id") ? pending : undefined };
  const f = fixture(options), tree = await mount(f);
  assert.match(text(tree.root), /Luna/);
  hold = true;
  options.uid = "new-viewer";
  await Renderer.act(async () => { tree.update(React.createElement(f.Screen, { ...f.props })); for (let i = 0; i < 25; i++) await Promise.resolve(); });
  assert.doesNotMatch(text(tree.root), /Luna/);
  assert.equal(tree.root.findByType("PhotoLightbox").props.uri, null);
  await Renderer.act(async () => { release({ data: null, error: null }); for (let i = 0; i < 25; i++) await Promise.resolve(); });
  assert.match(text(tree.root), /profile is unavailable/);
  await Renderer.act(async () => tree.unmount());
});
