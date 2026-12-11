import { json, headers, requestUser, serviceClient } from "../_shared/http.ts";
import { syncVip } from "../_shared/billing.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user, client } = await requestUser(req);
    if (
      !Deno.env.get("REVENUECAT_WEBHOOK_AUTH") ||
      !Deno.env.get("REVENUECAT_SECRET_API_KEY")
    )
      return json({ error: "Purchases are not open yet." }, 503);
    const { data, error } = await serviceClient()
      .from("release_settings")
      .select("billing_enabled")
      .single();
    if (error || !data?.billing_enabled)
      return json({ error: "Purchases are not open yet." }, 503);
    const quota = await client.rpc("reserve_provider_usage", {
      p_scope: "billing",
    });
    if (quota.error) throw quota.error;
    await syncVip(user.id);
    return json({ ready: true });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Unable to verify billing" },
      400,
    );
  }
});

