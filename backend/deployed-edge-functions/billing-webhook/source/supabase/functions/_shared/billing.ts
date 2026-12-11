import { serviceClient } from "./http.ts";
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function normalizeCoinEvent(event: any) {
  if (
    !event ||
    !uuid.test(event.app_user_id || "") ||
    !["PLAY_STORE", "APP_STORE"].includes(event.store) ||
    !["SANDBOX", "PRODUCTION"].includes(event.environment)
  )
    throw new Error("Unsupported account or store");
  for (const field of ["id", "transaction_id", "product_id"])
    if (
      typeof event[field] !== "string" ||
      !event[field].length ||
      event[field].length > 300
    )
      throw new Error("Invalid store event");
  const kind =
    event.type === "NON_RENEWING_PURCHASE"
      ? "purchase"
      : event.type === "CANCELLATION" &&
          event.cancel_reason === "CUSTOMER_SUPPORT"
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
export async function syncVip(userId: string) {
  if (!uuid.test(userId)) throw new Error("Invalid account");
  const key = Deno.env.get("REVENUECAT_SECRET_API_KEY");
  if (!key) throw new Error("Billing synchronization is not configured");
  const observedAt = new Date().toISOString();
  const response = await fetch(
    "https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(userId),
    {
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!response.ok)
    throw new Error("Store verification is temporarily unavailable");
  const data = await response.json(),
    db = serviceClient();
  const { data: settings, error: settingsError } = await db
    .from("release_settings")
    .select("billing_environment")
    .single();
  if (settingsError) throw settingsError;
  const subscriptions = Object.entries(
    data.subscriber?.subscriptions || {},
  ).flatMap(([productId, value]) => {
    const s = value as any,
      store =
        s.store === "play_store"
          ? "PLAY_STORE"
          : s.store === "app_store"
            ? "APP_STORE"
            : null;
    if (
      !store ||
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

