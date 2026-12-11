import React, { memo, useEffect, useRef, useState } from "react";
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
  Plus,
  Crown,
  Hand,
  LockKeyhole,
  MicOff,
  Shield,
  Hourglass,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Avatar } from "../components/Avatar";
import {
  AnimatedSeatFrame,
  resolveFrameVariant,
} from "../components/AvatarFrame";
import { supabase } from "../services/supabase";
import { RoomPerson, RoomSnapshot } from "./api";
import { useRoomVoice } from "./LiveRoomProvider";
import { microphoneLabel } from "./microphoneLabels";
export function SpeakingIndicator({
  volume,
  size,
}: {
  volume: number;
  size: number;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduce(value);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => { active = false; sub.remove(); };
  }, []);
  useEffect(() => {
    Animated.timing(progress, {
      toValue: Math.min(1, volume / 150),
      duration: 220,
      useNativeDriver: true,
      isInteraction: false,
    }).start();
  }, [volume, progress]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: "#F2BBD8",
        opacity: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 0.85],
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
/** One quiet circular join target keeps the room focused on its people. */
const EmptyMicSlot = memo(function EmptyMicSlot({ diameter, waiting, locked }: {
  diameter: number;
  waiting: boolean;
  locked: boolean;
}) {
  const circleSize = diameter - 20;
  return <LinearGradient
    pointerEvents="none"
    accessible={false}
    colors={locked ? ["#F2E8FB08", "#C2AAD808"] : ["#F4EAFB17", "#DDD1F21A"]}
    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    style={{ position: "absolute", top: 10, left: 10, width: circleSize, height: circleSize, borderRadius: circleSize / 2, borderWidth: 1, borderColor: waiting ? "#EBCFAE8C" : locked ? "#CDBBDC26" : "#F1E5F233" }}
  />;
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
  onPerson,
  onSeat,
  columns,
  size,
  featured = false,
}: {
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
  onPerson: (person: RoomPerson) => void;
  onSeat: (seat: number) => void;
}) {
  const name = person?.profiles.display_name,
    admin = person && ["cohost", "moderator"].includes(person.room_role);
  // The shared frame adds 24dp to its size prop. Reserve a square +20dp
  // viewport here and let its existing portrait context resolve the opening.
  const frameSize = size - 4;
  const diameter = size + 20;
  const guestNumber = number - 1;
  const reconnecting = !!(person?.last_seen_at && Date.now() - Date.parse(person.last_seen_at) > 25000);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        person
          ? `${name}, ${host ? "Host microphone" : admin ? "admin" : microphoneLabel(number)}, ${muted ? "muted" : "microphone on"}${person.profiles.level ? `, level ${person.profiles.level}` : ""}${reconnecting ? ", reconnecting" : ""}`
          : `${microphoneLabel(number)}, ${locked ? "locked" : invited ? "invited" : requested ? "requested" : "empty"}`
      }
      accessibilityHint={person
        ? "Open member profile and microphone controls"
        : locked
          ? "Open seat controls"
          : "Ask to join the conversation on this microphone"}
      onPress={() => (person ? onPerson(person) : onSeat(number))}
      onLongPress={() => onSeat(number)}
      testID={`room-mic-seat-${number}`}
      style={[s.seat, { width: `${100 / columns}%`, minHeight: size + (featured ? 36 : 34) }, featured && s.featuredSeat]}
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
        {!person ? <EmptyMicSlot diameter={diameter} waiting={!locked && !!(invited || requested)} locked={locked} /> : null}
        <SpeakingIndicator size={size + 12} volume={muted ? 0 : volume} />
        {person ? (
          <>
            {frame ? (
              <AnimatedSeatFrame
                variant={resolveFrameVariant(frame)}
                size={frameSize}
                speaking={volume > 12 && !muted}
              >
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
                style={[s.portraitRim, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, borderColor: host ? "#F3D9B18C" : "#F1CCE078" }]}
              >
                <Avatar
                  name={name!}
                  uri={person.profiles.avatar_url}
                  size={size}
                  role={person.profiles.role}
                />
              </View>
            )}
            {muted ? (
              <View style={s.mute}>
                <MicOff
                  size={11}
                  color={person.moderation_muted ? "#F59ABD" : "#C9B9FF"}
                />
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View pointerEvents="none" accessible={false} style={{ width: diameter, height: diameter, alignItems: "center", justifyContent: "center" }}>
              <Plus color={locked ? "#A69AB8" : "#F7E8F3"} size={Math.max(22, size * .52)} strokeWidth={1.6} />
            </View>
            {locked || invited || requested ? <View pointerEvents="none" accessible={false} style={[s.pendingMarker, locked && s.lockMarker]}>
              {locked ? <LockKeyhole color="#CBBED6" size={12} /> : invited ? <Hourglass color="#EBCFAE" size={12} /> : <Hand color="#EBCFAE" size={12} />}
            </View> : null}
          </>
        )}
      </View>
      <View testID={`room-seat-identity-${number}`} style={[s.identity, featured && s.featuredIdentity]}>
        {host ? <Crown size={10} color="#E8D5A7" /> : admin ? <Shield size={10} color="#C9B9FF" /> : null}
        <Text numberOfLines={1} style={[s.name, !person && s.emptyName, featured && s.featuredName]}>{name ?? (locked ? `Locked · ${guestNumber}` : invited ? `Invited · ${guestNumber}` : requested ? `Requested · ${guestNumber}` : guestNumber)}</Text>
        {reconnecting ? <Hourglass size={10} color="#E8D5A7" /> : host ? <Text numberOfLines={1} style={[s.roleText, { color: "#E8D5A7" }]}>Host</Text> : null}
      </View>
    </Pressable>
  );
});
export const MicSeatGrid = memo(function MicSeatGrid({
  snapshot,
  onPerson,
  onSeat,
}: {
  snapshot: RoomSnapshot;
  onPerson: (p: RoomPerson) => void;
  onSeat: (n: number) => void;
}) {
  const { width, height = 800, fontScale = 1 } = useWindowDimensions();
  const requestedCount = Number(snapshot.room.seat_count ?? 9);
  const count = Number.isInteger(requestedCount) ? Math.max(1, Math.min(16, requestedCount)) : 9;
  const columns = width < 300 || fontScale >= 1.7 ? 3 : 4;
  // Leave room for the frame/speaking ring plus the seat's horizontal padding.
  const compact = height < 720 && fontScale < 1.4;
  const avatarSize = Math.max(24, Math.min(compact ? 38 : 42, (width - 24) / columns - 26));
  // Server seat 1 remains reserved for the host even while the host is away.
  // Keep actual server IDs for every control and move operation.
  const hostSeat = snapshot.members.find((m) => m.user_id === snapshot.room.created_by &&
    Number.isInteger(m.seat_number) && m.seat_number! >= 1 && m.seat_number! <= count)?.seat_number;
  const guestSeats = Array.from({ length: count - 1 }, (_, i) => i + 2).filter((n) => n !== hostSeat);
  const voice = useRoomVoice(),
    [frames, setFrames] = useState<Record<string, string>>({});
  const ids = snapshot.members
    .filter((m) => m.seat_number !== null)
    .map((m) => m.user_id)
    .sort()
    .join(",");
  useEffect(() => {
    let active = true;
    if (!ids) {
      setFrames({});
      return;
    }
    const load = async () => {
      const { data, error } = await supabase
        .from("user_cosmetics")
        .select("user_id,cosmetics(type,sku)")
        .eq("equipped", true)
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
        .in("user_id", ids.split(","));
      if (active && !error) {
        const next: Record<string, string> = {};
        for (const row of data ?? []) {
          const item: any = Array.isArray(row.cosmetics)
            ? row.cosmetics[0]
            : row.cosmetics;
          if (item?.type === "frame") next[row.user_id] = item.sku;
        }
        setFrames(next);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 30000);
    const channel = supabase.channel("room-seat-cosmetics:" + snapshot.room.id).on("postgres_changes", { event: "*", schema: "public", table: "user_cosmetics", filter: "user_id=in.(" + ids + ")" }, () => void load()).subscribe();
    return () => {
      active = false;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [ids, snapshot.room.id]);
  const seat = (n: number, featured = false) => {
    const person = snapshot.members.find((m) => m.seat_number === n),
      host = person?.user_id === snapshot.room.created_by,
      state = snapshot.seats.find((s) => s.seat_number === n);
    return (
      <MicSeat
        key={n}
        columns={featured ? 1 : columns}
        size={featured ? Math.max(avatarSize, Math.min(compact ? 44 : 48, width - 80)) : avatarSize}
        featured={featured}
        person={person}
        number={n}
        host={host}
        locked={!!state?.locked}
        invited={snapshot.invites.some((i) => i.seat_number === n)}
        requested={snapshot.requests.some((r) => r.preferred_seat === n)}
        frame={person ? frames[person.user_id] : undefined}
        volume={
          person
            ? (voice.speakerVolumes[Number(person.profiles.public_id)] ?? 0)
            : 0
        }
        muted={
          !!(
            person?.mic_muted ||
            person?.moderation_muted ||
            state?.muted_by_host ||
            (!host && snapshot.settings?.mute_all)
          )
        }
        onPerson={onPerson}
        onSeat={onSeat}
      />
    );
  };
  return (
    <View testID="room-mic-stage" style={s.stage}>
      {hostSeat != null ? <View testID="room-host-position" style={s.hostPosition}>{seat(hostSeat, true)}</View> : null}
      <View testID="room-guest-seats" style={s.grid}>{guestSeats.map((n) => seat(n))}</View>
    </View>
  );
});
const s = StyleSheet.create({
  stage: { paddingTop: 2, paddingHorizontal: 12, paddingBottom: 2 },
  hostPosition: { width: "100%", alignItems: "center", marginBottom: 2 },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  seat: {
    width: "25%",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 3,
    paddingBottom: 0,
  },
  featuredSeat: { maxWidth: 190, alignSelf: "center", paddingBottom: 0 },
  portraitRim: { alignItems: "center", justifyContent: "center", borderWidth: 1, backgroundColor: "#FFF0F60A" },
  identity: { maxWidth: "100%", minHeight: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 1, marginTop: 0 },
  featuredIdentity: { minHeight: 16 },
  name: {
    color: "#FAF7FF",
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "500",
    maxWidth: "100%",
    flexShrink: 1,
    minWidth: 0,
    textShadowColor: "#0B0C1FBB",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  emptyName: { color: "#D6CBDFF2", fontSize: 10 },
  featuredName: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  pendingMarker: { position: "absolute", right: 4, top: 6, width: 17, height: 17, borderRadius: 10, backgroundColor: "#35243F", borderWidth: 1, borderColor: "#EBCFAE3D", alignItems: "center", justifyContent: "center" },
  lockMarker: { backgroundColor: "#241C32", borderColor: "#D8BED329" },
  mute: {
    position: "absolute",
    bottom: 6,
    right: 6,
    width: 17,
    height: 17,
    backgroundColor: "#2D1C36F2",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F0BBD34A",
  },
  roleText: { fontSize: 8, lineHeight: 11, fontWeight: "500", flexShrink: 0 },
});
