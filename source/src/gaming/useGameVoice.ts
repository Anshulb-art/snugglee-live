import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import type { IRtcEngine, IRtcEngineEventHandler } from "react-native-agora";
import { supabase } from "../services/supabase";
import { ensureMicrophonePermission } from "../services/microphonePermission";

type Token = {
  token: string; appId: string; channel: string; uid: number;
  rtcRole: "publisher" | "subscriber"; canPublish: boolean; expiresIn: number;
};
export type GameVoiceState = "off" | "connecting" | "connected" | "reconnecting" | "error";

// Message video must know about a match connection even when its controls are
// elsewhere in the navigation tree. Reserve before token fetch, and release
// after native teardown; a failed/connecting session must not create a gap.
const voiceSessions = new Set<symbol>();
const voiceListeners = new Set<() => void>();
const voiceSnapshot = () => voiceSessions.size > 0;
const subscribeVoice = (listener: () => void) => {
  voiceListeners.add(listener);
  return () => { voiceListeners.delete(listener); };
};
function reserveGameVoiceAudio() {
  const session = Symbol("game-voice");
  voiceSessions.add(session);
  voiceListeners.forEach(listener => listener());
  return () => {
    if (voiceSessions.delete(session)) voiceListeners.forEach(listener => listener());
  };
}
export function useGameVoiceAudioActive() {
  return useSyncExternalStore(subscribeVoice, voiceSnapshot, () => false);
}

async function tokenFor(matchId: string, publish: boolean): Promise<Token> {
  const { data, error } = await supabase.functions.invoke("game-voice-token", {
    body: { matchId, publish }, timeout: 10000,
  });
  if (error) {
    const status = (error as any).context?.status;
    throw new Error(status === 401 ? "Sign in again to use voice." : status === 403
      ? "Voice access to this match has ended." : status === 503
        ? "Game voice is temporarily unavailable." : "Voice could not connect. Tap Voice to retry.");
  }
  if (!data?.token || !data.channel || !data.appId || !data.uid || !(data.expiresIn > 0))
    throw new Error("Voice authorization could not be verified.");
  return data;
}

/** An opt-in, foreground match connection. Never owns the persistent room engine. */
export function useGameVoice({ matchId, available, blocked, userId }: {
  matchId?: string; available: boolean; blocked: boolean; userId: string;
}) {
  const [enabled, setEnabled] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [state, setState] = useState<GameVoiceState>("off");
  const [muted, setMuted] = useState(true);
  const [canSpeak, setCanSpeak] = useState(false);
  const [remoteCount, setRemoteCount] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const engine = useRef<IRtcEngine | null>(null);
  const current = useRef<Token | null>(null);
  const desiredMute = useRef(true);
  const refreshRef = useRef<(publish: boolean) => Promise<void>>(async () => {});
  const actionLock = useRef(false);
  const generation = useRef(0);
  const supported = Platform.OS !== "web";
  const ready = supported && enabled && available && !blocked && foreground && !!matchId && !!userId;

  const silence = useCallback(() => {
    const rtc = engine.current;
    if (rtc) {
      try { rtc.muteLocalAudioStream(true); } catch {}
      try { rtc.updateChannelMediaOptions({ publishMicrophoneTrack: false }); } catch {}
      try { rtc.enableLocalAudio(false); } catch {}
    }
    desiredMute.current = true;
    setMuted(true);
  }, []);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (next) => {
      // iOS permission dialogs and Control Center temporarily emit "inactive".
      // Tearing down there would cancel every first microphone permission request.
      if (next === "background") { silence(); setForeground(false); }
      else if (next === "active") setForeground(true);
    });
    return () => listener.remove();
  }, [silence]);

  useEffect(() => {
    setEnabled(false);
    setError("");
  }, [matchId, available, blocked, userId]);

  useEffect(() => {
    if (!ready || !matchId) return;
    const releaseAudio = reserveGameVoiceAudio();
    const ticket = ++generation.current;
    let cancelled = false;
    let stopped = false;
    let rtc: IRtcEngine | null = null;
    let handler: IRtcEngineEventHandler | null = null;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let renewing: Promise<void> | null = null;
    const remotes = new Set<number>();
    const valid = () => !cancelled && !stopped && generation.current === ticket;

    const stop = () => {
      stopped = true;
      clearTimeout(deadline);
      if (rtc) {
        try { rtc.muteLocalAudioStream(true); } catch {}
        try { rtc.enableLocalAudio(false); } catch {}
        try { rtc.leaveChannel(); } catch {}
        if (handler) try { rtc.unregisterEventHandler(handler); } catch {}
        try { rtc.release(); } catch {}
      }
      if (engine.current === rtc) engine.current = null;
      rtc = null;
      current.current = null;
      desiredMute.current = true;
      releaseAudio();
    };
    const fail = (message: string) => {
      if (!valid()) return;
      stop();
      setMuted(true); setRemoteCount(0); setState("error"); setError(message);
    };
    const expires = (seconds: number) => {
      clearTimeout(deadline);
      deadline = setTimeout(() => fail("Voice authorization expired. Tap Voice to reconnect."), Math.max(1000, (seconds - 2) * 1000));
    };
    const apply = (auth: Token, Agora: typeof import("react-native-agora")) => {
      if (!valid() || !rtc) return;
      const publish = auth.rtcRole === "publisher" && auth.canPublish && !desiredMute.current;
      rtc.muteLocalAudioStream(true);
      rtc.updateChannelMediaOptions({ publishMicrophoneTrack: false });
      rtc.enableLocalAudio(false);
      rtc.renewToken(auth.token);
      rtc.setClientRole(publish ? Agora.ClientRoleType.ClientRoleBroadcaster : Agora.ClientRoleType.ClientRoleAudience);
      if (publish) {
        rtc.enableLocalAudio(true);
        rtc.updateChannelMediaOptions({ publishMicrophoneTrack: true });
        rtc.muteLocalAudioStream(false);
      } else if (!auth.canPublish) desiredMute.current = true;
      current.current = auth;
      setMuted(!publish); setCanSpeak(auth.canPublish); setError("");
      expires(auth.expiresIn);
    };

    const connect = async () => {
      setState("connecting"); setError(""); setMuted(true);
      try {
        let Agora: typeof import("react-native-agora");
        try { Agora = require("react-native-agora"); }
        catch { throw new Error("Game voice needs the installed Snugglee app."); }
        const auth = await tokenFor(matchId, false);
        if (!valid()) return;
        rtc = Agora.createAgoraRtcEngine(); engine.current = rtc; current.current = auth;
        desiredMute.current = true;
        const refresh = async (publish: boolean) => {
          // Serialize renewals with mic changes so a stale publisher token cannot undo mute.
          if (renewing) await renewing.catch(() => {});
          if (!valid() || !rtc) return;
          const work = (async () => {
            const auth = await tokenFor(matchId, publish);
            if (!valid() || !rtc) return;
            apply(auth, Agora);
          })();
          renewing = work;
          try { await work; }
          catch (e) {
            if (valid()) {
              silence();
              setError(e instanceof Error ? e.message : "Voice authorization interrupted.");
            }
            throw e;
          } finally { if (renewing === work) renewing = null; }
        };
        refreshRef.current = refresh;
        handler = {
          onJoinChannelSuccess: () => { if (valid()) setState("connected"); },
          onConnectionStateChanged: (_connection, connection) => {
            if (!valid()) return;
            if (Number(connection) === 3) setState("connected");
            else if ([2, 4].includes(Number(connection))) setState("reconnecting");
            else if ([1, 5].includes(Number(connection))) fail("Voice disconnected. Tap Voice to reconnect.");
          },
          onUserJoined: (_connection, uid) => { if (valid()) { remotes.add(uid); setRemoteCount(remotes.size); } },
          onUserOffline: (_connection, uid) => { if (valid()) { remotes.delete(uid); setRemoteCount(remotes.size); } },
          onTokenPrivilegeWillExpire: () => { if (valid()) void refresh(!desiredMute.current).catch(() => {}); },
          onRequestToken: () => { if (valid()) void refresh(!desiredMute.current).catch(() => {}); },
          onLocalAudioStateChanged: (_connection, audioState, reason) => {
            if (!valid() || (Number(audioState) !== 3 && Number(reason) !== 8)) return;
            silence(); setError("Microphone interrupted. Tap Mic when you are ready to speak again.");
          },
          onPermissionError: (permission) => {
            if (!valid() || Number(permission) !== 0) return;
            silence(); setError("Allow microphone access in your phone settings to speak.");
          },
          onError: () => fail("Voice interrupted. Tap Voice to reconnect."),
        };
        rtc.initialize({ appId: auth.appId, channelProfile: Agora.ChannelProfileType.ChannelProfileLiveBroadcasting });
        rtc.registerEventHandler(handler);
        rtc.enableAudio(); rtc.enableLocalAudio(false); rtc.muteLocalAudioStream(true);
        rtc.setDefaultAudioRouteToSpeakerphone(true);
        rtc.setClientRole(Agora.ClientRoleType.ClientRoleAudience);
        const result = rtc.joinChannel(auth.token, auth.channel, auth.uid, {
          clientRoleType: Agora.ClientRoleType.ClientRoleAudience,
          publishMicrophoneTrack: false, autoSubscribeAudio: true,
        });
        if (result < 0) throw new Error("Voice could not connect. Tap Voice to retry.");
        setCanSpeak(auth.canPublish); expires(auth.expiresIn);
      } catch (e) { fail(e instanceof Error ? e.message : "Voice could not connect."); }
    };
    void connect();
    const renew = () => { if (valid() && rtc) void refreshRef.current(!desiredMute.current).catch(() => {}); };
    const timer = setInterval(renew, 10000);
    const channel = supabase.channel("game-voice-permissions:" + matchId + ":" + userId)
      .on("postgres_changes", { event: "*", schema: "public", table: "live_account_versions", filter: "user_id=eq." + userId }, () => {
        // Stop capture before checking an account change; never assume it is harmless.
        silence(); renew();
      }).subscribe();
    return () => {
      cancelled = true; generation.current++;
      clearInterval(timer); stop(); void supabase.removeChannel(channel);
      refreshRef.current = async () => {};
      setMuted(true); setCanSpeak(false); setState("off"); setRemoteCount(0);
    };
  }, [ready, matchId, userId, silence, attempt]);

  const toggle = useCallback(() => {
    if (!supported || !available || blocked) return;
    silence(); setError("");
    if (state === "error") {
      setEnabled(true);
      setAttempt((value) => value + 1);
    } else setEnabled((value) => !value);
  }, [supported, available, blocked, state, silence]);

  const toggleMic = useCallback(async () => {
    if (actionLock.current || !engine.current || state !== "connected") return;
    actionLock.current = true; setBusy(true); setError("");
    const ticket = generation.current;
    try {
      if (!desiredMute.current) {
        silence();
        await refreshRef.current(false);
      } else {
        if (!canSpeak) throw new Error("Your microphone access is restricted.");
        if (!(await ensureMicrophonePermission("game"))) throw new Error("Allow microphone access in your phone settings to speak.");
        if (generation.current !== ticket || !engine.current) return;
        desiredMute.current = false;
        await refreshRef.current(true);
      }
    } catch (e) {
      if (generation.current === ticket) { silence(); setError(e instanceof Error ? e.message : "Microphone could not change."); }
    } finally { actionLock.current = false; setBusy(false); }
  }, [state, canSpeak, silence]);

  return { enabled, supported, state, muted, canSpeak, remoteCount, error, busy, toggle, toggleMic };
}
