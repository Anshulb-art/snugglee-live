import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { hasArrivalFilm } from "../components/entrancePlayback";
import { FilmSurround, filmInk, FilmMatte, ArrivalCurtain } from "./ArrivalAccents";
import { classicEntranceSpec } from "../components/classicEntranceSpecs";
import type { EntranceStyle } from "./entranceStyle";
import { EntranceLandscape } from "./EntranceLandscape";
import { nobilityRank } from "../components/nobilityRanks";

type Props = {
  name: string;
  uri?: string | null;
  mode?: EntranceStyle;
  frameSku?: string;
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
  uri,
  frameSku,
  mode = "ride",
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
  const [size, measure] = useState({
    width: 370,
    height: mode === "cinematic" ? 700 : 300,
  });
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
  const slim = mode === "banner" && !compact;
  const full = mode === "cinematic" && !compact;
  const column = full && size.height >= 350;
  const narrow = size.width < 315;
  const tall = column && size.height >= 620;
  const avatarSize = column
    ? tall
      ? Math.min(119, Math.round(size.height * 0.14))
      : 71
    : slim || compact
      ? narrow
        ? 46
        : 54
      : size.height < 210
        ? 46
        : 60;
  const accent = finish.highlight;
  const sign = classicEntranceSpec(variant)?.direction === "left" ? -1 : 1;
  const distance = sign * size.width;
  // Follow the direction, braking and departure of the artwork. Use native
  // transforms for both rows so the layout on either side stays stationary.
  const carry = tween(
    [0, 0.045, 0.099, 0.156, 0.23, 0.47, 0.74, 0.826, 0.902, 0.97, 1],
    [-1.12, -0.76, -0.28, -0.056, -0.024, -0.004, 0.022, 0.035, 0.23, 0.83, 1.22].map((d) => d * distance),
  );
  const portrait = (
    <View
      testID="arrival-portrait"
      style={{
        width: avatarSize,
        height: avatarSize,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {frameSku ? (
        <AnimatedSeatFrame
          variant={resolveFrameVariant(frameSku)}
          size={avatarSize - 24}
          motionEnabled={!still}
        >
          <Avatar name={name} uri={uri} size={avatarSize * 0.7} />
        </AnimatedSeatFrame>
      ) : (
        <View
          style={{
            borderRadius: avatarSize,
            backgroundColor: finish.dark,
            borderColor: accent,
            borderWidth: 1.5,
            padding: 2,
          }}
        >
          <Avatar name={name} uri={uri} size={avatarSize - 12} />
        </View>
      )}
    </View>
  );
  const person = (
    <View
      style={{
        flexShrink: 1,
        alignItems: column ? "center" : "flex-start",
        maxWidth: column ? "90%" : undefined,
      }}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
        minimumFontScale={0.73}
        style={[
          styles.name,
          {
            fontSize: column ? (tall ? 32 : 22) : slim || compact ? 16 : 20,
            letterSpacing: column ? -0.55 : -0.3,
            lineHeight: column ? (tall ? 40 : 29) : 23,
          },
        ]}
      >
        {name}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.15}
        minimumFontScale={0.75}
        style={[
          styles.label,
          {
            color: accent,
            fontSize: column ? (tall ? 12 : 10) : 10,
            letterSpacing: column ? 2 : slim || compact ? 0.1 : 1.25,
          },
        ]}
      >
        {slim || compact ? label : label.toUpperCase()}
      </Text>
    </View>
  );
  const subject = (
    <View
      testID="entrance-single-subject"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {children}
    </View>
  );
  // Camera movement is authored in the frames. A second moving parent would
  // move the horizon, obscure the vehicle and unseat the member's name.
  const movie = !compact && hasArrivalFilm(variant);
  const titleHeight = size.height < 210 ? 50 : 64;
  const shotWidth = Math.max(
    1,
    Math.min(
      size.width,
      670,
      (column ? size.height * (tall ? 0.412 : 0.49) : size.height - titleHeight + 3) * 1.75,
    ),
  );
  const shotHeight = shotWidth / 1.75;
  const shotTop = column
    ? size.height * (tall ? 0.535 : 0.68) - shotHeight / 2
    : titleHeight - 3 + Math.max(0, size.height - titleHeight + 3 - shotHeight) / 2;
  const bannerShot = Math.min(size.width * 0.42, size.height * 1.75);
  const shot = movie ? (
    <View
      testID="arrival-movie-window"
      style={{
        position: "absolute",
        left: slim ? size.width - bannerShot : (size.width - shotWidth) / 2,
        top: slim ? (size.height - bannerShot / 1.75) / 2 : shotTop,
        width: slim ? bannerShot : shotWidth,
        height: slim ? bannerShot / 1.75 : shotHeight,
      }}
    >
      {subject}
      <FilmMatte horizontal={slim} />
    </View>
  ) : null;
  return (
    <Animated.View
      testID="room-arrival-identity"
      pointerEvents="none"
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={name + " arrived · " + description}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0)
          measure((old) => (old.width === width && old.height === height ? old : { width, height }));
      }}
      style={[
        compact ? styles.compact : StyleSheet.absoluteFill,
        {
          overflow: "hidden",
          opacity: tween([0, 0.058, 0.934, 1], [0, 1, 1, 0]),
        },
      ]}
    >
      {slim || compact ? (
        <Animated.View
          testID={compact ? "arrival-still" : "arrival-banner"}
          style={[
            styles.ribbon,
            {
              transform: [{ translateX: compact ? 0 : carry }],
              paddingRight: movie ? bannerShot - 4 : slim ? "34%" : 18,
              backgroundColor: filmInk,
              borderRadius: slim ? size.height / 2 : 24,
              borderColor: finish.accent + "66",
              borderWidth: 1,
              overflow: "hidden",
            },
          ]}
        >
          {movie ? (
            shot
          ) : slim ? (
            <View
              style={{
                position: "absolute",
                right: 0,
                width: "36%",
                top: 1,
                bottom: 1,
              }}
            >
              {subject}
            </View>
          ) : null}
          {portrait}
          {person}
        </Animated.View>
      ) : (
        <>
          {column && !movie && <ArrivalCurtain finish={finish} phase={phase} />}
          {movie ? (
            <FilmSurround
              top={Math.max(0, (shotTop - 1) / size.height)}
              end={Math.min(1, (shotTop + shotHeight + 1) / size.height)}
              accent={finish.accent}
              full={column}
            />
          ) : (
            <View
              style={
                column
                  ? {
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: tall ? "33%" : "34%",
                      bottom: tall ? "19%" : 0,
                    }
                  : StyleSheet.absoluteFill
              }
            >
              <EntranceLandscape variant={variant} sku={sku} phase={phase} finish={finish} />
            </View>
          )}
          <Animated.View
            testID={full ? "arrival-cinematic" : "arrival-ride"}
            style={
              movie
                ? StyleSheet.absoluteFill
                : [
                    column
                      ? {
                          position: "absolute",
                          left: 0,
                          right: 0,
                          top: tall ? "39%" : "43%",
                          bottom: tall ? "25%" : "6%",
                        }
                      : {
                          position: "absolute",
                          left: 0,
                          right: 0,
                          top: titleHeight - 4,
                          bottom: 2,
                        },
                    {
                      transform: [
                        {
                          translateX: column
                            ? 0
                            : tween(
                                [0, 0.25, 0.76, 1],
                                [-0.045, 0, 0, 0.048].map((x) => distance * x),
                              ),
                        },
                        {
                          scale: tween([0, 0.19, 0.63, 0.88, 1], [0.89, 0.98, 1, 0.993, 1.015]),
                        },
                      ],
                    },
                  ]
            }
          >
            {movie ? shot : subject}
          </Animated.View>
          {column ? (
            <Animated.View
              testID="arrival-spotlight"
              style={{
                position: "absolute",
                top: tall ? "12%" : "3%",
                left: 12,
                right: 12,
                alignItems: "center",
                opacity: tween([0, 0.035, 0.16, 0.837, 0.94, 1], [0, 0, 1, 1, 0, 0]),
                transform: [
                  {
                    translateY: tween([0, 0.055, 0.135, 0.21, 0.8, 0.905, 1], [20, 15, 3, 0, 0, -6, -22]),
                  },
                  {
                    scale: tween([0, 0.085, 0.163, 0.223, 0.8, 1], [0.86, 0.94, 0.99, 1, 1, 1.032]),
                  },
                ],
              }}
            >
              {portrait}
              {person}
            </Animated.View>
          ) : (
            <Animated.View
              testID="arrival-travel-tag"
              style={[
                styles.ribbon,
                {
                  position: "absolute",
                  top: 0,
                  alignSelf: "center",
                  height: titleHeight,
                  width: "96%",
                  maxWidth: 470,
                  justifyContent: "center",
                  opacity: tween([0, 0.07, 0.155, 0.86, 0.956, 1], [0, 0.5, 1, 1, 0, 0]),
                  transform: [
                    {
                      translateY: tween([0, 0.055, 0.12, 0.19, 0.85, 1], [13, 9, 2, 0, 0, -11]),
                    },
                  ],
                },
              ]}
            >
              {portrait}
              {person}
            </Animated.View>
          )}
        </>
      )}
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  compact: { width: "100%", height: 76, maxWidth: 404, alignSelf: "center" },
  ribbon: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    flexDirection: "row",
    paddingLeft: 4,
    gap: 6,
    alignSelf: "center",
  },
  name: {
    color: "#FFF8F0",
    fontWeight: "700",
    textShadowColor: "#080516",
    textShadowRadius: 5,
    textShadowOffset: { width: 0, height: 1 },
  },
  label: {
    fontWeight: "600",
    lineHeight: 17,
    textShadowColor: "#050416",
    textShadowRadius: 4,
  },
});
