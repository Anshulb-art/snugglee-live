import React, { useId } from "react";
import Svg, { Defs, LinearGradient, RadialGradient, Stop, Rect, Path, Circle, G, Line, Image as SvgImage, ClipPath } from "react-native-svg";
import { LUDO_COLORS } from "./TablePieces";

/** Decorative layers never receive touches; native legal-move controls stay above them. */
export function TableMaterial({ kind = "wood" }: { kind?: "wood" | "felt" | "water" }) {
  const id = `table${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <Svg pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} width="100%" height="100%" viewBox="0 0 600 360" preserveAspectRatio="none" accessible={false}>
    <Defs>
      <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={kind === "wood" ? "#C79861" : kind === "water" ? "#153E65" : "#622C43"}/><Stop offset=".5" stopColor={kind === "wood" ? "#8B572F" : kind === "water" ? "#0E2849" : "#35182D"}/><Stop offset="1" stopColor={kind === "wood" ? "#D0A16B" : kind === "water" ? "#19395C" : "#562238"}/></LinearGradient>
      <ClipPath id={`${id}clip`}><Rect width={600} height={360} rx={14}/></ClipPath>
    </Defs>
    <Rect width={600} height={360} rx={14} fill={`url(#${id})`}/>
    {kind === "wood" ? <>
      <SvgImage href={require("../../assets/games/maple-surface.jpg")} width={600} height={360} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}clip)`} opacity={.42}/>
      {Array.from({ length: 10 }, (_, i) => <Path key={i} d={`M0 ${20 + i * 36}Q120 ${7 + i * 36} 300 ${23 + i * 36}T600 ${16 + i * 36}`} stroke="#4F2E1A" strokeWidth={1} opacity={.17} fill="none"/>)}
    </> : kind === "water" ? Array.from({ length: 9 }, (_, i) => <Path key={i} d={`M0 ${i * 44}Q150 ${i * 44 - 30} 300 ${i * 44}T600 ${i * 44}`} fill="none" stroke="#7CB9CE" strokeWidth={1} opacity={.08}/>) : <>
      {Array.from({ length: 13 }, (_, i) => <Path key={i} d={`M${i * 50 - 300} 360L${i * 50 + 60} 0M${i * 50} 0L${i * 50 + 360} 360`} stroke="#F4D5A0" strokeWidth={.6} opacity={.035}/>)}
      <Rect x={7} y={7} width={586} height={346} rx={11} fill="none" stroke="#C69B62" strokeWidth={1.2} opacity={.7}/>
      <Rect x={12} y={12} width={576} height={336} rx={8} fill="none" stroke="#E8CC9C" strokeWidth={.5} opacity={.4}/>
    </>}
  </Svg>;
}

const safeTrack = [0, 8, 13, 21, 26, 34, 39, 47];
export function LudoBoardSurface({ track, lane }: { track: [number, number][]; lane: (seat: number, offset: number) => [number, number] }) {
  const id = `ludosurface${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <G>
    <Defs>
      <LinearGradient id={`${id}ivory`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF7DC"/><Stop offset=".5" stopColor="#EBD9AC"/><Stop offset="1" stopColor="#C5A469"/></LinearGradient>
      <LinearGradient id={`${id}gold`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFF0B5"/><Stop offset=".4" stopColor="#C89F49"/><Stop offset=".7" stopColor="#8F622A"/><Stop offset="1" stopColor="#E7CA83"/></LinearGradient>
      {LUDO_COLORS.map((color, i) => <RadialGradient key={i} id={`${id}yard${i}`} cx="35%" cy="25%" r="90%"><Stop offset="0" stopColor={color}/><Stop offset="1" stopColor={["#761C31", "#142D69", "#8B591C", "#0A472E"][i]}/></RadialGradient>)}
    </Defs>
    <Rect x={1} y={1} width={448} height={448} rx={20} fill={`url(#${id}gold)`}/>
    <Rect x={6} y={6} width={438} height={438} rx={15} fill={`url(#${id}ivory)`} stroke="#FFF0C7" strokeWidth={1.3}/>
    {[[0, 0], [270, 0], [270, 270], [0, 270]].map(([a, b], p) => <G key={p}>
      <Rect x={a + 12} y={b + 12} width={156} height={156} rx={15} fill={`url(#${id}yard${p})`} stroke={`url(#${id}gold)`} strokeWidth={4}/>
      <Rect x={a + 22} y={b + 22} width={136} height={136} rx={10} fill="none" stroke="#F9D995" strokeWidth={.8} opacity={.6}/>
      {[[75, 75], [135, 75], [75, 135], [135, 135]].map(([x, y], i) => <G key={i}>
        <Circle cx={a + x} cy={b + y} r={20} fill="#4B2F1C" fillOpacity={.25}/>
        <Circle cx={a + x} cy={b + y} r={17} fill={`url(#${id}ivory)`} stroke="#EACB8E" strokeWidth={2}/>
        <Circle cx={a + x} cy={b + y} r={13} fill={LUDO_COLORS[p]} fillOpacity={.08}/>
      </G>)}
      <Path d={`M${a + 37} ${b + 32}H${a + 69}M${a + 32} ${b + 37}V${b + 60}`} fill="none" stroke="#FFF0B5" strokeWidth={1.3} opacity={.65}/>
    </G>)}
    {track.map(([r, c], i) => <G key={i}>
      <Rect x={c * 30 + 1} y={r * 30 + 1} width={28} height={28} rx={3} fill={i % 13 === 0 ? LUDO_COLORS[Math.floor(i / 13)] : "#FCF2D8"} stroke="#AF9464" strokeWidth={.7}/>
      {safeTrack.includes(i) && <Path d="M0-7L2.2-2.2L7-2.2L3.3 1.1L4.5 6L0 3.1L-4.5 6L-3.3 1.1L-7-2.2L-2.2-2.2Z" transform={`translate(${c * 30 + 15} ${r * 30 + 15})`} fill={i % 13 === 0 ? "#FFF0BB" : "#B39353"} opacity={.85}/>}
    </G>)}
    {Array.from({ length: 24 }, (_, i) => { const p = Math.floor(i / 6), [r, c] = lane(p, i % 6); return <Rect key={i} x={c * 30 + 1} y={r * 30 + 1} width={28} height={28} rx={3} fill={LUDO_COLORS[p]} stroke="#F6D998" strokeWidth={.8}/>; })}
    {[0, 1, 2, 3].map((p) => <Path key={p} d="M180 180L270 180L225 225Z" fill={LUDO_COLORS[p]} stroke="#E9CD87" strokeWidth={1.5} transform={`rotate(${(p - 1) * 90} 225 225)`}/>)}
    <Circle cx={225} cy={225} r={9} fill={`url(#${id}gold)`}/>
    <Path d="M225 216L227 222L233 225L227 228L225 234L223 228L217 225L223 222Z" fill="#FFF3C9"/>
  </G>;
}

export function SnakesRoutes({ links }: { links: Record<number, number> }) {
  const coord = (n: number) => { const row = Math.floor((n - 1) / 10), col = row % 2 ? 9 - ((n - 1) % 10) : (n - 1) % 10; return [col * 40 + 20, (9 - row) * 40 + 20]; };
  return <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 400 400" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} accessible={false}>
    {Object.entries(links).map(([from, to]) => { const [x1, y1] = coord(Number(from)), [x2, y2] = coord(to), dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy), nx = -dy / length * 4, ny = dx / length * 4;
      return to > Number(from) ? <G key={from}>
        <Line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#92622D" strokeWidth={3.2}/><Line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#FFE2A0" strokeWidth={2.2}/>
        {Array.from({ length: Math.max(2, Math.floor(length / 16)) }, (_, i) => { const t = (i + 1) / (Math.max(2, Math.floor(length / 16)) + 1); return <Line key={i} x1={x1 + dx * t - nx} y1={y1 + dy * t - ny} x2={x1 + dx * t + nx} y2={y1 + dy * t + ny} stroke="#DDA956" strokeWidth={2.5}/>; })}
      </G> : <G key={from}>
        <Path d={`M${x1} ${y1}C${x1 + 28} ${y1 + dy * .35} ${x2 - 28} ${y2 - dy * .35} ${x2} ${y2}`} stroke="#315F36" strokeWidth={7} fill="none" strokeLinecap="round" opacity={.88}/>
        <Path d={`M${x1} ${y1}C${x1 + 28} ${y1 + dy * .35} ${x2 - 28} ${y2 - dy * .35} ${x2} ${y2}`} stroke="#A4B76A" strokeWidth={2} fill="none" strokeLinecap="round" opacity={.8}/>
        <Circle cx={x1} cy={y1} r={4.8} fill="#6D863E"/><Circle cx={x1 - 1.6} cy={y1 - 1} r={.9} fill="#FFF4C9"/>
      </G>;
    })}
  </Svg>;
}
