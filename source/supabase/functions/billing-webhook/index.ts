import { json, headers, readBody, sameSecret, serviceClient } from "../_shared/http.ts";
import { isAssistSku, normalizeCoinEvent, syncVip, uuid } from "../_shared/billing.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await sameSecret(req.headers.get("Authorization"), Deno.env.get("REVENUECAT_WEBHOOK_AUTH"))))
    return json({ error: "Unauthorized" }, 401);
  try {
    const { event } = await readBody(req, 65536);
    if (event?.type === "TEST") return json({ ok: true });
    if (event?.type === "TRANSFER") {
      const users = new Set<string>([...(event.transferred_from ?? []), ...(event.transferred_to ?? [])]);
      if (!users.size || users.size > 20) throw new Error("Review transfer");
      for (const id of users) if (uuid.test(id)) await syncVip(id);
      return json({ ok: true });
    }
    if (!event || !uuid.test(event.app_user_id || ""))
      throw new Error("Event requires an identified Snugglee account; review transfer configuration");
    if (isAssistSku(event.store, event.product_id)) {
      await syncVip(event.app_user_id, true);
      return json({ ok: true });
    }
    const db = serviceClient();
    const { data: product, error } = await db
      .from("billing_products")
      .select("kind")
      .eq("store", event.store)
      .eq("product_id", event.product_id)
      .maybeSingle();
    if (error || !product) throw new Error("Unmapped product");
    if (product.kind === "coins") {
      const normalized = normalizeCoinEvent(event);
      if (normalized) {
        const { error } = await db.rpc("apply_store_event", {
          p_event: normalized,
        });
        if (error) throw error;
      }
    }
    await syncVip(event.app_user_id);
    return json({ ok: true });
  } catch (error) {
    console.error(
      "Billing event requires retry:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return json({ error: "Event was not fully processed. Retry required." }, 503);
  }
});
