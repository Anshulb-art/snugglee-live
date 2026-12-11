const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const session = id => id ? { user: { id }, access_token: "test-token-" + id } : null;
const accountRows = id => ({
  profiles: { id, display_name: "Member " + id, username: id, role: "user", public_id: id === "first" ? 10501 : 10502, avatar_url: id + ".png", cover_url: null, onboarding_completed: true },
  wallets: { coins: id === "first" ? 111 : 222, diamonds: 24, crystals: 80 },
  profile_levels: { user_level: id === "first" ? 10 : 20, host_level: 3, gifter_level: 4 },
  profile_social_stats: { followers_count: id === "first" ? 12 : 24, visitors_count: 6 },
  vip_memberships: { tier: 4, lifetime_points: 100, status_source: "earned", expires_at: null, vip_tiers: { name: "VIP IV", accent: "gold", benefit_summary: "VIP" } },
  aristocracy_status: { tier: 3, lifetime_points: 200, status_source: "earned", aristocracy_tiers: { name: "Aristocracy III", accent: "gold", privilege_summary: "Prestige" } },
});

function load(file, modules, extra = {}) {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", "require", "setTimeout", "clearTimeout", "console", code)(m, m.exports,
    name => Object.hasOwn(modules, name) ? modules[name] : require(name),
    extra.setTimeout ?? setTimeout, extra.clearTimeout ?? clearTimeout,
    extra.console ?? console);
  return m.exports;
}

function runtime() {
  const state = { current: session("first"), respond: null };
  const calls = [], presence = [], timers = new Map(), warnings = [];
  let listener, nextTimer = 0, auth;
  const supabase = {
    auth: {
      getSession: async () => ({ data: { session: state.current } }),
      onAuthStateChange: callback => { listener = callback; return { data: { subscription: { unsubscribe() { listener = null; } } } }; },
    },
    rpc(name) {
      return { then: (resolve, reject) => Promise.resolve().then(() => {
        presence.push({ name, userId: state.current?.user.id });
        return { data: null, error: null };
      }).then(resolve, reject) };
    },
    from(table) {
      let uid;
      const execute = () => Promise.resolve().then(() => {
        calls.push({ table, uid });
        return state.respond?.(table, uid) ?? { data: accountRows(uid)[table] ?? null, error: null };
      });
      const query = { select() { return query; }, eq(_key, value) { uid = value; return query; }, single: execute, maybeSingle: execute };
      return query;
    },
  };
  const modules = {
    react: React,
    "react-native": { Alert: { alert() {} } },
    "../services/signIn": { listenForAuthCallbacks: () => () => {} },
    "../services/loginRecording": { startLoginRecording: () => () => {} },
    "../services/logoutRecording": { signOutWithRecording: async () => {} },
    "../services/supabase": { supabase },
  };
  const { AuthProvider, useAuth } = load("src/context/AuthContext.tsx", modules, {
    setTimeout: callback => { timers.set(++nextTimer, callback); return nextTimer; },
    clearTimeout: id => timers.delete(id),
    console: { ...console, warn: (...args) => warnings.push(args) },
  });
  function Probe() { auth = useAuth(); return null; }
  return {
    state, calls, presence, timers, warnings,
    get auth() { return auth; },
    async mount() { let tree; await act(async () => { tree = create(React.createElement(AuthProvider, null, React.createElement(Probe))); for (let i = 0; i < 12; i++) await Promise.resolve(); }); return tree; },
    async switchUser(id) { state.current = session(id); await act(async () => { listener("SIGNED_IN", state.current); }); },
    async flushTimers() { await act(async () => { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(callback => callback()); for (let i = 0; i < 12; i++) await Promise.resolve(); }); },
  };
}

const emptyAccount = auth => {
  for (const field of ["profile", "wallet", "levels", "socialStats", "vip", "aristocracy"])
    assert.equal(auth[field], null, field + " must not retain the previous account");
};

test("auth UID switch clears every prior account field before the deferred new profile exists", async () => {
  const r = runtime(), tree = await r.mount(), pending = deferred();
  try {
    assert.equal(r.auth.profile.id, "first");
    for (const field of ["wallet", "levels", "socialStats", "vip", "aristocracy"]) assert.ok(r.auth[field], field);
    r.state.respond = (table, uid) => uid === "second" ? table === "profiles" ? pending.promise : { data: null, error: { message: "Account is not admitted yet" } } : undefined;
    await r.switchUser("second");
    assert.equal(r.auth.session.user.id, "second");
    emptyAccount(r.auth);
    await r.flushTimers();
    emptyAccount(r.auth);
    const before = r.presence.length;
    await act(async () => { pending.resolve({ data: null, error: { message: "Profile unavailable" } }); for (let i = 0; i < 12; i++) await Promise.resolve(); });
    emptyAccount(r.auth);
    assert.equal(r.presence.length, before, "missing new profile cannot publish presence");
  } finally { await act(async () => tree.unmount()); }
});

test("late old-account response cannot overwrite the newly authenticated account", async () => {
  const r = runtime(), tree = await r.mount(), pending = deferred();
  try {
    r.state.respond = (table, uid) => uid === "first" && table === "profiles" ? pending.promise : undefined;
    let oldRefresh;
    await act(async () => { oldRefresh = r.auth.refreshAccount(); for (let i = 0; i < 8; i++) await Promise.resolve(); });
    await r.switchUser("second");
    emptyAccount(r.auth);
    await r.flushTimers();
    assert.equal(r.auth.profile.id, "second");
    assert.equal(r.auth.wallet.coins, 222);
    assert.equal(r.auth.levels.user_level, 20);
    const before = r.presence.length;
    await act(async () => { pending.resolve({ data: accountRows("first").profiles, error: null }); await oldRefresh; });
    assert.equal(r.auth.profile.id, "second");
    assert.equal(r.auth.wallet.coins, 222);
    assert.equal(r.auth.levels.user_level, 20);
    assert.equal(r.presence.length, before, "discarded old response cannot publish presence");
  } finally { await act(async () => tree.unmount()); }
});

test("required profile validates the expected authenticated UID before loading account rows", async () => {
  const r = runtime(), tree = await r.mount();
  try {
    const beforeQueries = r.calls.length, beforePresence = r.presence.length;
    await act(async () => { await assert.rejects(() => r.auth.refreshAccount({ requireProfile: true, expectedUserId: "someone-else" }), /Account changed/); });
    assert.equal(r.calls.length, beforeQueries);
    assert.equal(r.presence.length, beforePresence);
    assert.equal(r.auth.profile.id, "first");
  } finally { await act(async () => tree.unmount()); }
});

test("required profile rejects missing rows and suppresses presence while admission is deferred", async () => {
  const r = runtime(), tree = await r.mount();
  try {
    r.state.respond = (_table, uid) => uid === "second" ? { data: null, error: null } : undefined;
    await r.switchUser("second");
    const before = r.presence.length;
    await act(async () => { await assert.rejects(() => r.auth.refreshAccount({ requireProfile: true, expectedUserId: "second" }), /could not finish loading/); });
    emptyAccount(r.auth);
    assert.equal(r.presence.length, before);
    await r.switchUser(null);
    await act(async () => { await assert.rejects(() => r.auth.refreshAccount({ requireProfile: true, expectedUserId: "second" }), /Sign in again/); });
    emptyAccount(r.auth);
  } finally { await act(async () => tree.unmount()); }
});

test("wrong profile row cannot enter the authenticated account context or publish presence", async () => {
  const r = runtime(), tree = await r.mount();
  try {
    r.state.respond = (table, uid) => uid === "second" && table === "profiles" ? { data: accountRows("first").profiles, error: null } : undefined;
    await r.switchUser("second");
    const before = r.presence.length;
    await act(async () => { await assert.rejects(() => r.auth.refreshAccount({ requireProfile: true, expectedUserId: "second" }), /could not finish loading/); });
    assert.equal(r.auth.profile, null);
    assert.equal(r.presence.length, before);
  } finally { await act(async () => tree.unmount()); }
});

test("same-user transient query failure preserves the already loaded profile", async () => {
  const r = runtime(), tree = await r.mount();
  try {
    const profile = r.auth.profile, wallet = r.auth.wallet;
    r.state.respond = () => ({ data: null, error: { message: "Network temporarily unavailable" } });
    const before = r.presence.length;
    await act(async () => r.auth.refreshAccount());
    assert.equal(r.auth.profile, profile);
    assert.equal(r.auth.wallet, wallet);
    assert.equal(r.auth.session.user.id, "first");
    assert.equal(r.presence.length, before);
  } finally { await act(async () => tree.unmount()); }
});

test("device gate ignores an admitted-account callback after switching account or unmounting", async () => {
  const first = deferred(), calls = [];
  const onAllowed = async () => { calls.push("allowed"); if (calls.length === 1) await first.promise; };
  const { DeviceAccountGate } = load("src/components/DeviceAccountGate.tsx", {
    react: React,
    "react-native": { View: "View", Text: "Text", Pressable: "Pressable", ActivityIndicator: "ActivityIndicator", StyleSheet: { create: value => value }, Linking: {} },
    "./BrandLogo": { BrandLogo: "BrandLogo" },
    "../services/deviceAccounts": { registerDeviceAccount: async () => ({ allowed: true }) },
  });
  const props = id => ({ userId: id, onSignOut: async () => {}, onAllowed, children: React.createElement("App", { userId: id }) });
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(DeviceAccountGate, props("first"))); });
    assert.equal(tree.root.findAllByType("App").length, 0);
    await act(async () => tree.update(React.createElement(DeviceAccountGate, props("second"))));
    assert.equal(tree.root.findByType("App").props.userId, "second");
    await act(async () => first.resolve());
    assert.equal(tree.root.findByType("App").props.userId, "second");
    await act(async () => tree.unmount());
    const late = deferred();
    let callbacks = 0;
    await act(async () => { tree = create(React.createElement(DeviceAccountGate, { ...props("third"), onAllowed: async () => { callbacks++; await late.promise; } })); });
    assert.equal(callbacks, 1);
    await act(async () => tree.unmount());
    await act(async () => late.resolve());
    assert.equal(tree.toJSON(), null);
  } finally { if (tree) await act(async () => tree.unmount()); }
});
