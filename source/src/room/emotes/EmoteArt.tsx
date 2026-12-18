// Artwork for the room emoticons: big glossy round faces with small plush ears.
// Every piece is drawn here as vector shapes with layered shading (base colour, lower shadow,
// gloss, rim light), so it looks rounded and shiny, stays sharp at any size and needs no image files.
import React from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import type { EyeKey, MouthKey, PartKey } from "./emoteCatalog";

const INK = "#3B1E10", EDGE = "#B3530C", MOUTH = "#7A1B2B", TONGUE = "#FF6F86";
const heart = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.2} ${cx - s * 0.7} ${cy - s * 1.3} ${cx} ${cy - s * 0.45} C${cx + s * 0.7} ${cy - s * 1.3} ${cx + s * 1.6} ${cy - s * 0.2} ${cx} ${cy + s * 0.9} Z`;
const Frame = ({ children, flip = false }: { children: React.ReactNode; flip?: boolean }) =>
  <Svg width="100%" height="100%" viewBox="0 0 100 100">{flip ? <G transform="translate(100 0) scale(-1 1)">{children}</G> : children}</Svg>;
const line = { stroke: INK, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };

// Shared colour ramps. Each drawing carries the ones it uses.
const Gold = () => <RadialGradient id="gold" cx="38%" cy="30%" r="80%"><Stop offset="0" stopColor="#FFF7B0" /><Stop offset="0.45" stopColor="#FFD445" /><Stop offset="0.85" stopColor="#FFA922" /><Stop offset="1" stopColor="#F0861A" /></RadialGradient>;
const Shade = () => <RadialGradient id="shade" cx="50%" cy="100%" r="62%"><Stop offset="0" stopColor="#C9540A" stopOpacity={0.5} /><Stop offset="1" stopColor="#C9540A" stopOpacity={0} /></RadialGradient>;
const Gloss = () => <LinearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.92} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.04} /></LinearGradient>;
const Love = () => <RadialGradient id="love" cx="35%" cy="28%" r="85%"><Stop offset="0" stopColor="#FF9FB6" /><Stop offset="0.5" stopColor="#FF3F6E" /><Stop offset="1" stopColor="#D0124A" /></RadialGradient>;
const Water = () => <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#B9ECFF" /><Stop offset="0.5" stopColor="#57BEFF" /><Stop offset="1" stopColor="#2A8FE0" /></LinearGradient>;
const Rosy = () => <RadialGradient id="rosy" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#FF5D7A" stopOpacity={0.75} /><Stop offset="1" stopColor="#FF5D7A" stopOpacity={0} /></RadialGradient>;

export function HeadArt() {
  return <Frame>
    <Defs><Gold /><Shade /><Gloss /></Defs>
    <Circle cx={50} cy={54} r={40} fill="url(#gold)" stroke={EDGE} strokeWidth={2} />
    <Circle cx={50} cy={54} r={39} fill="url(#shade)" />
    <Path d="M20 77 Q50 99 80 77" stroke="#FFEFA8" strokeWidth={2.2} strokeLinecap="round" fill="none" opacity={0.55} />
    <Ellipse cx={38} cy={31} rx={23} ry={11} fill="url(#gloss)" transform="rotate(-18 38 31)" />
    <Ellipse cx={72} cy={25} rx={4.2} ry={2.4} fill="#FFFFFF" opacity={0.85} transform="rotate(32 72 25)" />
  </Frame>;
}

export function EarArt({ right = false }: { right?: boolean }) {
  return <Frame flip={right}>
    <Defs><Gold /></Defs>
    <Circle cx={21} cy={24} r={13.5} fill="url(#gold)" stroke={EDGE} strokeWidth={2} />
    <Circle cx={22} cy={25.5} r={7} fill="#FF9DB0" />
    <Ellipse cx={17} cy={17.5} rx={5} ry={2.6} fill="#FFFFFF" opacity={0.6} transform="rotate(-30 17 17.5)" />
  </Frame>;
}

export function BlushArt() {
  return <Frame><Defs><Rosy /></Defs><Ellipse cx={23} cy={65} rx={12} ry={8} fill="url(#rosy)" /><Ellipse cx={77} cy={65} rx={12} ry={8} fill="url(#rosy)" /></Frame>;
}

const openEye = (cx: number, key: string, cy = 48) => <G key={key}>
  <Ellipse cx={cx} cy={cy} rx={6.8} ry={9.2} fill={INK} />
  <Circle cx={cx - 2.2} cy={cy - 4} r={2.9} fill="#FFFFFF" />
  <Circle cx={cx + 2.5} cy={cy + 4.4} r={1.4} fill="#FFFFFF" opacity={0.85} />
</G>;
const arcEye = (cx: number, key: string, up: boolean) =>
  <Path key={key} d={up ? `M${cx - 9} 52 Q${cx} 38 ${cx + 9} 52` : `M${cx - 8.5} 45.5 Q${cx} 55 ${cx + 8.5} 45.5`} {...line} strokeWidth={5} />;

export function EyesArt({ kind }: { kind: EyeKey }) {
  const eyes = (): React.ReactNode => {
    switch (kind) {
      case "happy": return [arcEye(34, "l", true), arcEye(66, "r", true)];
      case "closed": return [arcEye(34, "l", false), arcEye(66, "r", false)];
      case "wink": return [openEye(34, "l"), arcEye(66, "r", true)];
      case "heart": return [34, 66].map((cx) => <G key={cx}><Path d={heart(cx, 48, 9.6)} fill="url(#love)" stroke="#B3123F" strokeWidth={1.3} strokeLinejoin="round" /><Ellipse cx={cx - 4.6} cy={43} rx={3.2} ry={1.9} fill="#FFFFFF" opacity={0.75} transform={`rotate(-28 ${cx - 4.6} 43)`} /></G>);
      case "wide": return [34, 66].map((cx) => <G key={cx}>
        <Path d={`M${cx - 9} 30 Q${cx} 24.5 ${cx + 9} 30`} {...line} strokeWidth={3.2} />
        <Circle cx={cx} cy={48} r={11} fill="#FFFFFF" stroke={INK} strokeWidth={1.8} /><Circle cx={cx} cy={48} r={5.2} fill={INK} /><Circle cx={cx - 1.8} cy={46} r={1.9} fill="#FFFFFF" />
      </G>);
      case "side": return [34, 66].map((cx) => <G key={cx}><Circle cx={cx} cy={48} r={9.4} fill="#FFFFFF" stroke={INK} strokeWidth={1.8} /><Circle cx={cx + 3.6} cy={50.4} r={4.8} fill={INK} /><Circle cx={cx + 2.2} cy={48.6} r={1.6} fill="#FFFFFF" /></G>);
      case "teary": return [<Path key="l" d="M26 42 L41 48 L26 54" {...line} strokeWidth={4.8} />, <Path key="r" d="M74 42 L59 48 L74 54" {...line} strokeWidth={4.8} />];
      case "angry": return [openEye(35, "l", 50), openEye(65, "r", 50), <Path key="b" d="M21 34 L45 43.5 M79 34 L55 43.5" {...line} strokeWidth={5.6} />];
      default: return [openEye(34, "l"), openEye(66, "r")];
    }
  };
  return <Frame><Defs><Love /></Defs>{eyes()}</Frame>;
}

export function MouthArt({ kind }: { kind: MouthKey }) {
  const mouth = (): React.ReactNode => {
    switch (kind) {
      case "laugh": return <>
        <Path d="M29 61 Q50 56 71 61 Q70 88 50 88 Q30 88 29 61 Z" fill={MOUTH} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <Path d="M32.6 62.3 Q50 58.6 67.4 62.3 L66.4 67.2 Q50 64 33.6 67.2 Z" fill="#FFFFFF" />
        <Ellipse cx={50} cy={81.4} rx={10} ry={5.2} fill={TONGUE} />
      </>;
      case "wail": return <><Path d="M36 85 Q37 63 50 63 Q63 63 64 85 Q50 78 36 85 Z" fill={MOUTH} stroke={INK} strokeWidth={2} strokeLinejoin="round" /><Ellipse cx={50} cy={76.8} rx={7} ry={3.2} fill={TONGUE} /></>;
      case "o": return <><Ellipse cx={50} cy={73} rx={7.6} ry={9.6} fill={MOUTH} stroke={INK} strokeWidth={2} /><Ellipse cx={50} cy={78.6} rx={4.4} ry={2.8} fill={TONGUE} /></>;
      case "grit": return <>
        <Rect x={32} y={64} width={36} height={15} rx={6.5} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} />
        <Path d="M41 64.6 V78.4 M50 64.6 V78.4 M59 64.6 V78.4 M32.6 71.5 H67.4" stroke={INK} strokeWidth={1.5} />
      </>;
      case "kiss": return <Path d="M46 62 Q56.5 65.5 48.5 70 Q57 74.5 46 78.4" {...line} strokeWidth={4.2} />;
      case "tiny": return <Ellipse cx={50} cy={72} rx={4.2} ry={5.2} fill={MOUTH} stroke={INK} strokeWidth={1.6} />;
      case "shy": return <Path d="M40 70 Q45 65.6 50 70 Q55 74.4 60 70" {...line} strokeWidth={3.8} />;
      case "grin": return <><Path d="M35 67 Q52 81 69 61" {...line} strokeWidth={4.8} /><Path d="M68 56.5 Q72 60 70.5 65" {...line} strokeWidth={2.6} /></>;
      default: return <Path d="M32 64 Q50 82 68 64" {...line} strokeWidth={4.8} />;
    }
  };
  return <Frame>{mouth()}</Frame>;
}

export function PartArt({ part, tint, flip }: { part: PartKey; tint?: string; flip?: boolean }) {
  const shape = (): React.ReactNode => {
    switch (part) {
      case "hand": return <>
        <Defs><Gold /></Defs>
        <Ellipse cx={24} cy={60} rx={12} ry={19} fill="url(#gold)" stroke={EDGE} strokeWidth={3.4} transform="rotate(-28 24 60)" />
        <Ellipse cx={56} cy={52} rx={30} ry={37} fill="url(#gold)" stroke={EDGE} strokeWidth={3.4} />
        <Path d="M46 20 V38 M60 18 V38 M73 26 V40" stroke={EDGE} strokeWidth={2.6} strokeLinecap="round" opacity={0.7} />
        <Ellipse cx={46} cy={36} rx={9} ry={5} fill="#FFFFFF" opacity={0.45} transform="rotate(-20 46 36)" />
      </>;
      case "glasses": return <>
        <Defs><LinearGradient id="lens" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#3A3D5C" /><Stop offset="1" stopColor="#07080F" /></LinearGradient></Defs>
        <Path d="M14 43 L7 40 M86 43 L93 40 M46 43 H54" stroke="#05060A" strokeWidth={4} strokeLinecap="round" />
        <Path d="M13.5 39 H47 Q50 62.5 31 63.5 Q12.5 62.5 13.5 39 Z M53 39 H86.5 Q87.5 62.5 69 63.5 Q50 62.5 53 39 Z" fill="url(#lens)" stroke="#05060A" strokeWidth={2} strokeLinejoin="round" />
        <Path d="M19.5 44 L29 57 M25.5 44 L32 53 M59 44 L68.5 57" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" opacity={0.6} />
      </>;
      case "hat": return <>
        <Defs><LinearGradient id="cone" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#9B7BFF" /><Stop offset="1" stopColor="#5B3BE0" /></LinearGradient></Defs>
        <Path d="M16 92 L50 10 L84 92 Q50 104 16 92 Z" fill="url(#cone)" stroke="#3B22A8" strokeWidth={2.6} strokeLinejoin="round" />
        <Path d="M34.5 48 Q50 55 65.5 47 M25.5 70 Q50 81 74.5 69" stroke="#FFD23F" strokeWidth={5.4} strokeLinecap="round" fill="none" />
        <Circle cx={50} cy={11} r={9} fill="#FF5D8F" stroke="#C81E52" strokeWidth={2} /><Circle cx={47} cy={8} r={2.6} fill="#FFFFFF" opacity={0.7} />
      </>;
      case "flush": return <Circle cx={50} cy={54} r={39} fill="#FF2D2D" />;
      case "blushBig": return <>
        <Defs><Rosy /></Defs>
        <Ellipse cx={22} cy={65} rx={15} ry={10} fill="url(#rosy)" /><Ellipse cx={78} cy={65} rx={15} ry={10} fill="url(#rosy)" />
        <Ellipse cx={22} cy={65} rx={10} ry={6} fill="#FF5D7A" opacity={0.55} /><Ellipse cx={78} cy={65} rx={10} ry={6} fill="#FF5D7A" opacity={0.55} />
        <Path d="M16 62 L19 68 M21.5 61.4 L24.5 67.4 M27 62 L30 68 M70 62 L73 68 M75.5 61.4 L78.5 67.4 M81 62 L84 68" stroke="#D92C58" strokeWidth={1.5} strokeLinecap="round" />
      </>;
      case "heart": return <><Defs><Love /></Defs><Path d={heart(50, 52, 26)} fill="url(#love)" stroke="#B3123F" strokeWidth={3.4} strokeLinejoin="round" /><Ellipse cx={35} cy={38} rx={8} ry={4.8} fill="#FFFFFF" opacity={0.7} transform="rotate(-30 35 38)" /></>;
      case "tear": return <><Defs><Water /></Defs><Path d="M50 8 C66 34 80 50 80 65 A30 30 0 0 1 20 65 C20 50 34 34 50 8 Z" fill="url(#water)" stroke="#1F78C8" strokeWidth={3.4} strokeLinejoin="round" /><Ellipse cx={39} cy={62} rx={6.5} ry={10} fill="#FFFFFF" opacity={0.7} /></>;
      case "stream": return <><Defs><Water /></Defs><Rect x={36} y={2} width={28} height={96} rx={14} fill="url(#water)" stroke="#1F78C8" strokeWidth={2.6} /><Rect x={42} y={10} width={6} height={70} rx={3} fill="#FFFFFF" opacity={0.6} /></>;
      case "zzz": return <><Path d="M24 26 H76 L26 76 H78" stroke="#4B5FA0" strokeWidth={21} strokeLinecap="round" strokeLinejoin="round" fill="none" /><Path d="M24 26 H76 L26 76 H78" stroke="#E6EEFF" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" /></>;
      case "spark": return <><Path d="M50 3 Q57 43 97 50 Q57 57 50 97 Q43 57 3 50 Q43 43 50 3 Z" fill="#FFD84A" stroke="#E8960F" strokeWidth={3.4} strokeLinejoin="round" /><Path d="M50 26 Q53 47 74 50 Q53 53 50 74 Q47 53 26 50 Q47 47 50 26 Z" fill="#FFFBE0" /></>;
      case "steam": return <>{[[36, 62, 25], [63, 54, 23], [52, 33, 19]].map(([cx, cy, r]) => <Circle key={cx} cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke="#C9D2E0" strokeWidth={2.6} />)}<Circle cx={46} cy={50} r={22} fill="#FFFFFF" /></>;
      case "vein": return <Path d="M30 22 Q46 30 38 46 M70 22 Q54 30 62 46 M30 78 Q46 70 38 54 M70 78 Q54 70 62 54" stroke="#E0141E" strokeWidth={11} strokeLinecap="round" fill="none" />;
      case "exclaim": return <><Rect x={39} y={5} width={22} height={58} rx={11} fill="#FF4747" stroke="#A8121C" strokeWidth={3.4} /><Circle cx={50} cy={83} r={12} fill="#FF4747" stroke="#A8121C" strokeWidth={3.4} /><Rect x={44} y={11} width={5} height={30} rx={2.5} fill="#FFFFFF" opacity={0.55} /></>;
      default: return <Rect x={18} y={32} width={64} height={36} rx={8} fill={tint ?? "#FFD23F"} stroke="rgba(0,0,0,0.25)" strokeWidth={3} />;
    }
  };
  return <Frame flip={flip}>{shape()}</Frame>;
}
