import React, { memo, useId } from "react";
import { Animated, StyleSheet } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { cinematicMotion, entranceContentRect } from "../components/entrancePlayback";
import type { Stage } from "./entranceStages";

type Light = { tint: string; light: string };
type Layer = { phase: Animated.Value; stage: Stage; width: number; height: number; variant: string };
type Clock = { phase: Animated.Value };
const fill = StyleSheet.absoluteFill;
const canvas = {
  width: "100%",
  height: "100%",
  viewBox: "0 0 700 400",
  preserveAspectRatio: "none",
} as const;
function useKey() {
  return "lit" + useId().replace(/\W/g, "");
}
const ink = (id: string) => "url(#" + id + ")";
function cue(phase: Animated.Value, inputRange: number[], outputRange: number[]) {
  return phase.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
}

// A soft centre surrounded by an increasingly diffuse falloff. Use several
// colour stops instead of an SVG filter so the artwork also runs on Android.
function Aura({ id, color }: { id: string; color: string }) {
  return (
    <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
      <Stop offset="0" stopColor={color} />
      <Stop offset=".13" stopColor={color} stopOpacity=".84" />
      <Stop offset=".37" stopColor={color} stopOpacity=".41" />
      <Stop offset=".74" stopColor={color} stopOpacity=".098" />
      <Stop offset="1" stopColor={color} stopOpacity="0" />
    </RadialGradient>
  );
}

function Ground({ phase, stage, width, height, variant }: Layer) {
  const id = useKey();
  // Follow the same trajectory as the tyres or keel, including deceleration.
  const path = cinematicMotion(variant, width, height, 1 / entranceContentRect(variant).height);
  const x = cue(phase, path.inputRange, path.x);
  const scale = cue(phase, path.inputRange, path.scale);
  const boat = stage.air === "wake";
  // Contacts are measured on the registered drawings after transparent
  // padding has been removed. Keep the shadow under the art on wide stages.
  const baseline = variant === "royal_limo" ? 0.8 : variant === "hypercar" ? 0.838 : 0.843;
  const yShift = cue(
    phase,
    path.inputRange,
    path.y.map((y, i) => y + (baseline - 0.5) * path.frameHeight * path.scale[i]),
  );
  const w = path.frameWidth * 1.22;
  const h = Math.min(height, path.frameWidth * 0.54);
  const y = 200,
    r = 268;
  return (
    <Animated.View
      style={{
        position: "absolute",
        width: w,
        height: h,
        left: (width - w) * 0.5,
        top: (height - h) * 0.5,
        transform: [{ translateX: x }, { translateY: yShift }, { scaleX: scale }],
      }}
    >
      <Svg {...canvas}>
        <Defs>
          <Aura id={id} color="#01030b" />
          <Aura id={id + "t"} color={stage.tint} />
          <Aura id={id + "l"} color={stage.light} />
        </Defs>
        <Ellipse cx="350" cy={y} rx={r * 1.22} ry="38" opacity=".8" fill={ink(id)} />
        <Ellipse cx="350" cy={y - 5} rx={r} ry="15" opacity=".92" fill={ink(id)} />
        <Ellipse cx="354" cy={y + 11} rx={r} ry="28" opacity={boat ? 0.43 : 0.34} fill={ink(id + "t")} />
        {!boat && (
          <>
            <Ellipse cx={350 + r * 0.84} cy={y + 14} rx="112" ry="17" opacity=".46" fill={ink(id + "l")} />
            <Ellipse cx={350 - r * 0.87} cy={y + 10} rx="96" ry="20" opacity=".62" fill={ink(id + "t")} />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}

// Three isolated discharges. Each one follows a bright drawing in the atlas.
function Lightning({ phase, stage }: Layer) {
  const id = useKey();
  const flash = cue(
    phase,
    [0, 0.068, 0.116, 0.17, 0.27, 0.46, 0.515, 0.62, 0.858, 0.913, 0.983, 1],
    [0, 0, 0.91, 0.26, 0, 0, 0.68, 0.069, 0, 0.81, 0.04, 0],
  );
  const paths = [
    "M-5 7 L53 41 35 48 94 98 67 90 104 129 126 134 153 170 128 161 179 226 180 247 232 314 M96 120 62 106 26 122 39 111 -3 111 M160 203 139 194 111 200 93 194 68 215",
    "M656 -9 627 31 648 23 583 91 589 72 549 118 574 107 554 146 523 168 493 230 M616 58 626 73 665 85 654 88 708 128 M554 148 591 142 641 155 631 144 700 167",
  ];
  return (
    <Animated.View style={[fill, { opacity: flash }]}>
      <Svg {...canvas}>
        <Defs>
          <Aura id={id} color={stage.tint} />
        </Defs>
        {paths.map((d, i) => (
          <G key={i} transform="translate(24 22) scale(.93 .89)">
            <Ellipse cx={i ? 588 : 103} cy="115" rx="105" ry="117" fill={ink(id)} opacity=".49" />
            {[12, 5, 2, 0.75].map((w, k) => (
              <Path
                key={k}
                d={d}
                fill="none"
                stroke={k === 3 ? "#ffffff" : stage.light}
                strokeLinejoin="round"
                strokeWidth={w}
                opacity={[0.08, 0.22, 0.59, 1][k]}
              />
            ))}
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
}

// Run the accents in the same local coordinates as the atlas, including its
// entry bank and its exit acceleration. No extra frame timer or image copy.
function Flight({ phase, variant, width, height, stage }: Layer) {
  const id = useKey();
  const path = cinematicMotion(variant, width, height, 1 / entranceContentRect(variant).height);
  const x = cue(phase, path.inputRange, path.x);
  const y = cue(phase, path.inputRange, path.y);
  const scale = cue(phase, path.inputRange, path.scale);
  const rotate = phase.interpolate({ inputRange: path.inputRange, outputRange: path.roll });
  const w = path.frameWidth,
    h = path.frameHeight;
  const dragon = variant === "dragon_rider",
    jet = variant === "private_jet";
  const craft = variant === "star_cruiser";
  const crown = stage.air === "jade";
  const launch = cue(
    phase,
    [0, 0.08, 0.19, 0.32, 0.49, 0.61, 0.72, 0.84, 0.91, 1],
    [0, 0.93, 0.69, 0.32, 0.54, 0.39, 0.61, 0.74, 1, 0],
  );
  const sweep = cue(phase, [0, 0.15, 0.4, 0.7, 0.84, 1], [0.5, 0.9, 0.74, 0.98, 0.85, 1.3]);
  const py = dragon ? 0.61 : jet ? 0.73 : craft ? 0.52 : 0.66;
  const px = dragon ? 0.12 : jet ? 0.27 : craft ? 0.34 : 0.29;
  // The head is pinned to this point in all sixteen drawings.
  const reveal = crown
    ? cue(phase, [0, 0.12, 0.19, 0.26, 0.7, 0.81, 0.9, 1], [0, 0, 0.94, 1, 1, 0.93, 0, 0])
    : 0;
  const dip = crown
    ? cue(
        phase,
        [0, 0.12, 0.25, 0.35, 0.64, 0.78, 0.9, 1],
        [-0.2, -0.19, 0.012, 0, -0.014, 0.002, -0.16, -0.16].map((v) => v * h),
      )
    : 0;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: (width - w) * 0.5,
        top: (height - h) * 0.5,
        width: w,
        height: h,
        transform: [{ translateX: x }, { translateY: y }, { rotate }, { scale }],
      }}
    >
      <Animated.View
        testID="flight-wake"
        style={{
          position: "absolute",
          left: (px - 0.83) * w,
          top: (py - 0.17) * h,
          width: 0.86 * w,
          height: 0.34 * h,
          opacity: launch,
          transform: [
            {
              translateX: cue(
                phase,
                [0, 0.15, 0.4, 0.7, 0.84, 1],
                [0.5, 0.9, 0.74, 0.98, 0.85, 1.3].map((n) => (1 - n) * 0.43 * w),
              ),
            },
            { scaleX: sweep },
          ],
        }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 360 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id} x1="0%" x2="100%" y1="0%" y2="0%">
              <Stop offset="0" stopColor={stage.tint} stopOpacity="0" />
              <Stop offset=".54" stopColor={stage.tint} stopOpacity=".43" />
              <Stop offset=".9" stopColor={stage.light} stopOpacity=".9" />
              <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </LinearGradient>
            <Aura id={id + "p"} color={stage.tint} />
          </Defs>
          <Ellipse cx="295" cy="50" rx="65" ry="36" fill={ink(id + "p")} opacity=".48" />
          {[0, 1, 2].map((i) => {
            const end = craft ? [31, 49, 68][i] : 51;
            const y = (jet || craft ? 58 : 21) + i * 19;
            return (
              <Path
                key={i}
                d={`M0 ${y} C135 ${y - 31} 235 ${end + 36} 360 ${end} C233 ${end + 44 - i * 2} 135 ${y - 26} 0 ${y}`}
                fill={ink(id)}
              />
            );
          })}
        </Svg>
      </Animated.View>
      {crown && (
        <Animated.View
          testID="dragon-crown"
          style={{
            position: "absolute",
            left: 0.64 * w,
            top: 0.225 * h,
            width: 0.31 * w,
            height: 0.23 * h,
            opacity: reveal,
            transform: [{ translateY: dip }, { rotate: "13deg" }],
          }}
        >
          <Svg width="100%" height="100%" viewBox="0 0 168 120">
            <Defs>
              <Aura id={id + "j"} color="#28faae" />
              <LinearGradient id={id + "a"} x1="0%" y1="0%" x2="45%" y2="100%">
                {["#d97c19", "#fff8ab", "#de8636", "#ffefa4", "#aa5517", "#fff4a8"].map((c, i) => (
                  <Stop key={i} offset={i * 0.2} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Ellipse cx="84" cy="62" rx="84" ry="57" fill={ink(id + "j")} opacity=".72" />
            <Path
              d="M25 42L53 64 48 34 66 56 84 15 102 56 120 34 115 64 143 42 125 86 Q84 75 43 86Z"
              fill={ink(id + "a")}
              stroke="#ffdfa1"
              strokeWidth="2"
            />
            <Path d="M42 89Q84 80 126 89L124 94Q84 86 44 94Z" fill={ink(id + "a")} />
            <Path
              d="M84 33L98 61 84 78 70 61Z M44 61L64 71 50 77Z M124 61L104 71 118 77Z"
              fill="#006657"
              stroke="#fff9bb"
              strokeWidth="2"
            />
            <Path d="M84 33L87 58 70 61Z M87 58L98 61 84 78Z" fill="#41ffc2" />
            <Path d="M84 0Q86 16 101 17Q86 18 84 34Q82 18 67 17Q82 16 84 0" fill="#fffdf3" />
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}

// Fine strokes form a crescent around the car and a gold sun wheel behind
// the level reward. Both are hollow, preserving the room right to the centre.
function Corona({ phase, stage, width, height }: Layer) {
  const id = useKey(),
    sun = stage.air === "sunburst";
  const span = Math.min(width, height * (sun ? 1 : 0.91));
  const opacity = cue(phase, [0, 0.06, 0.19, 0.37, 0.59, 0.78, 0.91, 1], [0, 0, 0.85, 0.67, 0.95, 0.8, 0, 0]);
  const scale = cue(
    phase,
    [0, 0.08, 0.2, 0.39, 0.58, 0.82, 0.95, 1],
    [0.13, 0.27, 0.87, 0.94, 0.98, 0.86, 0.54, 0.25],
  );
  const rotate = phase.interpolate({
    inputRange: [0, 0.13, 0.29, 0.71, 0.87, 1],
    outputRange: (sun ? [-64, -22, 4, 36, 72, 153] : [-97, -76, -57, 8, 39, 61]).map((v) => v + "deg"),
  });
  return (
    <Animated.View
      testID={sun ? "solar-plumes" : "eclipse-corona"}
      style={{
        position: "absolute",
        left: (width - span) * 0.5 - (sun ? 0 : width * 0.075),
        top: (height - span) * 0.5 - (sun ? 0 : height * 0.13),
        width: span,
        height: span,
        opacity,
        transform: [{ rotate }, { scale }],
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 400 400">
        <Defs>
          <Aura id={id + "g"} color={stage.tint} />
          <LinearGradient id={id} x1="10%" y1="0%" x2="92%" y2="100%">
            <Stop offset="0" stopColor={stage.tint} stopOpacity=".28" />
            <Stop offset=".42" stopColor={stage.light} />
            <Stop offset=".66" stopColor="#ffffff" />
            <Stop offset=".87" stopColor={stage.tint} />
            <Stop offset="1" stopColor={stage.tint} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        {[24, 11, 5, 2].map((r, i) => (
          <Circle
            key={r}
            cx="200"
            cy="200"
            r={sun ? 145 : 143}
            fill="none"
            stroke={i < 2 ? stage.tint : ink(id)}
            strokeWidth={r}
            opacity={[0.06, 0.12, 0.32, 1][i]}
          />
        ))}
        {sun ? (
          Array.from({ length: 24 }, (_, i) => (
            <G key={i} transform={`rotate(${i * 15} 200 200)`}>
              <Path
                d={i % 2 ? "M200 25L204 49 200 61 196 49Z" : "M200 1L209 42 200 64 191 42Z"}
                fill={ink(id)}
              />
              <Path d="M200 21L202 44 200 55Z" fill="#fffdd5" />
              <Circle cx="200" cy="69" r="2" fill={stage.light} />
            </G>
          ))
        ) : (
          <>
            <Path d="M57 200A143 143 0 0 1 343 200A143 131 0 0 0 57 200" fill={ink(id)} />
            <Path d="M49 203A151 151 0 0 1 301 88" fill="none" stroke={ink(id)} strokeWidth="1.75" />
            <Ellipse cx="259" cy="70" rx="64" ry="64" fill={ink(id + "g")} />
            <Path
              d="M259 24 C262 67 262 67 305 70 C262 73 262 73 259 116 C256 73 256 73 213 70 C256 67 256 67 259 24"
              fill="#fff8d8"
            />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}

// Fiery pinions unfurl behind the alpha motorcycle when it sweeps across
// the camera. The two sides share a hinge but have different flame lengths.
function Afterburn({ phase }: Layer) {
  const id = useKey();
  const t = [0, 0.1, 0.19, 0.28, 0.46, 0.62, 0.74, 0.83, 0.97, 1];
  const opacity = cue(phase, t, [0, 0.1, 0.76, 0.93, 0.58, 0.84, 0.74, 0.98, 0, 0]);
  const scaleX = cue(phase, t, [0.12, 0.36, 0.91, 0.98, 0.85, 0.98, 0.91, 0.99, 0.42, 0.22]);
  const scaleY = cue(phase, t, [0.1, 0.49, 0.94, 1, 0.85, 0.98, 0.87, 0.99, 0.27, 0.1]);
  return (
    <Animated.View
      testID="pursuit-afterburn"
      style={[fill, { opacity, transform: [{ scaleX }, { scaleY }] }]}
    >
      <Svg {...canvas}>
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="92%" y2="100%">
            <Stop offset="0" stopColor="#fa1f35" stopOpacity=".18" />
            <Stop offset=".14" stopColor="#ff320b" />
            <Stop offset=".49" stopColor="#ffa70a" />
            <Stop offset=".7" stopColor="#fffbb5" />
            <Stop offset="1" stopColor="#ff4f17" stopOpacity="0" />
          </LinearGradient>
          <Aura id={id + "g"} color="#f44e03" />
        </Defs>
        {[0, 1].map((side) => (
          <G key={side} transform={side ? "translate(700 0) scale(-1 1)" : "translate(0 0)"}>
            <Ellipse cx="195" cy="151" rx="191" ry="144" fill={ink(id + "g")} opacity=".63" />
            {Array.from({ length: 9 }, (_, i) => {
              const x = 68 - 7 * i + side * 7,
                y = 6 + 22 * i,
                dx = 165 - 6 * i,
                dy = 55 + 23 * i;
              return (
                <G key={i}>
                  <Path
                    d={`M${x} ${y} C${dx} ${dy} 258 ${48 + i * 20} 355 251 Q${215 + i * 4} ${85 + i * 18} ${dx} ${dy + 4} Q${x + 24} ${dy + 7} ${x} ${y}`}
                    fill={ink(id)}
                  />
                  <Path
                    d={`M${x} ${y} Q${x + 60} ${dy - 5} ${dx} ${dy} L${dx + 54} ${dy + 9} Q${x + 54} ${dy - 12} ${x} ${y}`}
                    fill={ink(id)}
                    opacity=".84"
                  />
                </G>
              );
            })}
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
}

export const BackLight = memo(function BackLight(props: Layer) {
  const { phase, width, stage, variant } = props;
  const air = stage.air;
  const ground = /^(hypercar|thunder_hypercar|royal_limo|infernal_rider|royal_yacht)$/.test(variant);
  const flying = /^(dragon_rider|heavenly_pegasus|private_jet|star_cruiser)$/.test(variant);
  const badge = air === "eclipse" || air === "sunburst";
  return (
    <>
      {badge && <Corona {...props} />}
      {air === "afterburn" && <Afterburn {...props} />}
      {ground && <Ground {...props} />}
      {flying && <Flight {...props} />}
      {air === "storm" && width >= 200 && <Lightning {...props} />}
      {width >= 200 && air !== "wake" && <Specks phase={phase} stage={stage} width={width} front={false} />}
    </>
  );
});

// Irregular, deterministic scatter. Static SVG children are painted once.
// Two depths move at different speeds, with separate periods of visibility.
const scatter = (depth: number) =>
  Array.from({ length: depth ? 15 : 29 }, (_, i) => {
    const seed = Math.imul(i + 43 * depth + 1, 2654435761) >>> 0;
    return {
      x: ((seed >>> 8) % 940) - 120,
      y: (((seed ^ (seed >>> 11)) >>> 0) % 570) - 84,
      r: ((seed % 47) / 47 + 0.4) * (depth ? 1.87 : 0.92),
      angle: (seed >>> 7) % 320,
      alpha: 0.36 + ((seed >>> 19) % 58) / 100,
    };
  });
const flecks = [scatter(0), scatter(1)];
function Specks({
  phase,
  stage,
  width,
  front,
}: Clock & { stage: Light & Pick<Stage, "air" | "travel">; width: number; front: boolean }) {
  const { tint, light } = stage;
  const air = stage.air;
  const id = useKey();
  const petals = air === "petals",
    feathers = air === "feathers";
  const fire = air === "embers" || air === "sparks" || air === "afterburn" || air === "sunburst";
  const falling = petals || feathers || air === "jade";
  const j = front ? 1 : 0;
  const k = front ? 1 : 0.56;
  const travel = stage.travel;
  const drift = travel ? -Math.sign(travel) : falling ? 1 : -0.42;
  const x = cue(
    phase,
    [0, 0.25, 0.52, 0.78, 1],
    [0.3, 0.09, 0.013, -0.092, -0.44].map((n) => -n * width * drift * k),
  );
  const y = cue(
    phase,
    [0, 0.33, 0.79, 1],
    [-0.65, -0.18, 0.19, 0.68].map((n) => n * width * k * (falling ? 0.63 : fire ? -0.56 : -0.29)),
  );
  const roll = phase.interpolate({
    inputRange: [0, 0.34, 0.7, 1],
    outputRange: (falling ? [-11, 3, -4, 12] : [5, 0, -3, -9]).map((n) => n * k + "deg"),
  });
  const opacity = cue(
    phase,
    [0, 0.125, 0.256, 0.395, 0.544, 0.709, 0.863, 0.947, 1],
    front
      ? [0, 0.38, 0.9, 0.51, 0.78, 0.38, 0.93, 0.49, 0]
      : [0.12, 0.97, 0.56, 0.81, 0.47, 0.89, 0.53, 0.98, 0.12],
  );
  const icon = feathers
    ? "M-16 7 C-5 8 4 6 8 1 L4 1 L11 -1 Q16 -5 19 -11 C9 -7 5 -10 -4 -5 L-5 -2 L-6 -4 Q-12 -1 -16 7"
    : "M-9 4 Q-6 -9 7 -5 L6 -2 9 -3 Q7 7 -9 4";
  return (
    <Animated.View
      style={[fill, { opacity, transform: [{ translateX: x }, { translateY: y }, { rotate: roll }] }]}
    >
      <Svg {...canvas}>
        <Defs>
          <Aura id={id} color={tint} />
          <LinearGradient id={id + "p"} x1="0%" y1="0%" x2="53%" y2="100%">
            <Stop offset="0" stopColor="#fffdfa" />
            <Stop offset=".54" stopColor={light} />
            <Stop offset="1" stopColor={tint} />
          </LinearGradient>
        </Defs>
        {flecks[j].map(({ x, y, r, alpha, angle }, i) => {
          const leaf = (petals || feathers || air === "jade") && i % 2 === 0;
          const glow = front || i % 4 === 0;
          const star = !fire && !leaf && i % 4 === 0;
          return (
            <G key={i} transform={`translate(${x} ${y})`} opacity={alpha}>
              {glow && <Circle r={r * (star ? 13 : 8)} fill={ink(id)} opacity=".84" />}
              {leaf ? (
                <Path
                  d={icon}
                  fill={ink(id + "p")}
                  transform={`rotate(${angle}) scale(${r * (front ? 0.81 : 0.91)})`}
                />
              ) : star ? (
                <Path
                  d="M0 -7 Q.5 -.6 5 0 Q.5 .4 0 7 Q-.6 .4 -5 0 Q-.6 -.6 0 -7"
                  fill={light}
                  transform={`rotate(${(angle % 44) - 22}) scale(${r})`}
                />
              ) : fire ? (
                <Ellipse
                  rx={r * 0.75}
                  ry={r * (1.1 + (i % 3))}
                  fill={i % 4 ? light : tint}
                  transform={`rotate(${(angle % 40) + 17})`}
                />
              ) : (
                <Circle r={r} fill={light} />
              )}
            </G>
          );
        })}
      </Svg>
    </Animated.View>
  );
}

// Two orbit radii and a long tapered glint cross outside the face of the gate.
function Orbit({ phase, stage, width, height }: Layer) {
  const id = useKey(),
    shadow = stage.air === "wraith";
  const turn = phase.interpolate({
    inputRange: [0, 0.25, 0.768, 1],
    outputRange: (shadow ? [-73, -16, 24, 139] : [0, 205, 463, 749]).map((n) => n + "deg"),
  });
  const open = cue(
    phase,
    [0, 0.13, 0.33, 0.65, 0.82, 1],
    shadow ? [0.65, 0.85, 0.98, 0.96, 1.01, 0.71] : [0.05, 0.46, 0.91, 1, 0.78, 0.11],
  );
  const light = cue(phase, [0, 0.18, 0.385, 0.59, 0.78, 1], [0, 0.36, 0.83, 0.5, 0.75, 0]);
  return (
    <Animated.View
      style={{
        position: "absolute",
        width: height * 1.75,
        height,
        left: (width - height * 1.75) / 2,
        top: 0,
        opacity: light,
        transform: [{ rotate: turn }, { scale: open }],
      }}
    >
      <Svg {...canvas}>
        <Defs>
          <Aura id={id} color={stage.tint} />
          <LinearGradient id={id + "c"} x1="0%" x2="100%" y1="0%" y2="22%">
            <Stop offset="0" stopColor={stage.tint} stopOpacity="0" />
            <Stop offset=".57" stopColor={stage.tint} stopOpacity=".4" />
            <Stop offset=".97" stopColor={stage.light} />
          </LinearGradient>
        </Defs>
        {(shadow ? [26] : [15, 193]).map((a, i) => (
          <G key={i} transform={`rotate(${a} 350 200)`}>
            <Path d="M168 194 C168 -7 448 -42 518 137 C444 -38 179 -5 168 194" fill={ink(id + "c")} />
            <Path d="M241 44 Q425 -68 519 123" fill="none" stroke={ink(id + "c")} strokeWidth=".94" />
            <Ellipse cx="518" cy="137" rx="33" ry="33" fill={ink(id)} />
            <Circle cx="518" cy="137" r={i ? 1.5 : 2.4} fill="#fcf5ff" />
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
}

function SpeedLines({ phase, stage, width }: Layer) {
  const id = useKey();
  const space = stage.air === "warp";
  const direction = stage.travel < 0 ? 1 : -1;
  return (
    <>
      {[0, 0.394, 0.722].map((t, i) => {
        const times = [t, t + 0.051, t + 0.143, t + 0.263];
        const opacity = cue(phase, times, [0, 0.71, i === 1 ? 0.26 : 0.47, 0]);
        const x = cue(
          phase,
          times,
          [-0.62, -0.23, 0.16, 0.75].map((n) => n * width * direction),
        );
        return (
          <Animated.View key={i} style={[fill, { opacity, transform: [{ translateX: x }] }]}>
            <Svg {...canvas}>
              <Defs>
                <LinearGradient id={id + i} x1="0%" x2="100%" y1="0%" y2="0%">
                  <Stop offset="0" stopColor={stage.light} stopOpacity="0" />
                  <Stop offset=".3" stopColor={stage.light} />
                  <Stop offset="1" stopColor={stage.tint} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              {Array.from({ length: space ? 16 : 7 }, (_, k) => {
                const x = (k * 181 + i * 67) % 715;
                const y = space ? ((k * 107 + 51 * i) % 352) + 29 : 332 + ((k * 71 + 11 * i) % 57);
                const len = space ? 40 + k * 8 : 79 + k * 51;
                return (
                  <Path
                    key={k}
                    d={`M${x} ${y}l${len} ${space ? -2 : 1}`}
                    stroke={ink(id + i)}
                    strokeWidth={k % 2 ? 1 : 2.27}
                    opacity={0.35 + (k % 4) * 0.16}
                  />
                );
              })}
            </Svg>
          </Animated.View>
        );
      })}
    </>
  );
}

function Foam({ phase, stage, width }: Layer) {
  return (
    <>
      {[0, 1].map((i) => {
        const dx = cue(
          phase,
          [0, 0.24, 0.8, 1],
          [0.54, 0.21, -0.15, -0.53].map((x) => (x * width) / (1 + i * 0.7)),
        );
        const wave = cue(
          phase,
          [0, 0.19, 0.28, 0.37, 0.45, 0.53, 0.64, 0.78, 0.87, 1],
          [0, 0.3, 0.78, 0.27, 0.68, 0.39, 0.83, 0.54, 0.27, 0],
        );
        return (
          <Animated.View key={i} style={[fill, { opacity: wave, transform: [{ translateX: dx }] }]}>
            <Svg {...canvas}>
              {Array.from({ length: 39 }, (_, n) => {
                const x = ((n * 353 + n * n * 13 + i * 107) % 1060) - 201,
                  y = 303 + ((n * 119 + 18 * i) % 68);
                const w = ((n * 37) % 85) + 4;
                return (
                  <Path
                    key={n}
                    d={`M${x} ${y} q${w / 2} -3 ${w} 0 q-${w * 0.72} 0 -${w} 1`}
                    fill={stage.light}
                    opacity={0.28 + (n % 4) * 0.11}
                  />
                );
              })}
            </Svg>
          </Animated.View>
        );
      })}
    </>
  );
}

function CrownLight({ phase, width, height }: Layer) {
  const id = useKey(),
    span = Math.min(width, height, 600);
  const t = [0, 0.58, 0.624, 0.67, 0.734, 0.79, 0.819, 0.847, 0.9, 1];
  const opacity = cue(phase, t, [0, 0, 0.81, 0.26, 0.88, 0.4, 1, 0.46, 0, 0]);
  const x = cue(
    phase,
    t,
    [-0.11, -0.11, -0.089, -0.05, -0.02, 0.024, 0.067, 0.095, 0.13, 0.13].map((n) => n * span),
  );
  const size = cue(phase, t, [0, 0, 0.71, 0.4, 0.98, 0.69, 1, 0.67, 0.03, 0]);
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: width / 2 - span * 0.2,
        top: height / 2 - span * 0.483,
        width: span * 0.4,
        height: span * 0.2,
        opacity,
        transform: [{ translateX: x }, { scale: size }],
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 200 100">
        <Defs>
          <Aura id={id} color="#ffac46" />
        </Defs>
        <Ellipse cx="100" cy="50" rx="50" ry="50" fill={ink(id)} />
        <Path d="M1 50 Q99 47 100 9 Q101 47 199 50 Q101 53 100 91 Q99 53 1 50" fill="#ffffeb" />
      </Svg>
    </Animated.View>
  );
}

export const Atmosphere = memo(function Atmosphere(props: Layer) {
  const { phase, width, stage } = props;
  const { air } = stage;
  const lines = ["drift", "neon", "eclipse", "warp", "sparks"].includes(air);
  const magic = air === "orbit" || air === "wraith";
  if (width < 200) return null;
  return (
    <>
      {props.variant === "celestial_sovereign" && <CrownLight {...props} />}
      {air === "wake" ? (
        <Foam {...props} />
      ) : lines ? (
        <SpeedLines {...props} />
      ) : magic ? (
        <Orbit {...props} />
      ) : null}
      {(!lines || air === "sparks" || air === "eclipse") && air !== "wake" && (
        <Specks phase={phase} stage={stage} width={width} front />
      )}
    </>
  );
});
