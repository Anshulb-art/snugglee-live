import { json, headers, readBody, requestUser, serviceClient } from "../_shared/http.ts";
import { assistProducts, hasAssistProducts, syncVip } from "../_shared/billing.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user, client } = await requestUser(req);
    if (!Deno.env.get("REVENUECAT_WEBHOOK_AUTH") || !Deno.env.get("REVENUECAT_SECRET_API_KEY"))
      return json({ error: "Purchases are not open yet." }, 503);
    const { data, error } = await serviceClient().from("release_settings").select("billing_enabled").single();
    if (error || !data?.billing_enabled) return json({ error: "Purchases are not open yet." }, 503);
    const body = req.body ? await readBody(req, 2048) : {};
    const assistOnly = body?.assistOnly === true;
    if (assistOnly) {
      const { data: plan, error: planError } = await client.rpc("assist_plan");
      if (
        planError ||
        !plan?.eligible ||
        !["free", "assist", "pro"].includes(plan.tier) ||
        plan.uid !== user.id ||
        user.is_anonymous ||
        Deno.env.get("ASSIST_PLANS_SALES_ENABLED") !== "true" ||
        Deno.env.get("GEMINI_PAID_ASSIST_ENABLED") !== "true" ||
        !Deno.env.get("GEMINI_API_KEY")?.trim() ||
        !hasAssistProducts()
      )
        return json({ error: "Assist is not available." }, 503);
    }
    const quota = await client.rpc("reserve_provider_usage", {
      p_scope: "billing",
    });
    if (quota.error) throw quota.error;
    await syncVip(user.id, assistOnly);
    return json({ ready: true, ...(assistOnly ? { assistProducts: assistProducts() } : {}) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unable to verify billing" }, 400);
  }
});
