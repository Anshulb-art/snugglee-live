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
  AudioLines,
  JoinSeat,
  Crown,
  Hand,
  LockKeyhole,
  MicOff,
  Shield,
  Hourglass,
} from "../components/VoiceIcons";
import { LinearGradient } from "expo-linear-gradient";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { supabase } from "../services/supabase";
import { RoomPerson, RoomSnapshot } from "./api";
import { useRoomVoice } from "./LiveRoomProvider";
import { microphoneLabel } from "./microphoneLabels";
const speakingColor = "#79F2D2";

export function SpeakingIndicator({ volume, size }: { volume: number; size: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduce(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      active = false;
      sub.remove();
    };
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
        borderColor: speakingColor,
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
/** One quiet circular join target keeps the room focused on its people. */
const EmptyMicSlot = memo(function EmptyMicSlot({
  diameter,
  waiting,
  locked,
}: {
  diameter: number;
  waiting: boolean;
  locked: boolean;
}) {
  const circleSize = diameter - 18;
  return (
    <LinearGradient
      pointerEvents="none"
      accessible={false}
      colors={locked ? ["#100F2599", "#160F2980"] : ["#EEE6FF28", "#3B3B6559"]}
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
        borderStyle: waiting || locked ? "solid" : "dashed",
        borderColor: waiting ? "#EBCFAEDD" : locked ? "#CDBBDC45" : "#ECE8FFA1",
      }}
    />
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
  onPerson,
  onSeat,
  columns,
  size,
  featured = false,
  available,
}: {
  columns: number;
  size: number;
  featured?: boolean;
  available?: number;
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
  const speaking = !!person && !muted && !reconnecting && volume > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        person
          ? `${name}, ${host ? "Host microphone" : admin ? "admin" : microphoneLabel(number)}, ${muted ? "muted" : "microphone on"}${person.profiles.level ? `, level ${person.profiles.level}` : ""}${reconnecting ? ", reconnecting" : speaking ? ", speaking" : ""}`
          : `${microphoneLabel(number)}, ${locked ? "locked" : invited ? "invited" : requested ? "requested" : "empty"}`
      }
      accessibilityHint={
        person
          ? "Open member profile and microphone controls"
          : locked
            ? "Open seat controls"
            : "Ask to join the conversation on this microphone"
      }
      onPress={() => (person ? onPerson(person) : onSeat(number))}
      onLongPress={() => onSeat(number)}
      testID={`room-mic-seat-${number}`}
      style={[
        s.seat,
        { width: `${100 / columns}%`, minHeight: size + (featured ? 20 : 37) },
        featured && s.featuredSeat,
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
        {!person ? (
          <EmptyMicSlot diameter={diameter} waiting={!locked && !!(invited || requested)} locked={locked} />
        ) : null}
        <SpeakingIndicator size={size + 12} volume={speaking ? volume : 0} />
        {person ? (
          <>
            {frame ? (
              <AnimatedSeatFrame variant={resolveFrameVariant(frame)} size={frameSize} speaking={speaking}>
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
                    borderColor: host ? "#F3D9B18C" : "#F1CCE078",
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
            {muted ? (
              <View style={s.micState}>
                <MicOff size={12} color={person.moderation_muted ? "#FFB7CF" : "#E8E0FF"} />
              </View>
            ) : speaking ? (
              <View style={[s.micState, s.speaking]} pointerEvents="none" accessible={false}>
                <AudioLines size={13} strokeWidth={2.5} color="#201938" />
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View
              pointerEvents="none"
              accessible={false}
              style={{ width: diameter, height: diameter, alignItems: "center", justifyContent: "center" }}
            >
              {locked ? (
                <LockKeyhole color="#C8C7DB" size={size * 0.43} />
              ) : (
                <JoinSeat
                  color="#FFF7FC"
                  accent="#D2C6FC"
                  size={Math.max(23, size * 0.54)}
                  strokeWidth={2.2}
                />
              )}
            </View>
            {!locked && (invited || requested) ? (
              <View pointerEvents="none" accessible={false} style={s.pendingMarker}>
                {invited ? <Hourglass color="#EBCFAE" size={12} /> : <Hand color="#EBCFAE" size={12} />}
              </View>
            ) : null}
          </>
        )}
      </View>
      <View testID={`room-seat-identity-${number}`} style={[s.identity, featured && s.featuredIdentity]}>
        {featured && host ? (
          <View style={s.hostByline}>
            <Crown size={13} color="#FFDA97" />
            <Text style={s.roleText} numberOfLines={1}>
              Host
            </Text>
            {reconnecting ? <Hourglass size={12} color="#FFE2A3" /> : null}
          </View>
        ) : admin ? (
          <Shield size={12} color="#DACBFF" />
        ) : null}
        <Text numberOfLines={1} style={[s.name, !person && s.emptyName, featured && s.featuredName]}>
          {name ??
            (locked
              ? `Locked · ${guestNumber}`
              : invited
                ? `Invited · ${guestNumber}`
                : requested
                  ? `Requested · ${guestNumber}`
                  : guestNumber)}
        </Text>
        {!featured && reconnecting ? <Hourglass size={11} color="#FFE2A3" /> : null}
      </View>
      {featured && available != null ? (
        <View style={s.availability} testID="room-open-count" pointerEvents="none">
          <View style={[s.dot, { backgroundColor: available > 0 ? "#81EFD2" : "#C5BBD4" }]} />
          <Text style={s.availabilityText} numberOfLines={1}>
            {available ? available + (available === 1 ? " open mic" : " open mics") : "Full stage"}
          </Text>
        </View>
      ) : null}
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
  const avatarSize = Math.max(24, Math.min(compact ? 38 : 49, (width - 24) / columns - 26));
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
  // An invitation, lock or pending request is not an available mic.
  const available = guestSeats.filter(
    (n) =>
      !snapshot.members.some((m) => m.seat_number === n) &&
      !snapshot.seats.some((s) => s.seat_number === n && s.locked) &&
      !snapshot.invites.some((i) => i.seat_number === n) &&
      !snapshot.requests.some((r) => r.preferred_seat === n),
  ).length;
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
          const item: any = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
          if (item?.type === "frame") next[row.user_id] = item.sku;
        }
        setFrames(next);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 30000);
    const channel = supabase
      .channel("room-seat-cosmetics:" + snapshot.room.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_cosmetics", filter: "user_id=in.(" + ids + ")" },
        () => void load(),
      )
      .subscribe();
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
    // Both voice engines report active IDs. A cached level alone can outlast a speaker.
    const publicId = Number(person?.profiles.public_id);
    const active =
      voice.joined &&
      voice.network !== "connecting" &&
      voice.network !== "offline" &&
      voice.activeSpeakerUids.includes(publicId);
    return (
      <MicSeat
        key={n}
        columns={featured ? 1 : columns}
        size={featured ? Math.max(avatarSize, Math.min(compact ? 46 : 58, width - 80)) : avatarSize}
        featured={featured}
        available={featured && width >= 336 && fontScale < 1.4 && count > 1 ? available : undefined}
        person={person}
        number={n}
        host={host}
        locked={!!state?.locked}
        invited={snapshot.invites.some((i) => i.seat_number === n)}
        requested={snapshot.requests.some((r) => r.preferred_seat === n)}
        frame={person ? frames[person.user_id] : undefined}
        volume={active ? Math.max(12, voice.speakerVolumes[publicId] ?? 0) : 0}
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
      {hostSeat != null ? (
        <View testID="room-host-position" style={s.hostPosition}>
          {seat(hostSeat, true)}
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
    marginBottom: 6,
    backgroundColor: "#19182D91",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#EBD3CF25",
  },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  seat: {
    width: "25%",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 3,
    paddingBottom: 0,
  },
  featuredSeat: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, gap: 5 },
  hostByline: { flexDirection: "row", alignItems: "center", gap: 4 },
  availability: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 31,
    marginRight: 6,
    borderRadius: 17,
    backgroundColor: "#100D2299",
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  availabilityText: { color: "#F3EEFF", fontSize: 12, fontWeight: "500" },
  portraitRim: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    backgroundColor: "#FFF0F60A",
  },
  identity: {
    maxWidth: "100%",
    minHeight: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 1,
    marginTop: 0,
  },
  featuredIdentity: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    flexDirection: "column",
    gap: 2,
    paddingVertical: 6,
  },
  name: {
    color: "#FFFFFF",
    fontSize: 13,
    lineHeight: 16,
    fontWeight: "600",
    maxWidth: "100%",
    flexShrink: 1,
    minWidth: 0,
    textShadowColor: "#0B0C1FF0",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  emptyName: { color: "#EEE9FF", fontSize: 11, fontWeight: "500" },
  featuredName: { fontSize: 18, lineHeight: 23, fontWeight: "700" },
  pendingMarker: {
    position: "absolute",
    right: 4,
    top: 6,
    width: 17,
    height: 17,
    borderRadius: 10,
    backgroundColor: "#35243F",
    borderWidth: 1,
    borderColor: "#EBCFAE3D",
    alignItems: "center",
    justifyContent: "center",
  },
  micState: {
    position: "absolute",
    bottom: 6,
    right: 6,
    width: 19,
    height: 19,
    backgroundColor: "#201938",
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#DACBFF80",
  },
  speaking: { backgroundColor: speakingColor, borderColor: "#201938" },
  roleText: {
    color: "#FFE2A3",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    flexShrink: 0,
    textShadowColor: "#0B0C1F",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});
