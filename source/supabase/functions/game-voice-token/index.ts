import { headers, json, readBody, requestUser, serviceClient } from "../_shared/http.ts";
import agoraToken from "npm:agora-token@2.0.6";

const { RtcTokenBuilder, RtcRole } = agoraToken;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    if (Deno.env.get('RTC_PROVIDER') === 'livekit')
      return json({ error: 'Standalone game voice is awaiting the LiveKit migration' }, 503);
    const { user } = await requestUser(req);
    const body = await readBody(req, 2048);
    if (!uuid.test(body?.matchId ?? ""))
      return json({ error: "A valid match is required" }, 400);
    if (body.publish !== undefined && typeof body.publish !== "boolean")
      return json({ error: "Invalid microphone preference" }, 400);

    // Service-only RPC verifies the authenticated account, active match membership,
    // abandonment deadline, and global microphone restrictions against database state.
    // It intentionally returns no board state, cards, or opponent information.
    const { data: state, error } = await serviceClient().rpc("game_global_voice_state", {
      p_match: body.matchId,
      p_user: user.id,
    });
    if (error || !state)
      return json({ error: "Voice is available to players in an active match" }, 403);

    const appId = Deno.env.get("AGORA_APP_ID")?.trim();
    const certificate = Deno.env.get("AGORA_APP_CERTIFICATE")?.trim();
    if (!appId || !certificate || Deno.env.get("AGORA_COHOST_AUTH_ENABLED") !== "true")
      return json({ error: "Game voice is not configured yet" }, 503);
    const uid = Number(state.uid);
    if (!Number.isInteger(uid) || uid < 1 || uid > 4294967295)
      return json({ error: "Voice identity is unavailable" }, 500);

    const publish = body.publish === true && state.canPublish === true;
    const channel = `snugglee_game_${String(body.matchId).replaceAll("-", "").toLowerCase()}`;
    // Short privileges bound old-token access if a modified client ignores a revoke.
    // Native clients additionally refresh immediately on account restriction events.
    const expiresIn = 30;
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId, certificate, channel, uid,
      publish ? RtcRole.PUBLISHER : RtcRole.SUBSCRIBER,
      expiresIn, expiresIn,
    );
    return json({
      token, appId, channel, uid,
      rtcRole: publish ? "publisher" : "subscriber",
      canPublish: state.canPublish === true,
      expiresIn,
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = /Sign in/.test(message) ? 401 : /restricted/i.test(message) ? 403 : 500;
    return json({ error: status === 401 ? "Sign in to use voice" : status === 403 ? "Account access is restricted" : "Unable to connect game voice" }, status);
  }
});
