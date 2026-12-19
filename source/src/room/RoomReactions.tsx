import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Keyboard, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { useAuth } from "../context/AuthContext";
import { PIP_MOODS, PipSticker, type PipMood } from "../components/PipSticker";
import { readSticker, stickerText } from "../components/stickerText";
import { supabase } from "../services/supabase";
import { useLiveRoom } from "./LiveRoomProvider";
import { Sheet } from "./RoomSurface";
import { useRoomTone } from "./RoomTone";

const LIFE = 2200;
const FRESH = 4600;
const COOLDOWN = 1400;
const FIELDS = "id,room_id,user_id,emoji,created_at";
// Compatible with the existing room_reactions.emoji column and earlier clients.
// Only artwork from this fixed set may be rendered.
const symbols: Record<PipMood, string> = {
  hello: "👋", laugh: "😂", love: "🥰", clap: "👏", wow: "😮", shy: "🫣", cry: "😭", mischief: "😜",
};
type Row = { id: string | number; room_id: string; user_id: string; emoji: string; created_at: string };
type Reaction = { id: string; user: string; mood: PipMood; until: number };
type Sender = (mood: PipMood) => Promise<void>;
type Controls = { enabled: boolean; send: Sender };
const ControlsContext = createContext<Controls>({ enabled: false, send: async () => {} });
const PlaybackContext = createContext<{ reduce: boolean; playing: Reaction[] }>({ reduce: true, playing: [] });

/** Accept only recent rows for real participants. A late read cannot displace a newer reaction. */
export function reactionWindow(room: string, start: number) {
  const seen = new Map<string, number>();
  const last = new Map<string, number>();
  return (rows: Row[], members: Set<string>, now: number, offset = 0): Reaction[] => {
    const next: Reaction[] = [];
    for (const [id, at] of seen) if (at < now - FRESH) seen.delete(id);
    for (const [user, at] of last) if (at < now - FRESH) last.delete(user);
    // The room query is newest first. Show just the most recent expression per person.
    for (const row of rows) {
      const id = String(row.id);
      if (row.room_id !== room || !members.has(row.user_id) || !/^\d+$/.test(id) || seen.has(id)) continue;
      const at = Date.parse(row.created_at) - offset;
      const mood = PIP_MOODS.find((m) => symbols[m.id] === row.emoji);
      if (!mood || !Number.isFinite(at) || at < start || at < now - FRESH || at > now + 1000) continue;
      seen.set(id, at);
      if (at < (last.get(row.user_id) ?? -Infinity) + COOLDOWN) continue;
      last.set(row.user_id, at);
      if (next.length < 4) next.push({ id, user: row.user_id, mood: mood.id, until: now + LIFE });
    }
    return next.reverse();
  };
}

export function RoomReactionsProvider({ enabled, children, serverOffset, motionEnabled = true }: {
  motionEnabled?: boolean;
  enabled: boolean;
  children: React.ReactNode;
  serverOffset?: { readonly current: number | null };
}) {
  const { snapshot, session, active } = useLiveRoom();
  const uid = useAuth().session?.user.id;
  const room = snapshot?.room.id as string | undefined;
  const members = useRef(new Set<string>());
  members.current = new Set(snapshot?.members.map((m) => m.user_id));
  const ready = !!(enabled && session.admitted && session.visitId && uid && room && active?.roomId === room &&
    members.current.has(uid) && snapshot?.settings?.allow_reactions !== false);
  const [reduce, setReduce] = useState(true);
  const [playing, setPlaying] = useState<Reaction[]>([]);
  const sender = useRef<Sender | null>(null);
  const lastSend = useRef(-Infinity);

  useEffect(() => {
    let first = true;
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => {
      first = false;
      setReduce(v);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (first) setReduce(v); }).catch(() => {});
    return () => { first = false; sub.remove(); };
  }, []);

  useEffect(() => {
    if (!playing.length) return;
    const until = Math.min(...playing.map((item) => item.until));
    const timer = setTimeout(() => setPlaying((items) => items.filter((item) => item.until > Date.now())),
      Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [playing]);

  useEffect(() => {
    setPlaying([]);
    if (!ready || !room || !uid) return;
    const start = Date.now();
    const accept = reactionWindow(room, start);
    let live = true;
    let sending = false;
    let reading = false;
    let dirty = false;
    let nextRead = 0;
    let deferred: ReturnType<typeof setTimeout> | undefined;
    let fallback: ReturnType<typeof setInterval> | undefined;
    const stop = new AbortController();
    const show = (rows: Row[]) => {
      if (!live) return;
      const next = accept(rows, members.current, Date.now(), serverOffset?.current ?? 0);
      if (!next.length) return;
      setPlaying((items) =>
        [...items.filter((item) => !next.some((n) => n.user === item.user)), ...next].slice(-4));
    };

    // The legacy reactions table isn't part of every Realtime publication. A broadcast
    // only wakes a bounded, authenticated read. Never use a broadcast as proof of who
    // reacted. Membership and identity come from the room and RLS-protected rows.
    const refresh = async () => {
      if (!live || members.current.size < 2) return;
      if (reading) { dirty = true; return; }
      if (deferred) return;
      const now = Date.now();
      if (now < nextRead) {
        deferred = setTimeout(() => { deferred = undefined; void refresh(); }, nextRead - now);
        return;
      }
      nextRead = now + 500;
      reading = true;
      const request = new AbortController();
      const cancel = () => request.abort();
      stop.signal.addEventListener("abort", cancel);
      const deadline = setTimeout(cancel, FRESH);
      try {
        // Translate local deadlines into server time using the existing room_social snapshot.
        const offset = serverOffset?.current ?? 0;
        const { data, error } = await supabase.from("room_reactions").select(FIELDS)
          .eq("room_id", room).neq("user_id", uid)
          .gte("created_at", new Date(Math.max(start, now - FRESH) + offset).toISOString())
          .lte("created_at", new Date(now + offset + 1000).toISOString())
          .order("created_at", { ascending: false }).limit(32).abortSignal(request.signal);
        if (!error && data) show(data);
      } catch {
        // The next signal will retry. Never interrupt the live call.
      } finally {
        clearTimeout(deadline);
        stop.signal.removeEventListener("abort", cancel);
        reading = false;
        if (dirty) { dirty = false; void refresh(); }
      }
    };
    const channel = supabase.channel("pip:" + room)
      .on("broadcast", { event: "refresh" }, () => void refresh())
      .subscribe((state) => {
        if (!live) return;
        if (state === "SUBSCRIBED") {
          clearInterval(fallback);
          fallback = undefined;
          void refresh();
        } else if (!fallback) {
          fallback = setInterval(() => void refresh(), 2500);
        }
      });
    sender.current = async (mood) => {
      if (!live || sending || !members.current.has(uid)) return;
      if (Date.now() - lastSend.current < COOLDOWN) throw Error("Give Pip a moment to finish.");
      sending = true;
      lastSend.current = Date.now();
      const request = new AbortController();
      const cancel = () => request.abort();
      stop.signal.addEventListener("abort", cancel);
      const deadline = setTimeout(cancel, 8000);
      try {
        const { data, error } = await supabase.from("room_reactions")
          .insert({ room_id: room, user_id: uid, emoji: symbols[mood] })
          .select(FIELDS).abortSignal(request.signal).single();
        if (!live) return;
        if (error || !data || data.user_id !== uid || data.room_id !== room) throw Error();
        show([data]);
        void channel.send({ type: "broadcast", event: "refresh", payload: {} }).catch(() => {});
      } catch {
        if (live) throw Error("Couldn’t send your reaction. Please try again.");
      } finally {
        clearTimeout(deadline);
        stop.signal.removeEventListener("abort", cancel);
        sending = false;
      }
    };
    return () => {
      live = false;
      stop.abort();
      sender.current = null;
      clearTimeout(deferred);
      clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [ready, room, uid, session.visitId, serverOffset]);

  return (
    <ControlsContext.Provider value={{ enabled: ready, send: async (mood) => sender.current?.(mood) }}>
      <PlaybackContext.Provider value={{ reduce: reduce || !motionEnabled, playing: ready ? playing : [] }}>
        {children}
      </PlaybackContext.Provider>
    </ControlsContext.Provider>
  );
}

function PipPop({ mood, size, reduce }: { mood: PipMood; size: number; reduce: boolean }) {
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    phase.setValue(0);
    const motion = Animated.timing(phase, {
      toValue: 1, duration: LIFE, easing: Easing.linear, isInteraction: false, useNativeDriver: Platform.OS !== "web",
    });
    motion.start();
    return () => motion.stop();
  }, [phase, reduce]);
  if (reduce) return <PipSticker mood={mood} size={size} animate={false} />;
  return (
    <Animated.View style={{
      opacity: phase.interpolate({ inputRange: [0, 0.06, 0.87, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateY: phase.interpolate({ inputRange: [0, 0.08, 0.14, 0.87, 1], outputRange: [5, -2, 0, 0, -4] }) },
        { scale: phase.interpolate({ inputRange: [0, 0.08, 0.14, 0.87, 1], outputRange: [0.65, 1.08, 1, 1, 0.85] }) },
      ],
    }}>
      <PipSticker mood={mood} size={size} animate />
    </Animated.View>
  );
}

export function SeatReaction({ user, diameter, host }: { user: string; diameter: number; host: boolean }) {
  const { playing, reduce } = useContext(PlaybackContext);
  const item = playing.find((r) => r.user === user);
  if (!item) return null;
  const size = Math.round(diameter * (host ? 0.62 : 0.5));
  return (
    <View pointerEvents="none" accessible={false} testID="pip-seat"
      style={{ position: "absolute", zIndex: 5, left: host ? -size * 0.55 : -6, top: -5 }}>
      <PipPop key={item.id} mood={item.mood} size={size} reduce={reduce} />
    </View>
  );
}

/** Listeners get a named temporary strip in chat, never an invented mic seat. */
export function ListenerReactions() {
  const { playing, reduce } = useContext(PlaybackContext);
  const { snapshot } = useLiveRoom();
  const tone = useRoomTone();
  const audience = playing.flatMap((item) => {
    const member = snapshot?.members.find((m) => m.user_id === item.user);
    return member && member.seat_number == null ? [{ ...item, name: member.profiles.display_name }] : [];
  }).slice(-2);
  if (!audience.length) return null;
  return (
    <View testID="pip-listeners" pointerEvents="none"
      style={{ flexDirection: "row", justifyContent: "flex-end", gap: 6, marginHorizontal: 12, marginTop: 4 }}>
      {audience.map((item) => (
        <View key={item.id} accessible accessibilityLiveRegion="polite" accessibilityLabel={item.name + ", " + item.mood}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10, paddingRight: 4,
            maxWidth: "48%", borderRadius: 24, borderWidth: 1, borderColor: tone.edge, backgroundColor: tone.base + "ED" }}>
          <Text numberOfLines={1} style={{ color: tone.light, flexShrink: 1, fontSize: 13, fontWeight: "700" }}>
            {item.name}
          </Text>
          <PipPop mood={item.mood} size={44} reduce={reduce} />
        </View>
      ))}
    </View>
  );
}

export function pipStickerFor(body: string) {
  const item = readSticker(body);
  return item ? <PipSticker mood={item.id} size={58} animate={false} /> : null;
}

export function ReactionPicker({ canPost, onPost }: { canPost: boolean; onPost: (body: string) => void }) {
  const { enabled, send } = useContext(ControlsContext);
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState(false);
  const [error, setError] = useState("");
  const tone = useRoomTone();
  const { width, fontScale } = useWindowDimensions();
  const columns = width < 345 || fontScale >= 1.4 ? 3 : 4;
  const size = Math.max(36, Math.min(64, Math.floor((width - 56) / columns) - 8));
  useEffect(() => {
    if (!enabled) { setOpen(false); setError(""); }
  }, [enabled]);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 3800);
    return () => clearTimeout(timer);
  }, [error]);
  if (!enabled) return null;
  return (
    <>
      <Pressable testID="pip-picker" onPress={() => { Keyboard.dismiss(); setChat(false); setError(""); setOpen(true); }}
        accessibilityRole="button" accessibilityLabel="Pip reactions and stickers"
        style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center",
          opacity: pressed ? 0.7 : 1 })}>
        <PipSticker mood="hello" size={35} animate={false} />
      </Pressable>
      {error ? (
        <Pressable accessibilityRole="alert" accessibilityLabel={error + " Tap to dismiss."} onPress={() => setError("")}
          style={{ position: "absolute", left: 0, bottom: 52, width: 194, borderRadius: 14, padding: 12, backgroundColor: tone.panel }}>
          <Text style={{ color: tone.light, fontSize: 13 }}>{error}</Text>
        </Pressable>
      ) : null}
      {open ? (
        <Sheet visible title="Pip" onClose={() => setOpen(false)}>
          <View style={{ flexDirection: "row", borderRadius: 24, backgroundColor: tone.panel, padding: 3 }}>
            {["Live reaction", "Chat sticker"].map((label, index) => {
              const selected = chat === (index === 1);
              const disabled = index === 1 && !canPost;
              return (
                <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                  accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => setChat(index === 1)}
                  style={{ flex: 1, minHeight: 44, borderRadius: 22, justifyContent: "center", alignItems: "center",
                    backgroundColor: selected ? tone.accent : "transparent", opacity: disabled ? 0.5 : 1 }}>
                  <Text style={{ textAlign: "center", color: selected ? tone.onAccent : tone.light, fontSize: 14, fontWeight: "700" }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: tone.muted, fontSize: 13, marginVertical: 14, textAlign: "center" }}>
            {chat ? "Posts a sticker in room chat." : "Appears briefly by your mic or listener name."}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center" }}>
            {PIP_MOODS.map(({ id, label }) => (
              <Pressable key={id} accessibilityRole="button" accessibilityLabel={label + (chat ? " sticker" : " reaction")}
                disabled={chat && !canPost}
                onPress={() => {
                  setOpen(false);
                  if (chat) { if (canPost) onPost(stickerText(id)); }
                  else void send(id).catch((e) => setError(e.message));
                }}
                style={({ pressed }) => ({ width: `${100 / columns}%`, minHeight: 72,
                  paddingVertical: 7, alignItems: "center", borderRadius: 18, backgroundColor: pressed ? tone.panel : "transparent" })}>
                <PipSticker mood={id} size={size} animate={false} />
                <Text style={{ color: tone.light, fontWeight: "600", textAlign: "center", fontSize: 13 }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}
