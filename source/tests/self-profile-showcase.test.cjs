const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const profile = id => ({ id, display_name: id, username: id, public_id: 21, avatar_url: id + ".jpg", role: "user" });

async function mount(t, options = {}) {
  const calls = [], signed = [], queries = [];
  const auth = {
    profile: profile("me"), refreshAccount: async () => {},
    levels: { user_level: 5, host_level: 8, gifter_level: 4, user_points: 731, user_next_points: 900 },
    socialStats: { followers_count: 7, following_count: 3, moments_count: 2 },
    ...options.auth,
  };
  const client = {
    from(table) {
      const row = { table, filters: {}, conditions: [] };
      const builder = {
        select(cols) { row.columns = cols; return builder; },
        eq(key, value) { row.filters[key] = value; return builder; },
        not(...args) { row.conditions.push(args); return builder; },
        order(...args) { row.order = args; return builder; },
        limit(limit) { row.limit = limit; return builder; },
        in(key, values) { row.filters[key] = values; return builder; },
        then(yes, no) {
          queries.push(row);
          return Promise.resolve().then(() => options.query?.(row) ?? { data: [], error: null }).then(yes, no);
        },
      };
      return builder;
    },
    storage: {
      from: bucket => ({
        async createSignedUrls(paths, lifetime) {
          signed.push({ bucket, paths, lifetime });
          return { data: paths.map(file => ({ path: file, signedUrl: "signed/" + file, error: null })), error: null };
        },
      }),
    },
  };
  const modules = {
    react: React, "react/jsx-runtime": require("react/jsx-runtime"),
    "react-native": {
      View: "View", Pressable: "Button", Text: "Text", Image: "Image",
      ScrollView: "ScrollView", RefreshControl: "RefreshControl", StyleSheet: { create: x => x, absoluteFill: {} },
    },
    "@react-navigation/native": {
      useNavigation: () => ({ navigate: (...args) => calls.push(args) }),
      useIsFocused: () => true, useFocusEffect: fn => React.useEffect(fn, [fn]),
    },
    "react-native-safe-area-context": { useSafeAreaInsets: () => ({ top: 24 }) },
    "../theme/appearance": require("./appearance-fixture.cjs"),
    "../context/AuthContext": { useAuth: () => auth },
    "../hooks/useUnreadSummary": { useUnreadSummary: () => ({ bagUnread: 0 }) },
    "../services/memberDecorations": { useMemberDecorations: () => ({ forUser: () => [] }), decorationImage: () => null },
    "../components/OfficialTag": { isOfficialIdentity: () => false },
    "../services/supabase": { supabase: client },
    "../components/ProfileHighlights": {
      SectionLink: "SectionLink",
      loadProfileHighlights: async (_, id) => options.gifts?.(id) ?? { gifts: [], people: [] },
    },
  };
  function load(file) {
    const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    const exports = {};
    new Function("require", "exports", outputText)(id =>
      modules[id] ?? new Proxy({}, { get: (_, key) => String(key) }), exports);
    return exports;
  }
  modules["../components/ProfilePresentation"] = load("components/ProfilePresentation.tsx");
  modules["../services/profileRequests"] = load("services/profileRequests.ts");
  const { ProfileScreen } = load("screens/ProfileScreen.tsx");
  const screen = () => React.createElement(ProfileScreen);
  let tree;
  await act(async () => { tree = create(screen()); });
  t.after(() => act(() => tree.unmount()));
  const all = type => tree.root.findAllByType(type);
  const find = regex => all("Button").find(button => regex.test(button.props.accessibilityLabel));
  return {
    all, calls, signed, queries, find, press: regex => act(() => find(regex).props.onPress()),
    async switchTo(id) { auth.profile = profile(id); await act(async () => tree.update(screen())); },
  };
}

test("self profile puts compact levels, earned art and signed photos before the wallet", async t => {
  const h = await mount(t, {
    query: ({ table }) => {
      if (table === "moments") return { data: [{ media_url: "me/one.jpg" }, { media_url: "other/hidden.jpg" }, { media_url: "me/../other.jpg" }] };
      if (table === "user_achievements") return { data: [{ achievement_id: "one", achievement_catalog: { name: "First host", artwork_key: "mic" } }] };
      if (table === "user_blocks") return { data: [{ blocked_id: "blocked" }] };
    },
    gifts: () => ({ gifts: [], people: [{ id: "blocked", name: "Hidden" }, { id: "fan", name: "Sun" }] }),
  });
  assert.deepEqual(h.all("LevelBadge").map(x => [x.props.track, x.props.level, x.props.compact]),
    [["USER", 5, true], ["HOST", 8, true], ["GIFTER", 4, true]]);
  assert.ok(h.find(/731 XP.*169 XP to user level 6/));
  assert.deepEqual(h.signed, [{ bucket: "moment-media", paths: ["me/one.jpg"], lifetime: 600 }]);
  assert.ok(h.all("Image").some(x => x.props.source.uri === "signed/me/one.jpg"));
  assert.deepEqual(h.all("BadgeCrest").map(x => x.props.name), ["First host"]);
  const earned = h.queries.find(x => x.table === "user_achievements");
  assert.deepEqual(earned.conditions, [["unlocked_at", "is", null]]);
  assert.equal(earned.filters["achievement_catalog.active"], true);
  assert.equal(earned.limit, 3);
  assert.deepEqual(h.queries.find(x => x.table === "moments").filters, { user_id: "me", media_type: "image", visibility: "public" });
  assert.equal(h.find(/View Hidden profile/), undefined);
  const buttons = h.all("Button");
  assert.ok(buttons.indexOf(h.find(/^Achievements$/)) < buttons.indexOf(h.find(/^Coins,/)));
  for (const re of [/Levels and points/, /7 Fans/, /3 Following/, /^Moments$/, /^Top fans$/, /View Sun profile/, /^Achievements$/]) h.press(re);
  assert.deepEqual(h.calls, [
    ["Progression"], ["SocialList", { kind: "followers" }], ["SocialList", { kind: "following" }],
    ["Moments"], ["TopGifters"], ["MemberProfile", { userId: "fan" }], ["Achievements"],
  ]);
});

test("unknown levels and failed previews leave routes and photo recovery available", async t => {
  const h = await mount(t, {
    auth: { levels: null, socialStats: null },
    query: ({ table }) => {
      if (table === "moments" || table === "user_blocks") throw new Error("offline");
    },
    gifts: () => ({ gifts: [], people: [{ id: "fan", name: "Sun" }] }),
  });
  assert.equal(h.all("LevelBadge").length, 0);
  assert.equal(h.find(/View Sun profile/), undefined);
  assert.equal(h.find(/^0 Fans/), undefined);
  h.press(/Enlarge profile photo/);
  assert.equal(h.all("PhotoLightbox")[0].props.uri, "me.jpg");
  act(() => h.all("Avatar")[0].props.onPhotoError());
  assert.equal(h.all("PhotoLightbox")[0].props.uri, null);
  h.press(/Add profile photo/);
  h.press(/^Moments$/);
  h.press(/Levels and points/);
  assert.deepEqual(h.calls, [["EditProfile"], ["Moments"], ["Progression"]]);
});

test("late signed photos and achievements cannot cross an account change", async t => {
  let finish;
  const wait = new Promise(resolve => { finish = resolve; });
  const h = await mount(t, {
    query: async ({ table, filters }) => {
      if (filters.user_id === "me") {
        if (table === "moments") return { data: [{ media_url: "me/first.jpg" }] };
        if (table === "user_achievements") return wait;
      }
      return { data: [], error: null };
    },
  });
  await h.switchTo("new");
  await act(async () => finish({ data: [{ achievement_id: "old", achievement_catalog: { name: "Old prize", artwork_key: "mic" } }] }));
  assert.equal(h.all("BadgeCrest").length, 0);
  assert.deepEqual(h.all("Image").map(x => x.props.source.uri), ["new.jpg"]);
});
