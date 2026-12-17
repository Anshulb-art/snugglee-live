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
  // A renewed visit can have the same room and admission flags. An old
  // request or delayed control callback must never target that new visit.
  const scope = useMemo(
    () => ({ active, uid, admitted: session.admitted, visit: session.visitId }),
    [active, uid, session.admitted, session.visitId],
  );
  const reader = useRef<{ scope: typeof scope; run: () => Promise<void> } | null>(null);
  const channelNumber = useRef(0);
  const mutating = useRef(false);
  const enter = useCallback(
    (next: Destination) =>
      setActive((previous) =>
        previous?.roomId === next.roomId ? previous : next,
      ),
    [],
  );
  const leave = useCallback(() => {
    reader.current = null;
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
  const refresh = useCallback(() => {
    const bound = reader.current;
    return bound?.scope === scope ? bound.run() : Promise.resolve();
  }, [scope]);
  useEffect(() => {
    setSnapshot(null);
    setError("");
    const { active, uid, admitted } = scope;
    if (!active || !uid || !admitted) return;
    const room = active.roomId;
    const fallbackMs = 5000;
    let poll: ReturnType<typeof setInterval> | undefined;
    let queued: ReturnType<typeof setTimeout> | undefined;
    let inflight: Promise<void> | null = null;
    let trailing: Promise<void> | null = null;
    let lastStarted = 0;
    let previous: string | undefined;
    const live = (): boolean =>
      reader.current === handle && current.current?.roomId === room;

    // A real-time change or completed mutation can postdate the query
    // already on the wire. Share one follow-up among all such callers.
    function run(): Promise<void> {
      if (!live()) return Promise.resolve();
      clearTimeout(queued);
      queued = undefined;
      if (inflight) {
        trailing ??= inflight.then(() => {
          trailing = null;
          return run();
        });
        return trailing;
      }

      // Every read covers the next safety poll. Keep the same five-second
      // fallback during silence or channel loss, including in the mini player.
      lastStarted = Date.now();
      clearInterval(poll);
      poll = setInterval(() => {
        if (!inflight) void run();
      }, fallbackMs);
      inflight = (async () => {
        try {
          const next: RoomSnapshot = await liveAction(room, "snapshot");
          if (!live()) return;
          const signature = JSON.stringify(next);
          if (previous !== signature) {
            previous = signature;
            setSnapshot(next);
          }
          setError("");
          backgroundAudio.confirm();
        } catch (e: any) {
          if (live()) setError(e.message);
        }
      })().finally(() => {
        inflight = null;
      });
      return inflight;
    }
    const handle = { scope, run };
    reader.current = handle;
    void run();
    const schedule = () => {
      if (!live() || queued !== undefined || trailing) return;
      queued = setTimeout(() => void run(), 100);
    };
    // Android also emits native service ticks when JS timers are suspended.
    // Avoid a second snapshot just after a tick coincides with a regular read.
    const stopTick = backgroundAudio.onTick(() => {
      const elapsed = Date.now() - lastStarted;
      if (!inflight && (elapsed < 0 || elapsed >= fallbackMs)) void run();
    });
    let reconnect = false;
    // Channel removal is asynchronous. A new visit must not attach to
    // the previous visit's still-closing channel for the same room.
    const channel = supabase
      .channel("live-session:" + room + ":" + ++channelNumber.current)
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && reconnect) schedule();
        reconnect = true;
      });
    return () => {
      if (reader.current === handle) reader.current = null;
      clearInterval(poll);
      clearTimeout(queued);
      stopTick();
      void supabase.removeChannel(channel);
    };
  }, [scope]);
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
      if (state === "active") {
        setAudioPaused(false);
        void refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);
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
    const owner = reader.current;
    if (!room || owner?.scope !== scope) throw new Error("Join a live room first.");
    const sameVisit = () =>
      reader.current === owner && current.current?.roomId === room;
    mutating.current = true;
    const next = !voiceRef.current.muted;
    try {
      if (next) await voiceRef.current.setMuted(true);
      else if (!voiceRef.current.joined)
        throw new Error("Voice is reconnecting. Try again shortly.");
      if (!sameVisit()) return;
      await controlRoomMic({ roomId: room, action: "self_mute", muted: next });
      if (!sameVisit()) return;
      await voiceRef.current.refreshAfterMicChange();
      if (sameVisit()) {
        await voiceRef.current.setMuted(next);
        await refresh();
      }
    } finally {
      mutating.current = false;
    }
  }, [refresh, scope]);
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
