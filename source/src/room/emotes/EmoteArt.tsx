// Artwork for the room emoticons: an original plush character with soft drooping ears.
// Every piece is drawn here as vector shapes, so it stays sharp at any size and needs no image files.
import React from "react";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import type { EyeKey, MouthKey, PartKey } from "./emoteCatalog";

const INK = "#3A2418", LINE = "#B9743F", FUR = "#FFE9CF", FUR_DEEP = "#F3BE8A", EAR = "#EDB078", EAR_IN = "#FFC9BF";
const ROSE = "#FF8FA3", MOUTH = "#8E2F3B", TONGUE = "#FF7E8F", LOVE = "#FF4F7B", LOVE_EDGE = "#C81E52";
const heart = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.2} ${cx - s * 0.7} ${cy - s * 1.3} ${cx} ${cy - s * 0.45} C${cx + s * 0.7} ${cy - s * 1.3} ${cx + s * 1.6} ${cy - s * 0.2} ${cx} ${cy + s * 0.9} Z`;
const Frame = ({ children }: { children: React.ReactNode }) => <Svg width="100%" height="100%" viewBox="0 0 100 100">{children}</Svg>;
const line = { stroke: INK, strokeWidth: 2.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };

export function HeadArt() {
  return <Frame>
    <Defs><RadialGradient id="fur" cx="42%" cy="34%" r="75%"><Stop offset="0" stopColor="#FFF6E8" /><Stop offset="0.6" stopColor={FUR} /><Stop offset="1" stopColor={FUR_DEEP} /></RadialGradient></Defs>
    <Ellipse cx={50} cy={58} rx={35} ry={31} fill="url(#fur)" stroke={LINE} strokeWidth={1.6} />
    <Ellipse cx={39} cy={38} rx={10} ry={4} fill="#FFFFFF" opacity={0.4} />
    <Ellipse cx={50} cy={70} rx={15} ry={10.5} fill="#FFF8EE" />
    <Path d="M46.4 62.6 Q50 60.6 53.6 62.6 Q50 67.4 46.4 62.6 Z" fill="#7A4A2B" />
  </Frame>;
}

export function EarArt({ right = false }: { right?: boolean }) {
  return <Frame><G transform={right ? "translate(100 0) scale(-1 1)" : undefined}>
    <Path d="M25 35 C10 33 5 52 9 69 C11 78 22 78 24.5 67 C27 56 29 44 25 35 Z" fill={EAR} stroke={LINE} strokeWidth={1.6} strokeLinejoin="round" />
    <Path d="M20.5 44 C14 46 12 57 14 66 C16 71 20 69 21 63 C22.5 56 22.5 49 20.5 44 Z" fill={EAR_IN} />
  </G></Frame>;
}

export function BlushArt() {
  return <Frame><Ellipse cx={27} cy={68} rx={6.4} ry={3.8} fill={ROSE} /><Ellipse cx={73} cy={68} rx={6.4} ry={3.8} fill={ROSE} /></Frame>;
}

const openEye = (cx: number, key: string, shift = 0) => <G key={key}>
  <Ellipse cx={cx + shift} cy={54} rx={4.8} ry={6} fill={INK} />
  <Circle cx={cx + shift - 1.5} cy={51.8} r={1.8} fill="#FFFFFF" />
  <Circle cx={cx + shift + 1.6} cy={56} r={0.8} fill="#FFFFFF" opacity={0.7} />
</G>;
const arcEye = (cx: number, key: string, up: boolean) => <Path key={key} d={up ? `M${cx - 5.5} 56 Q${cx} 48.5 ${cx + 5.5} 56` : `M${cx - 5.5} 53 Q${cx} 58.5 ${cx + 5.5} 53`} {...line} />;

export function EyesArt({ kind }: { kind: EyeKey }) {
  const eyes = (): React.ReactNode => {
    switch (kind) {
      case "happy": return [arcEye(37, "l", true), arcEye(63, "r", true)];
      case "closed": return [arcEye(37, "l", false), arcEye(63, "r", false)];
      case "wink": return [openEye(37, "l"), arcEye(63, "r", true)];
      case "side": return [openEye(37, "l", 2.4), openEye(63, "r", 2.4)];
      case "heart": return [37, 63].map((cx) => <Path key={cx} d={heart(cx, 54, 5.4)} fill={LOVE} stroke={LOVE_EDGE} strokeWidth={0.8} />);
      case "wide": return [37, 63].map((cx) => <G key={cx}><Circle cx={cx} cy={54} r={7.4} fill="#FFFFFF" stroke={INK} strokeWidth={1.4} /><Circle cx={cx} cy={54} r={3.1} fill={INK} /><Circle cx={cx - 1} cy={52.8} r={1} fill="#FFFFFF" /></G>);
      case "teary": return [<Path key="l" d="M32 50.5 L41 54.5 L32 58.5" {...line} />, <Path key="r" d="M68 50.5 L59 54.5 L68 58.5" {...line} />];
      case "angry": return [openEye(37, "l"), openEye(63, "r"), <Path key="b" d="M29.5 44.5 L43.5 49.5 M70.5 44.5 L56.5 49.5" {...line} strokeWidth={3.2} />];
      default: return [openEye(37, "l"), openEye(63, "r")];
    }
  };
  return <Frame>{eyes()}</Frame>;
}

export function MouthArt({ kind }: { kind: MouthKey }) {
  const mouth = (): React.ReactNode => {
    switch (kind) {
      case "laugh": return <><Path d="M42 70 Q50 68 58 70 Q57 82 50 82 Q43 82 42 70 Z" fill={MOUTH} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" /><Ellipse cx={50} cy={79.4} rx={4} ry={2.3} fill={TONGUE} /></>;
      case "wail": return <><Path d="M43 72 Q50 67.5 57 72 Q56 81.5 50 81.5 Q44 81.5 43 72 Z" fill={MOUTH} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" /><Ellipse cx={50} cy={79} rx={3.6} ry={2} fill={TONGUE} /></>;
      case "o": return <Ellipse cx={50} cy={74} rx={3.6} ry={4.6} fill={MOUTH} stroke={INK} strokeWidth={1.1} />;
      case "frown": return <Path d="M44.5 75.5 Q50 70.5 55.5 75.5" {...line} strokeWidth={2.4} />;
      case "kiss": return <Path d="M48.6 70.4 Q52.8 72 49.4 73.6 Q52.9 75.3 48.6 77" {...line} strokeWidth={2.2} />;
      case "tiny": return <Path d="M47.5 72.5 Q50 74.6 52.5 72.5" {...line} strokeWidth={2.2} />;
      case "grin": return <Path d="M43.5 70.5 Q50 72 56.5 70.5 Q55 78 50 78 Q45 78 43.5 70.5 Z" fill="#FFFFFF" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />;
      default: return <Path d="M44.5 71 Q50 76.5 55.5 71" {...line} strokeWidth={2.4} />;
    }
  };
  return <Frame>{mouth()}</Frame>;
}

export function PartArt({ part, tint }: { part: PartKey; tint?: string; flip?: boolean }) {
  const shape = (): React.ReactNode => {
    switch (part) {
      case "paw": return <>
        <Ellipse cx={50} cy={56} rx={38} ry={32} fill={FUR} stroke={LINE} strokeWidth={5} />
        <Ellipse cx={50} cy={62} rx={15} ry={11} fill={EAR_IN} />
        {[[29, 38], [50, 31], [71, 38]].map(([cx, cy]) => <Ellipse key={cx} cx={cx} cy={cy} rx={6.5} ry={7.5} fill={EAR_IN} />)}
      </>;
      case "glasses": return <>
        <Path d="M25.5 50 L17 47 M74.5 50 L83 47 M47 50.6 H53" stroke="#0E0F16" strokeWidth={2.2} strokeLinecap="round" />
        <Path d="M25.5 48.5 H47 Q48.5 60.5 36.5 61 Q25 60.5 25.5 48.5 Z M53 48.5 H74.5 Q75 60.5 63.5 61 Q51.5 60.5 53 48.5 Z" fill="#20212E" stroke="#0E0F16" strokeWidth={1.2} strokeLinejoin="round" />
        <Path d="M30 51 L35 57 M33.6 51 L37 55.2 M57.6 51 L62.6 57" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.55} />
      </>;
      case "hat": return <>
        <Path d="M36 31 L51 4 L66 30 Q51 36 36 31 Z" fill="#7C5CFF" stroke="#4B32B8" strokeWidth={1.4} strokeLinejoin="round" />
        <Path d="M43.6 17.6 Q51 20.6 58.3 16.8 M39.9 24.6 Q51 29.2 62.1 23.8" stroke="#FFD23F" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Circle cx={51} cy={4.5} r={4.5} fill="#FF5D8F" stroke="#C81E52" strokeWidth={1} />
      </>;
      case "flush": return <Ellipse cx={50} cy={58} rx={35} ry={31} fill="#FF3B3B" />;
      case "blushBig": return <>
        <Ellipse cx={27} cy={68} rx={9} ry={5.5} fill="#FF6F91" opacity={0.85} /><Ellipse cx={73} cy={68} rx={9} ry={5.5} fill="#FF6F91" opacity={0.85} />
        <Path d="M22 66 L24 70 M26.5 65.6 L28.5 69.6 M31 66 L33 70 M68 66 L70 70 M72.5 65.6 L74.5 69.6 M77 66 L79 70" stroke="#E0446A" strokeWidth={1.1} strokeLinecap="round" />
      </>;
      case "heart": return <><Path d={heart(50, 52, 26)} fill={LOVE} stroke={LOVE_EDGE} strokeWidth={3} strokeLinejoin="round" /><Ellipse cx={35} cy={38} rx={7} ry={4.5} fill="#FFFFFF" opacity={0.55} transform="rotate(-30 35 38)" /></>;
      case "tear": return <><Path d="M50 8 C66 34 80 50 80 65 A30 30 0 0 1 20 65 C20 50 34 34 50 8 Z" fill="#6EC8FF" stroke="#2E8FD0" strokeWidth={3} strokeLinejoin="round" /><Ellipse cx={40} cy={63} rx={6} ry={9} fill="#FFFFFF" opacity={0.6} /></>;
      case "zzz": return <><Path d="M24 26 H76 L26 76 H78" stroke="#5B6FA8" strokeWidth={20} strokeLinecap="round" strokeLinejoin="round" fill="none" /><Path d="M24 26 H76 L26 76 H78" stroke="#DCE8FF" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" /></>;
      case "spark": return <Path d="M50 4 Q56 44 96 50 Q56 56 50 96 Q44 56 4 50 Q44 44 50 4 Z" fill="#FFE27A" stroke="#F0A91E" strokeWidth={3} strokeLinejoin="round" />;
      case "steam": return <>{[[36, 62, 24], [62, 54, 22], [52, 34, 18]].map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke="#D5DBE6" strokeWidth={2} opacity={0.94} />)}</>;
      case "vein": return <Path d="M30 22 Q46 30 38 46 M70 22 Q54 30 62 46 M30 78 Q46 70 38 54 M70 78 Q54 70 62 54" stroke="#FF3B30" strokeWidth={10} strokeLinecap="round" fill="none" />;
      case "exclaim": return <><Rect x={40} y={6} width={20} height={56} rx={10} fill="#FFD23F" stroke="#B77A00" strokeWidth={3} /><Circle cx={50} cy={82} r={11} fill="#FFD23F" stroke="#B77A00" strokeWidth={3} /></>;
      default: return <Rect x={22} y={34} width={56} height={32} rx={6} fill={tint ?? "#FFD23F"} />;
    }
  };
  return <Frame>{shape()}</Frame>;
}
