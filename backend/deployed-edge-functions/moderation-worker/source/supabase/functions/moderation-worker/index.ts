import { headers, json, sameSecret, serviceClient } from "../_shared/http.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (
    !(await sameSecret(
      req.headers.get("Authorization"),
      Deno.env.get("WORKER_AUTH"),
    ))
  )
    return json({ error: "Unauthorized" }, 401);
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return json({ error: "Moderation provider not configured" }, 503);
  const db = serviceClient();
  const { data: jobs, error } = await db.rpc("claim_moderation_jobs");
  if (error) return json({ error: "Moderation queue unavailable" }, 503);
  for (const j of jobs || []) {
    try {
      const response = await fetch("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "omni-moderation-latest",
          input: j.body,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Provider returned " + response.status);
      const data = await response.json(),
        result = data.results?.[0];
      if (!result) throw new Error("Invalid moderation result");
      const categories = result.flagged
        ? Object.entries(result.categories || {})
            .filter(([, v]) => v)
            .map(([k]) => k)
        : [];
      const done = await db.rpc("finish_moderation_job", {
        p_id: j.id,
        p_revision: j.revision,
        p_categories: categories,
      });
      if (done.error) throw done.error;
    } catch (e) {
      await db
        .from("moderation_jobs")
        .update({
          status: j.attempts >= 5 ? "failed" : "pending",
          last_error: e instanceof Error ? e.message : "Provider failed",
          available_at: new Date(Date.now() + 120000).toISOString(),
        })
        .eq("id", j.id)
        .eq("revision", j.revision)
        .eq("status", "processing");
    }
  }
  return json({ processed: jobs?.length || 0 });
});

