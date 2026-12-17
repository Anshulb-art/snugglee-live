import React, { useEffect, useId, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { EntranceLandscape } from "./EntranceLandscape";
import { nobilityRank } from "../components/nobilityRanks";

type Props = {
  name: string;
  entranceName?: string;
  variant?: string;
  children?: React.ReactNode;
  sku?: string;
  tier?: number;
  durationMs?: number;
  reducedMotion?: boolean;
  /** A scrubbed preview renders the same layers without starting a second clock. */
  progress?: number;
  scenePhase?: Animated.Value;
};

type Finish = { dark: string; accent: string; highlight: string };
const ice = { dark: "#0A2953", accent: "#73DEFF", highlight: "#DEFAFF" };
const ember = { dark: "#521721", accent: "#FF9A5A", highlight: "#FFE3B5" };
const rose = { dark: "#521B46", accent: "#FF98CE", highlight: "#FFE6F4" };
const astral = { dark: "#281B55", accent: "#BAA2FF", highlight: "#EDE6FF" };
const pearl = { dark: "#063F40", accent: "#7BF6DB", highlight: "#D9FFFA" };
const amber = { dark: "#452710", accent: "#F6C370", highlight: "#FFF0BF" };
function material(variant: string): Finish {
  if (/blossom/.test(variant)) return rose;
  if (/rosso|red_/.test(variant)) return { dark: "#440F1D", accent: "#FC475B", highlight: "#FFD9BA" };
  if (/blazing|infernal|phoenix|dragon|red_|motor_trike/.test(variant)) return ember;
  if (/galaxy|star|shadow|midnight|sovereign_gate/.test(variant)) return astral;
  if (/pearl|yacht/.test(variant)) return pearl;
  if (
    /thunder|storm|jet|flight|angel|pegasus|obsidian|hypercar$|motorcycle/.test(variant) &&
    variant !== "gilded_hypercar"
  )
    return ice;
  return amber;
}

export function useEntranceMotionPreference(enabled = true) {
  // Unknown is distinct from a request to reduce motion. A fast catalog response
  // must not permanently suppress the first entrance while the setting is read.
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    if (!AccessibilityInfo?.isReduceMotionEnabled) {
      setReduced(true);
      return;
    }
    let mounted = true,
      changed = false;
    const fallback = setTimeout(() => {
      if (mounted && !changed) setReduced(true);
    }, 850);
    const settle = (value: boolean) => {
      clearTimeout(fallback);
      if (mounted && !changed) setReduced(value !== false);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(settle, () => settle(true));
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      clearTimeout(fallback);
      if (mounted) setReduced(value);
    });
    return () => {
      mounted = false;
      clearTimeout(fallback);
      subscription.remove();
    };
  }, [enabled]);
  return reduced;
}

function sample(time: number, input: number[], output: number[]) {
  const i = input.findIndex((t) => t >= time);
  if (i < 0) return output.at(-1)!;
  if (!i) return output[0];
  return output[i - 1] + ((output[i] - output[i - 1]) * (time - input[i - 1])) / (input[i] - input[i - 1]);
}

export function RoomEntranceBanner({
  name,
  entranceName,
  children,
  sku,
  variant = "",
  tier = 0,
  durationMs = 2400,
  reducedMotion,
  progress,
  scenePhase,
}: Props) {
  const id = "entry" + useId().replace(/[^a-z0-9]/gi, "");
  const preference = useEntranceMotionPreference(reducedMotion === undefined && progress === undefined);
  const still = reducedMotion ?? (progress === undefined && preference !== false);
  const frozen = still || progress !== undefined;
  const phase = useMemo(() => (frozen ? null : (scenePhase ?? new Animated.Value(0))), [frozen, scenePhase]);
  useEffect(() => {
    if (!phase) return;
    const run = Animated.timing(phase, {
      toValue: 1,
      duration: Math.min(12000, Math.max(800, durationMs)),
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    run.start();
    return () => run.stop();
  }, [phase, durationMs]);
  const tween = (inputRange: number[], outputRange: number[]) =>
    phase
      ? phase.interpolate({ inputRange, outputRange, extrapolate: "clamp" })
      : sample(still ? 0.5 : Math.max(0, Math.min(progress ?? 0.5, 1)), inputRange, outputRange);
  const rank = nobilityRank(tier);
  if (!rank && !entranceName) return null;
  const finish =
    sku === "entrance_phoenix_pursuit"
      ? { dark: "#852B07", accent: "#FFBA2E", highlight: "#FFF3BC" }
      : sku === "entrance_dragon_crown"
        ? { dark: "#045552", accent: "#49E3CD", highlight: "#FFE1A6" }
        : sku === "entrance_eclipse_run"
          ? { dark: "#341766", accent: "#945AFF", highlight: "#E2D6FF" }
          : sku === "level_50_signature_entrance"
            ? rose
            : variant || !rank
              ? material(variant || "unknown")
              : rank;
  const description = [rank?.name, entranceName].filter(Boolean).join(" · ");
  const compact = !children;
  const label = [
    rank?.name,
    sku === "level_50_signature_entrance"
      ? "Level 50"
      : sku === "level_100_signature_entrance"
        ? "Level 100"
        : null,
    entranceName,
  ]
    .filter(Boolean)
    .join(" · ");
  const visible = compact ? [0, 0.1, 0.91, 1] : [0, 0.061, 0.925, 1];
  return (
    <Animated.View
      testID="room-arrival-identity"
      pointerEvents="none"
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={name + " arrived · " + description}
      style={[
        compact ? styles.compact : StyleSheet.absoluteFill,
        { overflow: "hidden", opacity: tween(visible, [0, 1, 1, 0]) },
      ]}
    >
      {!compact && (
        <>
          <EntranceLandscape variant={variant} sku={sku} phase={phase} finish={finish} />
          <View
            testID="entrance-single-subject"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.hero}
          >
            {children}
          </View>
        </>
      )}
      <Animated.View
        style={[
          styles.identity,
          compact ? { bottom: 4 } : { bottom: "2%" },
          {
            opacity: compact ? 1 : tween([0, 0.076, 0.162, 0.842, 0.965, 1], [0, 0, 1, 1, 0, 0]),
            transform: [{ translateY: tween([0, 0.08, 0.134, 0.193, 0.86, 1], [12, 12, 3, 0, 0, -8]) }],
          },
        ]}
      >
        <View style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 360 60" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={id + "silk"} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0" stopColor={finish.dark} stopOpacity="0" />
                <Stop offset=".21" stopColor="#0A0910" stopOpacity=".93" />
                <Stop offset=".5" stopColor="#100D17" stopOpacity=".98" />
                <Stop offset=".79" stopColor="#0A0910" stopOpacity=".93" />
                <Stop offset="1" stopColor={finish.dark} stopOpacity="0" />
              </LinearGradient>
              <LinearGradient id={id + "edge"} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0" stopColor={finish.accent} stopOpacity="0" />
                <Stop offset=".35" stopColor={finish.accent} stopOpacity=".62" />
                <Stop offset=".5" stopColor={finish.highlight} />
                <Stop offset=".65" stopColor={finish.accent} stopOpacity=".62" />
                <Stop offset="1" stopColor={finish.accent} stopOpacity="0" />
              </LinearGradient>
              <RadialGradient id={id + "bloom"} cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={finish.highlight} stopOpacity=".83" />
                <Stop offset=".24" stopColor={finish.accent} stopOpacity=".29" />
                <Stop offset="1" stopColor={finish.accent} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x={0} y={5} width={360} height={52} fill={"url(#" + id + "silk)"} />
            <Path d="M0 5H360L180 6.3Z M0 57H360L180 56Z" fill={"url(#" + id + "edge)"} />
            <Rect x={92} y={0} width={176} height={12} fill={"url(#" + id + "bloom)"} />
          </Svg>
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
          minimumFontScale={0.72}
          style={styles.name}
        >
          {name}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
          minimumFontScale={0.76}
          style={[styles.label, { color: finish.highlight }]}
        >
          {label.toUpperCase()}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  compact: { width: "100%", height: 76, maxWidth: 404, alignSelf: "center" },
  hero: { position: "absolute", left: 0, right: 0, top: "2%", bottom: 62 },
  identity: {
    position: "absolute",
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: 60,
    maxWidth: 460,
  },
  name: {
    maxWidth: "78%",
    fontWeight: "700",
    fontSize: 21,
    lineHeight: 26,
    color: "#FFFCF6",
    letterSpacing: 0.1,
  },
  label: {
    maxWidth: "81%",
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 1.75,
    textAlign: "center",
  },
});
