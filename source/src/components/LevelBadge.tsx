import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { GifterMedal, gifterTier } from "./GifterMedal";
import Svg, { Circle, Path } from "react-native-svg";

type Track = "USER" | "HOST" | "GIFTER";
type Level = { track: Track; level: number; animateGifter?: boolean };
const prefix = { USER: "LV.", HOST: "HLV.", GIFTER: "GLV." };
const name = { USER: "Listener", HOST: "Host", GIFTER: "Gifter" };

// Both the room-size chip and the full progress artwork use the same tier.
const palettes: Record<Track, [string, string][]> = {
  USER: [
    ["#437CE0", "#3B53B4"], ["#C446AB", "#A32187"], ["#D03691", "#AC217C"],
    ["#BD38BC", "#8B229E"], ["#9639C3", "#7324AC"], ["#753DD6", "#4435BC"],
    ["#DA536F", "#B22A65"], ["#CC3951", "#AB235C"], ["#CA3177", "#7C26BC"],
    ["#A337CB", "#4830A9"], ["#DC446B", "#83209F"],
  ],
  HOST: [
    ["#049F86", "#007669"], ["#00A8AA", "#007989"], ["#168FD1", "#0869BA"],
    ["#367CEA", "#3156CA"], ["#5260E2", "#2D43BE"], ["#7150D9", "#4236B4"],
    ["#9540C1", "#6334BE"], ["#AC328E", "#7636BB"], ["#DC4C68", "#982C90"],
    ["#317ED6", "#56258F"], ["#187FCD", "#3932BD"],
  ],
  GIFTER: [
    ["#C87420", "#9E4B14"], ["#D97218", "#BC4511"], ["#D45D25", "#BC3918"],
    ["#E26021", "#B63011"], ["#DC483A", "#AB2A2F"], ["#DB3860", "#AF174C"],
    ["#D73374", "#A92A69"], ["#B33283", "#832488"], ["#CF4265", "#9C2948"],
    ["#DF5934", "#A31E43"], ["#D86819", "#9B1A34"],
  ],
};

function valid(level: number) {
  return Number.isInteger(level) && level >= 1 && level <= 100;
}

export const LevelEmblem = memo(function LevelEmblem({
  track, level, size = 56, inline = false, animateGifter = false,
}: Level & { size?: number; inline?: boolean }) {
  if (!valid(level)) return null;
  const tier = track === "GIFTER" ? gifterTier(level) : null;
  if (tier) return <GifterMedal tier={tier} size={size} play={animateGifter ? "once" : "still"} />;
  const [light, dark] = palettes[track][Math.floor(level / 10)];
  const edge = level >= 80 ? "#FFDB7B" : level >= 50 ? "#C8ECFF" : light;
  const ink = inline ? "#FFFFFF" : dark;
  const mark = track === "USER" ? (
    <>
      <Circle cx={24} cy={24} r={17.4} fill="none" stroke={ink} strokeWidth={3.5} />
      <Path fill={ink} d="M24 10.8l4.3 8.6 9.5 1.4-6.9 6.7 1.6 9.4-8.5-4.5-8.5 4.5 1.6-9.4-6.9-6.7 9.5-1.4Z" />
    </>
  ) : track === "HOST" ? (
    <Path fill={ink} d="M24 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM5 16q8-2 12 9l7-7 7 7q4-11 12-9l-5 16H10Zm6 19h26v5H11Z" />
  ) : (
    <Path fill={ink} d="M24 42 7 25Q-1 14 9 8q8-5 15 4 7-9 15-4 10 6 2 17ZM24 16l-6 7 6 9 6-9Z" fillRule="evenodd" />
  );
  if (inline) return <Svg width={size} height={size} viewBox="0 0 48 48">{mark}</Svg>;
  return (
    <Svg width={size * 1.25} height={size} viewBox="-16 -8 80 64">
      {level >= 10 && <Path fill={light} d="M-14 15H62q-1 8-11 9H-3q-10-1-11-9Z" />}
      {level >= 25 && <Path fill={dark} d="M-10 26h68q-2 7-10 7H0q-8 0-10-7Z" />}
      {level >= 50 && <Path fill={edge} d="M-4 35h56q-2 7-12 7H8q-10 0-12-7Z" />}
      <Path fill={dark} stroke={edge} strokeWidth={2} d="M24-6 49 2l-3 36-22 15L2 38-1 2Z" />
      <Path fill={light} d="M24-3 46 4l-1 12L4 29 2 4Z" />
      <Circle cx={24} cy={24} r={21.5} fill="#FFFFFF" />
      {mark}
    </Svg>
  );
});

const enamel = {
  10: ["#C41B62", "#801347", "#FF9AC0"],
  20: ["#AE401C", "#76230C", "#FFD47E"],
  30: ["#105A99", "#233191", "#73FAFF"],
  40: ["#6440AC", "#492477", "#DCBCFF"],
  50: ["#BF3026", "#7B103B", "#FFDD80"],
} as const;

export const LevelBadge = memo(function LevelBadge({ track, level, compact = false, animateGifter = false }: Level & { compact?: boolean }) {
  if (!valid(level)) return null;
  const tier = track === "GIFTER" ? gifterTier(level) : null;
  if (tier) {
    const [start, end, rim] = enamel[tier];
    const size = compact ? 34 : 40;
    return (
      <LinearGradient accessible accessibilityLabel={`Gifter level ${level}`}
        colors={[start, end]} start={{x:0, y:0}} end={{x:1, y:1}}
        style={[styles.pill, styles.enamel, {borderColor: rim, marginLeft:size*.29}]}>
        <View style={{marginLeft:-size*.38, marginVertical:compact ? -7 : -10}}>
          <LevelEmblem track={track} level={level} size={size} inline animateGifter={animateGifter} />
        </View>
        <Text numberOfLines={1} style={[styles.label, compact && styles.compactLabel]}>{prefix[track]}{level}</Text>
      </LinearGradient>
    );
  }
  return (
    <LinearGradient
      accessible accessibilityLabel={`${name[track]} level ${level}`}
      colors={palettes[track][Math.floor(level / 10)]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }}
      style={[styles.pill, compact && styles.compact]}
    >
      <LevelEmblem track={track} level={level} size={compact ? 15 : 18} inline />
      <Text numberOfLines={1} style={[styles.label, compact && styles.compactLabel]}>{prefix[track]}{level}</Text>
    </LinearGradient>
  );
});

const styles = StyleSheet.create({
  pill: { minHeight: 24, paddingLeft: 4, paddingRight: 8, paddingVertical: 2, borderRadius: 18,
    flexDirection: "row", alignItems: "center", gap: 3 },
  enamel: { borderWidth: 1, gap: 1, paddingLeft: 1, paddingRight: 7, minHeight: 22, paddingVertical: 0 },
  compact: { minHeight: 20, paddingLeft: 3, paddingRight: 6, gap: 2 },
  label: { color: "white", fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"], includeFontPadding: false },
  compactLabel: { fontSize: 10.5 },
});
