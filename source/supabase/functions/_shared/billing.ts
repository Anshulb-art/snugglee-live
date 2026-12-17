import { serviceClient } from "./http.ts";
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function normalizeCoinEvent(event: any) {
  if (
    !event ||
    !uuid.test(event.app_user_id || "") ||
    !["PLAY_STORE", "APP_STORE"].includes(event.store) ||
    !["SANDBOX", "PRODUCTION"].includes(event.environment)
  )
    throw new Error("Unsupported account or store");
  for (const field of ["id", "transaction_id", "product_id"])
    if (typeof event[field] !== "string" || !event[field].length || event[field].length > 300)
      throw new Error("Invalid store event");
  const kind =
    event.type === "NON_RENEWING_PURCHASE"
      ? "purchase"
      : event.type === "CANCELLATION" && event.cancel_reason === "CUSTOMER_SUPPORT"
        ? "refund"
        : null;
  if (!kind) return null;
  return {
    id: event.id,
    kind,
    userId: event.app_user_id,
    store: event.store,
    environment: event.environment,
    transactionId: event.transaction_id,
    productId: event.product_id,
  };
}
// Keep legacy identifiers for existing paid customers. Matching an Android
// subscription ID without a base plan is safe only with distinct parent IDs.
type Store = "APP_STORE" | "PLAY_STORE";
type Tier = "assist" | "pro";
type Mapping = Record<Store, string | null>;

function configuredProducts(prefix: string): Mapping {
  const ios = Deno.env.get(prefix + "_IOS_PRODUCT")?.trim() || "";
  const android = Deno.env.get(prefix + "_ANDROID_PRODUCT")?.trim() || "";
  return {
    APP_STORE: /^[A-Za-z0-9._-]{1,160}$/.test(ios) ? ios : null,
    PLAY_STORE: /^[a-z0-9._-]{1,160}:[a-z0-9-]{1,63}$/.test(android) ? android : null,
  };
}

export function assistProducts() {
  const pro = configuredProducts("ASSIST_PRO");
  const assist = configuredProducts("ASSIST_STANDARD");
  for (const store of ["PLAY_STORE", "APP_STORE"] as const) {
    if (assist[store] && (!pro[store] || assist[store]?.split(":")[0] === pro[store]?.split(":")[0]))
      throw new Error("Check Assist product mappings");
  }
  const offerId = Deno.env.get("ASSIST_STANDARD_ANDROID_INTRO_OFFER")?.trim() || "";
  return { assist, pro, introOfferId: /^[a-z0-9-]{1,63}$/.test(offerId) ? offerId : null };
}

export function hasAssistProducts() {
  const { pro } = assistProducts();
  return !!(pro.APP_STORE || pro.PLAY_STORE);
}
function matches(configured: string | null, id: string) {
  return !!configured && (id === configured || id === configured.split(":")[0]);
}
export function isAssistSku(store: string, id: string) {
  if (!id || (store !== "APP_STORE" && store !== "PLAY_STORE")) return false;
  const { assist, pro } = assistProducts();
  return matches(assist[store], id) || matches(pro[store], id);
}

// The paid entitlement, backing SKU, environment and subscription expiry
// must agree. Neither a client nor a webhook payload grants any tier.
export function assistExpiry(subscriber: any, environment: string, tier: Tier = "pro") {
  const entitlement = subscriber?.entitlements?.[tier === "pro" ? "assist_pro" : "assist_standard"];
  const id = entitlement?.product_identifier;
  if (typeof id !== "string" || !id || !["PRODUCTION", "SANDBOX"].includes(environment)) return null;
  const products = assistProducts()[tier];
  for (const [sku, value] of Object.entries(subscriber?.subscriptions ?? {})) {
    const sub = value as any;
    const store =
      sub?.store === "play_store" ? "PLAY_STORE" : sub?.store === "app_store" ? "APP_STORE" : null;
    if (
      !store ||
      !matches(products[store], id) ||
      !matches(products[store], sku) ||
      sub.is_sandbox !== (environment === "SANDBOX") ||
      sub.refunded_at != null ||
      (sub.ownership_type && sub.ownership_type !== "PURCHASED")
    )
      continue;
    if (
      store === "PLAY_STORE" &&
      [sub.product_plan_identifier, entitlement.product_plan_identifier].some(
        (plan) => plan && products.PLAY_STORE?.split(":")[1] !== plan,
      )
    )
      continue;
    const end = Math.min(Date.parse(entitlement.expires_date), Date.parse(sub.expires_date));
    if (Number.isFinite(end) && end > Date.now()) return new Date(end).toISOString();
  }
  return null;
}

export async function syncVip(userId: string, assistOnly = false) {
  if (!uuid.test(userId)) throw new Error("Invalid account");
  const key = Deno.env.get("REVENUECAT_SECRET_API_KEY");
  if (!key) throw new Error("Billing synchronization is not configured");
  const observedAt = new Date().toISOString();
  const response = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(userId), {
    headers: { Authorization: "Bearer " + key },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Store verification is temporarily unavailable");
  const data = await response.json(),
    db = serviceClient();
  const { data: settings, error: settingsError } = await db
    .from("release_settings")
    .select("billing_environment")
    .single();
  if (settingsError) throw settingsError;
  if (!data.subscriber?.subscriptions || typeof data.subscriber.subscriptions !== "object") {
    throw new Error("Missing verified subscription data");
  }
  if (hasAssistProducts()) {
    // When the stores report overlapping paid periods, give the higher tier
    // precedence. Reconcile again on cancellation, expiry and restore.
    const proExpiry = assistExpiry(data.subscriber, settings.billing_environment, "pro");
    const standardExpiry = assistExpiry(data.subscriber, settings.billing_environment, "assist");
    const { error } = await db.rpc("sync_store_assist", {
      p_user: userId,
      p_environment: settings.billing_environment,
      p_expiry: proExpiry ?? standardExpiry,
      p_tier: proExpiry ? "pro" : "assist",
      p_observed_at: observedAt,
    });
    if (error) throw error;
  }
  if (assistOnly) return;
  const subscriptions = Object.entries(data.subscriber?.subscriptions || {}).flatMap(([productId, value]) => {
    const s = value as any,
      store = s.store === "play_store" ? "PLAY_STORE" : s.store === "app_store" ? "APP_STORE" : null;
    if (
      !store ||
      isAssistSku(store, productId) ||
      !s.expires_date ||
      !!s.is_sandbox !== (settings.billing_environment === "SANDBOX")
    )
      return [];
    return [{ productId, store, expiresAt: s.expires_date }];
  });
  const { error } = await db.rpc("sync_store_vip", {
    p_user: userId,
    p_subscriptions: subscriptions,
    p_observed_at: observedAt,
  });
  if (error) throw error;
}
