import React, { memo, useEffect, useId, useState } from "react";
import { AccessibilityInfo, AppState } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from "react-native-svg";

type Portrait = {
  name: "Mira" | "Arin";
  size: number;
  phase: "idle" | "thinking" | "listening" | "speaking";
};
type Phase = Portrait["phase"];
const plum = "#39243E";
const pink = "#FF96A0";
const palettes = {
  Mira: {
    light: "#FFE1A8",
    fur: "#FF947E",
    depth: "#C34060",
    inner: "#B73757",
    bib: "#8E274E",
    nose: "#642B42",
  },
  Arin: {
    light: "#F1ECFF",
    fur: "#C3B3FF",
    depth: "#6956BC",
    inner: "#6254A6",
    bib: "#433698",
    nose: "#383066",
  },
};

// The face is a quiet still until the OS confirms motion is appropriate.
// No frame clock or microphone-level subscription is needed.
function useMotion(active: boolean) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(false);
    if (
      !active ||
      typeof AccessibilityInfo?.isReduceMotionEnabled !== "function" ||
      typeof AccessibilityInfo.addEventListener !== "function" ||
      typeof AppState?.addEventListener !== "function"
    )
      return;
    let visible = AppState.currentState === "active",
      reduced = true,
      changed = false,
      mounted = true;
    const update = () => {
      if (mounted) setAllowed(visible && !reduced);
    };
    const app = AppState.addEventListener("change", (state) => {
      visible = state === "active";
      update();
    });
    const preference = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      reduced = value;
      update();
    });
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
      .then((value) => {
        if (!changed) {
          reduced = value !== false;
          update();
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
      app?.remove();
      preference?.remove();
    };
  }, [active]);
  return active && allowed;
}

type Beats = readonly (readonly [number, number])[];
const blinks: Beats = [
  [1, 2640],
  [0.44, 55],
  [0, 85],
  [0.78, 60],
  [1, 3820],
  [0, 110],
];
const flick: Beats = [
  [0, 1280],
  [5, 65],
  [11, 82],
  [-3, 90],
  [1, 115],
  [0, 1920],
  [-4, 70],
  [7, 84],
  [2, 74],
];
const syllables: Beats = [
  [3, 95],
  [6.6, 136],
  [3, 86],
  [0, 110],
  [4, 145],
  [5.3, 96],
  [1.3, 110],
  [0, 245],
];
const gaze: Beats = [
  [1, 1490],
  [0, 260],
  [-1, 1620],
  [0, 380],
];

// Animate only the small SVG group that changes, leaving gradients and fur intact.
function useBeat(beats: Beats, animate: boolean, rest: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!animate) {
      setIndex(0);
      return;
    }
    let i = 0,
      timer: ReturnType<typeof setTimeout>;
    function play() {
      setIndex(i);
      timer = setTimeout(() => {
        i = (i + 1) % beats.length;
        play();
      }, beats[i][1]);
    }
    play();
    return () => clearTimeout(timer);
  }, [beats, animate]);
  return animate ? beats[index][0] : rest;
}

const Ears = memo(function Ears({
  fox,
  fill,
  inner,
  listening,
  motion,
}: {
  fox: boolean;
  fill: string;
  inner: string;
  listening: boolean;
  motion: boolean;
}) {
  const tilt = useBeat(flick, motion && listening, 0);
  return (
    <>
      {[false, true].map((right) => (
        <G key={String(right)} transform={right ? "translate(144 0) scale(-1 1)" : undefined}>
          <G transform={`rotate(${(listening ? 7 : 0) + (right ? tilt : -tilt * 0.46)} 37 52)`}>
            {fox ? (
              <>
                <Path fill={fill} d="M16 65C9 51 9 10 18 7C26 4 54 22 60 39L46 65Z" />
                <Path fill={inner} d="M21 55C16 39 15 13 21 15Q37 21 47 39Z" />
                <Path fill="#FFB6A1" d="M21 52Q16 35 19 24L28 38L29 32L38 44Z" />
                <Path fill="#FFF6C6" d="M12 37Q10 1 24 8C16 8 15 14 12 37Z" />
              </>
            ) : (
              <>
                <Circle cx={30} cy={38} r={25} fill={fill} />
                <Circle cx={30} cy={38} r={17} fill={inner} />
                <Circle cx={30} cy={42} r={14} fill="#E49FD3" />
                <Path
                  d="M10 31Q15 16 31 16"
                  stroke="#FFF9FF"
                  fill="none"
                  strokeLinecap="round"
                  strokeWidth={3}
                />
              </>
            )}
          </G>
        </G>
      ))}
    </>
  );
});

function Eyes({ phase, motion, fox }: { phase: Phase; motion: boolean; fox: boolean }) {
  const openness = useBeat(blinks, motion, 1);
  const x = useBeat(gaze, phase === "thinking" && motion, 1);
  const thinking = phase === "thinking";
  const lift = phase === "listening" ? -3 : 0;
  return (
    <>
      {[false, true].map((right) => (
        <G key={String(right)} transform={`translate(${right ? 98 : 46} 76) scale(${right ? -1 : 1} 1)`}>
          <Path
            d="M-9 -16Q-5 -20 2 -19"
            transform={`translate(0 ${lift + (thinking && right ? -4 : 0)})`}
            fill="none"
            stroke={fox ? "#AC4558" : "#7360B4"}
            strokeLinecap="round"
            strokeWidth={3.5}
          />
          {openness === 0 ? (
            <Path d="M-8 -1Q0 5 8 -1" stroke={plum} strokeWidth={4} strokeLinecap="round" fill="none" />
          ) : (
            <G
              transform={`translate(${thinking ? (right ? -x : x) * 2 : 0} ${thinking ? -3 : 0}) scale(1 ${openness})`}
            >
              <Ellipse cx={0} cy={0} rx={8.9} ry={10.8} fill={plum} />
              <Path d="M-7 3Q0 9 7 3Q4 14 -5 8Z" fill={fox ? "#B05760" : "#8E79E8"} />
              <Circle cx={right ? 3 : -3} cy={-4} r={3.5} fill="white" />
              <Circle cx={right ? -3 : 3} cy={2} r={1.4} fill="#FFF5D4" />
            </G>
          )}
        </G>
      ))}
    </>
  );
}

function Mouth({ phase, motion }: { phase: Phase; motion: boolean }) {
  const h = useBeat(syllables, motion && phase === "speaking", phase === "speaking" ? 5 : 0);
  const shape =
    phase === "thinking"
      ? "M68 96Q72 93 76 96"
      : phase === "listening"
        ? "M63 92Q72 98 81 92"
        : "M61 91Q72 101 83 91";
  return h > 0 ? (
    <G transform={`translate(72 96) scale(${0.62 + h * 0.065} ${h / 6})`}>
      <Path fill={plum} d="M-9 -5Q0 -2 9 -5C10 10 -10 10 -9 -5" />
      <Path fill="#FF8392" d="M-6 2Q0 -2 6 2Q0 9 -6 2" />
    </G>
  ) : (
    <Path d={shape} stroke={plum} strokeWidth={3.5} fill="none" strokeLinecap="round" />
  );
}

export function FriendPortrait({ name, size, phase }: Portrait) {
  const id = "friend" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = palettes[name],
    fox = name === "Mira";
  const fill = `url(#${id}fur)`;
  const motion = useMotion(phase !== "idle");
  return (
    <Svg width={size} height={size} viewBox="0 0 144 144" accessible={false} pointerEvents="none">
      <Defs>
        <LinearGradient id={id + "fur"} x1="30%" y1="0%" x2="65%" y2="100%">
          <Stop offset="0" stopColor={p.light} />
          <Stop offset=".45" stopColor={p.fur} />
          <Stop offset="1" stopColor={p.depth} />
        </LinearGradient>
        <LinearGradient id={id + "face"} x1="35%" y1="0%" x2="50%" y2="100%">
          <Stop offset=".1" stopColor="#FFFDF3" />
          <Stop offset=".74" stopColor={fox ? "#FFF0D7" : "#FFF5FC"} />
          <Stop offset="1" stopColor={fox ? "#F4BA91" : "#D7BAF2"} />
        </LinearGradient>
      </Defs>
      <Path d="M34 99Q20 137 72 139Q124 137 110 99Z" fill={p.bib} />
      <Path d="M34 111Q72 128 110 111L106 123Q75 141 38 123Z" fill={p.fur} />
      <Path d="M72 115L84 127L72 140L60 127Z" fill="#CE754A" />
      <Path d="M72 113L84 125L72 137L60 125Z" fill="#FFCE69" />
      <Path d="M72 113V125H60Z" fill="#FFF7D6" />
      <Path d="M84 125H72V137Z" fill="#FE9954" />
      <Ears fox={fox} fill={fill} inner={p.inner} listening={phase === "listening"} motion={motion} />
      <Path
        d={
          fox
            ? "M15 66C16 42 39 23 72 23S128 42 129 66L139 76L132 79L139 86Q114 120 72 120T5 86L12 79L5 76Z"
            : "M13 72C13 42 37 22 72 22C104 22 131 43 131 72C137 104 110 121 72 121S7 104 13 72Z"
        }
        fill={fill}
      />
      {fox ? (
        <Path fill="#FFF4BB" d="M72 29Q73 40 82 42Q74 43 72 52Q70 43 62 42Q70 39 72 29Z" />
      ) : (
        <G>
          <Path
            fill={fill}
            d="M50 32Q53 14 78 9Q73 13 73 18Q82 12 93 16C84 20 94 34 71 42Q76 38 75 34Q68 41 57 41Q61 37 60 33Z"
          />
          <Path d="M58 25Q62 19 69 17" stroke="white" fill="none" strokeWidth={3} strokeLinecap="round" />
        </G>
      )}
      <Path
        d={
          fox
            ? "M16 86C25 84 20 46 45 47C62 46 67 67 72 67S82 46 99 47C124 46 119 84 128 86Q108 115 72 115Q36 115 16 86Z"
            : "M23 79C23 47 51 43 72 54C93 43 121 47 121 79C124 102 101 116 72 116C43 116 20 102 23 79Z"
        }
        fill={`url(#${id}face)`}
      />
      <Ellipse cx={37} cy={90} rx={10} ry={5.5} fill={pink} opacity={0.73} />
      <Ellipse cx={107} cy={90} rx={10} ry={5.5} fill={pink} opacity={0.73} />
      <Eyes phase={phase} motion={motion} fox={fox} />
      <Path
        d={fox ? "M66 81C65 77 79 77 78 81Q72 92 66 81Z" : "M64 82C62 75 82 75 80 82C80 89 64 89 64 82"}
        fill={p.nose}
      />
      <Ellipse cx={70} cy={80.5} rx={2.2} ry={1.1} fill="#FFF0E0" opacity={0.73} />
      <Mouth phase={phase} motion={motion} />
    </Svg>
  );
}
