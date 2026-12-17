import React, { memo, useId } from "react";
import { Animated, StyleSheet, View } from "react-native";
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

/** Silk behind the member's name and portrait, with a transparent trailing edge. */
export const ArrivalRibbon = memo(function ArrivalRibbon({ finish }: { finish: Light }) {
  const key = "ribbon" + useId().replace(/\W/g, "");
  const url = (id: string) => "url(#" + key + id + ")";
  const { accent, dark, highlight } = finish;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 360 76" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={key + "body"} x1="0%" x2="100%" y1="0%" y2="0%">
            <Stop offset="0" stopColor={dark} stopOpacity=".73" />
            <Stop offset=".18" stopColor="#0E0A14" stopOpacity=".99" />
            <Stop offset=".56" stopColor="#090B12" stopOpacity=".95" />
            <Stop offset=".86" stopColor={dark} stopOpacity=".9" />
            <Stop offset="1" stopColor={dark} stopOpacity=".04" />
          </LinearGradient>
          <LinearGradient id={key + "edge"} x1="0%" x2="100%" y1="0%" y2="0%">
            <Stop offset="0" stopColor={accent} stopOpacity=".21" />
            <Stop offset=".18" stopColor={highlight} />
            <Stop offset=".47" stopColor={accent} stopOpacity=".3" />
            <Stop offset=".69" stopColor={highlight} />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </LinearGradient>
          <RadialGradient id={key + "spark"} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset=".16" stopColor={highlight} stopOpacity=".85" />
            <Stop offset=".49" stopColor={accent} stopOpacity=".31" />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Path d="M37 9H352L337 26L359 25L322 68H37Q5 68 5 38T37 9Z" fill={url("body")} />
        <Path d="M26 10L47 8L360 9L327 10H36Z M23 66L322 66L354 48L325 68H48Z" fill={url("edge")} />
        <Ellipse cx="83" cy="9" rx="72" ry="5" fill={url("spark")} />
        <Ellipse cx="227" cy="66" rx="91" ry="6" fill={url("spark")} />
        <Path d="M240 60Q302 57 354 16Q318 54 240 60Z" fill={url("edge")} opacity=".46" />
      </Svg>
    </View>
  );
});

const motes = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 191 + 13) % 396,
  y: ((i * 311 + 45) % 650) + 76,
  r: 0.7 + ((i * 29) % 7) * 0.23,
}));

/** Moving pools of light, a focus pull and two depths of dust. All are driven
 * by the same scene clock as the portrait. Never starts another player. */
export const ArrivalCurtain = memo(function ArrivalCurtain({
  finish,
  phase,
}: {
  finish: Light;
  phase: Animated.Value | null;
}) {
  const key = "light" + useId().replace(/\W/g, "");
  const { dark, accent, highlight } = finish;
  const url = (id: string) => "url(#" + key + id + ")";
  const travel = (x: number[], y: number[], rest: number) =>
    phase ? phase.interpolate({ inputRange: x, outputRange: y, extrapolate: "clamp" }) : rest;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={key + "velvet"} x1="0%" x2="0%" y1="0%" y2="100%">
            <Stop offset="0" stopColor="#03030A" stopOpacity=".16" />
            <Stop offset=".124" stopColor="#060813" stopOpacity=".94" />
            <Stop offset=".31" stopColor="#060611" stopOpacity=".99" />
            <Stop offset=".71" stopColor="#06050D" stopOpacity=".99" />
            <Stop offset=".82" stopColor="#070813" stopOpacity=".92" />
            <Stop offset="1" stopColor="#060711" stopOpacity=".04" />
          </LinearGradient>
          <RadialGradient id={key + "halo"} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={highlight} stopOpacity=".94" />
            <Stop offset=".14" stopColor={accent} stopOpacity=".68" />
            <Stop offset=".5" stopColor={dark} stopOpacity=".83" />
            <Stop offset="1" stopColor={dark} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={400} height={800} fill={url("velvet")} />
        <Ellipse cx={200} cy={198} rx={292} ry={189} fill={url("halo")} />
        <Ellipse cx={209} cy={540} rx={308} ry={180} fill={url("halo")} opacity={0.83} />
      </Svg>
      {[0, 1].map((layer) => (
        <Animated.View
          key={layer}
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: travel([0, 0.13, 0.27, 0.54, 0.82, 1], [0, 0.88, 0.57, 0.97, 0.62, 0], 0.85),
              transform: [
                {
                  translateY: travel([0, 0.25, 0.7, 1], layer ? [140, 32, -17, -161] : [71, 14, -4, -74], 0),
                },
                {
                  scale: travel(
                    [0, 0.19, 0.56, 0.84, 1],
                    layer ? [0.55, 0.91, 1.08, 1.16, 1.55] : [0.86, 0.97, 1, 1.02, 1.32],
                    1,
                  ),
                },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id={key + "dust" + layer} cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#FFFDF4" />
                <Stop offset=".18" stopColor={highlight} stopOpacity=".79" />
                <Stop offset=".48" stopColor={accent} stopOpacity=".25" />
                <Stop offset="1" stopColor={accent} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            {motes.slice(layer * 21, layer * 21 + 21).map(({ x, y, r }, i) => (
              <Circle
                key={i}
                cx={x}
                cy={y}
                r={r * (layer ? 4.7 : 1.9)}
                opacity={0.38 + (i % 6) * 0.11}
                fill={url("dust" + layer)}
              />
            ))}
          </Svg>
        </Animated.View>
      ))}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: travel(
              [0, 0.07, 0.19, 0.33, 0.62, 0.86, 0.97, 1],
              [0, 0.76, 0.53, 0.26, 0.4, 0.28, 0.62, 0],
              0.3,
            ),
            transform: [{ translateX: travel([0, 0.24, 0.68, 1], [-100, -22, 36, 125], 0) }],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={key + "beam"} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={highlight} stopOpacity=".9" />
              <Stop offset=".32" stopColor={accent} stopOpacity=".35" />
              <Stop offset="1" stopColor={accent} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx={125} cy={246} rx={46} ry={290} fill={url("beam")} transform="rotate(32 125 246)" />
          <Ellipse cx={143} cy={237} rx={9} ry={241} fill={url("beam")} transform="rotate(29 143 237)" />
          <Ellipse cx={292} cy={187} rx={55} ry={249} fill={url("beam")} transform="rotate(-17 292 187)" />
        </Svg>
      </Animated.View>
    </View>
  );
});
