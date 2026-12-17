import React, { useEffect, useId, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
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
};

type Finish = { dark: string; accent: string; highlight: string };
const ice = { dark: "#0A2953", accent: "#73DEFF", highlight: "#DEFAFF" };
const ember = { dark: "#521721", accent: "#FF9A5A", highlight: "#FFE3B5" };
const rose = { dark: "#521B46", accent: "#FF98CE", highlight: "#FFE6F4" };
const astral = { dark: "#281B55", accent: "#BAA2FF", highlight: "#EDE6FF" };
const pearl = { dark: "#063F40", accent: "#7BF6DB", highlight: "#D9FFFA" };
const amber = { dark: "#452710", accent: "#F6C370", highlight: "#FFF0BF" };
function material(variant: string): Finish {
  if (/blossom|rosso/.test(variant)) return rose;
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

// Engraved silhouettes stay legible in a 34-point centrepiece.
function insignia(variant: string) {
  if (/blossom/.test(variant))
    return "M0 16C-4 9-17 3-17-6C-17-14-6-18 0-9C6-18 17-14 17-6C17 3 4 9 0 16ZM-13-5Q-10-12-5-9Q-11-8-13-5Z";
  if (/phoenix|dragon|angel|pegasus/.test(variant))
    return "M0 18L-5 5Q-15 2-17-12L-9-5L-14-16L-3-7L0 0L2-10L8-10L5-7L5-3L16-14L12-5L18-10Q15 1 5 5L0 18ZM-12-2L-5 5L-12 2ZM12-2L5 5L12 2Z";
  if (/storm|thunder/.test(variant)) return "M5-18L-14 3L-2 2L-7 18L14-5L2-3L9-18Z";
  if (/bike|motorcycle|rider|trike/.test(variant))
    return "M-17-9L-4-7L0-2L4-7L17-9L13-3L6-2L15-1L11 3L4 3L10 5L3 8L0 15L-3 8L-10 5L-4 3L-11 3L-15-1L-6-2L-13-3ZM-3-12L0-16L3-12L0-6Z";
  if (/jet|flight/.test(variant))
    return "M0-18Q3-17 3-6L17 4V8L3 3L2 11L7 15V17L0 15L-7 17V15L-2 11L-3 3L-17 8V4L-3-6Q-3-17 0-18Z";
  if (/yacht/.test(variant))
    return "M-16 5H17L10 11H-11ZM-1-16V2H-13ZM2-11L14 2H2ZM-15 14L-7 13L0 14L8 13L15 14L8 16L0 15L-7 16Z";
  if (/car|roadster|limo|convertible|rosso/.test(variant))
    return "M-17 0L-13-2L-9-10H9L13-2L17 0V10H12V7H-12V10H-17ZM-10-3H10L7-8H-7ZM-14 0L-13 3L-6 4L-8 1ZM14 0L13 3L6 4L8 1ZM-4 3H4L3 5H-3Z";
  if (/star|galaxy|shadow/.test(variant))
    return "M0-18L4-5L16-9L7 0L16 9L4 5L0 18L-4 5L-16 9L-7 0L-16-9L-4-5ZM0-7L-4 0L0 7L4 0Z";
  if (!variant || /king|sovereign/.test(variant))
    return "M-17-9L-7-3L0-15L7-3L17-9L12 7H-12ZM-11 9H11L10 13H-10ZM0-6L-3 0L0 4L3 0Z";
  return "M0-17L15-2L0 17L-15-2ZM0-11L-8-2L0 10L8-2Z";
}
const star = "M0-8Q.8-.8 8 0Q.8.8 0 8Q-.8.8-8 0Q-.8-.8 0-8Z";
function Metal({ id, light }: { id: string; light: string }) {
  return (
    <LinearGradient id={id} x1="0%" y1="0%" x2="18%" y2="100%">
      <Stop offset="0" stopColor="#FFF3C7" />
      <Stop offset=".21" stopColor="#D69D51" />
      <Stop offset=".42" stopColor="#FFF9D7" />
      <Stop offset=".55" stopColor="#B67432" />
      <Stop offset=".73" stopColor="#F2BE6F" />
      <Stop offset=".88" stopColor={light} />
      <Stop offset="1" stopColor="#87532F" />
    </LinearGradient>
  );
}

function Seal({ id, variant, finish }: { id: string; variant: string; finish: Finish }) {
  const metal = "url(#" + id + "rim)";
  return (
    <Svg width={76} height={76} viewBox="0 0 76 76" style={styles.seal}>
      <Defs>
        <Metal id={id + "rim"} light={finish.highlight} />
        <RadialGradient id={id + "stone"} cx="38%" cy="24%" r="80%">
          <Stop offset="0" stopColor={finish.accent} />
          <Stop offset=".33" stopColor={finish.dark} />
          <Stop offset="1" stopColor="#090817" />
        </RadialGradient>
      </Defs>
      <G transform="translate(38 38)">
        <Path
          fill="#07060E"
          d="M0-37L11-31L24-26L31-12L36 0L31 12L24 26L11 31L0 37L-11 31L-24 26L-31 12L-36 0L-31-12L-24-26L-11-31Z"
        />
        <Circle r={31} fill={metal} />
        <Circle r={29.5} fill="#130F19" />
        <Circle r={25.5} fill={"url(#" + id + "stone)"} stroke={metal} strokeWidth={2} />
        {Array.from({ length: 24 }, (_, i) => (
          <Path
            key={i}
            transform={"rotate(" + i * 15 + ")"}
            d="M-1-28.8H1L0-26.8Z"
            fill={i % 3 === 0 ? finish.highlight : finish.accent}
            opacity={i % 3 === 0 ? 0.97 : 0.56}
          />
        ))}
        {[0, 90, 180, 270].map((deg) => (
          <G key={deg} transform={"rotate(" + deg + ")"}>
            <Path d="M0-37L6-30L0-24L-6-30Z" fill={metal} />
            <Path d="M0-34L3-30L0-27L-3-30Z" fill={finish.accent} />
            <Path d="M0-34L0-27L-3-30Z" fill={finish.highlight} />
            <Path d="M5-26Q15-23 23-12L30-22L19-21L13-28Z" fill={metal} />
            <Path d="M12-25L19-21L27-21L21-18Z" fill={finish.dark} opacity=".7" />
          </G>
        ))}
        <Path d={insignia(variant)} transform="translate(0 1.8)" fill="#090713" fillRule="evenodd" />
        <Path d={insignia(variant)} fill={metal} fillRule="evenodd" stroke="#FFFADB" strokeWidth=".4" />
        <Path d={star} fill="#FFFFFF" transform="translate(-19 -22)" />
        <Path d={star} fill={finish.highlight} transform="translate(22 17) scale(.7)" />
      </G>
    </Svg>
  );
}
function Plate({ id, finish }: { id: string; finish: Finish }) {
  const metal = "url(#" + id + "gold)";
  const shell = "M38 10H283L302 15H330L322 22L346 28L358 38L346 48L322 54L330 61H302L283 66H38Z";
  return (
    <Svg
      width="100%"
      height={76}
      viewBox="0 0 360 76"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      <Defs>
        <Metal id={id + "gold"} light={finish.highlight} />
        <LinearGradient id={id + "lacquer"} x1="0%" y1="0%" x2="100%" y2="16%">
          <Stop offset="0" stopColor={finish.dark} />
          <Stop offset=".56" stopColor="#0C0D1D" />
          <Stop offset="1" stopColor={finish.dark} />
        </LinearGradient>
        <LinearGradient id={id + "beam"} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={finish.accent} stopOpacity="0" />
          <Stop offset=".42" stopColor={finish.highlight} />
          <Stop offset="1" stopColor={finish.accent} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={shell} fill="#03030A" transform="translate(0 2)" stroke="#09050E" strokeWidth="3" />
      <Path d={shell} fill={"url(#" + id + "lacquer)"} stroke={metal} strokeWidth="1.5" />
      <Path d="M38 13H282L301 18H322L309 25L250 22L38 35Z" fill={finish.highlight} fillOpacity=".06" />
      <Path
        d="M62 15H278L298 20M62 61H278L298 56"
        stroke={finish.accent}
        strokeOpacity=".44"
        strokeWidth=".7"
        fill="none"
      />
      <Path d="M153 9L314 4L286 9ZM98 68L314 72L284 67Z" fill={metal} />
      <Path d="M262 11L324 1L305 9L344 7L321 19L327 14L301 14L280 10Z" fill={metal} />
      <Path d="M262 65L324 75L305 67L344 69L321 57L327 62L301 62L280 66Z" fill={metal} />
      <Path d="M291 30L314 35L334 15L323 32L350 38L323 44L334 61L314 41L291 46L308 38Z" fill={metal} />
      <Path d="M302 38L317 24L331 38L317 52Z" fill="#121123" stroke={metal} strokeWidth="1.3" />
      <Path d="M308 38L317 29L326 38L317 47Z" fill={finish.accent} />
      <Path d="M308 38L317 29V38Z" fill={finish.highlight} />
      <Path d="M317 38L326 38L317 47Z" fill={finish.dark} />
      <Path d={star} transform="translate(317 37)" fill="#FFFFFF" />
      <Rect x="52" y="9" width="216" height="2" fill={"url(#" + id + "beam)"} />
      <Rect x="122" y="65" width="160" height="1" fill={"url(#" + id + "beam)"} />
    </Svg>
  );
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
}: Props) {
  const id = "entry" + useId().replace(/[^a-z0-9]/gi, "");
  const preference = useEntranceMotionPreference(reducedMotion === undefined && progress === undefined);
  const still = reducedMotion ?? (progress === undefined && preference !== false);
  const frozen = still || progress !== undefined;
  const phase = useMemo(() => (frozen ? null : new Animated.Value(0)), [frozen]);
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
  const finish = variant || !rank ? material(variant || "unknown") : rank;
  const seal = rank ?? finish;
  const Motion = phase ? Animated.View : View;
  const description = [rank?.name, entranceName].filter(Boolean).join(" · ");
  // The hero stays mounted while its media loads. Only the player's first frame
  // starts the backdrop clock. The short compact fallback needs neither layer.
  if (children) {
    const gold = /blazing|phoenix|dragon|gold|gilded|kings/.test(variant);
    const primary = gold ? "#FFE3A5" : finish.highlight;
    const accent = gold ? "#FFBA67" : finish.accent;
    const pursuit = sku === "entrance_phoenix_pursuit";
    const flight = sku === "entrance_eclipse_run";
    return (
      <Animated.View
        testID="room-arrival-identity"
        pointerEvents="none"
        accessible
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        accessibilityLabel={name + " arrived · " + description}
        style={[
          StyleSheet.absoluteFill,
          { overflow: "hidden", opacity: tween([0, 0.058, 0.92, 1], [0, 1, 1, 0]) },
        ]}
      >
        <EntranceLandscape variant={variant} sku={sku} phase={phase} />
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            top: pursuit ? "17%" : flight ? "19%" : "1%",
            bottom: "21%",
            left: pursuit ? "7%" : 0,
            right: 0,
          }}
        >
          {children}
        </View>
        <Animated.View
          style={{
            position: "absolute",
            bottom: "2%",
            left: 10,
            right: 10,
            alignItems: "center",
            opacity: tween([0, 0.086, 0.173, 0.876, 0.97, 1], [0, 0, 1, 1, 0, 0]),
            transform: [{ translateY: tween([0, 0.085, 0.185, 0.88, 1], [14, 14, 0, 0, -6]) }],
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <Edge colour={accent} />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.68}
              style={{
                color: "#FFFAF1",
                fontSize: 24,
                lineHeight: 29,
                fontWeight: "800",
                flexShrink: 1,
                maxWidth: "66%",
                letterSpacing: 0.1,
                textShadowColor: "#08010B",
                textShadowRadius: 5,
                textShadowOffset: { width: 0, height: 1 },
              }}
            >
              {name}
            </Text>
            <Edge colour={accent} reverse />
          </View>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={{
              color: primary,
              fontWeight: "700",
              fontSize: 11,
              lineHeight: 17,
              letterSpacing: 1.75,
              textAlign: "center",
              textShadowColor: "#04010A",
              textShadowRadius: 5,
            }}
          >
            {description.toUpperCase()}
          </Text>
        </Animated.View>
      </Animated.View>
    );
  }
  const travel = tween([0, 0.12, 0.87, 1], [-28, 0, 0, 18]);
  const scale = tween([0, 0.17, 0.24, 0.89, 1], [0.9, 1.015, 1, 1, 0.97]);
  const shimmer = tween([0, 0.14, 0.7, 1], [-146, -125, 408, 440]);
  const gleam = tween([0, 0.25, 0.44, 0.54, 0.8, 1], [0, 0.06, 0.65, 0.16, 0.04, 0]);
  return (
    <Motion
      testID="room-arrival-identity"
      pointerEvents="none"
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={name + " arrived · " + description}
      style={[
        styles.banner,
        { opacity: tween([0, 0.1, 0.91, 1], [0, 1, 1, 0]), transform: [{ translateX: travel }, { scale }] },
      ]}
    >
      <Plate id={id} finish={finish} />
      {!still && (
        <View pointerEvents="none" style={styles.clip}>
          <Motion
            style={{
              position: "absolute",
              width: 126,
              height: 76,
              left: 0,
              top: 0,
              opacity: gleam,
              transform: [{ translateX: shimmer }],
            }}
          >
            <Svg width={126} height={76} viewBox="0 0 126 76">
              <Defs>
                <LinearGradient id={id + "shine"} x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0" stopColor={finish.accent} stopOpacity="0" />
                  <Stop offset=".59" stopColor="#FFFDED" />
                  <Stop offset="1" stopColor={finish.accent} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Path d="M0 10L78 7L126 10L78 13ZM0 66L55 64L115 66L55 68Z" fill={"url(#" + id + "shine)"} />
              <Path d="M68 11H93L60 65H35Z" fill="#FFF6CF" fillOpacity=".18" />
              <Path d={star} fill="#FFFFFF" transform="translate(78 10) scale(1.2)" />
              <Path d={star} fill={finish.highlight} transform="translate(55 66) scale(.8)" />
            </Svg>
          </Motion>
        </View>
      )}
      <Seal id={id} variant={rank ? "" : variant || "unknown"} finish={seal} />
      <View style={styles.type}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.18} style={styles.name}>
          {name}
        </Text>
        <View style={styles.meta}>
          {rank && (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.18} style={[styles.rank, { color: rank.accent }]}>
              {rank.name.toUpperCase()}
            </Text>
          )}
          {rank ? <View style={[styles.gem, { backgroundColor: finish.highlight }]} /> : null}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.18}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.entry, { color: finish.highlight }]}
          >
            {entranceName || "Arrived"}
          </Text>
        </View>
      </View>
    </Motion>
  );
}

const styles = StyleSheet.create({
  banner: { width: "100%", height: 76, maxWidth: 404, alignSelf: "center", justifyContent: "center" },
  seal: { position: "absolute", left: 0, top: 0 },
  clip: { position: "absolute", left: 0, right: 0, top: 0, height: 76, overflow: "hidden" },
  type: { marginLeft: 78, marginRight: "18%", gap: 2 },
  name: { fontSize: 17, fontWeight: "800", lineHeight: 21, letterSpacing: 0.15, color: "#FFFCF1" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  gem: { width: 3, height: 3, transform: [{ rotate: "45deg" }] },
  rank: { fontSize: 10, fontWeight: "800", letterSpacing: 0.65 },
  entry: { fontSize: 11, lineHeight: 15, fontWeight: "600", flexShrink: 1 },
});

function Edge({ colour, reverse = false }: { colour: string; reverse?: boolean }) {
  return (
    <Svg width={44} height={14} viewBox="0 0 44 14">
      <G transform={reverse ? "translate(44 0) scale(-1 1)" : undefined}>
        <Path
          fill={colour}
          d="M0 7L30 6.35L33 7L30 7.65Z M38 1Q38.5 6 43 7Q38.5 8 38 13Q37.5 8 33 7Q37.5 6 38 1Z"
        />
        <Circle cx={38} cy={7} r={1.3} fill="#FFFAF0" />
      </G>
    </Svg>
  );
}
