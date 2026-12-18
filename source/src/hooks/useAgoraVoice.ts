import { usePersonalRoomMutes } from "./usePersonalRoomMutes";
import { reserveRoomVoiceAudio } from "./useRoomVoiceAudioActive";
import { backgroundAudio } from "../room/backgroundAudio";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { ensureMicrophonePermission } from "../services/microphonePermission";
import type { IRtcEngine, IRtcEngineEventHandler } from "react-native-agora";
import { supabase } from "../services/supabase";

// This native subscription list is independent of the microphone and the room-wide
// listening switch. Reinstall it before joining each replacement engine.
function applyPersonalMutes(engine: IRtcEngine, people: ReadonlyMap<string, number>) {
  const ids = [...people.values()];
  if (ids.some(id => !Number.isSafeInteger(id) || id < 1 || id > 4294967295))
    throw new Error("This member’s audio ID is unavailable. Reopen their profile.");
  if (engine.setSubscribeAudioBlocklist(ids, ids.length) !== 0)
    throw new Error("Personal mute could not change. Try again.");
}

export type VoiceNetwork =
  | "offline"
  | "connecting"
  | "excellent"
  | "good"
  | "fair"
  | "poor";
export type VoiceRtcRole = "publisher" | "subscriber";

type AgoraTokenPayload = {
  token: string;
  appId: string;
  channel: string;
  uid: number;
  rtcRole: VoiceRtcRole;
  roomRole: string;
  expiresIn: number;
  expiresAt: string;
  micMuted: boolean;
};

function qualityLabel(value?: number): VoiceNetwork {
  if (value == null || value === 0) return "good";
  if (value <= 2) return "excellent";
  if (value === 3) return "good";
  if (value === 4) return "fair";
  if (value === 5) return "poor";
  return "offline";
}

async function fetchVoiceToken(roomId: string): Promise<AgoraTokenPayload> {
  const { data, error } = await supabase.functions.invoke("agora-token", {
    body: { roomId },
    timeout: 12000,
  });
  if (error) {
    const status = (error as any).context?.status;
    throw new Error(
      status === 401
        ? "Sign in again to connect to voice."
        : status === 403
          ? "Room voice access has ended. Return to the room list."
          : status === 503
            ? "Voice setup is incomplete. Please contact Snugglee support."
            : "Voice connection interrupted. Please try again.",
    );
  }
  if (!data?.token || !data?.channel || !data?.uid ||
      !["publisher", "subscriber"].includes(data.rtcRole) || typeof data.micMuted !== "boolean")
    throw new Error(data?.error || "Voice token could not be created.");
  return data as AgoraTokenPayload;
}

export function useAgoraVoice(
  roomId: string | undefined,
  ready: boolean,
  desiredMuted = true,
) {
  const engineRef = useRef<IRtcEngine | null>(null);
  const handlerRef = useRef<IRtcEngineEventHandler | null>(null);
  const tokenRef = useRef<AgoraTokenPayload | null>(null);
  const mountedRef = useRef(true);
  const mutedRef = useRef(Boolean(desiredMuted));
  const desiredMutedRef = useRef(Boolean(desiredMuted));
  const interruptedRef = useRef(false);
  const microphoneRevision = useRef(0);

  const refreshing = useRef<Promise<void> | null>(null);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [muted, setMutedState] = useState(true);
  const [speakerphone, setSpeakerphoneState] = useState(true);
  const [listening, setListeningState] = useState(true);
  const listeningRef = useRef(true);
  const [rtcRole, setRtcRole] = useState<VoiceRtcRole>("subscriber");
  const [roomRole, setRoomRole] = useState("listener");
  const [network, setNetwork] = useState<VoiceNetwork>("offline");
  const [activeSpeakerUids, setActiveSpeakerUids] = useState<number[]>([]);
  const [speakerVolumes, setSpeakerVolumes] = useState<Record<number, number>>(
    {},
  );
  const [remoteUids, setRemoteUids] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [musicMixing, setMusicMixing] = useState<"idle" | "playing" | "paused">(
    "idle",
  );

  const { personallyMuted, setPersonMuted, mutedPeople } = usePersonalRoomMutes(
    roomId, useCallback((next: ReadonlyMap<string, number>) => {
      if (!engineRef.current) throw new Error("Voice is still connecting.");
      if (tokenRef.current && [...next.values()].includes(tokenRef.current.uid))
        throw new Error("Use the microphone button to mute yourself.");
      applyPersonalMutes(engineRef.current, next);
    }, []),
  );

  const getAgora = useCallback(() => {
    try {
      // Loaded at runtime so opening the JS bundle in Expo Go produces a useful message
      // instead of hiding the fact that Agora requires a custom native development build.
      return require("react-native-agora") as typeof import("react-native-agora");
    } catch {
      throw new Error(
        "Voice is unavailable in this build. Install the full app to join the conversation.",
      );
    }
  }, []);

  const applyMicrophoneState = useCallback(
    (engine: IRtcEngine, mute: boolean, joining = false) => {
      const accepted = (call: () => number) => {
        try { return call() === 0; } catch { return false; }
      };
      // Refuse to display a live mic if a native capture or publishing step failed.
      const failed = !mute && !(
        accepted(() => engine.enableLocalAudio(true)) &&
        accepted(() => engine.adjustRecordingSignalVolume(100)) &&
        (joining || (
          accepted(() => engine.updateChannelMediaOptions({ publishMicrophoneTrack: true })) &&
          accepted(() => engine.muteLocalAudioStream(false))
        ))
      );
      const closed = mute || failed;
      if (closed) {
        const silenced = accepted(() => engine.muteLocalAudioStream(true));
        try { engine.stopAudioMixing(); } catch {}
        if (mountedRef.current) setMusicMixing("idle");
        const unpublished = accepted(() => engine.updateChannelMediaOptions({ publishMicrophoneTrack: false }));
        accepted(() => engine.adjustRecordingSignalVolume(0));
        const disabled = accepted(() => engine.enableLocalAudio(false));
        // If neither capture nor publication responds, close the channel itself.
        if (!joining && !silenced && !unpublished && !disabled) {
          accepted(() => engine.leaveChannel());
          desiredMutedRef.current = true;
          setJoined(false);
          setNetwork("offline");
          setError("Voice disconnected because the microphone could not be muted.");
        }
      }
      mutedRef.current = closed;
      if (failed) {
        desiredMutedRef.current = true;
        setError("Your microphone could not start. Check microphone access and try again.");
      }
      if (mountedRef.current) {
        setMutedState(closed);
        if (closed) {
          const localUid = tokenRef.current?.uid;
          if (localUid)
            setActiveSpeakerUids((current) => current.filter((id) => id !== localUid));
        }
      }
      return !failed;
    },
    [],
  );

  useEffect(() => {
    // A snapshot can take permission away. Only an explicit tap can reopen capture.
    if (!desiredMuted) return;
    desiredMutedRef.current = true;
    microphoneRevision.current++;
    if (engineRef.current && !mutedRef.current) applyMicrophoneState(engineRef.current, true);
  }, [desiredMuted, applyMicrophoneState]);

  const applyServerRole = useCallback(async () => {
    if (!roomId || !engineRef.current) return;
    if (refreshing.current) return refreshing.current;
    const engine = engineRef.current;
    const work = (async () => {
      try {
        const Agora = getAgora(),
          next = await fetchVoiceToken(roomId);
        if (engineRef.current !== engine || !mountedRef.current) return;
        if (tokenRef.current && (next.uid !== tokenRef.current.uid || next.channel !== tokenRef.current.channel))
          throw new Error("Voice identity changed. Rejoin the room.");
        const publish = next.rtcRole === "publisher";
        if (!publish || next.micMuted) {
          desiredMutedRef.current = true;
          microphoneRevision.current++;
          applyMicrophoneState(engine, true);
        }
        const changingRole = tokenRef.current?.rtcRole !== next.rtcRole;
        tokenRef.current = next;
        const role = publish
          ? Agora.ClientRoleType.ClientRoleBroadcaster
          : Agora.ClientRoleType.ClientRoleAudience;
        if (engine.renewToken(next.token) !== 0 || (changingRole && engine.setClientRole(role) !== 0))
          throw new Error("Voice permissions could not be renewed.");
        if (changingRole && desiredMutedRef.current) applyMicrophoneState(engine, true);
        // Renewing privileges must never turn on capture. A fresh explicit
        // unmute below is the only way to move from muted to speaking.
        setRtcRole(next.rtcRole);
        setRoomRole(next.roomRole);
        setError(null);
      } catch (e) {
        if (engineRef.current === engine && mountedRef.current) {
          desiredMutedRef.current = true;
          microphoneRevision.current++;
          applyMicrophoneState(engine, true);
          setError(
            "Voice authorization interrupted. Your microphone is off while we reconnect.",
          );
        }
        throw e;
      }
    })();
    refreshing.current = work;
    try {
      await work;
    } finally {
      if (refreshing.current === work) refreshing.current = null;
    }
  }, [getAgora, roomId, applyMicrophoneState]);
  const renewToken = applyServerRole;

  const setMuted = useCallback(
    async (value: boolean) => {
      const ticket = ++microphoneRevision.current;
      const engine = engineRef.current;
      if (value) {
        desiredMutedRef.current = true;
        if (engine) applyMicrophoneState(engine, true);
        return true;
      }
      if (!engine) throw new Error("Voice is still connecting. Try again shortly.");
      const permitted = () => tokenRef.current?.rtcRole === "publisher" && !tokenRef.current.micMuted;
      if (!permitted()) throw new Error("Your microphone is restricted.");
      if (!(await ensureMicrophonePermission()))
        throw new Error("Allow microphone access in your phone settings to speak.");
      // A room change, newer mute or interruption wins over a late system dialog.
      if (engineRef.current !== engine || !mountedRef.current) return false;
      if (!permitted()) throw new Error("Your microphone is restricted.");
      if (ticket !== microphoneRevision.current) return false;
      interruptedRef.current = false;
      desiredMutedRef.current = false;
      if (!applyMicrophoneState(engine, false))
        throw new Error("Couldn’t start your microphone. Check microphone access and try again.");
      setError(null);
      return true;
    },
    [applyMicrophoneState],
  );

  const setSpeakerphone = useCallback(async (value: boolean) => {
    if (!engineRef.current) return;
    try {
      engineRef.current.setEnableSpeakerphone(value);
      setSpeakerphoneState(value);
    } catch {
      setError("Speaker output could not change. Please try again.");
    }
  }, []);
  const setListening = useCallback(async (value: boolean) => {
    if (!engineRef.current) throw new Error("Voice is still connecting.");
    // Deafen preserves the persistent room session and never changes mic authority.
    const result = engineRef.current.muteAllRemoteAudioStreams(!value);
    if (typeof result === "number" && result < 0)
      throw new Error("Voice playback could not change. Please retry.");
    engineRef.current.updateChannelMediaOptions({ autoSubscribeAudio: value });
    listeningRef.current = value;
    setListeningState(value);
  }, []);
  const startMusic = useCallback(
    async (filePath: string, volume = 70) => {
      if (!engineRef.current || rtcRole !== "publisher" || mutedRef.current)
        throw new Error("Unmute an authorized mic before starting room music.");
      const engine = engineRef.current;
      engine.stopAudioMixing();
      // Android Agora is most reliable with an absolute local path rather than a file:// URI.
      const normalized = filePath.startsWith("file://")
        ? decodeURIComponent(filePath.slice(7))
        : filePath;
      let result = engine.startAudioMixing(normalized, false, -1, 0);
      // Some devices accept the URI form instead; retry once when normalization fails.
      if (typeof result === "number" && result < 0 && normalized !== filePath)
        result = engine.startAudioMixing(filePath, false, -1, 0);
      if (typeof result === "number" && result < 0)
        throw new Error(
          `Could not play this track (${result}). Try an MP3 or M4A copied to local storage.`,
        );
      const safe = Math.max(0, Math.min(100, Math.round(volume)));
      engine.adjustAudioMixingPlayoutVolume(safe);
      engine.adjustAudioMixingPublishVolume(safe);
      setMusicMixing("playing");
    },
    [rtcRole],
  );

  const pauseMusic = useCallback(async () => {
    if (!engineRef.current) return;
    engineRef.current.pauseAudioMixing();
    setMusicMixing("paused");
  }, []);

  const resumeMusic = useCallback(async () => {
    if (
      !engineRef.current ||
      mutedRef.current ||
      tokenRef.current?.rtcRole !== "publisher"
    )
      throw new Error("Unmute an authorized mic before resuming music.");
    engineRef.current.resumeAudioMixing();
    setMusicMixing("playing");
  }, []);

  const stopMusic = useCallback(async () => {
    if (!engineRef.current) return;
    engineRef.current.stopAudioMixing();
    setMusicMixing("idle");
  }, []);

  const setMusicVolume = useCallback(async (volume: number) => {
    if (!engineRef.current) return;
    const safe = Math.max(0, Math.min(100, Math.round(volume)));
    engineRef.current.adjustAudioMixingPlayoutVolume(safe);
    engineRef.current.adjustAudioMixingPublishVolume(safe);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (!ready || !roomId) return;
    const releaseRoomVoice = reserveRoomVoiceAudio();
    let cancelled = false;

    const connect = async () => {
      setJoining(true);
      setNetwork("connecting");
      setError(null);
      try {
        const Agora = getAgora();
        const auth = await fetchVoiceToken(roomId);
        if (cancelled) return;
        tokenRef.current = auth;

        const publisher = auth.rtcRole === "publisher";
        if (!publisher || auth.micMuted) desiredMutedRef.current = true;
        if (publisher && !desiredMutedRef.current && !auth.micMuted) {
          const allowed = await ensureMicrophonePermission();
          if (!allowed)
            throw new Error(
              "Microphone permission is required to speak in this room.",
            );
        }

        if (cancelled) return;
        const engine = Agora.createAgoraRtcEngine();
        engineRef.current = engine;

        const handler: IRtcEngineEventHandler = {
          onJoinChannelSuccess: () => {
            if (!mountedRef.current) return;
            setJoined(true);
            setJoining(false);
            setNetwork("good");
            engineRef.current?.muteAllRemoteAudioStreams(!listeningRef.current);
            if (
              tokenRef.current?.rtcRole === "publisher" &&
              engineRef.current
            ) {
              // Re-apply after the native join completes. Some Android devices recreate the
              // capture track during join and can otherwise undo a mute applied milliseconds earlier.
              applyMicrophoneState(
                engineRef.current,
                desiredMutedRef.current || tokenRef.current?.micMuted === true || interruptedRef.current,
              );
            }
          },
          onLeaveChannel: () => {
            if (!mountedRef.current) return;
            setJoined(false);
            setNetwork("offline");
            setRemoteUids([]);
            setActiveSpeakerUids([]);
          },
          onUserJoined: (_connection, remoteUid) => {
            setRemoteUids((current) =>
              current.includes(remoteUid) ? current : [...current, remoteUid],
            );
          },
          onUserOffline: (_connection, remoteUid) => {
            setRemoteUids((current) =>
              current.filter((id) => id !== remoteUid),
            );
            setActiveSpeakerUids((current) =>
              current.filter((id) => id !== remoteUid),
            );
          },
          onAudioVolumeIndication: (_connection, speakers) => {
            const localUid = tokenRef.current?.uid;
            const loud = (speakers ?? [])
              .filter((s) => Number(s.volume ?? 0) >= 12)
              .filter((s) => !(Number(s.uid ?? 0) === 0 && mutedRef.current))
              .map((s) => Number(s.uid === 0 ? localUid : s.uid))
              .filter((id) => Number.isInteger(id) && id > 0);
            setActiveSpeakerUids(Array.from(new Set(loud)));
            setSpeakerVolumes(
              Object.fromEntries(
                (speakers ?? [])
                  .filter((s) => !(s.uid === 0 && mutedRef.current))
                  .map((s) => [
                    Number(s.uid === 0 ? localUid : s.uid),
                    Number(s.volume ?? 0),
                  ]),
              ),
            );
          },
          onNetworkQuality: (_connection, localUid, txQuality, rxQuality) => {
            if (localUid !== 0 && localUid !== tokenRef.current?.uid) return;
            setNetwork(
              qualityLabel(
                Math.max(Number(txQuality ?? 0), Number(rxQuality ?? 0)),
              ),
            );
          },
          onAudioRoutingChanged: (route) => {
            setSpeakerphoneState(Number(route) === 3);
          },
          onLocalAudioStateChanged: (_connection, state, reason) => {
            if (Number(state) !== 3 && Number(reason) !== 8) return;
            interruptedRef.current = true;
            microphoneRevision.current++;
            desiredMutedRef.current = true;
            if (engineRef.current) applyMicrophoneState(engineRef.current, true);
            setError(Number(reason) === 8
              ? "Your microphone was interrupted by another call or app. Tap the mic when you are ready to speak."
              : "Your microphone is unavailable. Check microphone access in Settings, then try again.");
          },
          onPermissionError: (permission) => {
            if (Number(permission) !== 0) return;
            interruptedRef.current = true;
            microphoneRevision.current++;
            desiredMutedRef.current = true;
            if (engineRef.current) applyMicrophoneState(engineRef.current, true);
            setError("Allow microphone access in your phone settings to speak.");
          },
          onConnectionStateChanged: (_connection, state) => {
            const numeric = Number(state);
            if (numeric === 2 || numeric === 4) setNetwork("connecting");
            else if (numeric === 3)
              setNetwork((current) =>
                current === "offline" ? "good" : current,
              );
            else if (numeric === 1 || numeric === 5) {
              desiredMutedRef.current = true;
              microphoneRevision.current++;
              setNetwork("offline");
              setJoined(false);
              setJoining(false);
              if (engineRef.current)
                applyMicrophoneState(engineRef.current, true);
            }
          },
          onTokenPrivilegeWillExpire: () => {
            void renewToken().catch((e) =>
              setError(
                e instanceof Error ? e.message : "Voice token renewal failed.",
              ),
            );
          },
          onRequestToken: () => {
            void renewToken().catch((e) =>
              setError(
                e instanceof Error ? e.message : "Voice token renewal failed.",
              ),
            );
          },
          onAudioMixingStateChanged: (state, reason) => {
            const n = Number(state);
            if (n === 710) setMusicMixing("playing");
            else if (n === 711) setMusicMixing("paused");
            else if (n === 713 || n === 714) setMusicMixing("idle");
            if (Number(reason) !== 0 && Number(reason) !== 701)
              console.log("Agora audio mixing", state, reason);
          },
          onError: (_err, message) => {
            desiredMutedRef.current = true;
            microphoneRevision.current++;
            if (message) setError(message);
            setJoining(false);
            if (engineRef.current)
              applyMicrophoneState(engineRef.current, true);
          },
        };
        // Ignore every native callback from a released or previous room engine.
        for (const key of Object.keys(
          handler,
        ) as (keyof IRtcEngineEventHandler)[]) {
          const fn = handler[key] as any;
          (handler as any)[key] = (...args: any[]) => {
            if (!cancelled && engineRef.current === engine) fn(...args);
          };
        }
        handlerRef.current = handler;

        engine.initialize({
          appId: auth.appId || process.env.EXPO_PUBLIC_AGORA_APP_ID || "",
          channelProfile:
            Agora.ChannelProfileType.ChannelProfileLiveBroadcasting,
        });
        engine.registerEventHandler(handler);
        engine.enableAudio();
        if (mutedPeople.current.size) applyPersonalMutes(engine, mutedPeople.current);
        engine.enableAudioVolumeIndication(200, 3, true);
        // Choose a speaker default without overriding a wired or Bluetooth headset.
        engine.setDefaultAudioRouteToSpeakerphone(true);

        const clientRole = publisher
          ? Agora.ClientRoleType.ClientRoleBroadcaster
          : Agora.ClientRoleType.ClientRoleAudience;
        engine.setClientRole(clientRole);
        const initialMuted =
          !publisher || desiredMutedRef.current || auth.micMuted || interruptedRef.current;
        mutedRef.current = initialMuted;
        setMutedState(initialMuted);
        if (publisher) {
          // Set the join option as well as the engine state so a microphone track is never
          // published for a muted member during the join transition.
          if (!applyMicrophoneState(engine, initialMuted, true))
            throw new Error("Your microphone could not start. Reconnect and try again.");
        } else {
          desiredMutedRef.current = true;
          applyMicrophoneState(engine, true, true);
        }
        setRtcRole(auth.rtcRole);
        setRoomRole(auth.roomRole);
        const joinResult = engine.joinChannel(
          auth.token,
          auth.channel,
          auth.uid,
          {
            clientRoleType: clientRole,
            publishMicrophoneTrack: publisher && !initialMuted,
            autoSubscribeAudio: listeningRef.current,
          } as any,
        );
        if (typeof joinResult === "number" && joinResult < 0)
          throw new Error(
            `Voice connection failed (${joinResult}). Please retry.`,
          );
      } catch (e) {
        if (!mountedRef.current || cancelled) return;
        setError(
          e instanceof Error ? e.message : "Unable to connect to live voice.",
        );
        setJoining(false);
        setNetwork("offline");
      }
    };

    void connect();
    const refresh = () => {
      if (engineRef.current && !cancelled) void renewToken().catch(() => {});
    };
    const timer = setInterval(refresh, 20000);
    const stopTick = backgroundAudio.onTick(refresh);
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      stopTick();
      foreground.remove();
      cancelled = true;
      mountedRef.current = false;
      const engine = engineRef.current;
      const handler = handlerRef.current;
      if (engine) {
        try {
          engine.stopAudioMixing();
        } catch {}
        try {
          engine.leaveChannel();
        } catch {}
        try {
          if (handler) engine.unregisterEventHandler(handler);
        } catch {}
        try {
          // A pending native release must not overlap a private conversation.
          engine.release(true);
          releaseRoomVoice();
        } catch {
          // Keep private audio blocked if the SDK cannot confirm teardown.
          try { engine.enableLocalAudio(false); } catch {}
        }
      } else releaseRoomVoice();
      desiredMutedRef.current = true;
      microphoneRevision.current++;
      mutedRef.current = true;
      setMutedState(true);
      engineRef.current = null;
      handlerRef.current = null;
      tokenRef.current = null;
      refreshing.current = null;
      setJoined(false);
      setJoining(false);
      setRtcRole("subscriber");
      setNetwork("offline");
    };
  }, [
    getAgora,
    ready,
    renewToken,
    roomId,
    applyMicrophoneState,
    connectionAttempt,
    mutedPeople,
  ]);

  useEffect(() => {
    if (
      !ready ||
      joining ||
      joined ||
      network !== "offline" ||
      !error ||
      /module|setup|configuration|Sign in/.test(error)
    )
      return;
    const retry = setTimeout(() => setConnectionAttempt((n) => n + 1), 5000);
    return () => clearTimeout(retry);
  }, [ready, joining, joined, network, error, connectionAttempt]);
  return {
    joined,
    joining,
    muted,
    speakerphone,
    listening,
    rtcRole,
    roomRole,
    isPublisher: rtcRole === "publisher",
    network,
    activeSpeakerUids,
    speakerVolumes,
    remoteUids,
    error,
    musicMixing,
    setMuted,
    requestMicrophonePermission: ensureMicrophonePermission,
    setSpeakerphone,
    setListening,
    personallyMuted,
    setPersonMuted,
    startMusic,
    pauseMusic,
    resumeMusic,
    stopMusic,
    setMusicVolume,
    refreshRole: applyServerRole,
    refreshAfterMicChange: async () => {
      if (refreshing.current) await refreshing.current.catch(() => {});
      await applyServerRole();
    },
    reconnect: () => setConnectionAttempt((n) => n + 1),
  };
}
