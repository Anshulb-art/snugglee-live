import React from "react";
import { useIsFocused } from "@react-navigation/native";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { HonorPortrait } from "./HonorPortrait";

export type PodiumEntry = {
  id: string;
  name: string;
  uri?: string | null;
  verified?: boolean;
  points: number;
  onPress?: () => void;
};

type Place = 1 | 2 | 3;
const metal = {
  1: { edge: "#FFE49A", tint: "#FFB449", glass: "#754327", height: 85 },
  2: { edge: "#C2EBFF", tint: "#76CAFF", glass: "#255179", height: 62 },
  3: { edge: "#FFC7AD", tint: "#FF966F", glass: "#78413D", height: 53 },
};

// A luminous elliptical lip and a pair of fluted edges keep the step legible
// on a dark background, even on a phone where the portrait is just 50 dp.
function Plinth({ place, width, compact }: { place: Place; width: number; compact: boolean }) {
  const { edge, tint, glass, height } = metal[place];
  const h = compact ? Math.round(height * 0.8) : height;
  const id = "step" + place;
  return (
    <View pointerEvents="none" style={{ width, height: h }}>
      <Svg width={width} height={h} viewBox={`0 0 120 ${h}`} preserveAspectRatio="none" accessible={false}>
        <Defs>
          <LinearGradient id={id + "face"} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor="#1B1525" />
            <Stop offset=".14" stopColor={glass} />
            <Stop offset=".5" stopColor={glass} stopOpacity=".56" />
            <Stop offset=".86" stopColor={glass} />
            <Stop offset="1" stopColor="#1B1525" />
          </LinearGradient>
          <LinearGradient id={id + "shade"} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor={tint} stopOpacity=".3" />
            <Stop offset="1" stopColor="#150F21" stopOpacity=".95" />
          </LinearGradient>
          <RadialGradient id={id + "cap"} cx="50%" cy="47%" rx="50%" ry="55%">
            <Stop offset="0" stopColor="#FFF8EC" />
            <Stop offset=".55" stopColor={edge} />
            <Stop offset="1" stopColor={tint} />
          </RadialGradient>
        </Defs>
        <Path d={`M1 7 H119 V${h} H1Z`} fill={`url(#${id}face)`} />
        <Path d={`M1 7 H119 V${h} H1Z`} fill={`url(#${id}shade)`} />
        <Path d={`M5 8 V${h} M9 9 V${h} M111 9 V${h} M115 8 V${h}`} stroke={edge} opacity=".18" />
        <Ellipse cx="60" cy="7" rx="59" ry="6.3" fill={`url(#${id}cap)`} stroke={edge} />
        <Path d="M1 11 C11 19 109 19 119 11" fill="none" stroke={tint} strokeWidth=".8" />
      </Svg>
      <View style={s.numeral}>
        <View style={[s.diamond, { backgroundColor: edge }]} />
        <Text allowFontScaling={false} style={[s.digit, { color: edge, fontSize: compact ? 17 : place === 1 ? 30 : 23 }]}>{place}</Text>
        <View style={[s.diamond, { backgroundColor: edge }]} />
      </View>
    </View>
  );
}

type Props = {
  entries: PodiumEntry[];
  unit: "points" | "coins";
  compact?: boolean;
};

// Inputs stay in score order. Visual order is 2–1–3, including on RTL devices.
// The score and name each get their own line, never part of the crest bitmap.
export function RankingPodium({ entries, unit, compact = false }: Props) {
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const [measured, setMeasured] = React.useState(0);
  const max = compact ? 370 : 480;
  const usable = Math.min(max, measured || width);
  const column = Math.floor(usable / 3);
  return (
    <View style={[s.stage, { maxWidth: max }]} onLayout={({ nativeEvent }) => setMeasured(nativeEvent.layout.width)}>
      {([2, 1, 3] as const).map((place) => {
        const entry = entries[place - 1];
        if (!entry) return null;
        const size = Math.round(column * (place === 1 ? 1.12 : 0.97));
        const score = entry.points.toLocaleString();
        return (
          <Pressable key={place} accessible accessibilityRole={entry.onPress ? "button" : "text"}
            accessibilityLabel={`Rank ${place}, ${entry.name}${entry.verified ? ", verified" : ""}, ${score} ${unit}`}
            disabled={!entry.onPress} onPress={entry.onPress}
            style={({ pressed }) => [s.tier, { width: column, opacity: pressed ? 0.75 : 1, zIndex: place === 1 ? 2 : 1 }]}>
            <View pointerEvents="none">
              <HonorPortrait still={!focused} rank={place} size={size} name={entry.name} uri={entry.uri} verified={entry.verified} />
            </View>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[s.name, { fontSize: compact ? 13 : 15 }]}>
              {entry.name}
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} adjustsFontSizeToFit minimumFontScale={0.65}
              style={[s.score, { fontSize: compact ? 12 : 14, color: metal[place].edge }]}>
              {score}{unit === "coins" ? " coins" : ""}
            </Text>
            <Plinth place={place} width={column * (place === 1 ? 1.05 : 0.97)} compact={compact} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { flexDirection: "row", direction: "ltr", alignSelf: "center", width: "100%", alignItems: "flex-end", justifyContent: "center" },
  tier: { alignItems: "center", flexShrink: 0 },
  name: { maxWidth: "95%", color: "#FFF9F1", fontWeight: "700", textAlign: "center", textShadowColor: "#100920", textShadowRadius: 4, marginTop: 1 },
  score: { maxWidth: "96%", textAlign: "center", fontVariant: ["tabular-nums"], fontWeight: "600", marginTop: 3, marginBottom: 8 },
  numeral: { ...StyleSheet.absoluteFill, top: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  digit: { textAlign: "center", fontWeight: "800", includeFontPadding: false, textShadowColor: "#27121B", textShadowRadius: 2 },
  diamond: { height: 4, width: 4, opacity: 0.75, transform: [{ rotate: "45deg" }] },
});
