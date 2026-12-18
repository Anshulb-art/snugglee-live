import { useCallback, useEffect, useRef, useState } from 'react';
import { usePersonalRoomMutes } from './usePersonalRoomMutes';
import { reserveRoomVoiceAudio } from './useRoomVoiceAudioActive';
import { Platform } from 'react-native';
import type { Room } from 'livekit-client';
import { supabase } from '../services/supabase';
import { ensureMicrophonePermission } from '../services/microphonePermission';
import { acquireLiveKitAudio } from '../services/livekitAudioLease';
import { liveKitPublicId } from '../services/livekitIdentity';
import type { VoiceNetwork, VoiceRtcRole } from './useAgoraVoice';

type Authorization = { token: string; url: string; channel: string; uid: number; identity: string;
  rtcRole: VoiceRtcRole; roomRole: string; micMuted: boolean; expiresIn: number };
let globalsRegistered = false;

/** Pilot provider. Server configuration and native-device acceptance are separate release gates. */
export function useLiveKitVoice(roomId: string | undefined, ready: boolean, desiredMuted = true) {
  const room = useRef<Room | null>(null);
  const authorization = useRef<Authorization | null>(null);
  const desired = useRef(desiredMuted);
  const listen = useRef(true);
  const { personallyMuted, setPersonMuted, mutedPeople } = usePersonalRoomMutes(
    roomId, useCallback((next: ReadonlyMap<string, number>, userId: string) => {
      const current = room.current;
      if (!current) throw new Error('Voice is still connecting.');
      if (userId === authorization.current?.identity) throw new Error('Use the microphone button to mute yourself.');
      // A listener without a track can be muted before going on stage.
      current.remoteParticipants.get(userId)?.audioTrackPublications.forEach(publication =>
        publication.setSubscribed(listen.current && !next.has(userId)));
    }, []),
  );
  const syncListening = useCallback((current: Room, enabled: boolean) => {
    current.remoteParticipants.forEach(participant =>
      participant.audioTrackPublications.forEach(publication =>
        publication.setSubscribed(enabled && !mutedPeople.current.has(participant.identity))));
  }, [mutedPeople]);
  const revision = useRef(0);
  const microphoneRevision = useRef(0);
  const microphoneWork = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef<Promise<void> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [joined, setJoined] = useState(false), [joining, setJoining] = useState(false);
  const [muted, setMutedState] = useState(true), [speakerphone, setSpeakerphoneState] = useState(true);
  const [listening, setListeningState] = useState(true);
  const [rtcRole, setRtcRole] = useState<VoiceRtcRole>('subscriber');
  const [roomRole, setRoomRole] = useState('listener');
  const [network, setNetwork] = useState<VoiceNetwork>('offline');
  const [activeSpeakerUids, setActiveSpeakers] = useState<number[]>([]);
  const [speakerVolumes, setVolumes] = useState<Record<number, number>>({});
  const [remoteUids, setRemotes] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const refresh = useRef<() => Promise<void>>(async () => {});
  const applyMute = useCallback(async (value: boolean) => {
    const microphoneTicket = ++microphoneRevision.current;
    const current = room.current;
    if (!current) {
      if (!value) throw new Error('Voice is still connecting.');
      return true;
    }
    const auth = authorization.current;
    const safeMuted = value || !auth || auth.rtcRole !== 'publisher' || auth.micMuted;
    if (safeMuted) desired.current = true;
    if (!safeMuted && !await ensureMicrophonePermission()) throw new Error('Microphone permission is required.');
    const valid = () => {
      const latest = authorization.current;
      return room.current === current && microphoneRevision.current === microphoneTicket &&
        (safeMuted || (latest?.rtcRole === 'publisher' && !latest.micMuted &&
          latest.identity === auth?.identity && latest.channel === auth?.channel));
    };
    if (!valid()) return false;
    // Serialize native calls. A mute arriving during a pending enable must finish last.
    const work = microphoneWork.current.catch(() => {}).then(async () => {
      if (!valid()) return false;
      try {
        await current.localParticipant.setMicrophoneEnabled(!safeMuted);
      } catch (failure) {
        current.localParticipant.audioTrackPublications.forEach(publication => publication.track?.stop());
        if (room.current === current) {
          setMutedState(true);
          if (safeMuted) {
            // With a failed native mute, stop capture and leave the audio call.
            // Still allow the provider to persist the user's request to stay muted.
            await current.disconnect().catch(() => {});
            return true;
          }
        }
        throw failure;
      }
      if (room.current !== current) {
        current.localParticipant.audioTrackPublications.forEach(publication => publication.track?.stop());
        return false;
      }
      if (!valid()) {
        if (!safeMuted && desired.current)
          current.localParticipant.audioTrackPublications.forEach(publication => publication.track?.stop());
        return false;
      }
      setMutedState(safeMuted);
      return safeMuted === value;
    });
    microphoneWork.current = work;
    return await work;
  }, []);

  useEffect(() => {
    if (!ready || !roomId) return;
    const releaseRoomVoice = reserveRoomVoiceAudio();
    const ticket = ++revision.current;
    let closed = false, instance: Room | null = null;
    let releaseAudio: (() => Promise<void>) | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const valid = () => !closed && revision.current === ticket;
    const silence = () => {
      instance?.localParticipant.audioTrackPublications.forEach(publication => publication.track?.stop());
    };
    const synchronizeMicrophone = async () => {
      try { await applyMute(desired.current); return null; }
      catch (failure) {
        if (!valid()) return null;
        desired.current = true;
        await applyMute(true).catch(silence);
        return failure instanceof Error ? failure.message : 'Microphone is off. Try unmuting again.';
      }
    };
    const stop = async (disconnect = true) => {
      // A late connect may require a second disconnect while the previous
      // audio session is still stopping. Each teardown must finish separately.
      const releaseTeardown = reserveRoomVoiceAudio();
      silence();
      try { if (disconnect) await instance?.disconnect(); }
      finally { await releaseAudio?.(); }
      // A rejected teardown keeps private audio blocked.
      releaseTeardown();
    };
    const expire = () => {
      if (!valid()) return;
      closed = true;
      desired.current = true;
      microphoneRevision.current++;
      if (room.current === instance) { room.current = null; authorization.current = null; }
      silence(); void stop().catch(() => {});
      setMutedState(true); setJoined(false); setJoining(false); setNetwork('offline');
      setError('Voice authorization expired. Reconnect to continue.');
    };
    const getAuthorization = async () => {
      const { data, error } = await supabase.functions.invoke('livekit-token', { body: { roomId }, timeout: 12000 });
      if (error || !data?.token || !data?.url || !data?.identity || !Number.isSafeInteger(data?.uid) ||
          !['publisher', 'subscriber'].includes(data?.rtcRole) || typeof data.micMuted !== 'boolean' || data?.expiresIn !== 60)
        throw new Error('Voice authorization is unavailable. Please reconnect.');
      return data as Authorization;
    };
    const renew = async () => {
      if (pending.current) return pending.current;
      const work = (async () => {
        try {
          const next = await getAuthorization();
          if (!valid() || !instance) return;
          if (authorization.current && (next.channel !== authorization.current.channel || next.identity !== authorization.current.identity))
            throw new Error('Voice identity changed. Rejoin the room.');
          authorization.current = next;
          clearTimeout(deadline); deadline = setTimeout(expire, 58000);
          setRtcRole(next.rtcRole); setRoomRole(next.roomRole);
          // A renewal may close a microphone, but must never re-enable one.
          if (next.rtcRole !== 'publisher' || next.micMuted) {
            desired.current = true;
            await applyMute(true);
          }
          if (!valid()) return;
          setError(null);
        } catch (failure) {
          if (valid()) {
            desired.current = true;
            microphoneRevision.current++;
            silence();
            setMutedState(true);
            setError('Voice authorization interrupted. Your microphone is off.');
          }
          throw failure;
        }
      })();
      pending.current = work;
      try { await work; } finally { if (pending.current === work) pending.current = null; }
    };
    refresh.current = renew;
    const connect = async () => {
      setJoining(true); setJoined(false); setNetwork('connecting'); setMutedState(true); setError(null);
      try {
        const native = require('@livekit/react-native') as typeof import('@livekit/react-native');
        const sdk = require('livekit-client') as typeof import('livekit-client');
        if (!globalsRegistered) { native.registerGlobals(); globalsRegistered = true; }
        const auth = await getAuthorization();
        if (!valid()) return;
        authorization.current = auth;
        deadline = setTimeout(expire, 58000);
        releaseAudio = await acquireLiveKitAudio(native.AudioSession.startAudioSession, native.AudioSession.stopAudioSession);
        if (!valid()) { await stop(false); return; }
        instance = new sdk.Room({
          audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          publishDefaults: { audioPreset: sdk.AudioPresets.speech, dtx: true },
        });
        room.current = instance;
        const syncRemotes = () => { if (valid() && instance) setRemotes([...instance.remoteParticipants.values()].map(liveKitPublicId).filter((id): id is number => id !== null)); };
        instance.on(sdk.RoomEvent.ActiveSpeakersChanged, speakers => {
          if (!valid()) return;
          setActiveSpeakers(speakers.map(liveKitPublicId).filter((id): id is number => id !== null));
          setVolumes(Object.fromEntries(speakers.filter(p => liveKitPublicId(p) !== null).map(p => [liveKitPublicId(p)!, Math.round(p.audioLevel * 100)])));
        });
        instance.on(sdk.RoomEvent.ParticipantConnected, syncRemotes).on(sdk.RoomEvent.ParticipantDisconnected, syncRemotes);
        instance.on(sdk.RoomEvent.TrackPublished, (publication, participant) => {
          if (valid() && publication.kind === 'audio')
            publication.setSubscribed(listen.current && !mutedPeople.current.has(participant.identity));
        });
        instance.on(sdk.RoomEvent.Reconnecting, () => { if (valid()) setNetwork('connecting'); });
        instance.on(sdk.RoomEvent.Reconnected, () => {
          if (!valid() || !instance) return;
          syncListening(instance, listen.current);
          setNetwork('good');
          void renew().catch(() => {});
        });
        instance.on(sdk.RoomEvent.Disconnected, () => {
          if (valid()) {
            closed = true; clearTimeout(deadline);
            desired.current = true;
            microphoneRevision.current++;
            if (room.current === instance) { room.current = null; authorization.current = null; }
            void stop(false).catch(() => {}); setJoined(false); setJoining(false);
            setNetwork('offline'); setMutedState(true); setError('Voice disconnected. Tap reconnect.');
          }
        });
        instance.on(sdk.RoomEvent.ConnectionQualityChanged, (quality, participant) => {
          if (valid() && participant.identity === auth.identity) setNetwork(quality === sdk.ConnectionQuality.Excellent ? 'excellent' : quality === sdk.ConnectionQuality.Good ? 'good' : quality === sdk.ConnectionQuality.Poor ? 'poor' : 'offline');
        });
        // Subscribe explicitly so muted members do not start playing during a reconnect.
        await instance.connect(auth.url, auth.token, { autoSubscribe: false });
        if (!valid()) { await stop(); return; }
        syncListening(instance, listen.current);
        setJoined(true); setJoining(false); setNetwork('good'); syncRemotes();
        setRtcRole(auth.rtcRole); setRoomRole(auth.roomRole);
        const microphoneError = await synchronizeMicrophone();
        if (valid()) setError(microphoneError);
      } catch (failure) {
        await stop().catch(() => {});
        if (valid()) { setJoining(false); setNetwork('offline'); setError(failure instanceof Error ? failure.message : 'Voice could not connect.'); }
      }
    };
    const connecting = connect();
    const timer = setInterval(() => { if (valid() && instance?.state === 'connected') void renew().catch(() => {}); }, 10000);
    return () => {
      desired.current = true;
      microphoneRevision.current++;
      closed = true; revision.current++; clearTimeout(deadline); clearInterval(timer); silence();
      if (room.current === instance) { room.current = null; authorization.current = null; pending.current = null; }
      refresh.current = async () => {};
      // A late startAudioSession, connect or native microphone enable can finish
      // after disconnect. Wait for their stale-session cleanup too.
      void Promise.allSettled([stop(), connecting, microphoneWork.current]).then(releaseRoomVoice);
      setJoined(false); setJoining(false); setMutedState(true); setRtcRole('subscriber');
      setNetwork('offline'); setActiveSpeakers([]); setVolumes({}); setRemotes([]);
    };
  }, [ready, roomId, attempt, applyMute, mutedPeople, syncListening]);
  useEffect(() => {
    if (!desiredMuted) return;
    desired.current = true;
    if (room.current) void applyMute(true).catch(() => setError('Microphone could not change.'));
  }, [desiredMuted, applyMute]);
  const setMuted = useCallback(async (value: boolean) => {
    desired.current = value;
    try {
      const accepted = await applyMute(value);
      if (!accepted) desired.current = true;
      return accepted;
    } catch (failure) {
      desired.current = true;
      throw failure;
    }
  }, [applyMute]);
  const setSpeakerphone = useCallback(async (enabled: boolean) => {
    const { AudioSession } = require('@livekit/react-native') as typeof import('@livekit/react-native');
    const outputs = await AudioSession.getAudioOutputs();
    const output = Platform.OS === 'ios' ? (enabled ? 'force_speaker' : 'default') : (enabled ? 'speaker' : 'earpiece');
    if (!outputs.includes(output)) throw new Error('Choose an available output using your phone audio controls.');
    await AudioSession.selectAudioOutput(output); setSpeakerphoneState(enabled);
  }, []);
  const setListening = useCallback(async (enabled: boolean) => {
    if (!room.current) throw new Error('Voice is still connecting.');
    syncListening(room.current, enabled);
    listen.current = enabled;
    setListeningState(enabled);
  }, [syncListening]);
  const noMusic = async (..._args: unknown[]) => { throw new Error('Room music requires the existing voice provider until LiveKit music migration is verified.'); };
  return { joined, joining, muted, speakerphone, listening, rtcRole, roomRole, isPublisher: rtcRole === 'publisher',
    network, activeSpeakerUids, speakerVolumes, remoteUids, error, musicMixing: 'idle' as 'idle' | 'playing' | 'paused',
    setMuted, requestMicrophonePermission: ensureMicrophonePermission, setSpeakerphone, setListening, personallyMuted, setPersonMuted, startMusic: noMusic, pauseMusic: noMusic,
    resumeMusic: noMusic, stopMusic: async () => {}, setMusicVolume: noMusic,
    refreshRole: () => refresh.current(),
    refreshAfterMicChange: async () => {
      const owner = room.current;
      if (pending.current) await pending.current.catch(() => {});
      if (!owner || room.current !== owner) throw new Error('Voice disconnected. Reconnect and try again.');
      await refresh.current();
    },
    reconnect: () => setAttempt(n => n + 1) };
}
