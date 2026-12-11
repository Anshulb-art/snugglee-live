import { requestUser } from "../_shared/http.ts";
import { enforceRoomAudio } from "../_shared/room-audio-enforcement.ts";

// Private startup diagnostics only: presence does not prove provider credentials
// are valid. Never log configuration values or return them to a caller.
const provider = Deno.env.get("RTC_PROVIDER") === "livekit" ? "livekit" : "agora";
const required = [
  "SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY",
  ...(provider === "livekit"
    ? ["LIVEKIT_PILOT_ENABLED", "LIVEKIT_URL", "LIVEKIT_API_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]
    : ["AGORA_APP_ID", "AGORA_CUSTOMER_ID", "AGORA_CUSTOMER_SECRET"]),
];
const missing = required.filter((name) => !Deno.env.get(name)?.trim());
console.info("room_audio_configuration", { provider, missing, ready: missing.length === 0 });

Deno.serve(async (req) => {
  if (req.method !== "POST")
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  try {
    const secret = Deno.env.get("ROOM_AUDIO_WORKER_SECRET");
    const worker = secret && req.headers.get("x-room-worker-secret") === secret;
    const actor = worker ? null : (await requestUser(req)).user.id;
    return Response.json(await enforceRoomAudio(actor));
  } catch {
    return Response.json(
      { error: "Room audio enforcement could not be completed" },
      { status: 503 },
    );
  }
});
