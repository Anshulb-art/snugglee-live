import React, { memo, useId } from "react";
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

type Props = {
  size: number;
  colors: readonly string[];
  variant?: string;
  tier?: number;
  crowned?: boolean;
  petal?: boolean;
  dynamic?: boolean;
};

type Finish = {
  metal: string;
  stone: string;
  rim: string;
  shadow: string;
  light: string;
  dark: string;
};

// Left-hand reliefs on a 180-unit square. The portrait fills the middle
// 136 units. Large cutouts and solid facets stay visible on a 58dp seat.
function Relief({ kind, finish }: { kind: string; finish: Finish }) {
  const { metal, stone, rim, shadow, light, dark } = finish;
  switch (kind) {
    case "tier1":
      return (
        <G>
          <Path d="M66 160Q20 151 12 96Q27 139 66 160" fill={shadow} />
          <Path
            d="M15 116Q3 110 4 86Q19 96 15 116M25 136Q5 129 3 109Q19 113 25 136M41 151Q20 154 12 132Q31 133 41 151M63 162Q43 172 26 153Q49 148 63 162"
            fill={metal}
            stroke={shadow}
            strokeWidth="1.7"
          />
          <Path
            d="M6 93Q15 101 15 115M6 114L23 134M17 136L39 150M33 155L60 161"
            stroke={dark}
            strokeWidth="2"
            fill="none"
          />
          <Path d="M21 57Q31 26 66 17L50 31Z" fill={stone} stroke={light} strokeWidth="1.3" />
        </G>
      );
    case "tier2":
    case "crystal":
      return (
        <G>
          <Path
            d="M16 83L2 65L7 29L29 45L36 12L59 24L38 39L23 67Z"
            fill={metal}
            stroke={shadow}
            strokeWidth="2"
          />
          <Path d="M15 75L7 63L10 38L26 49ZM34 40L38 19L50 25Z" fill={stone} />
          <Path d="M10 38L15 75L7 63ZM38 19L42 30L34 40Z" fill={light} />
          <Path d="M9 33L29 47L36 14M3 65L15 82" stroke="#FFFFFF" strokeWidth="1.6" fill="none" />
          <Path
            d="M13 105L5 130L23 125L26 151L54 153L32 135Z"
            fill={metal}
            stroke={shadow}
            strokeWidth="1.6"
          />
          <Path d="M12 114L9 125L20 122L27 147L42 148Z" fill={stone} />
          {kind === "tier2" && (
            <Path d="M49 159L30 163L55 171L75 164Z" fill={metal} stroke={light} strokeWidth="1" />
          )}
        </G>
      );
    case "tier3":
    case "amethyst":
      return (
        <G>
          <Path
            d="M21 86L4 57L7 35L20 46L20 18L41 32L47 8L62 21L41 37L24 63Z"
            fill={stone}
            stroke={rim}
            strokeWidth="2.4"
          />
          <Path
            d="M8 37L15 55L19 49L20 76L5 56ZM22 21L35 39L25 53L20 45ZM48 10L50 26L44 31Z"
            fill={light}
            fillOpacity=".87"
          />
          <Path d="M8 37L20 47L15 56ZM22 21L40 33L35 39ZM48 10L61 21L51 25Z" fill="#FFFFFF" />
          <Path d="M15 56L20 77L20 49ZM27 55L35 39L22 21L25 43Z" fill={dark} />
          <Path d="M6 111L17 117L21 130L30 140L24 148L9 132Z" fill={stone} stroke={rim} strokeWidth="2" />
          <Path d="M7 113L18 130L24 147L10 132Z" fill={light} />
          {kind === "tier3" && (
            <Path d="M9 135Q38 149 64 158L41 166L27 160Z" fill={metal} stroke={shadow} strokeWidth="1.8" />
          )}
        </G>
      );
    case "tier4":
    case "velvet":
      return (
        <G>
          <Path
            d="M16 93Q-2 64 7 28Q24 31 35 44L25 60Q32 37 40 14Q53 18 58 26Q25 43 23 85Z"
            fill={stone}
            stroke={rim}
            strokeWidth="2.5"
          />
          <Path d="M9 31Q19 41 29 47Q13 45 14 69Q7 49 9 31M41 18Q41 29 35 39Q50 25 55 25Z" fill={light} />
          <Path d="M14 83Q6 48 27 52Q14 62 14 83" fill={dark} />
          <Path
            d="M17 94C1 108 2 131 20 145Q39 151 34 134Q19 115 17 94"
            fill={stone}
            stroke={rim}
            strokeWidth="2.5"
          />
          <Path d="M17 105Q9 127 26 142Q7 137 9 118Z" fill={light} />
          <Path
            d="M18 127Q25 158 57 159L47 151Q33 142 30 134M17 90Q3 53 24 24"
            fill="none"
            stroke={metal}
            strokeWidth="4"
            strokeLinecap="round"
          />
          {kind === "tier4" && (
            <Path
              d="M17 97Q3 75 4 47Q16 68 18 76L29 49Q30 68 17 97"
              fill={metal}
              stroke={shadow}
              strokeWidth="1.5"
            />
          )}
        </G>
      );
    case "tier5":
    case "tier7":
      return (
        <G>
          {kind === "tier7" && (
            <>
              <Path
                d="M34 46L17 6Q43 17 64 21L45 32ZM15 104Q12 130 35 151L5 142L10 151L30 163L61 163Q30 138 23 107Z"
                fill={metal}
                stroke={shadow}
                strokeWidth="2.2"
              />
              <Path d="M22 11Q43 20 53 21L36 32Z M18 135Q35 152 51 160L30 158Z" fill={stone} />
            </>
          )}
          <Path
            d="M22 101C9 95 4 84 2 71L12 77Q2 65 3 46L13 56Q2 35 3 13Q21 37 41 36Q24 54 22 101Z"
            stroke={shadow}
            strokeWidth="2.7"
            fill={metal}
          />
          <Path
            d="M5 18Q17 39 37 38L28 50Q14 44 5 18M6 53Q22 65 25 60L21 73Q12 68 6 53M6 76Q13 83 21 81L19 91Z"
            fill={light}
          />
          <Path d="M11 40Q21 49 31 51L25 61Q14 53 11 40M12 70L22 75L20 81Z" fill={stone} />
          <Path
            d="M4 16Q23 37 40 36M4 48L19 62M4 73L17 82"
            stroke="#FFFFFF"
            strokeWidth="1.55"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M17 108Q20 129 50 157L24 148L13 132L20 135L9 111Z"
            fill={metal}
            stroke={shadow}
            strokeWidth="1.8"
          />
          <Path d="M14 118L26 137L16 130ZM26 139L42 152L30 146Z" fill={stone} />
        </G>
      );
    case "tier6":
      return (
        <G>
          <Path
            d="M12 112C-2 59 11 31 44 23L50 8L64 18C36 27 24 55 20 78L23 101L40 139L21 127L24 139Q-1 122 3 98Z"
            stroke={shadow}
            strokeWidth="2"
            fill={metal}
          />
          <Path d="M11 72Q7 43 41 28L27 47L20 44ZM11 103Q17 120 30 130L12 121Z" fill={stone} />
          <Path
            d="M18 69C-8 38 32 19 36 42C37 56 19 58 22 46C28 46 28 40 23 41C12 42 13 61 24 65"
            fill={metal}
            stroke={shadow}
            strokeWidth="1.6"
          />
          <Path
            d="M38 138C-1 133 8 162 25 158C38 155 32 140 24 146C29 150 23 154 19 150C18 143 28 141 38 146L56 163L77 166Q54 151 38 138"
            fill={metal}
            stroke={shadow}
            strokeWidth="2"
          />
          <Path d="M19 97L4 88L12 69L25 82Z" fill={stone} stroke={light} strokeWidth="1.4" />
        </G>
      );
    case "petal":
      return (
        <G>
          <Path
            d="M18 92Q-7 54 11 46Q30 43 23 64Q25 35 41 32Q35 51 23 65Z M17 103Q20 132 6 137Q-3 118 17 103M24 128Q57 151 34 161Q14 163 24 128Z"
            fill={stone}
            stroke={light}
            strokeWidth="2"
          />
          <Path d="M10 49L18 86L18 55ZM25 134L32 159L35 149Z" fill={light} />
        </G>
      );
    default:
      return (
        <G>
          <Path
            d="M21 104C-15 76 17 20 56 23Q12 39 21 104M20 121Q39 160 76 159Q38 182 20 121"
            fill={metal}
            stroke={shadow}
            strokeWidth="1.65"
          />
          <Path
            d="M28 140L15 128L13 111L29 121Z M46 35L28 35L37 19L57 16Z"
            fill={stone}
            stroke={light}
            strokeWidth="1.5"
          />
        </G>
      );
  }
}

function Jewel({ x, y, scale, finish }: { x: number; y: number; scale: number; finish: Finish }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Path d="M0 -16L12 0L0 16L-12 0Z" fill={finish.metal} stroke={finish.shadow} strokeWidth="1.7" />
      <Path d="M0 -12L8.7 0L0 12L-8.7 0Z" fill={finish.stone} />
      <Path d="M0 -12L-8.7 0L-1 -3L8.7 0Z" fill={finish.light} />
      <Path d="M-1 -3L0 12L8.7 0Z" fill={finish.dark} fillOpacity=".78" />
      <Path d="M-6 -1L0 -10L-1 -3Z" fill="#FFFFFF" />
    </G>
  );
}

function Crest({ kind, finish }: { kind: string; finish: Finish }) {
  const { metal, shadow, stone, rim, light } = finish;
  if (kind === "tier6" || kind === "royal" || kind === "tier7")
    return (
      <G>
        <Path
          d="M55 29L49 8L69 19L65 5L80 15L90 2L100 15L115 5L111 19L131 8L125 29Q90 17 55 29Z"
          fill={metal}
          stroke={shadow}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <Path
          d="M54 15L73 23L58 25ZM126 15L107 23L122 25ZM70 10L85 19L77 22ZM110 10L95 19L103 22Z"
          fill={stone}
        />
        <Path d="M54 27Q90 16 126 27" fill="none" stroke={rim} strokeWidth="3.3" strokeLinecap="round" />
        <Path d="M54 28Q90 16 126 28" fill="none" stroke={light} strokeWidth="1.6" />
        <Jewel x={90} y={16} scale={0.94} finish={finish} />
      </G>
    );
  if (kind === "petal")
    return (
      <G>
        <Path
          d="M90 13C84 0 64 4 74 17C62 20 76 35 87 23C93 35 111 25 102 18C119 8 96 0 90 13"
          fill={stone}
          stroke={light}
          strokeWidth="1.7"
        />
        <Circle cx="89" cy="18" r="6" fill={metal} />
      </G>
    );
  if (kind === "tier2" || kind === "crystal" || kind === "aurora")
    return (
      <Path
        d="M90 1L96 12L108 17L96 21L90 31L84 21L72 17L84 12Z"
        fill={stone}
        stroke={light}
        strokeWidth="1.7"
      />
    );
  return <Jewel x={90} y={15} scale={0.86} finish={finish} />;
}

// A single transparent SVG at every scale. The VIP tiers have silhouettes
// of their own even when reduced to the microphone grid.
export const PremiumFrameArt = memo(function PremiumFrameArt({
  size,
  colors,
  variant,
  tier = 5,
  crowned = false,
  petal = false,
  dynamic = false,
}: Props) {
  const kind = variant ?? (petal ? "petal" : crowned && tier < 6 ? "royal" : "tier" + tier);
  const id = "frame" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const gold = ["tier5", "tier6", "tier7", "royal"].includes(kind);
  const silver = ["tier1", "tier2", "tier3", "crystal"].includes(kind);
  const [rim, shadow, glow] = gold
    ? ["#FFD370", "#612009", "#FFF7C6"]
    : silver
      ? ["#D8E9FF", "#1C1845", "#FFFFFF"]
      : ["#FFD7BE", "#541B38", "#FFFFE0"];
  const [accent, dark, light] = colors;
  const finish = { metal: `url(#${id}Metal)`, stone: `url(#${id}Gem)`, rim, shadow, light, dark };
  const sideGems = !["tier1", "petal", "aurora"].includes(kind);
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 180 180"
      preserveAspectRatio="xMidYMid meet"
      pointerEvents="none"
      accessible={false}
    >
      <Defs>
        <LinearGradient id={id + "Metal"} x1="20%" y1="0%" x2="80%" y2="100%">
          <Stop offset="0" stopColor={glow} />
          <Stop offset=".15" stopColor={rim} />
          <Stop offset=".35" stopColor={shadow} />
          <Stop offset=".47" stopColor={rim} />
          <Stop offset=".54" stopColor="#FFFFFF" />
          <Stop offset=".62" stopColor={rim} />
          <Stop offset=".82" stopColor={shadow} />
          <Stop offset=".95" stopColor={rim} />
          <Stop offset="1" stopColor={glow} />
        </LinearGradient>
        <LinearGradient id={id + "Gem"} x1="0%" y1="0%" x2="74%" y2="100%">
          <Stop offset="0" stopColor={light} />
          <Stop offset=".42" stopColor={accent} />
          <Stop offset=".7" stopColor={dark} />
          <Stop offset="1" stopColor={accent} />
        </LinearGradient>
      </Defs>
      <Circle cx="90" cy="90" r="72.5" fill="none" stroke="#100C20" strokeWidth="12" />
      <Circle cx="90" cy="90" r="72.5" fill="none" stroke={finish.metal} strokeWidth="9.5" />
      <Circle cx="90" cy="90" r="72" fill="none" stroke={finish.stone} strokeWidth="4.6" />
      <Path
        d="M23 75Q31 36 70 25M110 155Q149 143 156 104"
        fill="none"
        stroke={glow}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {[false, true].map((flip) => (
        <G key={String(flip)} transform={flip ? "translate(180 0) scale(-1 1)" : undefined}>
          <Relief kind={kind} finish={finish} />
          {sideGems && <Jewel x={17} y={90} scale={kind === "tier7" ? 1.08 : 0.88} finish={finish} />}
        </G>
      ))}
      <Crest kind={kind} finish={finish} />
      <Path
        d="M57 155Q90 166 123 155L109 169L90 174L71 169Z"
        fill={finish.metal}
        stroke={shadow}
        strokeWidth="1.5"
      />
      <Jewel x={90} y={164} scale={0.9} finish={finish} />
      <Path
        d="M39 26L42 36L52 39L42 41L39 51L36 41L26 39L36 36Z M144 115L146 122L153 124L146 126L144 133L142 126L135 124L142 122Z"
        fill="white"
      />
      {(dynamic || size > 106) && (
        <Path
          d="M114 13L116 19L123 20L116 22L114 28L112 22L106 20L112 18Z M56 140L58 146L64 148L58 149L56 156L54 149L48 148L54 146Z"
          fill="white"
        />
      )}
    </Svg>
  );
});
