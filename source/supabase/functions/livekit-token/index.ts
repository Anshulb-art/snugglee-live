import { AccessToken, RoomServiceClient, TrackSource } from 'npm:livekit-server-sdk@2.19.1';
import { headers, json, readBody, requestUser } from '../_shared/http.ts';
import { liveKitConfiguration, liveKitRoomName } from '../_shared/livekit-config.ts';
import { enforceRoomAudio } from '../_shared/room-audio-enforcement.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    let config;
    try { config = liveKitConfiguration(key => Deno.env.get(key)); }
    catch { return json({ error: 'Self-hosted voice is not configured' }, 503); }
    const { user, client } = await requestUser(req);
    const body = await readBody(req, 2048);
    let roomName: string;
    try { roomName = liveKitRoomName(body.roomId); }
    catch { return json({ error: 'A valid room is required' }, 400); }
    const { data: admitted, error } = await client.rpc('room_voice_state', { p_room: body.roomId });
    if (error || !admitted) return json({ error: 'Room voice access has ended' }, 403);
    const { data: profile, error: profileError } = await client.from('profiles').select('public_id').eq('id', user.id).single();
    const uid = Number(profile?.public_id);
    if (profileError || !Number.isSafeInteger(uid) || uid < 1 || uid > 4294967295)
      return json({ error: 'Voice identity is unavailable' }, 403);
    const enforcement = await enforceRoomAudio(user.id, user.id);
    if (enforcement.pending) return json({ error: 'Voice permissions are synchronizing' }, 503);
    // Enforcement may have applied a restriction after the initial admission read.
    const { data: state, error: stateError } = await client.rpc('room_voice_state', { p_room: body.roomId });
    if (stateError || !state) return json({ error: 'Room voice access has ended' }, 403);
    const publish = state.canPublish === true && state.micMuted !== true;
    const grant = { roomJoin: true, room: roomName, canSubscribe: true, canPublish: publish,
      canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] };
    const service = new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret);
    try {
      await service.updateParticipant(roomName, user.id, { metadata: JSON.stringify({ publicId: uid }), permission: {
        canSubscribe: true, canPublish: publish, canPublishData: false,
        canPublishSources: [TrackSource.MICROPHONE],
      } });
    } catch (error: any) {
      if (error?.code !== 'not_found') throw error;
    }
    // The database and RTC service do not share a transaction. Check after the
    // provider write so an interleaved moderator action cannot be overwritten
    // by our earlier permission snapshot and left marked as already applied.
    const latest = await client.rpc('room_voice_state', { p_room: body.roomId });
    if (latest.error || !latest.data) {
      try { await service.removeParticipant(roomName, user.id); }
      catch (error: any) { if (error?.code !== 'not_found') throw error; }
      return json({ error: 'Room voice access has ended' }, 403);
    }
    if (publish !== (latest.data.canPublish === true && latest.data.micMuted !== true)) {
      try {
        await service.updateParticipant(roomName, user.id, { permission: {
          canSubscribe: true, canPublish: false, canPublishData: false,
          canPublishSources: [TrackSource.MICROPHONE],
        } });
      } catch (error: any) { if (error?.code !== 'not_found') throw error; }
      return json({ error: 'Voice permissions changed. Please retry.' }, 409);
    }
    const token = new AccessToken(config.apiKey, config.apiSecret, {
      identity: user.id, ttl: 60, metadata: JSON.stringify({ publicId: uid }),
    });
    token.addGrant(grant);
    return json({ token: await token.toJwt(), url: config.url, channel: roomName, uid, identity: user.id,
      rtcRole: publish ? 'publisher' : 'subscriber', roomRole: latest.data.roomRole,
      micMuted: !publish, expiresIn: 60 });
  } catch (error: any) {
    const status = /sign in/i.test(error?.message || '') ? 401 : /restricted/i.test(error?.message || '') ? 403 : 503;
    return json({ error: status === 401 ? 'Sign in to use voice' : status === 403 ? 'Account access restricted' : 'Voice authorization is temporarily unavailable' }, status);
  }
});
