import React, { memo, useId, useMemo } from "react";
import { Animated, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from "react-native-svg";
import { useFrameClock } from "./AvatarFrame";

export const PIP_MOODS = [
  { id: "hello", label: "Hello" }, { id: "laugh", label: "Laugh" },
  { id: "love", label: "Love" }, { id: "clap", label: "Clap" },
  { id: "wow", label: "Wow" }, { id: "shy", label: "Shy" },
  { id: "cry", label: "Cry" }, { id: "mischief", label: "Mischief" },
] as const;
export type PipMood = (typeof PIP_MOODS)[number]["id"];

const ink = "#522B3D", peach = "#FF8583", line = { stroke: ink, strokeWidth: 3.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Spark({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <G transform={`translate(${x} ${y}) scale(${size})`}>
    <Path d="M0 -12Q1 -2 9 0Q1 2 0 12Q-2 2 -9 0Q-1 -2 0 -12" fill="#FFE275" stroke="#FFFCEE" strokeWidth={3} strokeLinejoin="round" />
  </G>;
}
function Heart({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <G transform={`translate(${x} ${y}) scale(${size})`}>
    <Path d="M0 -7C-12 -22 -23 -1 0 12C23 -1 12 -22 0 -7Z" fill="#FF4776" stroke="#9D2752" strokeWidth={2.2} />
    <Path d="M-9 -4Q-9 -8 -5 -8" stroke="#FFF3E8" strokeWidth={2.7} strokeLinecap="round" fill="none" />
  </G>;
}
function Tear({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <G transform={`translate(${x} ${y}) scale(${size})`}>
    <Path d="M0 -11Q-14 8 0 8Q14 8 0 -11Z" fill="#6DEBFF" stroke="#287FBC" strokeWidth={2.1} />
    <Circle cx={-1.6} cy={2} r={2.3} fill="white" />
  </G>;
}
function Eye({ mood, right }: { mood: PipMood; right: boolean }) {
  const size = mood === "wow" ? 1.22 : mood === "shy" ? .75 : 1;
  return <G transform={`translate(${right ? 98 : 52} 77) scale(${right ? -size : size} ${size})`}>
    {mood === "love" ? <Heart x={0} y={0} /> :
      mood === "laugh" || (mood === "mischief" && right)
        ? <Path d="M-7 -7L6 0 -8 5" {...line} strokeWidth={5.2} fill="none" />
        : mood === "clap" ? <Path d="M-8 3Q0 -11 8 3" {...line} strokeWidth={4.6} fill="none" />
        : <>
          {mood === "cry" && <Path d="M-8 -14Q1 -14 5 -19" {...line} fill="none" />}
          <Ellipse cx={0} cy={0} rx={8.5} ry={10.9} fill="#402039" />
          <Path d="M-6 3Q-1 6 6 2Q3 13 -4 7Z" fill="#AD5562" />
          <Circle cx={-2.8} cy={-4} r={3.6} fill="white" />
          <Circle cx={3.5} cy={0} r={1.6} fill="#FFF2DC" />
          {mood === "cry" && <Path d="M-10 5Q-4 0 8 5Q10 10 -1 11T-10 5Z" fill="#88EDFF" stroke="#4293CF" strokeWidth={1.5} />}
        </>}
  </G>;
}
function Smile({ mood }: { mood: PipMood }) {
  if (mood === "wow") return <Ellipse cx={75} cy={95} rx={6} ry={7} fill="#6B2949" {...line} />;
  if (mood === "shy" || mood === "love") return <Path d="M67 89Q71 95 75 89Q79 95 83 89" fill="none" {...line} strokeWidth={2.8} />;
  if (mood === "cry") return <Path d="M65 98Q75 86 85 98Q81 102 75 99T65 98Z" fill={peach} {...line} strokeWidth={3} />;
  if (mood === "mischief") return <>
    <Path d="M72 92Q93 84 85 99Q78 108 72 92" fill={peach} {...line} strokeWidth={2.8} />
    <Path d="M62 88Q73 97 88 86" fill="none" {...line} />
  </>;
  const large = mood === "laugh";
  return <G transform={large ? "translate(75 91)" : "translate(75 93) scale(.63)"}>
    <Path d="M-15 -4Q0 0 15 -4C14 17 -14 17 -15 -4Z" {...line} fill="#682441" strokeWidth={3} />
    <Path d="M-10 5Q0 -3 10 5Q0 15 -10 5Z" fill="#FF7C8B" />
    <Path d="M-4 -1H4V1Q0 4 -4 1Z" fill="white" />
  </G>;
}

// One continuous die-cut silhouette so the folded ear and chin stay legible on dark rooms.
const silhouette = "M33 59C26 49 17 20 31 12C45 4 57 23 62 42Q75 39 85 41C91 21 107 4 119 17Q129 27 122 42Q118 52 109 45L107 49Q122 55 124 72C140 101 115 115 75 115C35 115 9 101 26 72Q27 64 33 59Z";
function Head({ mood, uid }: { mood: PipMood; uid: string }) {
  const blush = mood === "shy";
  return <>
    <Defs>
      <LinearGradient id={uid} x1="0%" y1="0%" x2="0%" y2="100%">
        <Stop offset="0" stopColor="#FFF1C8" /><Stop offset=".45" stopColor="#FFFEF6" />
        <Stop offset=".8" stopColor="#FFF4DF" /><Stop offset="1" stopColor="#FFCB99" />
      </LinearGradient>
    </Defs>
    <Path d={silhouette} stroke="white" strokeWidth={9} strokeLinejoin="round" fill="white" />
    <Path d={silhouette} {...line} fill={`url(#${uid})`} />
    <Path d="M40 52C31 42 27 22 36 21Q45 19 53 44Z M92 43Q98 25 110 26Q103 32 102 46Z" fill="#FF9991" />
    <Path d="M33 29Q35 21 40 26M108 22Q117 18 118 29M42 60Q50 52 60 51" stroke="white" strokeWidth={4} strokeLinecap="round" fill="none" />
    <Path d="M109 45Q104 40 110 32" fill="none" {...line} strokeWidth={3} />
    <Path d="M43 40L49 38L52 32L56 38L63 39L58 45L59 52L52 49L45 52L46 45Z" fill="#37D8C6" stroke="#116B78" strokeWidth={2.2} strokeLinejoin="round" />
    <Circle cx={51} cy={41} r={2} fill="#E8FFEB" />
    {[false, true].map(right => <G key={String(right)}>
      <G transform={`translate(${right ? 112 : 38} 90)`}>
        <Ellipse rx={blush ? 16 : 10} ry={blush ? 9 : 6} cx={0} cy={0} fill={blush ? peach : "#FFB0A1"} />
        <Path d="M-4 2L-2 -2M1 2L3 -2" stroke="#F96D75" strokeWidth={2.2} strokeLinecap="round" />
      </G>
      <Eye mood={mood} right={right} />
    </G>)}
    <Path d="M71 80Q75 78 79 80Q80 82 75 85Q70 82 71 80" fill={ink} />
    <Smile mood={mood} />
  </>;
}

function Collar() {
  const outline = "M43 105L107 105Q120 129 104 138Q75 148 46 138Q30 128 43 105Z";
  return <>
    <Path d={outline} stroke="white" strokeWidth={9} fill="white" />
    <Path d={outline} {...line} fill="#108995" />
    <Path d="M43 109Q76 119 108 109L110 124Q77 143 39 123Z" fill="#37D8C6" />
    <Circle cx={75} cy={129} r={8} fill="#FFBC45" stroke="#804044" strokeWidth={2.5} />
    <Circle cx={73} cy={126} r={3.2} fill="#FFF0A0" />
    <Path d="M75 132V136" stroke="#804044" strokeWidth={3} strokeLinecap="round" />
  </>;
}
function Paw({ x, y, angle, wave }: { x: number; y: number; angle: number; wave: boolean }) {
  return <G transform={`translate(${x} ${y}) rotate(${angle})`}>
    <Ellipse cx={0} cy={0} rx={11} ry={15} stroke="white" strokeWidth={7} fill="white"/>
    <Ellipse cx={0} cy={0} rx={11} ry={15} {...line} strokeWidth={3} fill="#FFEDCF" />
    <Path d="M-7 0Q-6 -15 5 -9Q8 -6 7 -3Q0 2 -7 0Z" fill="#FFFEF5" />
    {wave && <G fill={peach}>
      <Ellipse cx={0} cy={3} rx={5.8} ry={4.6} />
      <Circle cx={-5} cy={-5} r={2} /><Circle cx={0} cy={-8} r={2} /><Circle cx={5} cy={-5} r={2} />
    </G>}
  </G>;
}
function Accent({ mood }: { mood: PipMood }) {
  switch (mood) {
    case "hello": return <Path d="M129 57Q141 64 141 75M131 69L134 75" stroke="#FFF6C5" strokeWidth={4} strokeLinecap="round" fill="none" />;
    case "laugh": return <><Tear x={107} y={91} /><Tear x={38} y={91} size={.65} /></>;
    case "love": return <><Heart x={15} y={54} size={.82} /><Heart x={133} y={53} size={.68} /></>;
    case "clap": return <Path d="M62 109L57 104M75 109V104M87 109L92 104" stroke="#FF8757" strokeWidth={4.3} strokeLinecap="round" />;
    case "wow": return <><Spark x={134} y={53} size={1.25} /><Spark x={14} y={55} /><Spark x={22} y={41} size={.45} /></>;
    case "shy": return <><Heart x={77} y={25} size={.76} /><Spark x={64} y={16} size={.48} /></>;
    case "cry": return <><Tear x={48} y={94} /><Tear x={103} y={94} /></>;
    case "mischief": return <><Spark x={129} y={55} /><Spark x={139} y={42} size={.55} /></>;
  }
}

// All keyframes share a normalized phase. Translation is in 150-unit artwork space.
type Track = { x?: number[]; y?: number[]; turn?: number[]; alpha?: number[] };
type Pose = { duration: number; beat: number[]; head: Track; left?: Track; right?: Track; accent: Track;
  paws: [x: number, y: number, angle: number] };
const poses: Record<PipMood, Pose> = {
  hello: {
    duration: 1550, beat: [0,.16,.32,.49,.66,.82,1], paws: [44,122,-30],
    head: { turn: [0,-5,-3,-5,-3,-4,0] },
    right: { x: [0,4,-4,4,-4,4,0], y: [0,-2,-5,-2,-5,-2,0], turn: [0,18,-20,18,-20,18,0] },
    accent: { x: [0,2,-1,2,-1,2,0], alpha: [0,1,.4,1,.4,1,0] },
  },
  laugh: {
    duration: 1830, beat: [0,.12,.23,.34,.45,.58,.7,.8,.93,1], paws: [39,117,-28],
    head: { y: [0,6,-5,6,-5,6,2,2,0,0], turn: [0,-4,1,-4,1,-4,4,2,0,0] },
    right: { x: [0,0,0,0,0,0,-13,-2,0,0], y: [0,1,-2,1,-2,0,-22,-19,0,0] },
    accent: { y: [0,6,-5,6,-5,6,2,2,0,0], alpha: [0,.4,.7,1,1,1,1,0,0,0] },
  },
  love: {
    duration: 1640, beat: [0,.12,.25,.37,.48,.72,1], paws: [62,120,31],
    head: { y: [0,-4,0,-4,0,1,0] },
    left: { x: [0,2,0,2,0,-5,0], y: [0,-7,0,-7,0,1,0] },
    right: { x: [0,-2,0,-2,0,5,0], y: [0,-7,0,-7,0,1,0] },
    accent: { y: [9,0,-5,-9,-14,-21,9], alpha: [0,.84,1,1,.85,0,0] },
  },
  clap: {
    duration: 1470, beat: [0,.13,.26,.39,.52,.65,.78,1], paws: [63,122,42],
    head: { y: [0,-4,0,-4,0,-4,0,0] },
    left: { x: [0,-15,1,-15,1,-15,1,0], turn: [0,-25,0,-25,0,-25,0,0] },
    right: { x: [0,15,-1,15,-1,15,-1,0], turn: [0,25,0,25,0,25,0,0] },
    accent: { alpha: [1,0,1,0,1,0,1,1] },
  },
  wow: {
    duration: 1720, beat: [0,.13,.27,.39,.54,.79,1], paws: [34,107,-30],
    head: { y: [0,5,-5,-2,-3,-3,0] },
    left: { x: [0,4,-7,-3,-4,-4,0], y: [0,5,-9,-5,-6,-6,0] },
    right: { x: [0,-4,7,3,4,4,0], y: [0,5,-9,-5,-6,-6,0] },
    accent: { y: [0,4,-7,-3,-5,-6,0], alpha: [.65,0,1,.65,1,1,.65] },
  },
  shy: {
    duration: 1830, beat: [0,.19,.33,.52,.71,.86,1], paws: [51,100,-18],
    head: { turn: [0,-4,-3,4,3,-2,0], y: [0,4,4,5,4,3,0] },
    left: { x: [0,3,3,3,3,0,0], y: [0,-13,-13,-8,-13,-4,0] },
    right: { x: [0,-3,-3,-3,-3,0,0], y: [0,-13,-6,-13,-13,-4,0] },
    accent: { y: [0,2,0,-3,-5,-8,0], alpha: [0,0,.7,1,.8,0,0] },
  },
  cry: {
    duration: 1350, beat: [0,.15,.28,.39,.5,.68,.78,.9,1], paws: [36,113,-32],
    head: { x: [0,2,-2,1,0,-2,2,-1,0], y: [0,-3,0,-2,0,-3,0,-1,0] },
    accent: { y: [-6,0,9,23,-6,0,9,23,-6], alpha: [0,1,1,0,0,1,1,0,0] },
  },
  mischief: {
    duration: 1660, beat: [0,.2,.29,.45,.56,.67,.85,1], paws: [42,119,-32],
    head: { turn: [0,-7,-3,-5,-4,-5,1,0] },
    right: { x: [0,-8,-7,-11,-7,-10,-1,0], y: [0,-18,-16,-20,-16,-20,-3,0] },
    accent: { x: [0,4,2,3,3,3,4,0], alpha: [0,1,.5,1,.25,1,0,0] },
  },
};

function parts(mood: PipMood, uid: string) {
  const {head, paws: [x,y,a], left, right, accent} = poses[mood];
  const wave = mood === "hello";
  return [
    {art: <Collar />, track: undefined},
    {art: <Head mood={mood} uid={uid} />, track: head},
    {art: <Accent mood={mood} />, track: accent},
    {art: <Paw x={x} y={y} angle={a} wave={false} />, track: left},
    {art: <Paw x={wave ? 123 : 150-x} y={wave ? 101 : y} angle={wave ? 10 : -a} wave={wave} />, track: right},
  ];
}

type Props = { mood: PipMood; size: number; animate?: boolean };
export const PipSticker = memo(function PipSticker({ mood, size, animate = true }: Props) {
  const uid = "pip" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { beat, duration } = poses[mood];
  const clock = useFrameClock(animate ? duration : 0);
  const layers = useMemo(() => {
    const artwork = parts(mood, uid);
    const canvas = (children: React.ReactNode) =>
      <Svg width={size} height={size} viewBox="0 0 150 150" accessible={false} pointerEvents="none">{children}</Svg>;
    // Keep chat history, picker cells and reduced motion to a single SVG each.
    if (!clock) return canvas(artwork.map(({art}, i) => <G key={i}>{art}</G>));
    const value = (values: number[], unit = 1) => clock.interpolate({
      inputRange: beat, outputRange: values.map(n => n * unit), extrapolate: "clamp",
    });
    // Drive only container transforms and opacity. No path changes or React work per tick.
    return artwork.map(({art, track}, i) => {
      const {x, y, turn, alpha} = track ?? {};
      return <Animated.View key={i} style={{
        position: "absolute", left: 0, top: 0, width: size, height: size,
        opacity: alpha ? value(alpha) : 1,
        transform: [
          {translateX: x ? value(x, size/150) : 0},
          {translateY: y ? value(y, size/150) : 0},
          {rotate: turn ? clock.interpolate({inputRange: beat, outputRange: turn.map(t => t + "deg")}) : "0deg"},
        ],
      }}>{canvas(art)}</Animated.View>;
    });
  }, [mood, size, uid, beat, clock]);
  return <View style={{width: size, height: size}} accessible accessibilityRole="image"
    accessibilityLabel={`Pip · ${PIP_MOODS.find(entry => entry.id === mood)?.label}`} pointerEvents="none">
    {layers}
  </View>;
});
