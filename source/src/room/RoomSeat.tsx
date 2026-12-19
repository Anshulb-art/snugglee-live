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

// Scene motifs for the free microphone. These are separate from the store's
// three chair assets, which only appear for an equipped, server-selected seat.
type Scene = "pavilion" | "peachfm" | "slipstream";
const HouseMic = memo(function HouseMic({ scene, size }: { scene: Scene; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" fill="none" accessible={false} pointerEvents="none">
      {scene === "pavilion" ? (
        <>
          {/* Floating paper lantern, with a pagoda cap and a silk tassel. */}
          <Path d="M5 65a35 6 0 1 0 70 0a35 6 0 1 0-70 0" fill="#062D38" fillOpacity=".72" stroke="#77DBCA" strokeOpacity=".64" strokeWidth="1.6" />
          <Path d="M10 63Q18 59 30 60M18 68Q30 71 45 69" stroke="#E8FEE8" strokeLinecap="round" strokeWidth="1.8" />
          <Path d="M40 49V63M37 68 40 60 43 68" stroke="#E97840" strokeWidth="3" strokeLinecap="round" />
          <Path d="M40 7V14M26 14H54L60 23H20Z" fill="#073E43" stroke="#F0BE71" strokeWidth="2.5" strokeLinejoin="round" />
          <Path d="M40 16C6 16 6 54 40 54S74 16 40 16" fill="#13766C" stroke="#E8B767" strokeWidth="2.5" />
          <Path d="M40 17C17 17 17 52 40 52S63 17 40 17" fill="#48BC9D" stroke="#094D51" strokeWidth="2" />
          <Path d="M40 18C28 18 28 51 40 51S52 18 40 18" fill="#B1EDD0" stroke="#177C70" strokeWidth="2" />
          <Path d="M40 25 47 35 40 45 33 35Z" fill="#FFF2AE" stroke="#CD8E44" strokeWidth="1.6" />
          <Path d="M27 51Q40 48 53 51L50 57H30Z" fill="#1C6257" stroke="#F3C173" strokeWidth="2" />
          <Path d="M13 21Q24 23 40 12Q56 23 67 21Q54 28 40 20Q26 28 13 21Z" fill="#F7CA73" stroke="#734124" strokeWidth="1.2" />
          <Path d="M40 5 44 10 40 14 36 10Z M19 28 21 32 25 34 21 36 19 40 17 36 13 34 17 32Z" fill="#FFF7CF" />
        </>
      ) : scene === "peachfm" ? (
        <>
          {/* A pocket radio with a telescoping aerial and a station dial. */}
          <Path d="M8 62a32 5 0 1 0 64 0a32 5 0 1 0-64 0" fill="#622C20" fillOpacity=".45" />
          <Path d="M53 22 24 6" stroke="#874127" strokeWidth="4" strokeLinecap="round" />
          <Path d="M53 21 24 5" stroke="#FFEAC2" strokeWidth="2" strokeLinecap="round" />
          <Path d="M22 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 57V64H24V57M56 57V64H64V57" fill="#733625" />
          <Path d="M18 18H62Q72 18 72 28V50Q72 60 62 60H18Q8 60 8 50V28Q8 18 18 18Z" fill="#16786F" stroke="#6D3325" strokeWidth="3" />
          <Path d="M18 18H62Q72 18 72 28V46Q72 55 62 55H18Q8 55 8 46V28Q8 18 18 18Z" fill="#6BCBBB" stroke="#FFF5C9" strokeWidth="2.4" />
          <Path d="M26 23a13.5 13.5 0 1 0 .1 0" fill="#164C50" stroke="#FFF0C3" strokeWidth="2.6" />
          <Path d="M18 32H34M16 37H36M18 42H34" stroke="#64BEAB" strokeWidth="2.3" strokeLinecap="round" />
          <Path d="M45 25H65V35H45Z" fill="#733523" stroke="#FEEAC2" strokeWidth="2" />
          <Path d="M49 28V30M54 28V30M59 27V33M62 28V30" stroke="#FFBE78" strokeWidth="1.5" />
          <Path d="M49 40a4.5 4.5 0 1 0 .1 0M61 40a4.5 4.5 0 1 0 .1 0" fill="#EE673E" stroke="#FFEAC2" strokeWidth="2" />
          <Path d="M49 44V41M61 44 63 42" stroke="#733523" strokeWidth="1.5" />
        </>
      ) : (
        <>
          {/* A three-spoke racing wheel on the starting line. */}
          <Path d="M6 62H75L70 70H1Z" fill="#1B448D" />
          <Path d="M2 70H62M57 14H76M62 20H71" stroke="#6CCBFF" strokeWidth="2" />
          <Path d="M36 8a27 27 0 1 0 .1 0" stroke="#5279B7" strokeWidth="12" />
          <Path d="M36 8a27 27 0 1 0 .1 0" stroke="#08122C" strokeWidth="8" />
          <Path d="M10 31Q5 46 21 58M62 31Q67 46 51 58" stroke="#284F9D" strokeWidth="6" strokeLinecap="round" />
          <Path d="M10 27Q14 15 26 10M46 10Q58 15 62 27" stroke="#C1E8FF" strokeWidth="2.3" strokeLinecap="round" />
          <Path d="M32 8H40" stroke="#C8FF4E" strokeWidth="8" />
          <Path d="M12 30 36 26 60 30 59 37 44 40 39 59H33L28 40 13 37Z" fill="#6F9FC7" stroke="#0A1C41" strokeWidth="2.8" />
          <Path d="M14 31 30 29M42 29 58 31M34 42 36 57" stroke="#E8F5FF" strokeWidth="2.6" strokeLinejoin="round" />
          <Path d="M36 24a11 11 0 1 0 .1 0" fill="#0C265C" stroke="#4FADFF" strokeWidth="2" />
          <Path d="M36 28H42L38 34H42L32 44 34 37H30Z" fill="#C5FF48" />
        </>
      )}
    </Svg>
  );
});

// The parent owns the touch target and announces the mic number and state.
// A cosmetic changes only the empty seat, never a speaker's portrait or permissions.
export const RoomSeat = memo(function RoomSeat({
  kind,
  size,
  locked = false,
  waiting = false,
  quiet = false,
}: {
  kind: RoomSeatKind;
  size: number;
  locked?: boolean;
  waiting?: boolean;
  quiet?: boolean;
}) {
  const tone = useRoomTone();
  if (kind === "normal") {
    const scene = !quiet && (tone.key === "pavilion" || tone.key === "peachfm" || tone.key === "slipstream")
      ? tone.key : null;
    const cream = scene === "peachfm" && !locked;
    const diameter = scene ? Math.max(19, size * 0.4) : size;
    const action = (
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
          { width: diameter, height: diameter, borderRadius: diameter / 2 },
          scene && s.badge,
          {
            borderColor: cream
              ? "#AB4824"
              : locked
                ? tone.edge
                : waiting || scene
                  ? tone.accent
                  : tone.accent + "92",
            borderTopColor: cream ? "#FFF9EC" : locked ? tone.edge : tone.light + "D9",
            borderBottomWidth: cream ? 3 : 1,
            borderBottomColor: cream ? "#954025" : !locked && waiting ? tone.accent : tone.edge,
          },
        ]}
      >
        {locked ? (
          <LockKeyhole color={tone.muted} size={scene ? diameter * 0.66 : Math.max(16, size * 0.44)} />
        ) : (
          <JoinMark color={cream ? "#A43715" : tone.light} size={scene ? diameter * 0.74 : Math.max(18, size * 0.52)} />
        )}
      </LinearGradient>
    );
    if (!scene) return action;
    return (
      <View testID={"room-mic-motif-" + scene} accessible={false} pointerEvents="none" style={{ width: size, height: size }}>
        <View style={{ opacity: locked ? 0.48 : 1 }}>
          <HouseMic size={size} scene={scene} />
        </View>
        {action}
      </View>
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
