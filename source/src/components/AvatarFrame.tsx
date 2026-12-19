import React, { memo, useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Image, Platform, StyleSheet, View } from "react-native";
import { AvatarDecorationContext } from "./AvatarDecorationContext";
import { SOVEREIGN_FRAME } from "./SovereignArtwork";
import { NobilityFrame } from "./NobilityArt";
import { nobilityRank } from "./nobilityRanks";
import { PremiumFrameArt } from "./PremiumFrameArt";
import { milestoneFrameLayout, MilestoneFrameLayout } from "./milestoneFrameLayout";
import { JewelVariant, jewelFrame, JewelFrameArt, JEWEL_OPENING, MilestoneLights } from "./JewelFrameArt";
type NobilityFrameVariant = `nobility${1 | 2 | 3 | 4 | 5}`;
export type FrameVariant =
  | JewelVariant
  | NobilityFrameVariant
  | "aurora"
  | "amethyst"
  | "royal"
  | "sovereign"
  | "velvet"
  | "crystal"
  | "petal"
  | "tier1"
  | "tier2"
  | "tier3"
  | "tier4"
  | "tier5"
  | "tier6"
  | "tier7"
  | "level20"
  | "level40"
  | "level60"
  | "level80"
  | "level100";
const framePalettes: Record<
  Exclude<FrameVariant, NobilityFrameVariant | JewelVariant>,
  [string, string, string]
> = {
  amethyst: ["#BF79FF", "#4E138B", "#FFE3FF"],
  tier1: ["#42F0B0", "#065E56", "#C5FFF1"],
  tier2: ["#3EB8FF", "#093893", "#D7F7FF"],
  tier3: ["#AD65FF", "#4D118D", "#F6E5FF"],
  tier4: ["#FF78C2", "#9D125B", "#FFE5F7"],
  tier5: ["#FF8629", "#AA2113", "#FFF4BD"],
  tier6: ["#45F5BC", "#015349", "#DDFFED"],
  tier7: ["#CA66FF", "#450681", "#FFE2FF"],
  level20: ["#EAF7FF", "#6AA8D8", "#FFFFFF"],
  level40: ["#E6B9FF", "#8A45CC", "#FFF0FF"],
  level60: ["#8DFFE1", "#087F6B", "#E9FFF9"],
  level80: ["#FFD08A", "#9D4DCD", "#FFF2C7"],
  level100: ["#FFF3A6", "#24D9FF", "#FFFFFF"],
  crystal: ["#7EFFFF", "#177AAC", "#DCF7FF"],
  petal: ["#FF9BC8", "#AB4390", "#FFE1EF"],
  aurora: ["#70F4ED", "#0B5D86", "#DAFFEE"],
  royal: ["#FFD18B", "#A43F19", "#FFF1BE"],
  sovereign: ["#FFE39C", "#E7A937", "#FFF8D4"],
  velvet: ["#ED6FA0", "#6C115A", "#F7D0E3"],
};
export function resolveFrameVariant(sku: string, name = ""): FrameVariant {
  const match = jewelFrame(sku);
  if (match) return match.key;
  const membership = /^membership_(vip|aristocracy)_([1-8])_frame$/.exec(sku);
  if (membership?.[1] === "aristocracy" && nobilityRank(Number(membership[2])))
    return `nobility${membership[2]}` as NobilityFrameVariant;
  if (membership) return membership[2] === "8" ? "sovereign" : (`tier${membership[2]}` as FrameVariant);
  const key = `${sku} ${name}`.toLowerCase();
  const milestone = /level[_ -]?(20|40|60|80|100)/.exec(key);
  if (milestone) return `level${milestone[1]}` as FrameVariant;
  if (key.includes("amethyst")) return "amethyst";
  if (key.includes("crystal_petal")) return "petal";
  if (key.includes("crystal_frost")) return "crystal";
  if (key.includes("sovereign") || key.includes("crown")) return "sovereign";
  if (key.includes("royal")) return "royal";
  if (key.includes("velvet")) return "velvet";
  return "aurora";
}
/** One native clock drives all the decorations on a seat. The portrait is
 * never a child of a moving view. Catalog grids opt out of all clocks. */
export function useFrameClock(duration: number) {
  const [active, setActive] = useState(false);
  const [reduced, setReduced] = useState(true);
  const enabled = duration > 0;
  useEffect(() => {
    if (!enabled) {
      // Re-read the current preference before resuming a previously hidden seat.
      setActive(false);
      setReduced(true);
      return;
    }
    let mounted = true,
      changed = false;
    setActive(AppState.currentState === "active");
    setReduced(true);
    const state = AppState.addEventListener("change", (value) => {
      if (mounted) setActive(value === "active");
    });
    const preference = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      if (mounted) setReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted && !changed) setReduced(value !== false);
      })
      .catch(() => {});
    return () => {
      mounted = false;
      state.remove();
      preference.remove();
    };
  }, [enabled]);
  const running = active && !reduced && enabled;
  const phase = useMemo(() => (running ? new Animated.Value(0) : null), [running]);
  useEffect(() => {
    if (!phase) return;
    phase.setValue(0);
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        isInteraction: false,
        // The web timing fallback doesn't repeat a native loop. Let Animated.loop
        // schedule each iteration there and keep mobile motion on the UI thread.
        useNativeDriver: Platform?.OS !== "web",
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      phase.stopAnimation();
    };
  }, [phase, duration]);
  return phase;
}

export const AnimatedSeatFrame = memo(function AnimatedSeatFrame({
  children,
  size = 68,
  variant = "aurora",
  speaking = false,
  motionEnabled = true,
  fitPortrait,
}: {
  children: React.ReactNode;
  size?: number;
  variant?: FrameVariant;
  speaking?: boolean;
  motionEnabled?: boolean;
  /** Optional catalog portrait target. Size still caps the entire frame. */
  fitPortrait?: number;
}) {
  const jewel = jewelFrame(variant);
  const nobilityTier = variant.startsWith("nobility") ? Number(variant.slice(8)) : 0;
  const rank = nobilityRank(nobilityTier);
  const palette: [string, string, string] = jewel
    ? [jewel.colors.metal, jewel.colors.shadow, jewel.colors.tint]
    : rank
      ? [rank.accent, rank.dark, rank.highlight]
      : (framePalettes[variant as Exclude<FrameVariant, NobilityFrameVariant | JewelVariant>] ??
        framePalettes.aurora);
  const outerLimit = Math.max(36, (Number.isFinite(size) ? size : 68) + 24);
  const fraction = jewel
    ? ("opening" in jewel.colors ? jewel.colors.opening : JEWEL_OPENING)
    : variant === "sovereign" ? 0.645 : rank ? 0.738 : 0.755;
  // The cutouts differ by design. Match face size in the shop without stretching
  // a jewel or clipping a tall milestone. Worn artwork keeps its original size.
  const diameter = fitPortrait && Number.isFinite(fitPortrait) && fitPortrait > 0 && !variant.startsWith("level")
    ? Math.max(36, Math.min(outerLimit, fitPortrait / fraction))
    : outerLimit;
  const milestone = variant.startsWith("level") ? milestoneFrameLayout(variant, diameter) : null;
  const sovereign = variant === "sovereign";
  // Frame artwork and portrait share one sizing contract; no double metal rings.
  const duration = !motionEnabled
    ? 0
    : jewel
      ? jewel.dynamic
        ? jewel.colors.time
        : 0
      : milestone
        ? 2500
        : speaking
          ? 1900
          : 0;
  const phase = useFrameClock(duration);
  const opening =
    milestone?.portrait.diameter ??
    diameter * fraction;
  const portraitLeft = milestone?.portrait.left ?? (diameter - opening) / 2;
  const portraitTop = milestone?.portrait.top ?? (diameter - opening) / 2;
  return (
    <View
      style={{
        width: diameter,
        height: diameter,
        aspectRatio: 1,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        alignSelf: "center",
        overflow: "visible",
      }}
    >
      {speaking && (
        <SpeakingAura pulse={phase} diameter={diameter} accent={palette[0]} highlight={palette[2]} />
      )}
      <AvatarDecorationContext.Provider value={opening}>
        <View
          style={{
            position: "absolute",
            left: portraitLeft,
            top: portraitTop,
            width: opening,
            height: opening,
            aspectRatio: 1,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          {children}
        </View>
      </AvatarDecorationContext.Provider>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3 }]}>
        {jewel ? (
          <JewelFrameArt size={diameter} phase={phase} style={jewel.style} />
        ) : milestone ? (
          <>
            <MilestoneFrame layout={milestone} />
            {phase && (
              <MilestoneLights
                phase={phase}
                x={portraitLeft}
                y={portraitTop}
                size={opening}
                hue={palette[0]}
              />
            )}
          </>
        ) : rank ? (
          <NobilityFrame tier={nobilityTier} size={diameter} />
        ) : sovereign ? (
          <Image
            source={SOVEREIGN_FRAME}
            accessible={false}
            resizeMode="contain"
            fadeDuration={0}
            style={{ width: diameter, height: diameter, transform: [{ translateY: -diameter * 0.023 }] }}
          />
        ) : (
          <PremiumFrameArt size={diameter} colors={palette} variant={variant} />
        )}
      </View>
    </View>
  );
});
function MilestoneFrame({ layout }: { layout: MilestoneFrameLayout }) {
  // Both bitmap axes use the same scale. The viewport selects the authored cell.
  return (
    <View pointerEvents="none" style={{ position: "absolute", ...layout.frame, overflow: "hidden" }}>
      <Image
        accessible={false}
        source={require("../../assets/badges/snugglee-milestone-frames-v1.png")}
        fadeDuration={0}
        resizeMode="stretch"
        style={{ position: "absolute", ...layout.sheet }}
      />
    </View>
  );
}

const SpeakingAura = memo(function SpeakingAura({
  diameter,
  accent,
  highlight,
  pulse,
}: {
  diameter: number;
  accent: string;
  highlight: string;
  pulse: Animated.Value | null;
}) {
  const reduced = !pulse;
  const glint = Math.max(5, diameter * 0.092);
  return (
    <>
      <Animated.View
        pointerEvents="none"
        accessible={false}
        testID="frame-speaker-halo"
        style={{
          position: "absolute",
          width: diameter - 2,
          height: diameter - 2,
          borderRadius: diameter / 2,
          borderWidth: Math.max(1.7, diameter * 0.033),
          borderColor: accent,
          opacity: reduced
            ? 0.88
            : pulse.interpolate({ inputRange: [0, 0.16, 0.66, 1], outputRange: [0, 1, 0.65, 0] }),
          transform: [
            { scale: reduced ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.91, 1.04] }) },
          ],
        }}
      />
      {!reduced && (
        <Animated.View
          testID="frame-speaker-light"
          pointerEvents="none"
          accessible={false}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 4,
            opacity: pulse.interpolate({ inputRange: [0, 0.25, 0.7, 1], outputRange: [0, 0.93, 1, 0] }),
            transform: [
              { rotate: pulse.interpolate({ inputRange: [0, 1], outputRange: ["19deg", "72deg"] }) },
            ],
          }}
        >
          {[false, true].map((far) => (
            <View
              key={String(far)}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: (diameter - glint) / 2,
                top: diameter * (far ? 0.904 : 0.096) - glint / 2,
                width: glint,
                height: glint,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  position: "absolute",
                  width: glint * 1.45,
                  height: glint * 0.25,
                  borderRadius: glint,
                  backgroundColor: highlight,
                }}
              />
              <View
                style={{
                  width: glint * 0.35,
                  height: glint * 1.72,
                  borderRadius: glint,
                  backgroundColor: "#FFFFFF",
                }}
              />
            </View>
          ))}
        </Animated.View>
      )}
    </>
  );
});
