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
  Send,
  Crown,
  Hand,
  LockKeyhole,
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
const stylesByCollection: Record<RoomStyle, { accent: string; muted: string }> = {
  Palace: { accent: "#FFE1A8", muted: "#3F2937" },
  Storybook: { accent: "#FFE3B7", muted: "#492A27" },
  Music: { accent: "#FFBAEB", muted: "#2F1B55" },
  Nature: { accent: "#BAF8ED", muted: "#103640" },
  Dreams: { accent: "#E4D0FF", muted: "#2D2547" },
  Minimal: { accent: "#D6E6FF", muted: "#1D2838" },
};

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
  const { accent } = stylesByCollection[collection];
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
          {collection === "Music" && (
            <>
              <Path
                d="M7 47v6 m6-13v20 m6-32v44 m6-33v22 m6-17v12 M134 44v12 m6-19v26 m6-41v56 m6-43v30 m6-19v8"
                stroke="#71F3FF"
                strokeLinecap="round"
                strokeWidth="3"
              />
              <Path
                d="M19 48v24 M25 50v11 M13 46v14 M146 46v32 M152 53v12 M140 44v19"
                stroke="#FF72C2"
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
                stroke="#65DFC2"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </>
          )}
          {collection === "Storybook" && (
            <>
              <Path
                d="M13 44 Q22 48 32 40 L32 60 Q22 67 13 61Z M152 44 Q143 48 133 40 L133 60 Q143 67 152 61Z"
                fill="#C67A48"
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
              <Path d="M22 46l3-9 3 9 5 2-5 2-3 9-3-9-5-2z" fill="#FCF5D6" />
            </>
          )}
        </Svg>
      </View>
    );
  return (
    <View pointerEvents="none" accessible={false} style={{ position: "absolute", width, height: diameter }}>
      <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
        <Path d="M82.5 4 A46 46 0 1 1 82.49 4" stroke="#F3C574" strokeWidth="1.25" />
        <Path d="M82.5 8 A42 42 0 1 1 82.49 8" stroke="#FFE4A3" strokeWidth="3" />
        <Path
          d="M39 62 Q38 83 63 94 Q44 90 29 76 L37 79 Q21 71 16 58 L27 64 Q11 47 5 26 Q21 43 34 44 Z M126 62 Q127 83 102 94 Q121 90 136 76 L128 79 Q144 71 149 58 L138 64 Q154 47 160 26 Q144 43 131 44 Z"
          fill="#955320"
          stroke="#FDCF88"
          strokeWidth=".8"
        />
        <Path
          d="M5 26 Q19 39 34 44 L35 53 Q17 45 5 26 M15 49 Q26 57 36 58 L39 67 Q23 60 15 49 M23 67 Q34 72 41 73 L48 82 Q32 77 23 67 M160 26 Q146 39 131 44 L130 53 Q148 45 160 26 M150 49 Q139 57 129 58 L126 67 Q142 60 150 49 M142 67 Q131 72 124 73 L117 82 Q133 77 142 67"
          fill="#FFDF96"
        />
        <Path
          d="M5 26 Q17 39 34 44 M160 26 Q148 39 131 44 M52 16 Q82 -7 113 16"
          stroke="#FFF8D6"
          strokeWidth="1.5"
        />
        <Path
          d="M28 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M137 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M82.5 89 L88 95 82.5 100 77 95 Z"
          fill="#FFE3A0"
        />
      </Svg>
    </View>
  );
});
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
      colors={locked ? ["#100F25CB", "#160F29BB"] : ["#474962C4", "#132447D9"]}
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
        borderColor: waiting ? "#EBCFAEDD" : locked ? "#CDBBDC45" : "#FFEBD284",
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
  onPerson: (person: RoomPerson) => void;
  onSeat: (seat: number) => void;
}) {
  const { accent } = stylesByCollection[collection];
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
        {featured && person && !frame ? <HostCrest diameter={diameter} collection={collection} /> : null}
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
                    borderColor: host ? accent : "#FFF1DDB8",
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
                  accent={accent}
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
            <Crown size={13} color={accent} />
            <Text style={[s.roleText, { color: accent }]} numberOfLines={1}>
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
    </Pressable>
  );
});
export const MicSeatGrid = memo(function MicSeatGrid({
  snapshot,
  onPerson,
  onSeat,
  onInvite,
  collection = "Palace",
  quiet = false,
}: {
  collection?: RoomStyle;
  quiet?: boolean;
  onInvite?: () => void;
  snapshot: RoomSnapshot;
  onPerson: (p: RoomPerson) => void;
  onSeat: (n: number) => void;
}) {
  const { width, height = 800, fontScale = 1 } = useWindowDimensions();
  const { accent, muted: surface } = stylesByCollection[collection];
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
  const ids = quiet
    ? ""
    : snapshot.members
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
        collection={collection}
        columns={featured ? 1 : columns}
        size={featured ? Math.max(avatarSize, Math.min(compact ? 50 : 64, width - 80)) : avatarSize}
        featured={featured}
        person={person}
        number={n}
        host={host}
        locked={!!state?.locked}
        invited={snapshot.invites.some((i) => i.seat_number === n)}
        requested={snapshot.requests.some((r) => r.preferred_seat === n)}
        frame={person && !quiet ? frames[person.user_id] : undefined}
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
          {width >= 336 && fontScale < 1.4 && count > 1 ? (
            <View style={s.availability} testID="room-open-count" pointerEvents="none">
              <View style={[s.dot, { backgroundColor: available > 0 ? "#81EFD2" : "#C5BBD4" }]} />
              <Text style={s.availabilityText} numberOfLines={1}>
                {available ? available + (available === 1 ? " open mic" : " open mics") : "Full stage"}
              </Text>
            </View>
          ) : null}
          <View style={{ width: width >= 336 && fontScale < 1.4 ? "40%" : "100%" }}>
            {seat(hostSeat, true)}
          </View>
          {onInvite ? (
            <Pressable
              testID="room-invite"
              accessibilityRole="button"
              accessibilityLabel="Invite friends to this room"
              style={({ pressed }) => [s.invite, { opacity: pressed ? 0.7 : 1 }]}
              onPress={onInvite}
            >
              <View style={[s.invitePill, { backgroundColor: surface + "DC", borderColor: accent + "77" }]}>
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
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "#332644A6",
    borderColor: "#FFE1A462",
    borderWidth: 1,
    minHeight: 31,
  },
  inviteText: { fontSize: 12, fontWeight: "700", color: "#FFE6AB", flexShrink: 1 },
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
  availability: {
    position: "absolute",
    left: 0,
    width: "30%",
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 31,
    borderRadius: 17,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  availabilityText: { flexShrink: 1, color: "#F3EEFF", fontSize: 12, fontWeight: "500" },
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
  featuredIdentity: { maxWidth: "100%", minHeight: 21, flexDirection: "row", alignItems: "center", gap: 5 },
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
  featuredName: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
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
