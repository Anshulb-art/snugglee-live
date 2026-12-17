import React, { memo, useId } from "react";
import { TRAIL_ART } from "../components/vehicleEntranceTextures";
import { Animated, Image, StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

type Light = { dark: string; accent: string; highlight: string };
type Props = {
  variant: string;
  sku?: string;
  phase: Animated.Value | null;
  finish: Light;
};

// Texture coordinates in the 400 × 300 light field. A fixed seed keeps the
// particles in place on every room update. Only the two parent layers move.
const dust = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 137 + 59) % 440) - 20,
  y: 44 + ((i * 83 + i * i * 3) % 182),
  r: 0.42 + ((i * 71) % 17) * 0.055,
  alpha: 0.28 + ((i * 257) % 43) * 0.014,
}));

/** Lighting only. The caller owns the sole subject, media clock and lifecycle. */
export const EntranceLandscape = memo(function EntranceLandscape({ variant, sku, phase, finish }: Props) {
  const id = "lux" + useId().replace(/[^a-z0-9]/gi, "");
  const { dark, accent, highlight } = finish;
  const road = /motor|trike|car|limo|infernal|convertible|roadster|rosso/.test(variant);
  const gold = sku === "entrance_phoenix_pursuit",
    eclipse = sku === "entrance_eclipse_run";
  const jade = sku === "entrance_dragon_crown";
  const sky = /private_jet|star_cruiser/.test(variant);
  const soft = /blossom|angel|pegasus|sovereign/.test(variant);
  const scale = (inputRange: number[], outputRange: number[], rest: number) =>
    phase ? phase.interpolate({ inputRange, outputRange, extrapolate: "clamp" }) : rest;
  const glow = (key: string) => "url(#" + id + key + ")";
  const floor = /hypercar|limo/.test(variant) ? 61 : 66;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="entrance-panorama">
      <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id + "smoke"} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor="#090917" stopOpacity="0" />
            <Stop offset=".085" stopColor="#070812" stopOpacity=".37" />
            <Stop offset=".26" stopColor="#05060E" stopOpacity=".76" />
            <Stop offset=".69" stopColor="#05060E" stopOpacity=".83" />
            <Stop offset=".89" stopColor="#080910" stopOpacity=".67" />
            <Stop offset="1" stopColor="#080913" stopOpacity="0" />
          </LinearGradient>
          <RadialGradient id={id + "wash"} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={accent} stopOpacity=".44" />
            <Stop offset=".39" stopColor={dark} stopOpacity=".86" />
            <Stop offset="1" stopColor={dark} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={id + "light"} x1="0%" x2="100%" y1="0%" y2="0%">
            <Stop offset="0" stopColor={accent} stopOpacity="0" />
            <Stop offset=".28" stopColor={accent} stopOpacity=".4" />
            <Stop offset=".5" stopColor={highlight} stopOpacity=".84" />
            <Stop offset=".76" stopColor={accent} stopOpacity=".25" />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect width={400} height={300} fill={glow("smoke")} />
        <Ellipse cx={200} cy={131} rx={257} ry={133} fill={glow("wash")} />
        {(road || sky) && (
          <Path
            d={
              sky
                ? "M0 184L363 58L0 183Z M0 190L310 82L0 188Z"
                : "M0 174L400 175L0 175.5Z M12 180H350L100 181Z"
            }
            opacity={0.3}
            fill={glow("light")}
          />
        )}
      </Svg>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: scale([0, 0.13, 0.33, 0.51, 0.76, 0.9, 1], [0, 0.95, 0.6, 1, 0.61, 0.94, 0], 0.83),
            transform: [
              { translateX: scale([0, 0.21, 0.76, 1], [-74, -16, 11, 80], 0) },
              { scaleX: scale([0, 0.26, 0.61, 1], [0.6, 1, 1.08, 0.76], 1) },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={id + "halo"} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={highlight} stopOpacity=".9" />
              <Stop offset=".14" stopColor={accent} stopOpacity=".68" />
              <Stop offset=".54" stopColor={accent} stopOpacity=".2" />
              <Stop offset="1" stopColor={accent} stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id={id + "mist"} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={highlight} stopOpacity=".74" />
              <Stop offset=".33" stopColor={highlight} stopOpacity=".26" />
              <Stop offset="1" stopColor={accent} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={gold ? 104 : jade ? 250 : 182}
            cy={125}
            rx={road ? 226 : 151}
            ry={111}
            fill={glow("halo")}
            opacity={soft ? 0.6 : 0.89}
          />
          <Ellipse cx={295} cy={road ? 130 : 88} rx={94} ry={56} fill={glow("mist")} opacity={0.52} />
          {road && (
            <>
              <Ellipse cx={200} cy={floor * 3} rx={206} ry={26} fill={glow("halo")} />
              <Ellipse cx={210} cy={floor * 3 + 1} rx={146} ry={2.2} fill={glow("mist")} />
              <Ellipse cx={176} cy={floor * 3 + 8} rx={112} ry={1.2} fill={glow("halo")} />
            </>
          )}
          {eclipse && <Ellipse cx={200} cy={110} rx={196} ry={10} fill={glow("mist")} />}
          {jade && <Ellipse cx={120} cy={89} rx={133} ry={66} fill={glow("mist")} opacity={0.6} />}
        </Svg>
      </Animated.View>
      {(gold || jade || eclipse) && (
        <Animated.View
          style={{
            position: "absolute",
            left: "-32%",
            top: jade ? "9%" : gold ? "20%" : "22%",
            width: "145%",
            height: jade ? "50%" : "40%",
            opacity: scale(
              [0, 0.12, 0.25, 0.52, 0.73, 0.85, 0.96, 1],
              [0, 0.78, 0.26, 0.7, 0.33, 0.92, 0.1, 0],
              0.73,
            ),
            transform: [
              { translateX: scale([0, 0.16, 0.4, 0.66, 0.82, 1], [-242, -68, 12, -32, 6, 260], 0) },
              { translateY: scale([0, 0.24, 0.46, 0.68, 0.85, 1], [20, -9, 4, -21, 5, 14], 0) },
              { rotate: jade ? "-26deg" : gold ? "-13deg" : "-4deg" },
              { scaleY: scale([0, 0.31, 0.54, 0.75, 1], [0.6, 1.08, 0.72, 1.2, 0.7], 1) },
            ],
          }}
        >
          <Image
            source={eclipse ? TRAIL_ART.ion : gold ? TRAIL_ART.fire : TRAIL_ART.gold}
            fadeDuration={0}
            style={{ width: "100%", height: "100%" }}
            resizeMode="stretch"
            accessible={false}
          />
        </Animated.View>
      )}
      {[0, 1].map((layer) => (
        <Animated.View
          key={layer}
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: scale(
                [0, 0.12, 0.32, 0.5, 0.7, 0.87, 1],
                layer ? [0, 0.4, 0.96, 0.58, 1, 0.55, 0] : [0, 0.87, 0.45, 0.77, 0.48, 0.96, 0],
                0.72,
              ),
              transform: [
                { translateX: scale([0, 1], road ? [42, -40] : [-22, 25], 0) },
                { translateY: scale([0, 1], layer ? [29, -36] : [4, -14], 0) },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={id + "point" + layer} cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={highlight} stopOpacity=".94" />
                <Stop offset=".24" stopColor={accent} stopOpacity=".49" />
                <Stop offset="1" stopColor={accent} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            {dust
              .slice(layer * 24, layer * 24 + 24)
              .map(({ x, y, r, alpha }, i) =>
                i % 4 === 0 ? (
                  <Circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={r * (soft ? 9 : 5)}
                    fill={glow("point" + layer)}
                    opacity={alpha}
                  />
                ) : road && i % 3 === 0 ? (
                  <Path
                    key={i}
                    d={`M${x} ${y}l${gold ? 23 : 9} ${gold ? 5 : 1}l-1 1Z`}
                    opacity={alpha}
                    fill={accent}
                  />
                ) : (
                  <Circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={r * (layer ? 1 : 0.67)}
                    fill={i % 3 ? highlight : accent}
                    opacity={alpha}
                  />
                ),
              )}
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
});
