import { enforceRoomAudio } from "../_shared/room-audio-enforcement.ts";
import { requestUser, readBody } from "../_shared/http.ts";
import agoraToken from "npm:agora-token@2.0.6";
const { RtcTokenBuilder, RtcRole } = agoraToken;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    if (Deno.env.get('RTC_PROVIDER') === 'livekit')
      return json({ error: 'Install the current voice pilot build' }, 503);
    const appId = Deno.env.get("AGORA_APP_ID")?.trim(),
      appCertificate = Deno.env.get("AGORA_APP_CERTIFICATE")?.trim();
    if (!appId || !appCertificate)
      return json({ error: "Voice service is not configured" }, 503);
    // This flag is set only AFTER enabling co-host authentication in Agora Console.
    // Without that project feature, subscriber tokens do not enforce publishing restrictions.
    if (Deno.env.get("AGORA_COHOST_AUTH_ENABLED") !== "true")
      return json({ error: "Voice security configuration is required" }, 503);
    const { client: supabase, user } = await requestUser(req);
    const body = await readBody(req);
    const roomId = typeof body?.roomId === "string" ? body.roomId.trim() : "";
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        roomId,
      )
    )
      return json({ error: "A valid roomId is required" }, 400);
    const [
      { data: profile, error: profileError },
      { data: room, error: roomError },
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("public_id, role")
        .eq("id", user.id)
        .single(),
      supabase
        .from("rooms")
        .select("id, room_id, created_by, is_live")
        .eq("id", roomId)
        .single(),
    ]);
    if (profileError || !profile)
      return json({ error: "Profile not found" }, 404);
    if (roomError || !room) return json({ error: "Room not found" }, 404);
    if (!room.is_live) return json({ error: "This room has ended" }, 403);
    const { data: state, error: stateError } = await supabase.rpc(
      "room_voice_state",
      { p_room: roomId },
    );
    if (stateError || !state)
      return json({ error: "Room voice access is no longer available" }, 403);
    const enforcement = await enforceRoomAudio(user.id, user.id);
    if (enforcement.pending)
      return json(
        { error: "Voice permissions are synchronizing. Please retry." },
        503,
      );
    const roomRole = String(state.roomRole);
    const isPublisher = state.canPublish === true;
    const uid = Number(profile.public_id);
    if (!Number.isInteger(uid) || uid < 1 || uid > 4294967295)
      return json({ error: "Invalid Agora UID mapping" }, 500);
    const channel = `snugglee_${roomId.replaceAll("-", "")}`,
      ttlSeconds = 60,
      agoraRole = isPublisher ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER;
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId,
      appCertificate,
      channel,
      uid,
      agoraRole,
      ttlSeconds,
      ttlSeconds,
    );
    return json({
      token,
      appId,
      channel,
      uid,
      rtcRole: isPublisher ? "publisher" : "subscriber",
      roomRole,
      micMuted: state.micMuted === true,
      expiresIn: ttlSeconds,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    });
  } catch (error) {
    console.error(
      "agora-token error",
      error instanceof Error ? error.message : "unknown error",
    );
    return json({ error: "Unable to issue voice token" }, 500);
  }
});
