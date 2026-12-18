import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  AudioLines,
  JoinSeat,
  Send,
  Crown,
  Hand,
  LockKeyhole,
  Mic,
  MicOff,
  Shield,
  Hourglass,
} from "../components/VoiceIcons";
import Svg, { Path } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { supabase } from "../services/supabase";
import { RoomPerson, RoomSnapshot } from "./api";
import type { RoomStyle } from "./roomThemes";
import { useRoomVoice } from "./LiveRoomProvider";
import { microphoneLabel } from "./microphoneLabels";
import { useRoomTone } from "./RoomTone";
import { SeatReaction } from "./RoomReactions";
import { LoungeChair } from "./LoungeChair";

export function SpeakingIndicator({ volume, size }: { volume: number; size: number }) {
  const tone = useRoomTone();
  const progress = useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = useState(true);
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    let active = true;
    let changed = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active && !changed) setReduce(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      if (active) setReduce(value);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (volume > 0) setSettling(true);
    // Keep only the rim visible through a short natural pause. Muting or
    // changing speaker seats removes it immediately, along with the live glyph.
    const transition = Animated.timing(progress, {
      toValue: Math.min(1, volume / 150),
      duration: volume ? 105 : 230,
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished && volume === 0) setSettling(false);
    });
    return () => transition.stop();
  }, [volume, progress]);
  if (!volume && !settling) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: tone.talk,
        opacity: progress.interpolate({
          inputRange: [0, 0.08, 1],
          outputRange: [0, 0.72, 1],
        }),
        transform: [
          {
            scale: reduce
              ? 1
              : progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.06],
                }),
          },
        ],
      }}
    />
  );
}
// The two quills follow the portrait circle. Keep the central opening clear
// for photos and leave members’ equipped frames unaltered.
const HostCrest = memo(function HostCrest({
  diameter,
  collection,
}: {
  diameter: number;
  collection: RoomStyle;
}) {
  const width = diameter * 1.65;
  const tone = useRoomTone();
  const { accent } = tone;
  if (collection !== "Palace")
    return (
      <View
        pointerEvents="none"
        accessible={false}
        style={{ position: "absolute", width, height: diameter }}
        testID={"room-host-crest-" + collection}
      >
        <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
          <Path d="M82.5 4 A46 46 0 1 1 82.49 4" stroke={accent} strokeWidth="1.5" />
          {collection === "Minimal" && (
            <>
              <Path d="M5 51H30M135 51H160" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
              <Path
                d="M21 39L24 48 30 51 24 54 21 63 18 54 12 51 18 48ZM144 39L147 48 153 51 147 54 144 63 141 54 135 51 141 48Z"
                fill={tone.light}
              />
              <Path d="M44 21Q82.5 -8 121 21M53 88Q82.5 104 112 88" stroke={tone.light} strokeWidth="1.5" />
            </>
          )}
          {collection === "Music" && (
            <>
              <Path
                d="M7 47v6 m6-13v20 m6-32v44 m6-33v22 m6-17v12 M134 44v12 m6-19v26 m6-41v56 m6-43v30 m6-19v8"
                stroke={tone.light}
                strokeLinecap="round"
                strokeWidth="3"
              />
              <Path
                d="M19 48v24 M25 50v11 M13 46v14 M146 46v32 M152 53v12 M140 44v19"
                stroke={accent}
                strokeLinecap="round"
                strokeWidth="3"
              />
            </>
          )}
          {collection === "Nature" && (
            <>
              <Path
                d="M3 47 Q12 34 22 47 Q27 54 34 50 M6 56 Q12 49 19 56 Q26 63 35 58 M132 48 Q140 37 148 47 Q154 54 162 47 M131 58 Q140 50 147 57 Q152 62 159 56"
                stroke={accent}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <Path
                d="M11 65Q23 73 36 65 M129 65Q144 73 154 65"
                stroke={tone.light}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </>
          )}
          {collection === "Storybook" && (
            <>
              <Path
                d="M13 44 Q22 48 32 40 L32 60 Q22 67 13 61Z M152 44 Q143 48 133 40 L133 60 Q143 67 152 61Z"
                fill={tone.lift}
                stroke={accent}
                strokeWidth="1.3"
              />
              <Path
                d="M15 39 Q28 40 31 52 Q23 46 15 46 Z M150 39 Q137 40 134 52 Q142 46 150 46 Z M22 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 Z M143 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 Z"
                fill={accent}
              />
              <Path
                d="M9 49 v15 Q23 71 33 63 M156 49 v15 Q142 71 132 63"
                stroke={accent}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </>
          )}
          {collection === "Dreams" && (
            <>
              <Path
                d="M31 30 a17 17 0 1 0 3 33 Q12 51 31 30 M142 27 l4 17 12 4 -12 4 -4 17 -4 -17 -7 -4 7 -4 Z M156 19 l1 6 5 1 -5 1 -1 6 -1 -6 -5 -1 5 -1 Z"
                fill={accent}
              />
              <Path d="M22 46l3-9 3 9 5 2-5 2-3 9-3-9-5-2z" fill={tone.light} />
            </>
          )}
        </Svg>
      </View>
    );
  return (
    <View pointerEvents="none" accessible={false} style={{ position: "absolute", width, height: diameter }}>
      <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
        <Path d="M82.5 4 A46 46 0 1 1 82.49 4" stroke={accent} strokeWidth="1.25" />
        <Path d="M82.5 8 A42 42 0 1 1 82.49 8" stroke={tone.light} strokeWidth="3" />
        <Path
          d="M39 62 Q38 83 63 94 Q44 90 29 76 L37 79 Q21 71 16 58 L27 64 Q11 47 5 26 Q21 43 34 44 Z M126 62 Q127 83 102 94 Q121 90 136 76 L128 79 Q144 71 149 58 L138 64 Q154 47 160 26 Q144 43 131 44 Z"
          fill={tone.lift}
          stroke={accent}
          strokeWidth=".8"
        />
        <Path
          d="M5 26 Q19 39 34 44 L35 53 Q17 45 5 26 M15 49 Q26 57 36 58 L39 67 Q23 60 15 49 M23 67 Q34 72 41 73 L48 82 Q32 77 23 67 M160 26 Q146 39 131 44 L130 53 Q148 45 160 26 M150 49 Q139 57 129 58 L126 67 Q142 60 150 49 M142 67 Q131 72 124 73 L117 82 Q133 77 142 67"
          fill={accent}
        />
        <Path
          d="M5 26 Q17 39 34 44 M160 26 Q148 39 131 44 M52 16 Q82 -7 113 16"
          stroke={tone.light}
          strokeWidth="1.5"
        />
        <Path
          d="M28 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M137 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M82.5 89 L88 95 82.5 100 77 95 Z"
          fill={tone.light}
        />
      </Svg>
    </View>
  );
});
/** Quiet view retains the simple join target, without the illustrated chair. */
const QuietMicSlot = memo(function QuietMicSlot({
  diameter,
  waiting,
  locked,
}: {
  diameter: number;
  waiting: boolean;
  locked: boolean;
}) {
  const tone = useRoomTone();
  const circleSize = diameter - 18;
  return (
    <LinearGradient
      pointerEvents="none"
      accessible={false}
      colors={
        locked
          ? [tone.panel + "DB", tone.base + "F2"]
          : [tone.lift + "F5", tone.panel + "EB", tone.base + "F2"]
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        position: "absolute",
        top: 9,
        left: 9,
        width: circleSize,
        height: circleSize,
        borderRadius: circleSize / 2,
        borderWidth: 1,
        borderStyle: "solid",
        borderColor: waiting ? tone.accent : locked ? tone.edge : tone.accent + "92",
        borderTopColor: locked ? tone.edge : tone.light + "D9",
        borderBottomColor: waiting ? tone.accent : tone.edge,
      }}
    />
  );
});
// Use a solid disc and a different silhouette for each state. Photos, busy
// artwork and dark earned frames should never be the icon's background.
const MicrophoneStatus = memo(function MicrophoneStatus({
  number,
  host,
  size,
  state,
}: {
  number: number;
  host: boolean;
  size: number;
  state: "muted" | "restricted" | "on" | "speaking";
}) {
  const tone = useRoomTone();
  const diameter = host ? (size >= 60 ? 28 : 25) : size >= 44 ? 23 : 21;
  const muted = state === "muted" || state === "restricted";
  const Icon = muted ? MicOff : state === "speaking" ? AudioLines : Mic;
  const backgroundColor =
    state === "speaking" ? tone.talk : state === "restricted" ? "#9A2143" : muted ? "#FFE2E5" : tone.accent;
  const ink = state === "restricted" ? "#FFFFFF" : muted ? "#861638" : tone.onAccent;
  return (
    <View
      testID={`room-seat-mic-${number}-${state}`}
      pointerEvents="none"
      accessible={false}
      style={[
        s.micState,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor,
          borderColor: tone.base,
        },
      ]}
    >
      <Icon color={ink} accent={ink} size={diameter - 6} strokeWidth={muted ? 2.85 : 2.5} />
    </View>
  );
});

const MicSeat = memo(function MicSeat({
  person,
  number,
  host,
  locked,
  invited,
  requested,
  frame,
  volume,
  muted,
  restricted,
  quiet,
  onPerson,
  onSeat,
  columns,
  size,
  featured = false,
  collection,
}: {
  collection: RoomStyle;
  columns: number;
  size: number;
  featured?: boolean;
  person?: RoomPerson;
  number: number;
  host?: boolean;
  locked: boolean;
  invited?: boolean;
  requested?: boolean;
  frame?: string;
  volume: number;
  muted: boolean;
  restricted: boolean;
  quiet: boolean;
  onPerson: (person: RoomPerson) => void;
  onSeat: (seat: number) => void;
}) {
  const tone = useRoomTone();
  const { accent } = tone;
  const [pressed, setPressed] = useState(false);
  const name = person?.profiles.display_name,
    admin = person && ["cohost", "moderator"].includes(person.room_role);
  // The shared frame adds 24dp to its size prop. Reserve a square +20dp
  // viewport here and let its existing portrait context resolve the opening.
  const frameSize = size - 4;
  const diameter = size + 20;
  const guestNumber = number - 1;
  const reconnecting = !!(person?.last_seen_at && Date.now() - Date.parse(person.last_seen_at) > 25000);
  const speaking = !!person && !muted && !restricted && !reconnecting && volume > 0;
  const vipTier = frame && /^membership_vip_([1-8])_frame$/.exec(frame)?.[1];
  const status = restricted ? "restricted" : muted ? "muted" : speaking ? "speaking" : "on";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        person
          ? `${name}, ${host ? "Host microphone" : admin ? "admin" : microphoneLabel(number)}, ${restricted ? "muted by moderation" : muted ? "muted" : "microphone on"}${person.profiles.level ? `, level ${person.profiles.level}` : ""}${reconnecting ? ", reconnecting" : speaking ? ", speaking" : ""}${vipTier ? ", VIP " + vipTier + " frame" : ""}`
          : `${microphoneLabel(number)}, ${locked ? "locked" : invited ? "invited" : requested ? "requested" : "empty"}`
      }
      accessibilityHint={
        person
          ? "Open member profile and microphone controls"
          : locked
            ? "Open seat controls"
            : "Ask to join the conversation on this microphone"
      }
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => (person ? onPerson(person) : onSeat(number))}
      onLongPress={() => onSeat(number)}
      testID={`room-mic-seat-${number}`}
      style={[
        s.seat,
        { width: `${100 / columns}%`, minHeight: size + (featured ? 20 : 37) },
        featured && s.featuredSeat,
        pressed && { opacity: 0.75 },
      ]}
    >
      <View
        testID={`room-seat-art-${number}`}
        style={{
          height: diameter,
          width: diameter,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {featured && person && !frame && !quiet ? (
          <HostCrest diameter={diameter} collection={collection} />
        ) : null}
        {person && !quiet && !frame && !restricted && !muted && !reconnecting ? (
          <SpeakingIndicator key={person.user_id} size={size + 12} volume={volume} />
        ) : null}
        {person ? (
          <>
            {frame ? (
              <AnimatedSeatFrame motionEnabled={!quiet} variant={resolveFrameVariant(frame)} size={frameSize} speaking={speaking}>
                <Avatar
                  name={name!}
                  uri={person.profiles.avatar_url}
                  size={size}
                  role={person.profiles.role}
                />
              </AnimatedSeatFrame>
            ) : (
              <View
                testID={`room-seat-portrait-rim-${number}`}
                style={[
                  s.portraitRim,
                  {
                    width: size + 6,
                    height: size + 6,
                    borderRadius: (size + 6) / 2,
                    borderColor: speaking ? tone.talk : host ? accent : tone.light + "CB",
                    backgroundColor: tone.base + "C9",
                  },
                ]}
              >
                <Avatar
                  name={name!}
                  uri={person.profiles.avatar_url}
                  size={size}
                  role={person.profiles.role}
                />
              </View>
            )}
            <MicrophoneStatus number={number} size={size} host={!!host} state={status} />
            {!quiet && <SeatReaction user={person.user_id} diameter={diameter} host={!!host} />}
          </>
        ) : (
          <>
            <View
              pointerEvents="none"
              accessible={false}
              style={{ width: diameter, height: diameter, alignItems: "center", justifyContent: "center" }}
            >
              {quiet ? (
                <QuietMicSlot diameter={diameter} waiting={!locked && !!(invited || requested)} locked={locked} />
              ) : (
                <LoungeChair size={size + 5} accent={locked ? "#CED0DC" : accent} locked={locked} />
              )}
              {locked ? (
                <View
                  style={quiet ? undefined : [s.lockBadge, { borderColor: tone.muted, backgroundColor: tone.base }]}
                >
                  <LockKeyhole color={tone.muted} size={quiet ? Math.max(18, size * 0.44) : 14} />
                </View>
              ) : quiet ? (
                <JoinSeat color={tone.light} accent={accent} size={Math.max(22, size * 0.56)} strokeWidth={2.5} />
              ) : null}
            </View>
            {!locked && (invited || requested) ? (
              <View
                pointerEvents="none"
                accessible={false}
                style={[s.pendingMarker, { backgroundColor: accent, borderColor: tone.base }]}
              >
                {invited ? (
                  <Hourglass color={tone.onAccent} size={12} />
                ) : (
                  <Hand color={tone.onAccent} size={12} />
                )}
              </View>
            ) : null}
          </>
        )}
      </View>
      <View
        testID={`room-seat-identity-${number}`}
        style={[
          s.identity,
          featured && s.featuredIdentity,
          {
            backgroundColor: tone.base + (speaking ? "E8" : "C9"),
            paddingHorizontal: featured ? 8 : 5,
          },
        ]}
      >
        {featured && host ? (
          <View style={s.hostByline}>
            <Crown size={13} color={accent} />
            <Text style={[s.roleText, { color: accent }]} numberOfLines={1}>
              Host
            </Text>
            {reconnecting ? <Hourglass size={12} color={accent} /> : null}
          </View>
        ) : admin ? (
          <Shield size={12} color={tone.light} />
        ) : null}
        <Text
          numberOfLines={1}
          ellipsizeMode={person ? "tail" : "middle"}
          style={[
            s.name,
            !person && s.emptyName,
            featured && s.featuredName,
            { color: speaking ? tone.talk : person ? tone.text : tone.light, textShadowColor: tone.base },
          ]}
        >
          {name ??
            (locked
              ? `Locked · ${guestNumber}`
              : invited
                ? `Invited · ${guestNumber}`
                : requested
                  ? `Requested · ${guestNumber}`
                  : guestNumber)}
        </Text>
        {!featured && reconnecting ? <Hourglass size={11} color={accent} /> : null}
      </View>
    </Pressable>
  );
});
type SeatFrame = { sku: string; until: number };
type SeatFrames = Record<string, SeatFrame>;

// Share one subscription, one fallback poll and one expiry deadline across
// the whole stage. Never infer a frame from a person's title or level.
function useEquippedFrames(room: string, ids: string) {
  const [inventory, setInventory] = useState<{ room: string; frames: SeatFrames }>();
  const channelNumber = useRef(0);
  useEffect(() => {
    if (!ids) {
      setInventory(undefined);
      return;
    }
    const users = ids.split(",");
    let active = true;
    let pending: AbortController | undefined;
    let dirty = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    function publish(frames: SeatFrames) {
      if (!active) return;
      clearTimeout(expiry);
      const now = Date.now();
      const next: SeatFrames = {};
      let nearest = Infinity;
      for (const [user, frame] of Object.entries(frames)) {
        if (frame.until <= now) continue;
        next[user] = frame;
        nearest = Math.min(nearest, frame.until);
      }
      // A scheduled expiry also runs if the network is down or the next
      // request is slow. Clamp the delay to the native timer range.
      if (Number.isFinite(nearest))
        expiry = setTimeout(() => publish(next), Math.min(nearest - now, 2147483647));
      setInventory((old) =>
        old?.room === room &&
        Object.keys(old.frames).length === Object.keys(next).length &&
        Object.entries(next).every(
          ([user, frame]) => old.frames[user]?.sku === frame.sku && old.frames[user]?.until === frame.until,
        )
          ? old
          : { room, frames: next },
      );
    }
    async function load() {
      if (!active) return;
      if (pending) {
        dirty = true;
        return;
      }
      const request = new AbortController();
      pending = request;
      deadline = setTimeout(() => request.abort(), 15000);
      try {
        const { data, error } = await supabase
          .from("user_cosmetics")
          .select("user_id,expires_at,cosmetics!inner(type,sku,active)")
          .eq("equipped", true)
          .eq("cosmetics.type", "frame")
          .eq("cosmetics.active", true)
          .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
          .in("user_id", users)
          .abortSignal(request.signal);
        if (!active || dirty) return;
        const next: SeatFrames = {};
        if (!error && !request.signal.aborted)
          for (const row of data ?? []) {
            const item = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
            if (
              !users.includes(row.user_id) ||
              item?.type !== "frame" ||
              item.active === false ||
              typeof item.sku !== "string" ||
              !item.sku.trim()
            )
              continue;
            const until = row.expires_at === null ? Infinity : Date.parse(row.expires_at);
            if (until > Date.now()) next[row.user_id] = { sku: item.sku, until };
          }
        publish(next);
      } catch {
        // Decoration reads never interfere with speaking or moderation.
        if (active && !dirty) publish({});
      } finally {
        clearTimeout(deadline);
        pending = undefined;
        if (active && dirty) {
          dirty = false;
          void load();
        }
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!pending) void load();
    }, 30000);
    const channel = supabase
      .channel("room-seat-cosmetics:" + room + ":" + ++channelNumber.current)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_cosmetics", filter: "user_id=in.(" + ids + ")" },
        () => void load(),
      )
      .subscribe();
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(deadline);
      clearTimeout(expiry);
      pending?.abort();
      void supabase.removeChannel(channel);
    };
  }, [room, ids]);

  return ids && inventory?.room === room ? inventory.frames : undefined;
}

export const MicSeatGrid = memo(function MicSeatGrid({
  snapshot,
  viewerId,
  onPerson,
  onSeat,
  onInvite,
  collection = "Palace",
  quiet = false,
  visible = true,
}: {
  visible?: boolean;
  collection?: RoomStyle;
  quiet?: boolean;
  onInvite?: () => void;
  snapshot: RoomSnapshot;
  viewerId?: string;
  onPerson: (p: RoomPerson) => void;
  onSeat: (n: number) => void;
}) {
  const { width, height = 800, fontScale = 1 } = useWindowDimensions();
  const tone = useRoomTone();
  const { accent } = tone;
  const minimal = quiet || tone.key === "quiet";
  const requestedCount = Number(snapshot.room.seat_count ?? 9);
  const count = Number.isInteger(requestedCount) ? Math.max(1, Math.min(16, requestedCount)) : 9;
  // Three rows for larger rooms, if each member still has at least 67dp.
  // Never create additional microphones to fill the last row.
  const columns = width < 300 || fontScale >= 1.7 ? 3 : count >= 14 && width >= 360 && fontScale < 1.25 ? 5 : 4;
  const compact = height < 720 && fontScale < 1.4;
  const manySeats = count > 9;
  const portraitLimit = manySeats ? (compact ? 32 : 40) : compact ? 38 : 49;
  // Reserve 20dp for the frame and 6dp of padding inside each guest target.
  const avatarSize = Math.max(24, Math.min(portraitLimit, (width - 24) / columns - 26));
  const hostSize = compact ? 50 : manySeats ? 58 : 64;
  // Server seat 1 remains reserved for the host even while the host is away.
  // Keep actual server IDs for every control and move operation.
  const hostSeat = snapshot.members.find(
    (m) =>
      m.user_id === snapshot.room.created_by &&
      Number.isInteger(m.seat_number) &&
      m.seat_number! >= 1 &&
      m.seat_number! <= count,
  )?.seat_number;
  const guestSeats = Array.from({ length: count - 1 }, (_, i) => i + 2).filter((n) => n !== hostSeat);
  // Voice level changes rerender this grid frequently. Only reindex the
  // audience when membership actually changes, preserving server seat IDs.
  const seated = useMemo(() => {
    const result = new Map<number, RoomPerson>();
    for (const person of snapshot.members) {
      const n = person.seat_number;
      if (n != null && !result.has(n)) result.set(n, person);
    }
    return result;
  }, [snapshot.members]);
  const showOccupancy = !!onInvite && !minimal && width >= 360 && fontScale < 1.25;
  const onMic = showOccupancy
    ? guestSeats.filter((n) => seated.has(n)).length + (hostSeat == null ? 0 : 1)
    : 0;
  const voice = useRoomVoice();
  const ids = useMemo(
    () =>
      minimal
        ? ""
        : snapshot.members
            .filter((m) => m.seat_number !== null)
            .map((m) => m.user_id)
            .sort()
            .join(","),
    [minimal, snapshot.members],
  );
  // Re-read equipped items on return from the bag, even when live equipment updates are off.
  const frames = useEquippedFrames(snapshot.room.id, visible ? ids : "");
  const seat = (n: number, featured = false) => {
    const person = seated.get(n),
      host = person?.user_id === snapshot.room.created_by,
      state = snapshot.seats.find((s) => s.seat_number === n);
    // Both voice engines report active IDs. A cached level alone can outlast a speaker.
    const frame = person && !minimal ? frames?.[person.user_id] : undefined;
    const publicId = Number(person?.profiles.public_id);
    const connected = voice.joined && voice.network !== "connecting" && voice.network !== "offline";
    const active = connected && voice.activeSpeakerUids.includes(publicId);
    const ownSeat = !!viewerId && person?.user_id === viewerId;
    // The local microphone may already be silenced while a snapshot is
    // pending. An active speaker sample must never override a server mute.
    const muted = !!(
      person?.mic_muted ||
      (ownSeat && (!connected || voice.muted || voice.isPublisher === false || snapshot.me?.micMuted))
    );
    const restricted = !!(
      person?.moderation_muted ||
      state?.muted_by_host ||
      (!host && snapshot.settings?.mute_all) ||
      (ownSeat && (snapshot.me?.moderationMuted || snapshot.me?.micRestricted))
    );
    return (
      <MicSeat
        key={n}
        collection={collection}
        columns={featured ? 1 : columns}
        size={featured ? Math.max(avatarSize, Math.min(hostSize, width - 80)) : avatarSize}
        featured={featured}
        person={person}
        number={n}
        host={host}
        locked={!!state?.locked}
        invited={snapshot.invites.some((i) => i.seat_number === n)}
        requested={snapshot.requests.some((r) => r.preferred_seat === n)}
        quiet={minimal}
        frame={frame && frame.until > Date.now() ? frame.sku : undefined}
        volume={active ? Math.max(12, voice.speakerVolumes[publicId] ?? 0) : 0}
        muted={muted}
        restricted={restricted}
        onPerson={onPerson}
        onSeat={onSeat}
      />
    );
  };
  return (
    <View testID="room-mic-stage" style={s.stage}>
      {hostSeat != null ? (
        <View testID="room-host-position" style={s.hostPosition}>
          <View style={{ width: width >= 336 && fontScale < 1.4 ? "40%" : "100%" }}>
            {seat(hostSeat, true)}
          </View>
          {showOccupancy ? (
            <View
              testID="room-occupied-mics"
              accessible
              accessibilityLabel={onMic + (onMic === 1 ? " occupied microphone" : " occupied microphones")}
              pointerEvents="none"
              style={[s.occupancy, { backgroundColor: tone.base + "C9" }]}
            >
              <Mic size={14} color={tone.light} />
              <Text style={[s.occupancyText, { color: tone.text }]} numberOfLines={1}>
                {onMic + " on mic"}
              </Text>
            </View>
          ) : null}
          {onInvite ? (
            <Pressable
              testID="room-invite"
              accessibilityRole="button"
              accessibilityLabel="Invite friends to this room"
              style={({ pressed }) => [s.invite, { opacity: pressed ? 0.7 : 1 }]}
              onPress={onInvite}
            >
              <View
                style={[s.invitePill, { backgroundColor: tone.panel + "EB", borderColor: accent + "87" }]}
              >
                <Send size={15} color={accent} />
                <Text style={[s.inviteText, { color: accent }]} numberOfLines={1}>
                  Invite
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View testID="room-guest-seats" style={s.grid}>
        {guestSeats.map((n) => seat(n))}
      </View>
    </View>
  );
});
const s = StyleSheet.create({
  stage: { paddingTop: 6, paddingHorizontal: 12, paddingBottom: 5 },
  hostPosition: {
    width: "100%",
    alignItems: "center",
    marginBottom: 4,
    justifyContent: "center",
  },
  occupancy: {
    position: "absolute",
    left: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 16,
    minHeight: 29,
    maxWidth: "29%",
    paddingHorizontal: 9,
  },
  occupancyText: { fontSize: 12, fontWeight: "600", flexShrink: 1 },
  invite: {
    position: "absolute",
    right: 0,
    width: "29%",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  invitePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 31,
  },
  inviteText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  seat: {
    width: "25%",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 3,
    paddingBottom: 0,
  },
  featuredSeat: { flexDirection: "column", alignItems: "center", paddingHorizontal: 0 },
  hostByline: { flexDirection: "row", alignItems: "center", gap: 4 },
  portraitRim: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  identity: {
    maxWidth: "100%",
    minHeight: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 1,
    paddingVertical: 1,
    borderRadius: 12,
    marginTop: 0,
  },
  featuredIdentity: { maxWidth: "100%", minHeight: 21, flexDirection: "row", alignItems: "center", gap: 5 },
  name: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: "600",
    maxWidth: "100%",
    flexShrink: 1,
    minWidth: 0,
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  emptyName: { fontSize: 12, fontWeight: "600" },
  featuredName: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
  lockBadge: {
    position: "absolute",
    right: 3,
    bottom: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pendingMarker: {
    position: "absolute",
    right: 4,
    top: 6,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  micState: {
    position: "absolute",
    zIndex: 4,
    bottom: 3,
    right: 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  roleText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    flexShrink: 0,
    textShadowColor: "#0B0C1F",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});
