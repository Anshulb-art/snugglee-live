import React, { memo } from "react";
import { Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { LockKeyhole } from "../components/VoiceIcons";
import { useRoomTone } from "./RoomTone";

const seats = {
  lotus: require("../../assets/room-seats/lotus.png"),
  sofa: require("../../assets/room-seats/sofa.png"),
  race: require("../../assets/room-seats/race.png"),
};

export type RoomSeatKind = "normal" | keyof typeof seats;

// Older servers and unrecognized future cosmetics still get an open mic.
export function roomSeatKind(value: unknown): RoomSeatKind {
  return value === "lotus" || value === "sofa" || value === "race" ? value : "normal";
}

function JoinMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessible={false}
      pointerEvents="none"
    >
      <Path d="M12 4v16M4 12h16" stroke={color} strokeWidth={3.1} strokeLinecap="round" />
    </Svg>
  );
}

// The parent owns the touch target and announces the mic number and state.
// A cosmetic changes only the empty seat, never a speaker's portrait or permissions.
export const RoomSeat = memo(function RoomSeat({
  kind,
  size,
  locked = false,
  waiting = false,
}: {
  kind: RoomSeatKind;
  size: number;
  locked?: boolean;
  waiting?: boolean;
}) {
  const tone = useRoomTone();
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (kind === "normal") {
    const cream = tone.key === "peachfm" && !locked;
    return (
      <LinearGradient
        pointerEvents="none"
        accessible={false}
        colors={
          cream
            ? ["#FFF6D9", "#FFE2B3"]
            : locked
              ? [tone.panel + "DB", tone.base + "F2"]
              : [tone.lift + "F5", tone.base + "EB"]
        }
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={[
          s.center,
          circle,
          {
            borderColor: cream
              ? "#AB4824"
              : locked
                ? tone.edge
                : waiting
                  ? tone.accent
                  : tone.accent + "92",
            borderTopColor: cream ? "#FFF9EC" : locked ? tone.edge : tone.light + "D9",
            borderBottomWidth: cream ? 3 : 1,
            borderBottomColor: cream ? "#954025" : !locked && waiting ? tone.accent : tone.edge,
          },
        ]}
      >
        {locked ? (
          <LockKeyhole color={tone.muted} size={Math.max(16, size * 0.44)} />
        ) : (
          <JoinMark color={cream ? "#A43715" : tone.light} size={Math.max(18, size * 0.52)} />
        )}
      </LinearGradient>
    );
  }
  const badgeSize = Math.max(16, size * 0.38);
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      <Image
        accessible={false}
        source={seats[kind]}
        resizeMode="contain"
        fadeDuration={0}
        style={{ width: size, height: size, opacity: locked ? 0.6 : 1 }}
      />
      <View
        style={[
          s.center,
          s.badge,
          {
            width: badgeSize,
            height: badgeSize,
            borderRadius: badgeSize / 2,
            backgroundColor: locked ? tone.base : tone.accent,
            borderColor: locked ? tone.muted : tone.base,
          },
        ]}
      >
        {locked ? (
          <LockKeyhole color={tone.muted} size={badgeSize * 0.68} />
        ) : (
          <JoinMark color={tone.onAccent} size={badgeSize * 0.74} />
        )}
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
  badge: { position: "absolute", bottom: -3, right: -3 },
});
