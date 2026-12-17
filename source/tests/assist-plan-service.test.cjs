const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(
  path,
  modules,
  env = {},
  fetch = async () => {
    throw new Error("Unexpected request");
  },
) {
  const js = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  let handle;
  new Function("exports", "require", "process", "Deno", "fetch", js)(
    exports,
    (key) => {
      assert.ok(key in modules, "Unexpected import " + key);
      return modules[key];
    },
    { env },
    {
      env: { get: (key) => env[key] },
      serve: (fn) => {
        handle = fn;
      },
    },
    fetch,
  );
  return { ...exports, handle };
}
const sku = "snugglee.assist:monthly",
  appSku = "snugglee.assist.monthly";
const uid = "16906340-cd24-4817-bdb0-5d1ba3c64592";
const now = Date.now(),
  expire = new Date(now + 7200000).toISOString();
const env = {
  ASSIST_PRO_ANDROID_PRODUCT: sku,
  ASSIST_PRO_IOS_PRODUCT: appSku,
  EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: "test",
  EXPO_PUBLIC_REVENUECAT_IOS_KEY: "test",
  GEMINI_PAID_ASSIST_ENABLED: "true",
  GEMINI_API_KEY: "test",
  REVENUECAT_WEBHOOK_AUTH: "test",
  ASSIST_PRO_SALES_ENABLED: "true",
  REVENUECAT_SECRET_API_KEY: "test",
};
const subscription = { store: "play_store", is_sandbox: true, expires_date: expire, refunded_at: null };
const sub = (attrs = {}, product = sku) => ({
  subscriptions: { [product]: { ...subscription, ...attrs } },
  entitlements: { assist_pro: { product_identifier: product, expires_date: expire } },
});

test("RevenueCat entitlement, monthly SKU, store, expiration, refunds and environment all matter", async () => {
  const sync = [];
  const verified = { subscriber: sub() };
  const helper = load(
    "supabase/functions/_shared/billing.ts",
    {
      "./http.ts": {
        serviceClient: () => ({
          from: () => ({
            select() {
              return this;
            },
            single: () => ({ data: { billing_environment: "SANDBOX" } }),
          }),
          rpc: (fn, args) => {
            sync.push({ fn, args });
            return {};
          },
        }),
      },
    },
    env,
    async () => Response.json(verified),
  );
  assert.equal(helper.assistExpiry(sub(), "SANDBOX"), expire);
  assert.equal(helper.assistExpiry(sub({ store: "app_store" }, appSku), "SANDBOX"), expire);
  assert.equal(
    helper.assistExpiry(sub({ unsubscribe_detected_at: new Date().toISOString() }), "SANDBOX"),
    expire,
  );
  for (const fixture of [
    sub({ store: "unknown" }),
    sub({}, "vip"),
    sub({ product_plan_identifier: "weekly" }),
    sub({ is_sandbox: false }),
    sub({ ownership_type: "FAMILY_SHARED" }),
    sub({ refunded_at: expire }),
    sub({ expires_date: new Date(now - 30000).toISOString() }),
    sub({ expires_date: null }),
    sub({ is_sandbox: undefined }),
    { ...sub(), entitlements: {} },
  ]) {
    assert.equal(helper.assistExpiry(fixture, "SANDBOX"), null);
  }
  assert.equal(helper.assistExpiry(sub(), "PRODUCTION"), null);
  await helper.syncVip(uid, true);
  assert.equal(sync[0].fn, "sync_store_assist");
  assert.equal(sync[0].args.p_expiry, expire);
  verified.subscriber = sub({ refunded_at: expire });
  await helper.syncVip(uid, true);
  assert.equal(sync[1].args.p_expiry, null);
  assert.equal(sync.length, 2);
});

function native(os = "android") {
  const events = [];
  const skuId = os === "ios" ? appSku : sku;
  const product = {
    identifier: skuId,
    price: 1.99,
    priceString: "€1.99",
    subscriptionPeriod: "P1M",
    defaultOption: { isBasePlan: true, isPrepaid: false },
  };
  const plan = {
    uid,
    enabled: true,
    salesEnabled: true,
    pro: false,
    limit: 3,
    remaining: 2,
    resetsAt: expire,
    expiresAt: null,
  };
  const state = { id: uid };
  const modules = {
    "react-native": { Platform: { OS: os } },
    "./supabase": { supabase: { auth: { getUser: () => ({ data: { user: { id: state.id } } }) } } },
    "react-native-purchases": {
      isConfigured: () => true,
      getAppUserID: () => uid,
      PRODUCT_CATEGORY: { SUBSCRIPTION: "sub" },
      getProducts: (ids, category) => {
        assert.deepEqual(ids, [skuId]);
        assert.equal(category, "sub");
        events.push("lookup");
        return [product];
      },
      purchaseStoreProduct: (item) => {
        assert.equal(item, product);
        events.push("buy");
        return { entitlements: { assist_pro: true } };
      },
      restorePurchases: () => {
        events.push("restore");
        return {};
      },
    },
    "./release": {
      edgeAction: (name, body) => {
        if (name === "assist-message") {
          assert.equal(body.action, "plan");
          return { ...plan };
        }
        assert.equal(name, "billing-status");
        assert.equal(body.assistOnly, true);
        events.push("verify");
        return { ready: true, assistProducts: { PLAY_STORE: sku, APP_STORE: appSku } };
      },
    },
  };
  modules["./billing"] = load("src/services/billing.ts", modules, env);
  return { ...load("src/services/assistPlan.ts", modules, env), plan, events, state, product };
}
test("Free plans remain usable when billing is closed. No store lookup on disabled sales, existing Pro or web", async () => {
  const f = native();
  f.plan.salesEnabled = false;
  assert.equal((await f.getAssistPlan(uid)).remaining, 2);
  assert.equal(await f.getAssistOffer(uid), null);
  await assert.rejects(f.restoreAssist(uid));
  f.plan.salesEnabled = true;
  f.plan.pro = true;
  f.plan.expiresAt = expire;
  assert.equal(await f.getAssistOffer(uid), null);
  assert.deepEqual(f.events, []);
  assert.equal(await native("web").getAssistOffer(uid), null);
});

for (const os of ["ios", "android"])
  test(os + " subscription uses current store price, signed-in user and server verification", async () => {
    const f = native(os);
    const offer = await f.getAssistOffer(uid);
    assert.equal(offer.priceString, "€1.99");
    await assert.rejects(f.purchaseAssist(uid, { ...offer, productId: "vip" }));
    await assert.rejects(f.purchaseAssist(uid, { ...offer, priceString: "€2.99" }));
    f.state.id = "another";
    await assert.rejects(f.purchaseAssist(uid, offer));
    f.state.id = uid;
    assert.equal(f.events.includes("buy"), false);
    const a = f.purchaseAssist(uid, offer);
    await assert.rejects(f.purchaseAssist(uid, offer), /progress/);
    assert.equal((await a).pro, false);
    assert.deepEqual(f.events.slice(-2), ["buy", "verify"]);
    assert.equal((await f.restoreAssist(uid)).pro, false);
    assert.deepEqual(f.events.slice(-2), ["restore", "verify"]);
    f.product.subscriptionPeriod = "P1Y";
    assert.equal(await f.getAssistOffer(uid), null);
  });

test("Plan read never generates content, and Warm and Direct are independently checked in both consent modes", async () => {
  const calls = [];
  const client = {
    rpc: (name, args) => {
      calls.push([name, args]);
      if (name === "assist_plan") return { data: { uid, eligible: true, billing: true, pro: false } };
      return { error: { code: "PT403" } };
    },
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      maybeSingle: () => ({ data: { is_adult: true, user_id: uid } }),
    }),
  };
  const http = {
    headers: {},
    requestUser: () => Promise.resolve({ user: { id: uid }, client }),
    readBody: (r) => r.json(),
    json: (data, status = 200) => Response.json(data, { status }),
  };
  const { handle } = load(
    "supabase/functions/assist-message/index.ts",
    { "../_shared/http.ts": http },
    env,
  );
  const post = (body) =>
    handle(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }));
  const status = await (await post({ action: "plan" })).json();
  assert.equal(status.enabled, true);
  assert.equal(status.salesEnabled, true);
  assert.deepEqual(calls, [["assist_plan", undefined]]);
  for (const tone of ["Warm", "Direct"]) {
    const body = {
      conversationId: uid,
      task: "reply",
      draft: "hi",
      tone,
      consent: "google-gemini-once-v1",
    };
    assert.equal((await post(body)).status, 403);
    assert.equal(calls.at(-1)[1].p_scope, "assist_plan_pro");
    assert.equal(
      (await post({ ...body, consent: "google-gemini-excerpts-once-v2", fingerprint: "a".repeat(64) }))
        .status,
      403,
    );
    assert.equal(calls.at(-1)[1].p_action, "use_plan_pro");
  }
});
