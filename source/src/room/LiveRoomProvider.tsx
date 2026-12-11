import { backgroundAudio } from "./backgroundAudio";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import { useAuth } from "../context/AuthContext";
import { useRoomSession } from "../hooks/useRoomSession";
import { useRoomVoiceEngine } from "../hooks/useRoomVoiceEngine";
import { supabase } from "../services/supabase";
import { controlRoomMic } from "../services/mic";
import { liveAction, RoomSnapshot } from "./api";
type Destination = { roomId: string; shareOpenKey?: string };
type Session = ReturnType<typeof useRoomSession>;
type Core = {
  active: Destination | null;
  snapshot: RoomSnapshot | null;
  session: Session;
  error: string;
  visible: boolean;
  enter: (room: Destination) => void;
  leave: () => void;
  setVisible: (visible: boolean) => void;
  refresh: () => Promise<void>;
};
const CoreContext = createContext<Core | null>(null);
const VoiceContext = createContext<
  | (ReturnType<typeof useRoomVoiceEngine> & { toggleMute: () => Promise<void> })
  | null
>(null);
export function LiveRoomProvider({ children }: { children: React.ReactNode }) {
  const { session: auth } = useAuth(),
    uid = auth?.user.id ?? "";
  const [active, setActive] = useState<Destination | null>(null),
    [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false),
    [audioPaused, setAudioPaused] = useState(false);
  const session = useRoomSession(
    active?.roomId ?? "",
    active ? uid : "",
    active?.shareOpenKey,
  );
  const current = useRef<Destination | null>(active);
  current.current = active;
  const generation = useRef(0),
    inflight = useRef<Promise<void> | null>(null),
    mutating = useRef(false);
  const enter = useCallback(
    (next: Destination) =>
      setActive((previous) =>
        previous?.roomId === next.roomId ? previous : next,
      ),
    [],
  );
  const leave = useCallback(() => {
    generation.current++;
    backgroundAudio.stop();
    setAudioPaused(false);
    setActive(null);
    setSnapshot(null);
    setError("");
    setVisible(false);
  }, []);
  useEffect(() => {
    leave();
  }, [uid, leave]);
  const refresh = useCallback(async () => {
    if (!active || !session.admitted) return;
    if (inflight.current) return inflight.current;
    const ticket = generation.current,
      room = active.roomId;
    const work = (async () => {
      try {
        const next: RoomSnapshot = await liveAction(room, "snapshot");
        if (ticket === generation.current && current.current?.roomId === room) {
          setSnapshot((old) =>
            JSON.stringify(old) === JSON.stringify(next) ? old : next,
          );
          setError("");
          backgroundAudio.confirm();
        }
      } catch (e: any) {
        if (ticket === generation.current) setError(e.message);
      } finally {
        if (ticket === generation.current) inflight.current = null;
      }
    })();
    inflight.current = work;
    return work;
  }, [active?.roomId, session.admitted]);
  useEffect(() => {
    generation.current++;
    inflight.current = null;
    setSnapshot(null);
    setError("");
    if (!active || !session.admitted) return;
    void refresh();
    let queued: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (!queued)
        queued = setTimeout(() => {
          queued = undefined;
          void refresh();
        }, 100);
    };
    const channel = supabase
      .channel("live-session:" + active.roomId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_live_versions",
          filter: "room_id=eq." + active.roomId,
        },
        schedule,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "live_account_versions",
          filter: "user_id=eq." + uid,
        },
        schedule,
      )
      .subscribe();
    const timer = setInterval(() => void refresh(), 5000),
      app = AppState.addEventListener("change", (s) => {
        if (s === "active") void refresh();
      });
    return () => {
      generation.current++;
      clearInterval(timer);
      clearTimeout(queued);
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [active?.roomId, session.admitted, uid, refresh]);
  useEffect(
    () =>
      backgroundAudio.onStopped(() => {
        setAudioPaused(true);
        setError("Background audio stopped. Return to the app and reconnect.");
      }),
    [],
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setAudioPaused(false);
    });
    return () => sub.remove();
  }, []);
  const ready = Boolean(
    !audioPaused &&
      active &&
      snapshot?.room.id === active.roomId &&
      session.admitted &&
      snapshot.room.is_live,
  );
  const voice = useRoomVoiceEngine(
    active?.roomId,
    ready,
    snapshot?.me.micMuted ?? true,
  );
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  useEffect(() => {
    if (!ready || !voice.joined) {
      backgroundAudio.stop();
      return;
    }
    void backgroundAudio
      .start(snapshot!.room.name, String(snapshot!.room.room_id), !voice.muted)
      .catch((e) => setError(e.message));
  }, [
    ready,
    voice.joined,
    voice.muted,
    snapshot?.room.name,
    snapshot?.room.room_id,
  ]);
  useEffect(() => () => backgroundAudio.stop(), []);
  useEffect(() => backgroundAudio.onTick(() => void refresh()), [refresh]);
  useEffect(() => {
    if (!active || !session.admitted || snapshot?.room.created_by !== uid)
      return;
    let stopped = false;
    const persist = async () => {
      const { error: failure } = await supabase
        .from("room_music_queue")
        .update({
          status: voice.musicMixing === "idle" ? "played" : voice.musicMixing,
        })
        .eq("room_id", active.roomId)
        .eq("requested_by", uid)
        .in("status", ["playing", "paused"]);
      if (failure && !stopped)
        setError("Music status could not sync. Reopen room music to retry.");
    };
    void persist();
    return () => {
      stopped = true;
    };
  }, [
    active?.roomId,
    session.admitted,
    snapshot?.room.created_by,
    uid,
    voice.musicMixing,
  ]);
  const permissionKey = JSON.stringify(snapshot?.me);
  useEffect(() => {
    if (ready) void voiceRef.current.refreshRole().catch(() => {});
  }, [permissionKey, ready]);
  const toggleMute = useCallback(async () => {
    if (mutating.current) return;
    const room = current.current?.roomId;
    if (!room) throw new Error("Join a live room first.");
    mutating.current = true;
    const next = !voiceRef.current.muted;
    try {
      if (next) await voiceRef.current.setMuted(true);
      else if (!voiceRef.current.joined)
        throw new Error("Voice is reconnecting. Try again shortly.");
      await controlRoomMic({ roomId: room, action: "self_mute", muted: next });
      await voiceRef.current.refreshAfterMicChange();
      if (current.current?.roomId === room) {
        await voiceRef.current.setMuted(next);
        await refresh();
      }
    } finally {
      mutating.current = false;
    }
  }, [refresh]);
  const core = useMemo(
    () => ({
      active,
      snapshot,
      session,
      error,
      visible,
      enter,
      leave,
      setVisible,
      refresh,
    }),
    [
      active,
      snapshot,
      session.admitted,
      session.visitId,
      session.busy,
      session.error,
      session.code,
      error,
      visible,
      enter,
      leave,
      refresh,
    ],
  );
  return (
    <CoreContext.Provider value={core}>
      <VoiceContext.Provider
        value={{
          ...voice,
          toggleMute,
          reconnect: () => {
            setAudioPaused(false);
            voice.reconnect();
          },
        }}
      >
        {children}
      </VoiceContext.Provider>
    </CoreContext.Provider>
  );
}
export function useLiveRoom() {
  const value = useContext(CoreContext);
  if (!value) throw new Error("Live room provider missing");
  return value;
}
export function useRoomVoice() {
  const value = useContext(VoiceContext);
  if (!value) throw new Error("Live voice provider missing");
  return value;
}
