import React, { memo, useId } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop, G } from "react-native-svg";
import { AnimatedEntranceSequence } from "../components/AnimatedEntranceSequence";

type SceneProps = { variant: string; sku?: string; phase: Animated.Value | null };
type Sky = { top: string; mid: string; light: string; hot: string; deep: string; near: string; line: string };
const sunset: Sky = {
  top: "#110B24",
  mid: "#7D2042",
  light: "#FF6425",
  hot: "#FFE590",
  deep: "#431833",
  near: "#170D25",
  line: "#FF8723",
};
const violet: Sky = {
  top: "#070A2A",
  mid: "#412386",
  light: "#9941ED",
  hot: "#89F9FF",
  deep: "#22115C",
  near: "#0D092D",
  line: "#32D8FF",
};
const dusk: Sky = {
  top: "#060D26",
  mid: "#1C316C",
  light: "#067DE9",
  hot: "#CBF9FF",
  deep: "#14255A",
  near: "#060F2A",
  line: "#3BBFFF",
};
const cherry: Sky = {
  top: "#170C2C",
  mid: "#832A66",
  light: "#FF789C",
  hot: "#FFF0D7",
  deep: "#5D2247",
  near: "#2C102F",
  line: "#FFB4C0",
};
const gold: Sky = {
  top: "#170E29",
  mid: "#6C3560",
  light: "#ED854C",
  hot: "#FFEEB7",
  deep: "#4D233E",
  near: "#200F24",
  line: "#FFCA67",
};
const jade: Sky = {
  top: "#040F28",
  mid: "#164460",
  light: "#248CA7",
  hot: "#FFDA82",
  deep: "#143456",
  near: "#09192E",
  line: "#FFC875",
};

// Build one compound path per material. Hundreds of little lit windows and
// stars share a few SVG primitives, with no particle views or JS tick loop.
function random(seed: number) {
  let n = seed;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function skyline(seed: number, near: boolean) {
  const roll = random(seed);
  let buildings = "",
    windows = "",
    panels = "",
    rims = "";
  for (let x = -110; x < 608; ) {
    const w = 4 + Math.floor(roll() * (near ? 18 : 9));
    const h = 12 + Math.floor(roll() * (near ? 64 : 37)) + (near && roll() > 0.88 ? 30 : 0);
    const y = 147 - h;
    buildings += "M" + x + " 154V" + y + "h" + w + "V154Z";
    if (h > 44) {
      buildings += "M" + (x + w * 0.21) + " " + (y + 1) + "v-6h" + w * 0.58 + "v6Z";
      rims += "M" + (x + w * 0.5) + " " + (y - 5) + "v-" + (h > 68 ? 14 : 6) + "h.55V" + y + "Z";
    }
    rims += "M" + x + " " + y + "v" + h + "h.45V" + y + "Z";
    for (let i = 1; i < w - 1; i += 2)
      for (let j = y + 2; j < 145; j += 3) {
        const v = roll();
        if (v < 0.54) continue;
        const light = "M" + (x + i) + " " + j + "h1v1h-1Z";
        if (v > 0.91) windows += light;
        else panels += light;
      }
    x += w + Math.floor(roll() * 3);
  }
  return { buildings, windows, panels, rims };
}
const far = skyline(17, false),
  close = skyline(75, true);
const stars = Array.from(
  { length: 84 },
  (_, i) => "M" + ((i * 173) % 401) + " " + ((i * i * 13) % 109) + "h.8v.8h-.8Z",
).join("");
const flares = Array.from(
  { length: 10 },
  (_, i) =>
    "M" +
    (((i * 179) % 381) + 5) +
    " " +
    (((i * i * 17) % 91) + 4) +
    "l.45 2.6 2 .4-2 .4-.45 2.6-.45-2.6-2-.4 2-.4Z",
).join("");
const sparks = Array.from(
  { length: 37 },
  (_, i) =>
    "M" +
    (((i * 73) % 391) + 5) +
    " " +
    (((i * i * 11) % 145) + 24) +
    "l" +
    ((i % 3) + 1) +
    " -" +
    ((i % 4) + 1) +
    " .6 1.4Z",
).join("");
const lanes = Array.from(
  { length: 19 },
  (_, i) =>
    "M" + (((i * 179) % 535) - 80) + " " + (147 + ((i * i) % 37)) + "h" + (((i * 23) % 92) + 19) + "l-8 .64Z",
).join("");

// All the tiny flowers are drawn in three layers, rather than one native view per blossom.
function cherrySprays() {
  const rand = random(218);
  let dark = "",
    light = "",
    highlights = "";
  for (const [cx, cy] of [
    [6, 17],
    [24, 18],
    [45, 7],
    [66, 14],
    [14, 38],
    [42, 44],
    [70, 48],
    [94, 18],
    [113, 19],
    [396, 16],
    [381, 28],
    [372, 43],
    [352, 33],
    [333, 45],
    [317, 41],
    [365, 2],
    [329, 12],
    [302, 18],
  ]) {
    for (let i = 0; i < 16; i++) {
      const x = Math.round(cx + rand() * 33 - 16),
        y = Math.round(cy + rand() * 19 - 9);
      const petal = "M" + x + " " + y + "q-6 -4 -1 -6q4 -1 4 3q5 -2 5 2q-1 5 -5 3q-1 4 -4 3q-2 -2 1 -5Z";
      if (i < 9) dark += petal;
      else {
        light += petal;
        highlights += "M" + x + " " + y + "q0 -2 3 -2q0 3 -3 2Z";
      }
    }
  }
  return { dark, light, highlights };
}
const flowers = cherrySprays();
const City = memo(function City({ s, near }: { s: Sky; near: boolean }) {
  const art = near ? close : far;
  return (
    <Svg width="100%" height="100%" viewBox="-80 0 560 240" preserveAspectRatio="none">
      <Path d={art.buildings} fill={near ? s.near : s.deep} />
      <Path d={art.rims} fill={s.light} opacity={near ? 0.85 : 0.45} />
      <Path d={art.panels} fill={s.light} opacity={near ? 0.34 : 0.24} />
      <Path d={art.windows} fill={s.hot} opacity={near ? 0.96 : 0.61} />
    </Svg>
  );
});

const SkyArt = memo(function SkyArt({
  s,
  id,
  road,
  space,
  bloom,
}: {
  s: Sky;
  id: string;
  road: boolean;
  space: boolean;
  bloom: boolean;
}) {
  const url = (key: string) => "url(#" + id + key + ")";
  const sunX = road ? 122 : bloom ? 251 : 200;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id={id + "sky"} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor={s.top} />
          <Stop offset=".32" stopColor={s.mid} />
          <Stop offset=".58" stopColor={s.light} />
          <Stop offset=".79" stopColor={s.deep} />
          <Stop offset="1" stopColor={s.near} />
        </LinearGradient>
        <RadialGradient id={id + "sun"}>
          <Stop offset="0" stopColor="#FFFCD9" />
          <Stop offset=".22" stopColor={s.hot} stopOpacity=".93" />
          <Stop offset=".48" stopColor={s.light} stopOpacity=".55" />
          <Stop offset="1" stopColor={s.light} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={id + "moon"} x1="0%" x2="0%" y1="0%" y2="100%">
          <Stop offset="0" stopColor="#FFFEF3" />
          <Stop offset=".44" stopColor={s.hot} />
          <Stop offset="1" stopColor={s.line} stopOpacity=".13" />
        </LinearGradient>
        <LinearGradient id={id + "mist"} x1="0%" x2="0%" y1="0%" y2="100%">
          <Stop offset="0" stopColor={s.near} />
          <Stop offset="1" stopColor={s.light} />
        </LinearGradient>
      </Defs>
      <Rect width={400} height={240} fill={url("sky")} />
      <Path d={stars} fill="#FFF8FC" opacity=".8" />
      <Path d={flares} opacity=".68" fill={s.hot} />
      <Circle cx={sunX} cy={95} r={144} fill={url("sun")} />
      {space ? (
        <G transform="translate(200 80) rotate(-23)">
          <Path d="M-242 -31 Q-18 83 255 -22 Q60 44 -242 -7Z" fill={s.line} opacity=".32" />
          <Path d="M-231 -44 Q0 44 260 -34 Q80 8 -231 -14Z" fill="#FC91E9" opacity=".22" />
          <Path d="M-224 -35Q33 40 270 -50" stroke={s.hot} opacity=".48" strokeWidth=".7" fill="none" />
        </G>
      ) : (
        <G>
          <Circle cx={sunX} cy={95} r={45} fill={url("moon")} opacity=".94" />
          <Circle cx={sunX} cy={95} r={49} fill="none" stroke={s.hot} strokeWidth=".4" opacity=".66" />
          <Path
            d="M0 39L63 47L91 53L40 50L0 49Z M0 54L139 64L93 64L0 60Z M0 81L111 88L92 89L0 86Z M400 46L330 51L301 56L216 66L400 51Z M400 62L280 76L316 75L400 71Z M400 80L128 105L229 101L400 89Z"
            fill={s.hot}
            opacity=".25"
          />
        </G>
      )}
      <Path
        d="M0 78L23 92L51 84L67 104L79 99L99 115L128 105L164 126L181 117L211 132L240 112L248 115L276 87L291 104L303 100L336 70L359 81L373 76L400 68V240H0Z"
        fill={url("mist")}
        opacity=".68"
      />
      <Path
        d="M51 84L67 104L70 113L60 99L58 102L52 94L36 100Z M330 82L312 104L322 96L320 104L336 80L353 92L336 70Z M276 87L255 114L269 104L268 110L279 99Z"
        fill={s.hot}
        opacity=".5"
      />
      {!road && (
        <G>
          <Path
            d="M0 89L16 94L36 107L61 116L91 108L108 131L124 128L152 143L177 140L202 146L238 139L254 133L285 129L309 111L327 112L352 93L368 98L400 71V240H0Z"
            fill={s.deep}
          />
          <Path
            d="M0 97L18 112 26 111 42 122 67 130 81 124 89 128 94 118 121 141 134 136 160 148 201 152 232 144 261 139 279 130 272 143 308 123 334 117 363 101 395 93 400 107V193H0Z"
            fill={url("mist")}
            opacity=".76"
          />
          <Path d="M0 141Q100 163 212 144Q362 137 400 125V218H0Z" fill={url("mist")} />
          <Path
            d="M0 121L40 146L68 147L91 157L158 171L0 193Z M400 99L368 124L350 136L323 132L290 152L235 168L400 164Z"
            fill={s.near}
          />
          <Path
            d="M65 154L333 153L241 156L190 156L101 158L214 159L255 158L313 160L115 162L259 164L134 168L237 168L193 171L96 169Z"
            fill={s.hot}
            opacity=".37"
          />
        </G>
      )}
    </Svg>
  );
});
const NearArt = memo(function NearArt({
  s,
  id,
  road,
  bloom,
}: {
  s: Sky;
  id: string;
  road: boolean;
  bloom: boolean;
}) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id + "floor"} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor={s.line} />
          <Stop offset=".035" stopColor={s.mid} />
          <Stop offset=".21" stopColor={s.deep} />
          <Stop offset=".45" stopColor={s.top} />
          <Stop offset="1" stopColor="#060611" />
        </LinearGradient>
        <LinearGradient id={id + "fade"} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset=".45" stopColor="#070513" stopOpacity="0" />
          <Stop offset=".7" stopColor={s.near} stopOpacity=".24" />
          <Stop offset=".85" stopColor="#080616" stopOpacity=".94" />
          <Stop offset="1" stopColor="#060512" />
        </LinearGradient>
        <RadialGradient id={id + "bounce"}>
          <Stop offset="0" stopColor={s.hot} stopOpacity=".65" />
          <Stop offset=".4" stopColor={s.line} stopOpacity=".72" />
          <Stop offset="1" stopColor={s.line} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {road && (
        <G>
          <Path d="M0 138H400V141H0Z M0 132H400V133H0Z" fill={s.line} />
          <Path d="M0 142H400V240H0Z" fill={"url(#" + id + "floor)"} />
          <G transform="translate(206 159) scale(1 .13)">
            <Circle r="163" fill={"url(#" + id + "bounce)"} />
          </G>
          <Path d="M0 141H400V142H0Z M20 164H154L164 165H0Z M400 175H213L400 173Z" fill={s.hot} opacity=".6" />
        </G>
      )}
      {bloom && (
        <G>
          <Path
            fill={s.near}
            d="M0 0H107L84 13L114 19L73 17L56 25L47 36L102 46L49 43L20 66L0 100Z M400 0H362L336 12L270 20L338 18L365 29L334 52L279 61L341 56L364 39L400 47Z"
          />
          <Path d={flowers.dark} fill="#A14065" />
          <Path d={flowers.light} fill="#FFABC2" />
          <Path d={flowers.highlights} fill="#FFF1DA" />
        </G>
      )}
      <Rect width={400} height={240} fill={"url(#" + id + "fade)"} />
      <Path d="M0 0H400V.8H0Z M0 239.2H400V240H0Z" fill={s.line} opacity=".35" />
    </Svg>
  );
});

const companionJets = require("../../assets/entrances/classic/flight-formation.png");
export const EntranceLandscape = memo(function EntranceLandscape({ variant, sku, phase }: SceneProps) {
  const id = "vista" + useId().replace(/[^a-z0-9]/gi, "");
  const pursuit = sku === "entrance_phoenix_pursuit",
    flight = sku === "entrance_eclipse_run",
    dragon = sku === "entrance_dragon_crown";
  const road = /car|motor|trike|wings|roadster|limo|convertible|infernal/.test(variant);
  const fire = /blazing|phoenix|infernal|motor_trike|red_sports/.test(variant);
  const space = /galaxy|star_cruiser|shadow|sovereign/.test(variant);
  const bloom = variant === "blossom_love";
  const s = fire
    ? sunset
    : bloom
      ? cherry
      : dragon || /yacht/.test(variant)
        ? jade
        : space || flight || /midnight/.test(variant)
          ? violet
          : /thunder|hypercar|storm|car|motorcycle|flight|jet|pegasus|angel/.test(variant)
            ? dusk
            : gold;
  const drift = (inputRange: number[], outputRange: number[], atRest = 0) =>
    phase ? phase.interpolate({ inputRange, outputRange, extrapolate: "clamp" }) : atRest;
  const sweep = [0, 0.17, 0.32, 0.54, 0.75, 0.9, 1];
  const dir = /midnight|gilded|gold_convertible|rosso|trike/.test(variant) ? -1 : 1;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: s.near, overflow: "hidden" }]}
      testID="entrance-panorama"
      pointerEvents="none"
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ scale: drift([0, 0.27, 0.76, 1], [1.13, 1.04, 1.02, 1.09], 1.02) }] },
        ]}
      >
        <SkyArt {...{ s, id, road, space, bloom }} />
      </Animated.View>
      {road &&
        [false, true].map((near) => (
          <Animated.View
            key={String(near)}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              width: "140%",
              left: "-20%",
              transform: [
                {
                  translateX: drift(
                    sweep,
                    [42, 19, 10, 1, -10, -21, -48].map((n) => n * dir * (near ? 1 : 0.45)),
                  ),
                },
              ],
            }}
          >
            <City s={s} near={near} />
          </Animated.View>
        ))}
      <View style={StyleSheet.absoluteFill}>
        <NearArt {...{ s, id, road, bloom }} />
      </View>
      {road &&
        [1, 2].map((n) => (
          <Animated.View
            key={n}
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: n === 1 ? 0.37 : 0.2,
                transform: [
                  {
                    translateX: drift(
                      sweep,
                      [116, 41, 20, -7, -24, -61, -152].map((x) => x * dir * n),
                    ),
                  },
                ],
              },
            ]}
          >
            <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
              <Path
                d={lanes}
                fill={n === 1 ? s.hot : s.line}
                transform={n === 1 ? undefined : "translate(0 6)"}
              />
            </Svg>
          </Animated.View>
        ))}
      {phase &&
        [1, 2].map((n) => (
          <Animated.View
            key={"lights" + n}
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: drift([0, 0.14, 0.4, 0.7, 0.88, 1], [0, 0.8, 0.41, 0.76, 1, 0]),
                transform: [
                  {
                    translateX: drift(
                      [0, 0.38, 0.8, 1],
                      [52, 15, -18, -65].map((x) => x * n),
                    ),
                  },
                  {
                    translateY: drift(
                      [0, 1],
                      (bloom ? [-55, 66] : [61, -53]).map((y) => y * n),
                    ),
                  },
                ],
              },
            ]}
          >
            <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
              <Path d={n === 1 ? sparks : flares} fill={s.hot} />
            </Svg>
          </Animated.View>
        ))}
      {phase && pursuit && (
        <Animated.View
          testID="pursuit-phoenix"
          style={{
            position: "absolute",
            left: "0%",
            width: "45%",
            height: "50%",
            top: "-1%",
            transform: [
              { translateX: drift([0, 0.3, 0.62, 0.85, 1], [-42, 12, 40, 67, 180]) },
              { translateY: drift([0, 0.3, 0.58, 0.82, 1], [9, 0, -6, 9, -56]) },
            ],
          }}
        >
          <AnimatedEntranceSequence variant="phoenix_rebirth" loop={false} cinematic />
        </Animated.View>
      )}
      {flight && (
        <Animated.View
          testID="eclipse-formation"
          style={{
            position: "absolute",
            left: "27%",
            right: "27%",
            height: "31%",
            top: "1%",
            opacity: drift([0, 0.11, 0.73, 0.85], [0, 1, 1, 0], 1),
            transform: [
              { scale: drift([0, 0.26, 0.56, 0.81, 1], [0.18, 0.75, 1, 2.1, 2.3], 1) },
              { translateY: drift([0, 0.45, 0.69, 0.85, 1], [18, 1, -8, -65, -88]) },
            ],
          }}
        >
          <Image source={companionJets} resizeMode="contain" fadeDuration={0} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
      {dragon && phase && (
        <View
          testID="celestial-gate"
          style={{ position: "absolute", left: "8%", right: "8%", top: "-3%", height: "87%" }}
        >
          <AnimatedEntranceSequence variant="galaxy_portal" loop={false} cinematic />
        </View>
      )}
    </View>
  );
});
