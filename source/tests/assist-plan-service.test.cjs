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
  ASSIST_PLANS_SALES_ENABLED: "true",
  ASSIST_STANDARD_IOS_PRODUCT: "snugglee.standard.monthly",
  ASSIST_STANDARD_ANDROID_PRODUCT: "snugglee.standard:monthly",
  ASSIST_STANDARD_ANDROID_INTRO_OFFER: "first",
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
  assert.equal(sync[0].args.p_tier, "pro");
  const standard = sub({}, env.ASSIST_STANDARD_ANDROID_PRODUCT);
  assert.equal(helper.assistExpiry(standard, "SANDBOX"), null);
  standard.entitlements = { assist_standard: standard.entitlements.assist_pro };
  assert.equal(helper.assistExpiry(standard, "SANDBOX", "assist"), expire);
  verified.subscriber = standard;
  await helper.syncVip(uid, true);
  assert.equal(sync[2].args.p_tier, "assist");
});

function native(os = "android") {
  const events = [];
  const products = {
    pro: { APP_STORE: appSku, PLAY_STORE: sku },
    assist: { APP_STORE: env.ASSIST_STANDARD_IOS_PRODUCT, PLAY_STORE: env.ASSIST_STANDARD_ANDROID_PRODUCT },
    introOfferId: "first",
  };
  const [standard, pro] = ["assist", "pro"].map((tier) => {
    const identifier = products[tier][os === "ios" ? "APP_STORE" : "PLAY_STORE"];
    const price = tier === "assist" ? 19.99 : 29.99;
    const phase = (amount, recurrenceMode) => ({
      recurrenceMode,
      billingPeriod: { iso8601: "P1M" },
      price: { amountMicros: Math.round(amount * 1e6), currencyCode: "USD", formatted: "$" + amount },
    });
    const base = {
      id: "monthly",
      isBasePlan: true,
      productId: identifier.split(":")[0],
      storeProductId: identifier,
      isPrepaid: false,
      pricingPhases: [phase(price, 1)],
    };
    const promo = {
      ...base,
      id: "monthly:first",
      isBasePlan: false,
      pricingPhases: [{ ...phase(9.99, 2), billingCycleCount: 1 }, ...base.pricingPhases],
    };
    return {
      identifier,
      price,
      priceString: "$" + price,
      currencyCode: "USD",
      subscriptionPeriod: "P1M",
      introPrice:
        os === "ios" && tier === "assist"
          ? { price: 9.99, priceString: "$9.99", period: "P1M", cycles: 1 }
          : null,
      subscriptionOptions: tier === "assist" ? [base, promo] : [base],
    };
  });
  const plan = {
    uid,
    enabled: true,
    salesEnabled: true,
    tier: "free",
    pro: false,
    limit: 3,
    remaining: 2,
    resetsAt: expire,
    expiresAt: null,
  };
  const state = { id: uid, eligible: true, pending: false };
  const buy = (item) => {
    events.push(["buy", item]);
    if (state.pending) throw { code: "20" };
    return { entitlements: { assist_pro: true } };
  };
  const modules = {
    "react-native": { Platform: { OS: os } },
    "./supabase": { supabase: { auth: { getUser: () => ({ data: { user: { id: state.id } } }) } } },
    "react-native-purchases": {
      isConfigured: () => true,
      getAppUserID: () => uid,
      PRODUCT_CATEGORY: { SUBSCRIPTION: "sub" },
      PURCHASES_ERROR_CODE: { PAYMENT_PENDING_ERROR: "20" },
      INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
      checkTrialOrIntroductoryPriceEligibility: (ids) => {
        assert.deepEqual(ids, [standard.identifier]);
        return { [standard.identifier]: { status: state.eligible ? 2 : 0 } };
      },
      getProducts: (ids, category) => {
        const configured = [standard.identifier, pro.identifier];
        assert.deepEqual(ids, os === "android" ? configured.map((id) => id.split(":")[0]) : configured);
        assert.equal(category, "sub");
        events.push("lookup");
        return [pro, { ...standard, identifier: standard.identifier + "-other" }, standard];
      },
      purchaseStoreProduct: buy,
      purchaseSubscriptionOption: buy,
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
        return { ready: true, assistProducts: products };
      },
    },
  };
  modules["./billing"] = load("src/services/billing.ts", modules, env);
  return { ...load("src/services/assistPlan.ts", modules, env), plan, events, state, standard, pro };
}
test("Free plans remain usable when billing is closed. No store lookup on disabled sales, existing membership or web", async () => {
  const f = native();
  f.plan.salesEnabled = false;
  assert.equal((await f.getAssistPlan(uid)).remaining, 2);
  assert.deepEqual(await f.getAssistOffers(uid), []);
  await assert.rejects(f.restoreAssist(uid));
  f.plan.salesEnabled = true;
  f.plan.expiresAt = expire;
  for (const tier of ["assist", "pro"]) {
    Object.assign(f.plan, { tier, pro: tier === "pro" });
    assert.deepEqual(await f.getAssistOffers(uid), []);
  }
  assert.deepEqual(f.events, []);
  assert.deepEqual(await native("web").getAssistOffers(uid), []);
});

for (const os of ["ios", "android"])
  test(os + " uses current eligible store price, signed-in user and server verification", async () => {
    const f = native(os);
    const [offer, pro] = await f.getAssistOffers(uid);
    assert.deepEqual(offer, {
      tier: "assist",
      productId: f.standard.identifier,
      priceString: "$19.99",
      introPriceString: "$9.99",
    });
    assert.deepEqual(pro, { tier: "pro", productId: f.pro.identifier, priceString: "$29.99" });
    for (const override of [
      { productId: "vip" },
      { tier: "pro" },
      { priceString: "€2.99" },
      { introPriceString: undefined },
    ])
      await assert.rejects(f.purchaseAssist(uid, { ...offer, ...override }));
    f.state.id = "another";
    await assert.rejects(f.purchaseAssist(uid, offer));
    f.state.id = uid;
    assert.equal(
      f.events.some((e) => Array.isArray(e)),
      false,
    );
    const a = f.purchaseAssist(uid, offer);
    await assert.rejects(f.purchaseAssist(uid, offer), /progress/);
    assert.equal((await a).tier, "free");
    assert.deepEqual(f.events.slice(-2), [
      ["buy", os === "ios" ? f.standard : f.standard.subscriptionOptions[1]],
      "verify",
    ]);
    f.state.pending = true;
    assert.equal((await f.purchaseAssist(uid, pro)).tier, "free");
    assert.deepEqual(f.events.slice(-2), [
      ["buy", os === "ios" ? f.pro : f.pro.subscriptionOptions[0]],
      "verify",
    ]);
    assert.equal((await f.restoreAssist(uid)).pro, false);
    assert.deepEqual(f.events.slice(-2), ["restore", "verify"]);
    f.standard.subscriptionPeriod = "P1Y";
    f.pro.price = 19.99;
    assert.deepEqual(await f.getAssistOffers(uid), []);
  });
test("Unknown iOS eligibility hides the intro and prevents checkout at a stale offer", async () => {
  const f = native("ios");
  const [old] = await f.getAssistOffers(uid);
  f.state.eligible = false;
  await assert.rejects(f.purchaseAssist(uid, old), /changed/);
  assert.equal((await f.getAssistOffers(uid))[0].introPriceString, undefined);
  Object.assign(f.standard, { currencyCode: "EUR", price: 21.99, priceString: "21,99 €" });
  assert.equal((await f.getAssistOffers(uid))[0].priceString, "21,99 €");
  f.standard.introPrice.cycles = 2;
  assert.deepEqual(
    (await f.getAssistOffers(uid)).map((o) => o.tier),
    ["pro"],
  );
});
test("Android ignores unrelated and malformed offers and purchases the exact validated base plan", async () => {
  const f = native();
  const [base, promo] = f.standard.subscriptionOptions;
  f.standard.subscriptionOptions.push({ ...promo, id: "monthly:other" });
  promo.pricingPhases[0] = { ...promo.pricingPhases[0], billingCycleCount: 2 };
  const [offer] = await f.getAssistOffers(uid);
  assert.equal(offer.introPriceString, undefined);
  await f.purchaseAssist(uid, offer);
  assert.deepEqual(f.events.at(-2), ["buy", base]);
  base.pricingPhases[0].price.amountMicros = 29990000;
  assert.deepEqual(
    (await f.getAssistOffers(uid)).map((o) => o.tier),
    ["pro"],
  );
});

test("Plan read never generates content, and paid tones are independently checked in both consent modes", async () => {
  const calls = [];
  const client = {
    rpc: (name, args) => {
      calls.push([name, args]);
      if (name === "assist_plan")
        return { data: { uid, eligible: true, billing: true, tier: "free", pro: false } };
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
  const { handle } = load("supabase/functions/assist-message/index.ts", { "../_shared/http.ts": http }, env);
  const post = (body) =>
    handle(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }));
  const status = await (await post({ action: "plan" })).json();
  assert.equal(status.enabled, true);
  assert.equal(status.salesEnabled, true);
  assert.deepEqual(calls, [["assist_plan", undefined]]);
  for (const tone of ["Warm", "Direct", "Witty", "Concise"]) {
    const scope = ["Warm", "Direct"].includes(tone) ? "paid" : "pro";
    const body = {
      conversationId: uid,
      task: "reply",
      draft: "hi",
      tone,
      consent: "google-gemini-once-v1",
    };
    assert.equal((await post(body)).status, 403);
    assert.equal(calls.at(-1)[1].p_scope, "assist_plan_" + scope);
    assert.equal(
      (await post({ ...body, consent: "google-gemini-excerpts-once-v2", fingerprint: "a".repeat(64) }))
        .status,
      403,
    );
    assert.equal(calls.at(-1)[1].p_action, "use_plan_" + scope);
  }
});
