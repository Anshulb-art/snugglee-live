const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
const { transition, projectMatch } = require("./game-engine-loader.cjs");

// Loads app files with plain stand-ins for the phone's building blocks, and
// records every tappable control and every drawn shape.
function runtime() {
  const seen = { buttons: [], shapes: [], labels: [] }, cache = new Map();
  const box = (props) => { if (props.accessible && props.accessibilityLabel) seen.labels.push(props.accessibilityLabel); return React.createElement("div", null, props.children); };
  const rn = {
    View: box, ScrollView: box, Text: ({ children }) => React.createElement("span", null, children),
    Pressable: (props) => { seen.buttons.push(props); return React.createElement("div", null, props.children); },
    Modal: ({ visible, children }) => (visible ? children : null), Alert: { alert() {} }, StyleSheet: { create: (v) => v },
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }) },
  };
  const shape = (name) => (props) => { seen.shapes.push({ name, ...props }); return React.createElement("g", null, props.children); };
  const svg = { __esModule: true, default: shape("Svg") };
  for (const name of ["Circle", "ClipPath", "Defs", "G", "Line", "LinearGradient", "Path", "RadialGradient", "Rect", "Stop", "Text"]) svg[name] = shape(name);
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-svg") return svg;
      if (/services\/supabase$/.test(id)) return { supabase: {} };
      if (/context\/AuthContext$/.test(id)) return { useAuth: () => ({ session: null, wallet: null, refreshAccount: async () => {} }) };
      if (id.startsWith(".")) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of [".ts", ".tsx"]) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", "requestAnimationFrame", "cancelAnimationFrame", code)(m, m.exports, req, () => 0, () => {});
    return m.exports;
  }
  const file = (name) => load(path.resolve(__dirname, "../src/gaming", name));
  const draw = (element) => {
    seen.buttons = []; seen.shapes = []; seen.labels = [];
    const html = renderToStaticMarkup(element);
    return { ...seen, text: html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(), button: (label) => seen.buttons.find((b) => b.accessibilityLabel.startsWith(label)) };
  };
  return { file, draw };
}
const cues = runtime().file("poolCues.ts");
const DAY = 86400000, NOW = Date.UTC(2026, 11, 17, 12);
const offer = (sku, extra) => ({ id: "id-" + sku, sku, name: cues.poolCueStyle(sku).name, ...extra });
const maple = offer("cue_maple_classic", { coin_price: 600 }), emerald = offer("cue_emerald_inlay", { crystal_price: 300, rarity: "rare" }),
  rose = offer("cue_rose_quartz", { crystal_price: 120, duration_days: 7 }), ivory = offer("cue_member_ivory", { vip_required: 1 });

test("Pool cues: an unknown or missing cue is drawn as the house cue", () => {
  assert.equal(cues.poolCueStyle("cue_ocean_wave").name, "Ocean Wave");
  for (const sku of [undefined, null, "", "cue_from_a_newer_catalogue", "toString", "__proto__"]) assert.equal(cues.poolCueStyle(sku), cues.HOUSE_CUE);
  assert.equal(new Set(cues.POOL_CUE_SKUS).size, cues.POOL_CUE_SKUS.length);
  assert.ok(!cues.POOL_CUE_SKUS.includes("cue_house"));
  // Every cue has the same fields and nothing that could change a shot.
  for (const cue of Object.values(cues.POOL_CUES)) assert.deepEqual(Object.keys(cue).sort(), ["accent", "butt", "name", "pattern", "rings", "shaft", "sku", "tip", "wrap"]);
});

test("Pool cues: each shop row says what its button will do", () => {
  const view = (o, holdings, wallet) => cues.cueOfferView(o, holdings, wallet, NOW);
  assert.deepEqual(view(maple, [], { coins: 600, crystals: 0 }), { state: "buy", action: "Buy", price: "600 Coins", canAfford: true });
  assert.deepEqual(view(maple, [], { coins: 599 }), { state: "buy", action: "Buy", price: "600 Coins", canAfford: false });
  assert.deepEqual(view(emerald, [], { coins: 99999, crystals: 299 }), { state: "buy", action: "Buy", price: "300 Crystals", canAfford: false });
  assert.deepEqual(view(offer("cue_royal_gold", { coin_price: 5500 }), [], { coins: 5500 }).price, "5,500 Coins");
  assert.deepEqual(view(rose, [], { crystals: 120 }), { state: "buy", action: "Buy", price: "120 Crystals · 7 days", canAfford: true });
  assert.deepEqual(view(ivory, [], {}), { state: "members", action: "Claim", price: "Included with membership", canAfford: true });
  assert.deepEqual(view(maple, [{ cosmetic_id: maple.id, equipped: false }], {}), { state: "owned", action: "Use", price: "", canAfford: true });
  assert.deepEqual(view(maple, [{ cosmetic_id: maple.id, equipped: true }], {}), { state: "equipped", action: "In use", price: "", canAfford: true });
  // A pass counts down, and once it has run out the cue is for sale again.
  const until = (ms) => [{ cosmetic_id: rose.id, equipped: true, expires_at: new Date(NOW + ms).toISOString() }];
  assert.equal(view(rose, until(2.4 * DAY), {}).price, "3 days left");
  assert.equal(view(rose, until(3600000), {}).price, "1 day left");
  assert.deepEqual(view(rose, until(-1000), { crystals: 500 }), { state: "buy", action: "Buy", price: "120 Crystals · 7 days", canAfford: true });
  assert.equal(view(maple, [{ cosmetic_id: "another-item", equipped: true }], { coins: 600 }).state, "buy");
});

// A stand-in for the Supabase client that answers from fixed rows and records calls.
function client({ rows = {}, errors = {} } = {}) {
  const calls = [];
  const query = (table) => {
    const q = { filters: [], select: () => q, eq: (k, v) => (q.filters.push([k, v]), q), in: (k, v) => (q.filters.push([k, v]), q),
      then: (ok, bad) => Promise.resolve({ data: rows[table] || [], error: errors[table] || null }).then(ok, bad) };
    calls.push(["from", table, q.filters]);
    return q;
  };
  return { calls, from: query, rpc: async (name, args) => { calls.push(["rpc", name, args]); return { error: errors[name] || null }; } };
}

test("Pool cues: loading shows only cues that are equipped, active and not expired", async () => {
  const c = client({ rows: { user_cosmetics: [
    { user_id: "a", expires_at: null, cosmetics: { sku: "cue_ocean_wave", type: "pool_cue", active: true } },
    { user_id: "a", expires_at: null, cosmetics: { sku: "frame_gold", type: "frame", active: true } },
    { user_id: "b", expires_at: new Date(NOW - 1).toISOString(), cosmetics: { sku: "cue_rose_quartz", type: "pool_cue", active: true } },
    { user_id: "c", expires_at: new Date(NOW + DAY).toISOString(), cosmetics: [{ sku: "cue_rose_quartz", type: "pool_cue", active: true }] },
    { user_id: "d", expires_at: null, cosmetics: { sku: "cue_retired", type: "pool_cue", active: false } },
    { user_id: "e", expires_at: null, cosmetics: null },
  ] } });
  assert.deepEqual(await cues.loadEquippedCues(c, ["a", "b", "c", "d", "e"], NOW), { a: "cue_ocean_wave", c: "cue_rose_quartz" });
  assert.deepEqual(c.calls[0].slice(0, 2), ["from", "user_cosmetics"]);
  assert.deepEqual(c.calls[0][2], [["equipped", true], ["user_id", ["a", "b", "c", "d", "e"]]]);
  const idle = client();
  assert.deepEqual(await cues.loadEquippedCues(idle, []), {});
  assert.deepEqual(idle.calls, [], "no players, no request");
  await assert.rejects(() => cues.loadEquippedCues(client({ errors: { user_cosmetics: { message: "offline" } } }), ["a"]), /offline/);
});

test("Pool cues: the shop lists cues in display order with only this player's cue holdings", async () => {
  const c = client({ rows: {
    cosmetics: [emerald, offer("cue_future", { name: "Zeta", coin_price: 1 }), maple, offer("cue_future_2", { name: "Alpha", coin_price: 1 })],
    user_cosmetics: [{ cosmetic_id: maple.id, equipped: true }, { cosmetic_id: "a-frame", equipped: true }],
  } });
  const shop = await cues.loadCueShop(c, "me");
  assert.deepEqual(shop.offers.map((o) => o.sku), ["cue_maple_classic", "cue_emerald_inlay", "cue_future_2", "cue_future"]);
  assert.deepEqual(shop.holdings, [{ cosmetic_id: maple.id, equipped: true }]);
  assert.deepEqual(c.calls.map((x) => [x[1], x[2]]), [["cosmetics", [["type", "pool_cue"], ["active", true]]], ["user_cosmetics", [["user_id", "me"]]]]);
});

test("Pool cues: buying equips the cue, and a refused purchase equips nothing", async () => {
  const ok = client();
  await cues.buyCue(ok, maple.id);
  assert.deepEqual(ok.calls, [["rpc", "purchase_cosmetic", { p_cosmetic: maple.id }], ["rpc", "equip_member_style", { p_kind: "cosmetic", p_item: maple.id, p_equip: true }]]);
  const poor = client({ errors: { purchase_cosmetic: { message: "Not enough coins" } } });
  await assert.rejects(() => cues.buyCue(poor, maple.id), /Not enough coins/);
  assert.equal(poor.calls.length, 1);
  const back = client();
  await cues.equipHouseCue(back, [{ cosmetic_id: maple.id, equipped: true }, { cosmetic_id: emerald.id, equipped: false }]);
  assert.deepEqual(back.calls, [["rpc", "equip_member_style", { p_kind: "cosmetic", p_item: maple.id, p_equip: false }]]);
});

test("Cue shop: buttons match what the player owns and can afford, and report the right cue", () => {
  const r = runtime(), { CueShopSheet } = r.file("CueShop.tsx"), calls = [];
  const props = { offers: [maple, emerald, rose, ivory], wallet: { coins: 700, crystals: 100 }, busy: null, error: null,
    holdings: [{ cosmetic_id: emerald.id, equipped: true }, { cosmetic_id: rose.id, equipped: false, expires_at: new Date(Date.now() + 2.5 * DAY).toISOString() }],
    onBuy: (o) => calls.push(["buy", o.sku]), onUse: (o) => calls.push(["use", o.sku]), onHouse: () => calls.push(["house"]), onClose: () => calls.push(["close"]) };
  let sheet = r.draw(React.createElement(CueShopSheet, props));
  assert.match(sheet.text, /700 Coins · 100 Crystals/);
  assert.match(sheet.text, /Every cue plays the same/);
  assert.deepEqual(sheet.buttons.map((b) => [b.accessibilityLabel, !!b.disabled]), [
    ["Close cues", false], ["Use House Cue", false], ["Buy Maple Classic for 600 Coins", false], ["Emerald Inlay, in use", true],
    ["Use Rose Quartz", false], ["Claim Member's Ivory", false],
  ]);
  assert.match(sheet.text, /3 days left/);
  for (const label of ["Buy Maple Classic", "Use Rose Quartz", "Claim Member's Ivory", "Use House Cue", "Close cues"]) sheet.button(label).onPress();
  assert.deepEqual(calls, [["buy", "cue_maple_classic"], ["use", "cue_rose_quartz"], ["buy", "cue_member_ivory"], ["house"], ["close"]]);

  sheet = r.draw(React.createElement(CueShopSheet, { ...props, wallet: { coins: 599, crystals: 0 }, holdings: [] }));
  assert.equal(sheet.button("Buy Maple Classic").disabled, true);
  assert.match(sheet.text, /600 Coins · not enough yet/);
  assert.deepEqual([sheet.button("House Cue").accessibilityLabel, sheet.button("House Cue").disabled], ["House Cue, in use", true]);
  // While one purchase is in flight nothing else can be tapped twice.
  sheet = r.draw(React.createElement(CueShopSheet, { ...props, busy: maple.id }));
  assert.ok(sheet.buttons.filter((b) => b.accessibilityLabel !== "Close cues").every((b) => b.disabled));
  assert.match(r.draw(React.createElement(CueShopSheet, { ...props, offers: null })).text, /Loading cues/);
  assert.match(r.draw(React.createElement(CueShopSheet, { ...props, error: "Not enough coins" })).text, /Not enough coins/);
});

test("Pool table: each player holds their own cue, and the cue button appears only where there is a shop", () => {
  const r = runtime(), { PoolBoard } = r.file("PoolBoard.tsx"), { PoolCueContext } = r.file("PoolCue.tsx");
  const players = [{ id: "a", name: "Alex" }, { id: "b", name: "Sam" }], settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 };
  let g = null;
  for (const [p, cmd] of [[0, { action: "create", game: "pool", currency: "free", price: 0 }], [1, { action: "join", currency: "free", price: 0 }], [0, { action: "start" }]]) {
    g = JSON.parse(JSON.stringify(transition(g, players[p], p === 0, "bf34a82f-aa95-4652-8509-1118b568d6be", { matchId: g?.id, version: g?.version, ...cmd }, settings)));
    g.version = (g.version || 0) + 1; g.updated_at = new Date(NOW).toISOString();
  }
  const turn = g.state.turn, uid = players[turn].id, other = players[1 - turn].id;
  const board = (id, access) => {
    const table = JSON.parse(JSON.stringify(projectMatch(g, id)));
    const element = React.createElement(PoolBoard, { table, uid: id, busy: false, onMove() {} });
    return r.draw(access ? React.createElement(PoolCueContext.Provider, { value: access }, element) : element);
  };
  const fills = (drawn) => new Set(drawn.shapes.filter((s) => s.name === "Path").map((s) => s.fill));
  const held = { [uid]: "cue_crimson_flame", [other]: "cue_ocean_wave" };
  let opened = 0;
  const access = { cueOf: (id) => held[id], watch() {}, open: () => opened++ };

  const mine = board(uid, access);
  assert.deepEqual(mine.labels.filter((l) => l.startsWith("Cue: ")).sort(), ["Cue: Crimson Flame", "Cue: Ocean Wave"]);
  // The stick on the cloth is the viewer's own: its flame point is drawn, the other player's wave is only on their card.
  const flame = cues.poolCueStyle("cue_crimson_flame").accent, tableShapes = mine.shapes.filter((s) => s.name === "Path" && s.fill === flame);
  assert.ok(tableShapes.length >= 2, "once on the card and once on the cloth");
  assert.equal(mine.buttons.filter((b) => b.accessibilityLabel === "Choose your cue").length, 1);
  mine.button("Choose your cue").onPress();
  assert.equal(opened, 1);
  assert.equal(mine.button("Shoot cue ball").disabled, false, "the shot controls are untouched");

  const theirs = board(other, access);
  assert.equal(theirs.shapes.filter((s) => s.name === "Path" && s.fill === flame).length, 1, "waiting: only the card shows it");
  assert.equal(theirs.buttons.filter((b) => b.accessibilityLabel === "Choose your cue").length, 1);

  // No provider (an older screen, or a test): house cues and no shop button.
  const plain = board(uid);
  assert.deepEqual(plain.labels.filter((l) => l.startsWith("Cue: ")), ["Cue: House Cue", "Cue: House Cue"]);
  assert.equal(plain.buttons.filter((b) => b.accessibilityLabel === "Choose your cue").length, 0);
  assert.ok(!fills(plain).has(flame));
  // A spectator sees both cues and gets no button.
  const watching = board("someone-else", access);
  assert.equal(watching.buttons.filter((b) => b.accessibilityLabel === "Choose your cue").length, 0);
  assert.equal(watching.labels.filter((l) => l.startsWith("Cue: ")).length, 2);
});
