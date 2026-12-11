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
  const db = serviceClient();
  const finish = async (
    job: any,
    state: string,
    ticket: string | null = null,
    error: string | null = null,
    disable = false,
  ) => {
    const { error: err } = await db.rpc("finish_push_work", {
      p_id: job.id,
      p_state: state,
      p_ticket: ticket,
      p_error: error,
      p_disable: disable,
    });
    if (err) throw err;
  };
  const expo = async (path: string, body: unknown) => {
    const token = Deno.env.get("EXPO_ACCESS_TOKEN");
    const response = await fetch("https://exp.host/--/api/v2/push/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new Error("Push service returned " + response.status);
    const data = await response.json();
    if (data.errors?.length)
      throw new Error("Push service rejected the request");
    return data.data;
  };
  try {
    const { data: jobs, error } = await db.rpc("claim_push_work", {
      p_receipts: false,
    });
    if (error) throw error;
    const active = [];
    for (const j of jobs || []) {
      if (!j.active) await finish(j, "failed", null, "Notifications disabled");
      else active.push(j);
    }
    if (active.length) {
      try {
        // Private message previews are deliberately generic on the lock screen.
        const tickets = await expo(
          "send",
          active.map((j) => ({
            to: j.token,
            title: j.title,
            body: "Open Snugglee to see your latest activity.",
            channelId: "default",
            sound: "default",
            data: { ...j.data, notificationId: j.id },
          })),
        );
        for (let i = 0; i < active.length; i++) {
          const t = tickets?.[i];
          if (t?.status === "ok") await finish(active[i], "ticket", t.id);
          else {
            const code = t?.details?.error || "Unknown push error";
            await finish(
              active[i],
              code === "DeviceNotRegistered" ? "failed" : "pending",
              null,
              code,
              code === "DeviceNotRegistered",
            );
          }
        }
      } catch (e) {
        for (const j of active)
          await finish(
            j,
            "pending",
            null,
            e instanceof Error ? e.message : "Push send failed",
          );
      }
    }
    const { data: receipts, error: receiptError } = await db.rpc(
      "claim_push_work",
      { p_receipts: true },
    );
    if (receiptError) throw receiptError;
    if (receipts?.length) {
      try {
        const status = await expo("getReceipts", {
          ids: receipts.map((j: any) => j.ticketId),
        });
        for (const j of receipts) {
          const r = status?.[j.ticketId];
          if (r?.status === "ok") await finish(j, "sent");
          else if (!r) await finish(j, "ticket");
          else {
            const code = r.details?.error || "Receipt error";
            await finish(
              j,
              "failed",
              null,
              code,
              code === "DeviceNotRegistered",
            );
          }
        }
      } catch (e) {
        for (const j of receipts)
          await finish(
            j,
            "ticket",
            null,
            e instanceof Error ? e.message : "Receipt lookup failed",
          );
      }
    }
    return json({ sent: active.length, receipts: receipts?.length || 0 });
  } catch (e) {
    console.error(
      "Push worker failed:",
      e instanceof Error ? e.message : "Unknown error",
    );
    return json({ error: "Push worker requires retry" }, 503);
  }
});

