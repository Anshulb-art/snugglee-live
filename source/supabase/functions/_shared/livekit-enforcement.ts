import { RoomServiceClient, TrackSource } from 'npm:livekit-server-sdk@2.19.1';
import { liveKitConfiguration } from './livekit-config.ts';

export async function enforceLiveKitJobs(db: any, jobs: any[]) {
  const config = liveKitConfiguration(key => Deno.env.get(key));
  const rooms = new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret);
  let applied = 0;
  for (const job of jobs) {
    let success = false;
    try {
      const room = 'snugglee_' + String(job.room_id).replaceAll('-', '').toLowerCase();
      // Public display IDs can change; RTC authorization must use the stable auth ID.
      const identity = String(job.user_id);
      if (job.block_join) await rooms.removeParticipant(room, identity);
      else {
        await rooms.updateParticipant(room, identity, {
          permission: { canSubscribe: true, canPublish: !job.block_publish,
            canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] },
        });
        if (job.block_publish) {
          const participant = await rooms.getParticipant(room, identity);
          for (const track of participant.tracks) {
            if (track.source === TrackSource.MICROPHONE) await rooms.mutePublishedTrack(room, identity, track.sid, true);
          }
        }
      }
      success = true;
    } catch (error: any) {
      // An absent participant has no media privileges. Token admission checks still apply.
      if (error?.code === 'not_found') success = true;
    }
    const completed = await db.rpc('finish_room_audio_job', {
      p_room: job.room_id, p_user: job.user_id, p_version: job.version,
      p_lease: job.lease_token, p_join_rule: null, p_publish_rule: null, p_success: success,
    });
    if (completed.error) throw completed.error;
    if (success) applied++;
  }
  return applied;
}
