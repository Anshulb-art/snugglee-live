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
  friendActive: boolean;
  beginFriend: () => boolean;
  endFriend: () => void;
  enter: (room: Destination) => void;
  leave: () => void;
  setVisible: (visible: boolean) => void;
  refresh: () => Promise<void>;
};
const CoreContext = createContext<Core | null>(null);
const VoiceContext = createContext<
  | (ReturnType<typeof useRoomVoiceEngine> & { toggleMute: (muted?: boolean) => Promise<void> })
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
  const reader = useRef<{
    scope: typeof scope;
    run: () => Promise<void>;
    freshSolo: () => boolean;
  } | null>(null);
  const channelNumber = useRef(0);
  const mutating = useRef<{scope: typeof scope; mute: boolean} | null>(null);
  // Keep the reservation separate from membership. The ref closes the gap
  // before React commits; the object also invalidates pre-chat mic callbacks.
  const [friend, setFriend] = useState<{ owner: typeof scope | null }>({ owner: null });
  const reservation = useRef(friend);
  const endFriend = useCallback(() => {
    if (!reservation.current.owner) return;
    reservation.current = { owner: null };
    setFriend(reservation.current);
  }, []);
  const enter = useCallback(
    (next: Destination) => {
      if (current.current?.roomId !== next.roomId) {
        reader.current = null;
        endFriend();
      }
      setActive(previous => previous?.roomId === next.roomId ? previous : next);
    },
    [endFriend],
  );
  const leave = useCallback(() => {
    reader.current = null;
    endFriend();
    backgroundAudio.stop();
    setAudioPaused(false);
    setActive(null);
    setSnapshot(null);
    setError("");
    setVisible(false);
  }, [endFriend]);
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
    let soloAt: number | undefined;
    let subscribed = false;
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
        else if (live() && reservation.current.owner === scope) endFriend();
      }, fallbackMs);
      inflight = (async () => {
        try {
          const next: RoomSnapshot = await liveAction(room, "snapshot");
          if (!live()) return;
          const solo = next.room.id === room && next.room.is_live &&
            next.members?.length === 1 && next.members[0].user_id === uid;
          const elapsed = Date.now() - lastStarted;
          soloAt = solo && elapsed >= 0 && elapsed < fallbackMs ? lastStarted : undefined;
          if (soloAt === undefined) endFriend();
          const signature = JSON.stringify(next);
          if (previous !== signature) {
            previous = signature;
            setSnapshot(next);
          }
          setError("");
          if (!reservation.current.owner) backgroundAudio.confirm();
        } catch (e: any) {
          if (live()) {
            soloAt = undefined;
            endFriend();
            setError(e?.message || "Could not refresh the room.");
          }
        }
      })().finally(() => {
        inflight = null;
      });
      return inflight;
    }
    const freshSolo = () => {
      const age = soloAt === undefined ? -1 : Date.now() - soloAt;
      return live() && subscribed && !inflight && !trailing && queued === undefined &&
        age >= 0 && age < fallbackMs;
    };
    const handle = { scope, run, freshSolo };
    reader.current = handle;
    void run();
    const schedule = () => {
      if (!live() || queued !== undefined || trailing) return;
      if (reservation.current.owner === scope) {
        void run();
        return;
      }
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
        if (!live()) return;
        subscribed = status === "SUBSCRIBED";
        if (!subscribed) {
          soloAt = undefined;
          endFriend();
        } else if (reconnect) schedule();
        reconnect = true;
      });
    return () => {
      if (reader.current === handle) reader.current = null;
      clearInterval(poll);
      clearTimeout(queued);
      stopTick();
      void supabase.removeChannel(channel);
    };
  }, [scope, endFriend]);
  useEffect(
    () =>
      backgroundAudio.onStopped(() => {
        endFriend();
        setAudioPaused(true);
        setError("Background audio stopped. Return to the app and reconnect.");
      }),
    [endFriend],
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setAudioPaused(false);
        void refresh();
      } else if (state === "background" && reservation.current.owner) {
        setAudioPaused(true);
        endFriend();
      }
    });
    return () => sub.remove();
  }, [refresh, endFriend]);
  const ready = Boolean(
    !friend.owner && !audioPaused &&
      active &&
      snapshot?.room.id === active.roomId &&
      session.admitted &&
      snapshot.room.is_live,
  );
  // A membership or server grant is never a request to start local capture.
  // This also covers a host visiting a server with the old open-mic default.
  const voice = useRoomVoiceEngine(active?.roomId, ready, true);
  const permissions = useRef(snapshot?.me);
  permissions.current = snapshot?.me;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const eligible = Boolean(
    active && uid && session.admitted && session.visitId && !session.busy &&
    !session.error && !error && !audioPaused && visible &&
    snapshot?.room.id === active.roomId && snapshot.room.is_live &&
    snapshot.members?.length === 1 && snapshot.members[0].user_id === uid &&
    !voice.error && voice.musicMixing === "idle" && !voice.remoteUids?.length,
  );
  const friendActive = friend.owner === scope && eligible;
  useEffect(() => {
    if (reservation.current === friend && friend.owner && !friendActive) endFriend();
  }, [friend, friendActive, endFriend]);
  const eligibleRef = useRef(eligible);
  eligibleRef.current = eligible;
  const beginFriend = useCallback(() => {
    const owner = reader.current, rtc = voiceRef.current;
    if (reservation.current !== friend || friend.owner || owner?.scope !== scope ||
        !eligibleRef.current || AppState.currentState !== "active" || !owner.freshSolo() ||
        !rtc.joined) return false;
    const claim = { owner: scope };
    reservation.current = claim;
    mutating.current = null;
    setFriend(claim);
    backgroundAudio.stop();
    // Cancel even an unmute already inside the native permission/enable path.
    // The private UI also waits for the RTC engine's teardown reservation.
    void rtc.setMuted(true).catch(() => {
      if (reservation.current === claim) endFriend();
    });
    void owner.run();
    return true;
  }, [scope, friend, endFriend]);
  useEffect(() => {
    if (!ready || !voice.joined) {
      backgroundAudio.stop();
      return;
    }
    void backgroundAudio
      .start(snapshot!.room.name, String(snapshot!.room.room_id), !voice.muted)
      .then(() => { if (reservation.current.owner) backgroundAudio.stop(); })
      .catch((e) => { if (reservation.current === friend) setError(e.message); });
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
    // A grant pending through a native disconnect does not transfer to a new engine.
    if ((!ready || !voice.joined) && mutating.current?.mute === false) mutating.current = null;
  }, [ready, voice.joined]);
  useEffect(() => {
    if (!ready) return;
    const me = permissions.current;
    const restricted = !me?.canPublish || me.moderationMuted || me.micRestricted;
    if (restricted || me.micMuted) {
      // A server or moderator can always close a mic. Releasing a restriction
      // does not give a new instruction to enable capture.
      const cancelOpening = restricted && mutating.current?.mute === false;
      if (cancelOpening) mutating.current = null;
      if (cancelOpening || !voiceRef.current.muted)
        void voiceRef.current.setMuted(true).catch(() => setError("Couldn’t mute. Reconnect to room audio."));
    }
    void voiceRef.current.refreshRole().catch(() => {});
  }, [permissionKey, ready]);
  const toggleMute = useCallback(async (muted?: boolean) => {
    const room = current.current?.roomId;
    const owner = reader.current;
    if (!room || owner?.scope !== scope) throw new Error("Join a live room first.");
    if (friend.owner || reservation.current !== friend)
      throw new Error("Return to room audio before changing your microphone.");
    const mute = muted ?? !voiceRef.current.muted;
    const previous = mutating.current;
    // Never let an earlier operation keep someone from turning off a live mic.
    if (previous?.scope === scope && (!mute || previous.mute)) return;
    const operation = { scope, mute };
    mutating.current = operation;
    const currentOperation = () => mutating.current === operation &&
      reservation.current === friend && reader.current === owner && current.current?.roomId === room;
    const requireSeat = () => {
      if (!voiceRef.current.joined) throw new Error("Voice is reconnecting. Try again shortly.");
      const me = permissions.current;
      if (!me?.canPublish || me.micRestricted || me.moderationMuted)
        throw new Error("Your microphone is restricted or you no longer have a seat.");
    };
    let requested = false;
    try {
      if (mute) {
        // Stop capture first, even with a slow network or a new room restriction.
        await voiceRef.current.setMuted(true);
      } else {
        requireSeat();
        if (!(await voiceRef.current.requestMicrophonePermission()))
          throw new Error("Allow microphone access in your phone settings to speak.");
        if (!currentOperation()) return;
        requireSeat();
      }
      if (!currentOperation()) return;
      requested = true;
      await controlRoomMic({ roomId: room, action: "self_mute", muted: mute });
      if (!currentOperation()) return;
      await voiceRef.current.refreshAfterMicChange();
      if (!currentOperation()) return;
      if (!mute) {
        requireSeat();
        const opened = await voiceRef.current.setMuted(false);
        if (!currentOperation()) return;
        if (opened === false) throw new Error("Microphone access changed. Tap the mic to try again.");
      }
      // A slow snapshot must not hold the button in a busy state while recording.
      void refresh();
    } catch (failure) {
      if (!currentOperation()) return;
      if (!mute && requested) {
        await voiceRef.current.setMuted(true).catch(() => {});
        // The preference may have been saved even when voice authorization failed.
        if (currentOperation())
          await controlRoomMic({ roomId: room, action: "self_mute", muted: true }).catch(() => {});
      }
      if (currentOperation()) void refresh();
      throw failure;
    } finally {
      if (mutating.current === operation) mutating.current = null;
    }
  }, [refresh, scope, friend]);
  const core = useMemo(
    () => ({
      active,
      snapshot,
      session,
      error,
      visible,
      friendActive,
      beginFriend,
      endFriend,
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
      friendActive,
      beginFriend,
      endFriend,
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
          setMuted: (muted) => !muted && (friend.owner || reservation.current !== friend)
            ? Promise.resolve(false) : voice.setMuted(muted),
          reconnect: () => {
            if (friend.owner || reservation.current !== friend) return;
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
