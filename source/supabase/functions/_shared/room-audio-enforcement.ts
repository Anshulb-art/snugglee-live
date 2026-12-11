import { createClient } from "npm:@supabase/supabase-js@2.116.0";
export async function enforceRoomAudio(
  actorId: string | null = null,
  userId: string | null = null,
) {
  const useLiveKit = Deno.env.get("RTC_PROVIDER") === "livekit";
  const appid = Deno.env.get("AGORA_APP_ID"),
    customer = Deno.env.get("AGORA_CUSTOMER_ID"),
    secret = Deno.env.get("AGORA_CUSTOMER_SECRET");
  if (!useLiveKit && (!appid || !customer || !secret))
    throw new Error("RTC enforcement is not configured");
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { data: jobs, error } = await db.rpc("claim_room_audio_jobs", {
    p_actor: actorId,
    p_user: userId,
  });
  if (error) throw error;
  if (useLiveKit) {
    const { enforceLiveKitJobs } = await import('./livekit-enforcement.ts');
    const applied = await enforceLiveKitJobs(db, jobs ?? []);
    const remaining = await db.rpc('pending_room_audio_jobs', { p_actor: actorId, p_user: userId });
    if (remaining.error) throw remaining.error;
    return { applied, pending: Number(remaining.data) };
  }
  const headers = {
    Authorization: "Basic " + btoa(customer + ":" + secret),
    "Content-Type": "application/json",
  };
  const call = async (method: string, body: Record<string, unknown>) => {
    const r = await fetch("https://api.agora.io/dev/v1/kicking-rule", {
      method,
      headers,
      body: JSON.stringify({ appid, ...body }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok && !(method === "DELETE" && r.status === 404))
      throw new Error("RTC provider request failed");
    if (r.status === 404) return {};
    const json = await r.json();
    if (json.status && json.status !== "success")
      throw new Error("RTC provider rejected rule");
    return json;
  };
  let applied = 0;
  // Bound provider concurrency and keep rule IDs durable after each successful step.
  await Promise.all(
    (jobs ?? []).map(async (job: any) => {
      let joinRule = job.join_rule,
        publishRule = job.publish_rule,
        ok = false;
      const checkpoint = async () => {
        const r = await db.rpc("finish_room_audio_job", {
          p_room: job.room_id,
          p_user: job.user_id,
          p_version: job.version,
          p_lease: job.lease_token,
          p_join_rule: joinRule,
          p_publish_rule: publishRule,
          p_success: false,
          p_checkpoint: true,
        });
        if (r.error) throw r.error;
      };
      try {
        if (joinRule) {
          await call("DELETE", { id: joinRule });
          joinRule = null;
          await checkpoint();
        }
        if (publishRule) {
          await call("DELETE", { id: publishRule });
          publishRule = null;
          await checkpoint();
        }
        const base = {
          cname: "snugglee_" + job.room_id.replaceAll("-", ""),
          uid: Number(job.uid),
          time_in_seconds: 90,
        };
        if (job.block_join) {
          const rule = await call("POST", {
            ...base,
            privileges: ["join_channel"],
          });
          if (!Number.isInteger(rule.id)) throw new Error("Invalid RTC rule");
          joinRule = rule.id;
          await checkpoint();
        } else if (job.block_publish) {
          const rule = await call("POST", {
            ...base,
            privileges: ["publish_audio"],
          });
          if (!Number.isInteger(rule.id)) throw new Error("Invalid RTC rule");
          publishRule = rule.id;
          await checkpoint();
        }
        ok = true;
        applied++;
      } catch {
        console.error("RTC enforcement deferred for retry");
      }
      const done = await db.rpc("finish_room_audio_job", {
        p_room: job.room_id,
        p_user: job.user_id,
        p_version: job.version,
        p_lease: job.lease_token,
        p_join_rule: joinRule,
        p_publish_rule: publishRule,
        p_success: ok,
      });
      if (done.error) throw done.error;
    }),
  );
  const remaining = await db.rpc("pending_room_audio_jobs", {
    p_actor: actorId,
    p_user: userId,
  });
  if (remaining.error) throw remaining.error;
  return { applied, pending: Number(remaining.data) };
}
