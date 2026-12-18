import React, { memo, useId } from "react";
import { Animated, View } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

// Local coordinates use a 224-unit square. Each SVG owns its paints so that
// multiple copies of the same jewelry can appear in the same room.
const jewels = {
  victory_laurel: { metal: "#ffb336", shadow: "#1E102D", tint: "#fff19d", gem: "#ffb336", time: 4200, opening: 0.60526 },
  frost_regalia: { metal: "#4395ff", shadow: "#1E102D", tint: "#b8fdff", gem: "#4395ff", time: 4800, opening: 0.57519 },
  sakura_blush: { metal: "#ff6092", shadow: "#1E102D", tint: "#ffe1ec", gem: "#ff6092", time: 5200, opening: 0.61423 },
  jade_guardian: { metal: "#12c885", shadow: "#1E102D", tint: "#b2ffbc", gem: "#12c885", time: 4600, opening: 0.56071 },
  amethyst_orbit: { metal: "#9b4afa", shadow: "#1E102D", tint: "#f4acff", gem: "#9b4afa", time: 6000, opening: 0.48387 },
  ruby_phoenix: { metal: "#fc2f55", shadow: "#1E102D", tint: "#ffdc7f", gem: "#fc2f55", time: 3900, opening: 0.57143 },
  luna_moth: { metal: "#9A7DFF", shadow: "#27134F", tint: "#A5FCFF", gem: "#CF5EFF", time: 4150 },
  pearl_tide: { metal: "#27E8CD", shadow: "#053C59", tint: "#E9FFF7", gem: "#0DA9C8", time: 6900 },
  solar_regalia: { metal: "#FFB735", shadow: "#56200B", tint: "#FFF5AF", gem: "#FF144B", time: 4680 },
  ember_plume: { metal: "#FF632B", shadow: "#600D27", tint: "#FFF89C", gem: "#FF1755", time: 3160 },
} as const;
type Style = keyof typeof jewels;
type Color = (typeof jewels)[Style];
export type JewelVariant = `frame_${Style}_${"motion" | "still"}`;
const designs = new Map<string, { key: JewelVariant; style: Style; dynamic: boolean; colors: Color }>();
for (const style of Object.keys(jewels) as Style[]) {
  for (const mode of ["motion", "still"] as const) {
    const key = `frame_${style}_${mode}` as const;
    designs.set(key, { key, style, dynamic: mode === "motion", colors: jewels[style] });
  }
}
export const jewelFrame = (sku: string) => designs.get(sku);
export const JEWEL_OPENING = 150 / 224;
type Phase = Animated.Value | null;
type Paper = { size: number; phase: Phase; style: Style };
const sides = ["left", "right"] as const;
const mirror = "translate(224 0) scale(-1 1)";
const usePaint = () => "jewel" + useId().replace(/[^a-zA-Z0-9]/g, "");
const ref = (id: string) => "url(#" + id + ")";

function Paints({ id, colors: c }: { id: string; colors: Color }) {
  return (
    <Defs>
      <LinearGradient id={id + "alloy"} x1="20%" y1="0%" x2="75%" y2="100%">
        {[
          [0, c.shadow],
          [0.085, c.metal],
          [0.17, "#FFFFFF"],
          [0.28, c.tint],
          [0.39, c.metal],
          [0.54, c.shadow],
          [0.7, c.metal],
          [0.81, "#FFFDEA"],
          [0.92, c.metal],
          [1, c.shadow],
        ].map(([k, v]) => (
          <Stop key={k} offset={k} stopColor={String(v)} />
        ))}
      </LinearGradient>
      <LinearGradient id={id + "silk"} x1="0%" x2="75%" y1="0%" y2="100%">
        <Stop offset="0" stopColor={c.tint} />
        <Stop offset=".22" stopColor={c.metal} />
        <Stop offset=".51" stopColor={c.gem} />
        <Stop offset=".76" stopColor={c.shadow} />
        <Stop offset="1" stopColor={c.metal} />
      </LinearGradient>
      <RadialGradient id={id + "pearl"} cx="39%" cy="28%" rx="68%" ry="68%">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset=".2" stopColor="#FFFCE4" />
        <Stop offset=".5" stopColor={c.tint} />
        <Stop offset=".75" stopColor={c.metal} />
        <Stop offset=".92" stopColor={c.shadow} />
        <Stop offset="1" stopColor={c.tint} />
      </RadialGradient>
    </Defs>
  );
}

function Prism({ x, y, id, c, s = 1 }: { x: number; y: number; id: string; c: Color; s?: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Path
        d="M0 -16L11 -5L10 6L0 17L-10 6L-11 -5Z"
        fill={ref(id + "alloy")}
        stroke={c.shadow}
        strokeWidth={1.6}
      />
      <Path d="M0 -12L8 -4L7 5L0 13L-7 5L-8 -4Z" fill={c.gem} />
      <Path d="M0 -12L3 -4L-4 5L-8 -4Z" fill="#FFF6FB" opacity={0.67} />
      <Path d="M0 13L7 5L8 -4L3 -4L-4 5Z" fill={c.shadow} opacity={0.73} />
      <Path d="M0 -12L8 -4H-8ZM-4 5L0 13L-7 5Z" fill={c.tint} opacity={0.73} />
      <Path d="M-8 -4L0 -12L3 -4L-4 5Z" fill="none" stroke="#FFF" strokeWidth={0.9} />
    </G>
  );
}

function MothJewels({ id, c }: { id: string; c: Color }) {
  return (
    <>
      {sides.map((side) => (
        <G key={side} transform={side === "right" ? mirror : undefined}>
          <Path
            d="M112 30Q92 32 64 12Q70 27 81 30Q65 27 46 37Q64 41 86 37Q100 36 112 32"
            fill={ref(id + "silk")}
            stroke={c.tint}
            strokeWidth={1.4}
          />
          <Path
            d="M53 182Q66 182 83 189Q69 191 67 202Q83 193 97 195L112 200L112 188Q79 181 53 182"
            fill={ref(id + "alloy")}
            stroke={c.metal}
            strokeWidth={1.3}
          />
          <Path
            d="M86 196Q95 204 107 204M84 190Q58 197 51 174"
            fill="none"
            stroke={c.tint}
            strokeWidth={1.5}
          />
          <Circle cx={62} cy={28} r={4.6} fill={ref(id + "pearl")} />
          <Circle cx={80} cy={201} r={4} fill={ref(id + "pearl")} />
          <Prism x={94} y={24} s={0.48} id={id} c={c} />
        </G>
      ))}
      <Prism x={112} y={25} id={id} c={c} s={1.12} />
      <Prism x={112} y={198} id={id} c={c} />
    </>
  );
}

// Transparent chitin with an enamel eye and veins on the leading edge.
const MothWing = memo(function MothWing({ id, c }: { id: string; c: Color }) {
  const edge = { stroke: c.shadow, strokeWidth: 1.75 };
  return (
    <>
      <Path
        d="M34 106C8 105 3 125 8 144Q16 151 19 157Q25 157 28 161Q43 161 55 175Q47 157 40 127Z"
        fill={ref(id + "silk")}
        {...edge}
      />
      <Path
        d="M32 113Q10 125 13 140Q24 133 32 113M35 119Q19 151 27 154Q35 151 35 119M35 123Q43 154 47 164Q28 149 35 123"
        fill={c.tint}
        opacity={0.72}
      />
      <Path
        d="M35 111C39 82 43 45 11 19C13 39 5 38 6 55Q2 68 8 78Q4 84 14 95L7 98Q20 110 35 111Z"
        fill={ref(id + "silk")}
        {...edge}
      />
      <Path
        d="M34 103Q21 39 11 19Q38 44 34 103M31 99Q8 71 14 42Q22 57 31 99M28 103Q10 89 9 73Q20 77 28 103"
        fill={c.tint}
        opacity={0.76}
      />
      <Path
        d="M34 103Q21 52 13 29C15 45 5 57 9 71Q12 89 31 104M14 42Q22 79 32 102M12 76Q21 84 32 102M34 119Q17 134 16 145M32 128Q25 153 38 157"
        stroke="#F2FEFF"
        fill="none"
        strokeWidth={1.25}
      />
      <Circle cx={20} cy={62} r={8} fill={c.shadow} stroke={c.tint} strokeWidth={1.6} />
      <Circle cx={20} cy={62} r={5} fill={ref(id + "pearl")} />
      <Circle cx={23} cy={140} r={6} fill={c.shadow} stroke={c.metal} strokeWidth={2} />
      <Circle cx={23} cy={140} r={3.5} fill={ref(id + "pearl")} />
      <Path
        d="M14 34Q8 25 12 14M12 55Q6 39 6 27M23 154Q30 164 30 180Q44 177 49 189"
        stroke={c.tint}
        strokeWidth={1.55}
        fill="none"
      />
      <Prism x={34} y={110} s={0.76} c={c} id={id} />
    </>
  );
});

function TideJewels({ id, c }: { id: string; c: Color }) {
  return (
    <>
      {sides.map((side) => (
        <G key={side} transform={side === "right" ? "rotate(180 112 112)" : undefined}>
          <Path
            d="M115 33C83 16 39 26 26 64C16 96 37 97 22 128C14 142 6 136 12 126C8 127 4 136 10 143C18 151 28 148 34 157Q38 169 56 184C37 154 43 148 38 128C31 96 49 93 42 73Q38 55 57 43Q71 32 115 33Z"
            fill={ref(id + "silk")}
            stroke={c.shadow}
            strokeWidth={1.6}
          />
          <Path d="M114 32Q53 11 29 66C19 95 36 110 19 133C40 113 20 85 43 57Q59 30 114 32" fill={c.tint} />
          <Path
            d="M40 95Q30 134 48 170Q24 144 40 95M13 136Q19 140 27 130Q23 143 13 136M78 26Q41 13 26 50Q47 26 78 26Z"
            fill={ref(id + "alloy")}
          />
          <Path
            d="M34 45Q50 11 87 24M35 70Q28 54 62 37M10 133Q12 148 31 136M23 73Q21 100 15 104Q24 102 28 94"
            fill="none"
            stroke={c.tint}
            strokeWidth={1.5}
          />
          {[
            [26, 82, 8],
            [42, 49, 6],
            [59, 35, 3.8],
            [17, 105, 4.2],
            [11, 115, 2.4],
            [45, 146, 4],
            [54, 158, 3],
          ].map(([x, y, r]) => (
            <Circle key={y} cx={x} cy={y} r={r} fill={ref(id + "pearl")} stroke={c.tint} strokeWidth={1} />
          ))}
        </G>
      ))}
      <Path
        d="M80 185Q112 197 148 183Q133 207 112 207Q91 207 80 185ZM82 41Q112 26 141 41Q112 14 82 41"
        fill={ref(id + "alloy")}
        stroke={c.shadow}
        strokeWidth={1.45}
      />
      <Circle cx={112} cy={28} r={7.8} fill={ref(id + "pearl")} stroke="#FFF5C9" strokeWidth={1.6} />
      <Circle cx={112} cy={198} r={12} fill={ref(id + "pearl")} stroke="#FFF5C9" strokeWidth={1.8} />
      <Circle cx={108} cy={193} r={3} fill="#FFF" />
    </>
  );
}
function SunJewels({ id, c }: { id: string; c: Color }) {
  const alloy = ref(id + "alloy"),
    bezel = { stroke: c.shadow, strokeWidth: 1.55 };
  return (
    <>
      {sides.map((side) => (
        <G key={side} transform={side === "right" ? mirror : undefined}>
          <Path
            d="M111 38Q75 34 52 57L31 28Q54 36 66 40L55 12Q76 18 86 31L82 7Q94 11 109 26L112 10L119 29Z"
            fill={alloy}
            {...bezel}
          />
          <Path d="M35 31L53 40L52 46ZM60 17L78 34L70 36ZM86 11L105 32L95 31Z" fill="#FFF6BD" />
          <Path
            d="M58 14L67 41L32 29M82 7L86 29L56 13M77 26Q86 26 97 38M73 33Q59 35 47 49"
            stroke={c.tint}
            strokeWidth={1.3}
            fill="none"
          />
          <Path
            d="M35 69Q6 106 33 137Q15 106 35 69M24 105C16 149 45 185 92 197L66 180Q42 159 32 132Z"
            fill={alloy}
            {...bezel}
          />
          <Path
            d="M26 92Q3 83 16 59Q14 79 30 80ZM32 136Q5 127 7 110Q28 111 32 136M41 152Q17 155 12 134Q35 136 41 152M59 170Q29 177 23 155Q51 158 59 170M78 183Q55 196 42 174Q70 175 78 183M98 193Q73 211 63 188Z"
            fill={alloy}
            {...bezel}
          />
          <Path
            d="M14 61Q7 82 25 90M12 116L29 132M18 140L36 149M31 161L52 169M52 179L71 184M74 194L91 193"
            stroke={c.tint}
            strokeWidth={1.8}
            fill="none"
          />
          <Path
            d="M16 93Q4 76 8 58M20 110Q20 137 27 143Q47 179 79 186M75 186Q82 203 107 203M80 185Q89 210 104 212"
            stroke={c.metal}
            strokeWidth={1.8}
            fill="none"
          />
          <Prism x={24} y={102} s={0.92} id={id} c={c} />
          <Prism x={68} y={39} s={0.58} id={id} c={c} />
          <Circle cx={15} cy={58} r={3.5} fill={ref(id + "pearl")} />
          <Circle cx={84} cy={192} r={4.5} fill={ref(id + "pearl")} />
          <Circle cx={92} cy={205} r={3} fill={ref(id + "pearl")} />
        </G>
      ))}
      <Prism x={112} y={24} id={id} c={c} s={1.26} />
      <Prism x={112} y={197} id={id} c={c} s={1.1} />
      <Circle cx={112} cy={216} r={3.8} fill={ref(id + "pearl")} />
    </>
  );
}

const FireWing = memo(function FireWing({ id, c }: { id: string; c: Color }) {
  const alloy = ref(id + "alloy");
  return (
    <>
      <Path
        d="M41 144C12 107 47 77 17 10C27 62 2 62 10 101L3 90Q4 126 41 144Z"
        fill={ref(id + "silk")}
        stroke={c.shadow}
        strokeWidth={1.5}
      />
      <Path
        d="M21 27C27 52 9 73 17 101C11 55 42 86 21 27M10 72Q7 120 31 130C-1 116 6 85 10 72"
        fill={c.tint}
      />
      <Path
        d="M24 105Q29 89 21 79Q18 89 24 105M31 30Q46 67 34 89Q47 58 31 30M10 54Q19 27 12 21Q14 32 10 54"
        fill={alloy}
      />
      <Path d="M33 140C9 117 17 93 23 82Q21 105 27 112Q28 98 32 90Q32 125 43 139Z" fill={ref(id + "alloy")} />
      <Path
        d="M4 96Q9 129 36 138M18 90Q13 105 25 115M21 48Q26 68 13 83"
        fill="none"
        stroke="#FFBE4F"
        strokeWidth={1.7}
      />
    </>
  );
});

function FlameJewels({ id, c }: { id: string; c: Color }) {
  return (
    <>
      {sides.map((side) => (
        <G key={side} transform={side === "right" ? mirror : undefined}>
          <Path
            d="M112 202C70 180 38 183 15 127Q13 145 22 157L12 150Q26 180 51 185L31 184Q68 208 89 201Q76 211 70 210Q98 218 112 202"
            fill={ref(id + "silk")}
            stroke={c.shadow}
            strokeWidth={1.4}
          />
          <Path
            d="M16 137Q29 175 90 192Q41 183 16 137M25 168Q38 180 75 188Q53 188 25 168M42 188Q63 196 100 197Q62 202 42 188M29 122Q23 169 111 191C62 189 37 168 29 122"
            fill={ref(id + "alloy")}
          />
          <Path
            d="M23 157Q40 185 87 198M30 183Q54 197 79 196M71 207Q88 198 101 201M76 197C36 183 17 156 14 138"
            stroke={c.tint}
            strokeWidth={1.5}
            fill="none"
          />
          <Path
            d="M49 61Q51 27 91 17Q76 18 69 14Q96 17 112 9L111 39Q68 33 49 61Z"
            fill={ref(id + "silk")}
            stroke={c.shadow}
            strokeWidth={1.5}
          />
          <Path d="M48 54Q59 32 93 23L76 15Q98 21 111 17Q69 33 48 54" fill={c.tint} />
          <Prism x={36} y={141} s={0.64} c={c} id={id} />
        </G>
      ))}
      <Prism x={112} y={24} c={c} id={id} />
      <Prism x={112} y={200} c={c} id={id} s={1.05} />
    </>
  );
}

const MountedJewels = memo(function MountedJewels({ style, size }: { style: Style; size: number }) {
  const id = usePaint(),
    c = jewels[style];
  return (
    <Svg width={size} height={size} viewBox="0 0 224 224" pointerEvents="none" accessible={false}>
      <Paints id={id} colors={c} />
      <Circle cx={112} cy={112} r={80} stroke={c.shadow} strokeWidth={12} fill="none" />
      <Circle cx={112} cy={112} r={80} stroke={ref(id + "alloy")} strokeWidth={9.8} fill="none" />
      <Circle cx={112} cy={112} r={79} stroke={c.shadow} strokeWidth={3.7} fill="none" />
      <Circle cx={112} cy={112} r={78} stroke={c.metal} strokeWidth={1.35} fill="none" />
      <Circle cx={112} cy={112} r={75.4} stroke={c.tint} strokeWidth={1.55} fill="none" />
      {style === "luna_moth" ? (
        <MothJewels id={id} c={c} />
      ) : style === "pearl_tide" ? (
        <TideJewels id={id} c={c} />
      ) : style === "solar_regalia" ? (
        <SunJewels id={id} c={c} />
      ) : (
        <FlameJewels id={id} c={c} />
      )}
    </Svg>
  );
});

const Wing = memo(function Wing({ size, style, phase, side }: Paper & { side: (typeof sides)[number] }) {
  const id = usePaint(),
    unit = size / 224,
    moth = style === "luna_moth",
    left = side === "left";
  const lift = moth
    ? [0, 0.08, 0.17, 0.26, 0.33, 0.41, 0.53, 0.74, 1]
    : [0, 0.13, 0.28, 0.4, 0.52, 0.62, 0.75, 0.9, 1];
  const turn = moth ? [0, 5, -2, 7, -1, 4, 0, -1.5, 0] : [0, -4, 1, -2, 4, 0, -2.5, 3, 0];
  const shape = moth
    ? [1, 0.62, 1, 0.53, 1, 0.69, 0.97, 1.04, 1]
    : [1, 0.9, 0.99, 0.94, 1.03, 0.96, 1.02, 0.92, 1];
  const height = [1, 1.09, 0.92, 1.04, 0.89, 1, 0.9, 1.05, 1];
  return (
    <Animated.View
      testID={style + "-" + side}
      style={{
        position: "absolute",
        top: 0,
        left: left ? 0 : unit * 148,
        width: unit * 76,
        height: size,
        transform: phase
          ? [
              {
                rotate: phase.interpolate({
                  inputRange: lift,
                  outputRange: turn.map((deg) => (left ? deg : -deg) + "deg"),
                }),
              },
              { scaleX: phase.interpolate({ inputRange: lift, outputRange: shape }) },
              { scaleY: moth ? 1 : phase.interpolate({ inputRange: lift, outputRange: height }) },
            ]
          : [],
      }}
    >
      <Svg width={unit * 76} height={size} viewBox="0 0 76 224" pointerEvents="none" accessible={false}>
        <Paints id={id} colors={jewels[style]} />
        <G transform={left ? undefined : "translate(76 0) scale(-1 1)"}>
          {moth ? <MothWing c={jewels[style]} id={id} /> : <FireWing c={jewels[style]} id={id} />}
        </G>
      </Svg>
    </Animated.View>
  );
});

const PearlStream = memo(function PearlStream({ size, phase }: { size: number; phase: Phase }) {
  const id = usePaint();
  return (
    <Animated.View
      testID="pearl-current"
      style={{
        position: "absolute",
        width: size,
        height: size,
        transform: phase
          ? [{ rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }]
          : [],
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 224 224" pointerEvents="none" accessible={false}>
        <Paints id={id} colors={jewels.pearl_tide} />
        {sides.map((side) => (
          <G key={side} transform={side === "left" ? "rotate(180 112 112)" : undefined}>
            <Path d="M108 22Q169 27 195 82Q165 26 108 22" fill="#EFFFE9" />
            {[7.8, 5.7, 4.2, 3.3, 2.4, 1.8].map((r, i) => {
              const a = ((29 + i * 10) * Math.PI) / 180;
              return (
                <Circle
                  key={i}
                  cx={112 + 89 * Math.cos(a)}
                  cy={112 - 89 * Math.sin(a)}
                  r={r}
                  fill={ref(id + "pearl")}
                  stroke="#FFFDEB"
                  strokeWidth={0.9}
                />
              );
            })}
          </G>
        ))}
      </Svg>
    </Animated.View>
  );
});

type Reflection = {
  phase: Animated.Value;
  x: number;
  y: number;
  diameter: number;
  hue: string;
  peak: number;
};
const Reflection = memo(function Reflection({ phase, x, y, diameter, hue, peak }: Reflection) {
  const id = usePaint(),
    t = [0, peak - 0.1, peak, peak + 0.05, peak + 0.12, 1];
  return (
    <Animated.View
      testID="frame-reflection"
      style={{
        position: "absolute",
        width: diameter,
        height: diameter,
        left: x - diameter / 2,
        top: y - diameter / 2,
        opacity: phase.interpolate({ inputRange: t, outputRange: [0, 0, 1, 0.77, 0, 0] }),
        transform: [
          { scale: phase.interpolate({ inputRange: t, outputRange: [0.2, 0.3, 1, 0.82, 0.24, 0.2] }) },
          {
            rotate: phase.interpolate({
              inputRange: t,
              outputRange: ["-31deg", "-31deg", "0deg", "14deg", "31deg", "31deg"],
            }),
          },
        ],
      }}
    >
      <Svg width={diameter} height={diameter} viewBox="0 0 60 60" pointerEvents="none" accessible={false}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset=".21" stopColor={hue} stopOpacity=".93" />
            <Stop offset=".5" stopColor={hue} stopOpacity=".42" />
            <Stop offset="1" stopColor={hue} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={30} cy={30} r={30} fill={ref(id)} />
        <Path
          d="M30 2Q32 26 34 27L58 30L34 32Q32 33 30 58Q28 33 26 32L2 30L26 27Q28 26 30 2"
          fill="#FFFDEB"
        />
      </Svg>
    </Animated.View>
  );
});

export const MilestoneLights = memo(function MilestoneLights({
  phase,
  hue,
  x,
  y,
  size,
}: {
  phase: Animated.Value;
  hue: string;
  x: number;
  y: number;
  size: number;
}) {
  return (
    <>
      <Reflection
        x={x + size * 0.1}
        y={y + size * 0.1}
        diameter={size * 0.41}
        phase={phase}
        hue={hue}
        peak={0.25}
      />
      <Reflection
        x={x + size * 0.9}
        y={y + size * 0.88}
        diameter={size * 0.38}
        phase={phase}
        hue={hue}
        peak={0.69}
      />
    </>
  );
});

function Embers({ size, phase }: { size: number; phase: Animated.Value }) {
  const u = size / 224;
  return (
    <>
      {[
        [13, 108, 0],
        [198, 71, 0.12],
        [43, 67, 0.23],
        [213, 110, 0.4],
        [19, 82, 0.55],
        [179, 72, 0.65],
      ].map(([x, y, t], i) => (
        <Animated.View
          testID="plume-ember"
          key={t}
          style={{
            position: "absolute",
            left: x * u,
            top: y * u,
            width: u * 4,
            height: u * 11,
            borderRadius: u * 2,
            backgroundColor: i % 2 ? "#FF8D56" : "#FFF096",
            opacity: phase.interpolate({
              inputRange: [t, t + 0.1, t + 0.22, t + 0.34],
              outputRange: [0, 0.95, 0.77, 0],
              extrapolate: "clamp",
            }),
            transform: [
              {
                translateY: phase.interpolate({
                  inputRange: [t, t + 0.34],
                  outputRange: [4 * u, -58 * u],
                  extrapolate: "clamp",
                }),
              },
              {
                translateX: phase.interpolate({
                  inputRange: [t, t + 0.15, t + 0.34],
                  outputRange: [-3 * u, 6 * u, -3 * u],
                  extrapolate: "clamp",
                }),
              },
              { rotate: i % 2 ? "-12deg" : "17deg" },
            ],
          }}
        />
      ))}
    </>
  );
}

export const JewelFrameArt = memo(function JewelFrameArt({ size, phase, style }: Paper) {
  const u = size / 224,
    c = jewels[style];
  if ("opening" in c) {
    const { SignatureFrame } = require("./SignatureFrame") as typeof import("./SignatureFrame");
    return <SignatureFrame art={style} size={size} phase={phase} />;
  }
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" accessible={false}>
      <MountedJewels style={style} size={size} />
      {style === "pearl_tide" && <PearlStream size={size} phase={phase} />}
      {(style === "luna_moth" || style === "ember_plume") &&
        sides.map((side) => <Wing key={side} size={size} style={style} side={side} phase={phase} />)}
      {phase && style === "ember_plume" && <Embers size={size} phase={phase} />}
      {phase &&
        (style === "solar_regalia"
          ? [
              [23, 98, 0.12],
              [68, 35, 0.23],
              [109, 18, 0.35],
              [156, 35, 0.46],
              [201, 99, 0.58],
              [111, 192, 0.81],
            ]
          : [
              [110, 24, 0.29],
              [109, 197, 0.7],
            ]
        ).map(([x, y, peak]) => (
          <Reflection
            key={peak}
            phase={phase}
            x={x * u}
            y={y * u}
            diameter={u * (x > 100 && x < 119 ? 55 : 37)}
            hue={c.tint}
            peak={peak}
          />
        ))}
    </View>
  );
});
