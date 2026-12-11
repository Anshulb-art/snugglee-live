const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const receipt = (id, quantity, recipient = "account-a", date = 100, array = false) => ({ id: "receipt-" + id + "-" + date, recipient_id: recipient, created_at: date, quantity, gift_catalog: array ? [{ id, name: "Gift " + id, artwork_key: id }] : { id, name: "Gift " + id, artwork_key: id } });

function clientWith(execute) {
  const queries = [];
  return { queries, from(table) {
    const query = { table, filters: {}, limit: null, order: null, ids: null };
    const builder = {
      select: (columns) => { query.columns = columns; return builder; },
      eq: (field, value) => { query.filters[field] = value; return builder; },
      order: (field, options) => { query.order = { field, ...options }; return builder; },
      limit: (count) => { query.limit = count; return builder; },
      in: (field, ids) => { assert.equal(field, "id"); query.ids = ids; return builder; },
      then: (yes, no) => { queries.push(query); return Promise.resolve().then(() => execute(query)).then(yes, no); },
    }; return builder;
  } };
}
function dataClient(tables) {
  return clientWith((q) => {
    let rows = [...(tables[q.table] ?? [])].filter((row) => Object.entries(q.filters).every(([key, value]) => row[key] === value));
    if (q.ids) rows = rows.filter((row) => q.ids.includes(row.id));
    if (q.order) rows.sort((a, b) => (b[q.order.field] - a[q.order.field]) * (q.order.ascending ? -1 : 1));
    if (q.limit != null) rows = rows.slice(0, q.limit);
    return { data: rows, error: null };
  });
}
function deferredClient() {
  const pending = []; const client = clientWith((query) => new Promise((resolve) => pending.push({ query, resolve, done: false })));
  return { client, pending, async resolve(table, user, data = [], error = null, occurrence = 0) {
    await act(async () => {
      const entry = pending.filter((p) => !p.done && p.query.table === table && p.query.filters.recipient_id === user)[occurrence];
      assert.ok(entry, `expected a pending ${table} request for ${user}`); entry.done = true; entry.resolve({ data, error });
    });
  } };
}
function runtime(client) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} }; cache.set(file, module.exports);
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    new Function("require", "exports", code)((id) => {
      if (id === "react" || id === "react/jsx-runtime") return require(id);
      if (id === "react-native") return { View: "View", Text: "Text", Pressable: "Button", ActivityIndicator: "Spinner", ScrollView: "Scroll", Modal: "Modal", StyleSheet: { create: (x) => x, absoluteFill: {} } };
      if (id === "@react-navigation/native") return { useFocusEffect: (callback) => React.useEffect(callback, [callback]) };
      if (id === "lucide-react-native") return new Proxy({}, { get: (_, key) => String(key) });
      if (id === "react-native-safe-area-context") return { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) };
      if (id.endsWith("/services/supabase")) return { supabase: client };
      if (id === "./Avatar") return { Avatar: "Avatar" };
      if (id === "./GiftArtwork") return { GiftArtwork: "GiftArt", resolveGiftArt: (key) => key };
      if (id.startsWith(".")) return load(path.resolve(path.dirname(file), id + ".tsx"));
      throw new Error(id);
    }, module.exports); return module.exports;
  }
  return load(path.resolve("src/components/ProfileHighlights.tsx"));
}

test("profile highlights aggregate only the latest12 recipient receipts and preserve actual top-supporter ranking", async () => {
  const recent = Array.from({ length: 12 }, (_, i) => receipt(i % 2 ? "rose" : "diamond", 2, "account-a", 100 + i, i % 3 === 0));
  const client = dataClient({
    gift_receipts: [...recent, receipt("rose", 9999, "account-a", 1), receipt("private", 100, "other-account", 1000)],
    gift_supporter_totals: [{ recipient_id: "account-a", sender_id: "lower", total_coin_value: 12 }, { recipient_id: "account-a", sender_id: "winner", total_coin_value: 500 }, { recipient_id: "other-account", sender_id: "stranger", total_coin_value: 99999 }],
    profiles: [{ id: "lower", display_name: "Alex", avatar_url: null, verified: false }, { id: "winner", display_name: "Sara", avatar_url: "sara.jpg", verified: true }],
  });
  const { loadProfileHighlights } = runtime(client), result = await loadProfileHighlights(client, "account-a");
  assert.deepEqual(result.gifts.map((g) => [g.id, g.quantity]), [["rose", 12], ["diamond", 12]]);
  assert.deepEqual(result.people.map((p) => [p.id, p.value]), [["winner", 500], ["lower", 12]]);
  const receipts = client.queries.find((q) => q.table === "gift_receipts"); assert.equal(receipts.limit, 12); assert.equal(receipts.filters.recipient_id, "account-a");
  const profiles = client.queries.find((q) => q.table === "profiles"); assert.deepEqual(profiles.ids, ["winner", "lower"]);
});

test("partial receipt, totals, or supporter-profile failures reject rather than returning fake empty highlights", async () => {
  for (const failTable of ["gift_receipts", "gift_supporter_totals", "profiles"]) {
    const failure = new Error(failTable + " is unavailable");
    const client = clientWith((q) => ({ data: q.table === "gift_supporter_totals" ? [{ sender_id: "supporter", total_coin_value: 1 }] : [], error: q.table === failTable ? failure : null }));
    await assert.rejects(runtime(client).loadProfileHighlights(client, "account-a"), (error) => error === failure);
  }
});

test("real rendered gift wall and supporter controls open their correct destinations", async () => {
  const client = dataClient({ gift_receipts: [receipt("rose", 3)], gift_supporter_totals: [{ recipient_id: "account-a", sender_id: "sara-id", total_coin_value: 140 }], profiles: [{ id: "sara-id", display_name: "Sara", verified: true }] });
  const { ProfileHighlights } = runtime(client); const calls = []; let tree;
  await act(async () => { tree = create(React.createElement(ProfileHighlights, { userId: "account-a", onGifts: () => calls.push("gifts"), onSupporters: () => calls.push("supporters"), onPerson: (id) => calls.push(id) })); });
  const buttons = tree.root.findAllByType("Button");
  await act(() => buttons.find((b) => b.props.accessibilityLabel === "View Sara's profile").props.onPress());
  await act(() => buttons.find((b) => b.props.accessibilityLabel === "Gift rose, 3 received").props.onPress());
  const all = buttons.find((b) => b.findAllByType("Text").some((t) => t.children.includes("See all")));
  await act(() => all.props.onPress()); assert.deepEqual(calls, ["sara-id", "gifts", "supporters"]);
  assert.ok(tree.root.findAllByType("Text").some((t) => t.children.includes("Recent gifts")));
  await act(() => tree.unmount());
});

test("account switch clears old data, and late former-account results cannot overwrite the new profile", async () => {
  const d = deferredClient(), { ProfileHighlights } = runtime(d.client); let tree;
  const render = (id) => React.createElement(ProfileHighlights, { key: id, userId: id, onGifts() {}, onSupporters() {}, onPerson() {} });
  await act(async () => { tree = create(render("account-a")); });
  await act(async () => tree.update(render("account-b")));
  assert.equal(tree.root.findAllByType("Spinner").length, 1); assert.equal(tree.root.findAllByType("GiftArt").length, 0);
  await d.resolve("gift_receipts", "account-b", [receipt("new-account-gift", 1, "account-b")]); await d.resolve("gift_supporter_totals", "account-b");
  await d.resolve("gift_receipts", "account-a", [receipt("old-account-gift", 77)]); await d.resolve("gift_supporter_totals", "account-a");
  assert.deepEqual(tree.root.findAllByType("GiftArt").map((g) => g.props.kind), ["new-account-gift"]);
  await act(() => tree.unmount());
});

test("retry shows a loading state and ignores an older retry completion after the latest request succeeds", async () => {
  const d = deferredClient(), { ProfileHighlights } = runtime(d.client); let tree;
  await act(async () => { tree = create(React.createElement(ProfileHighlights, { userId: "account-a", onGifts() {}, onSupporters() {}, onPerson() {} })); });
  await d.resolve("gift_receipts", "account-a", null, new Error("offline")); await d.resolve("gift_supporter_totals", "account-a");
  assert.equal(tree.root.findAllByType("GiftArt").length, 0);
  const retry = tree.root.findByType("Button"); assert.match(retry.findByType("Text").children.join(""), /retry/);
  await act(async () => { retry.props.onPress(); retry.props.onPress(); });
  assert.equal(tree.root.findAllByType("Spinner").length, 1);
  await d.resolve("gift_receipts", "account-a", [receipt("latest", 2)], null, 1); await d.resolve("gift_supporter_totals", "account-a", [], null, 1);
  await d.resolve("gift_receipts", "account-a", [receipt("stale", 99)]); await d.resolve("gift_supporter_totals", "account-a");
  assert.deepEqual(tree.root.findAllByType("GiftArt").map((g) => g.props.kind), ["latest"]);
  await act(() => tree.unmount());
});
