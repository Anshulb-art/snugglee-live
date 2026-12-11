import React, { useId } from "react";
import Svg, { Rect, Path, RadialGradient, Circle, Defs, LinearGradient, Stop, Ellipse, G } from "react-native-svg";
const pips: number[][][] = [
  [], [[30, 30]], [[17, 17], [43, 43]], [[17, 17], [30, 30], [43, 43]],
  [[17, 17], [43, 17], [17, 43], [43, 43]],
  [[17, 17], [43, 17], [30, 30], [17, 43], [43, 43]],
  [[17, 17], [43, 17], [17, 30], [43, 30], [17, 43], [43, 43]],
];
/** Physical color order follows the four yards clockwise from the upper left. */
export const LUDO_COLORS = ["#C82A3C", "#245BC5", "#DAA02D", "#16864D"] as const;
const ludoShadows = ["#5C1023", "#102B72", "#815011", "#074529"];
const ludoLights = ["#FFAAA1", "#AACFFF", "#FFF3AE", "#A0F0B1"];

export function DiceFace({ value, size = 44 }: { value: number; size?: number }) {
  const id = `die${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <Svg width={size} height={size} viewBox="0 0 60 64" accessible={false}>
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#FFFDF1" /><Stop offset=".48" stopColor="#F8E9CC" /><Stop offset="1" stopColor="#C5A77A" />
    </LinearGradient></Defs>
    <Rect x={2} y={5} width={56} height={57} rx={11} fill="#7C5737" />
    <Rect x={2} y={1} width={56} height={56} rx={11} fill={`url(#${id})`} stroke="#FFEAC4" strokeWidth={1.5} />
    <Path d="M10 4H47Q54 4 55 11" fill="none" stroke="#FFFFFF" strokeOpacity={.75} strokeWidth={1.5} />
    {(pips[value] || []).map(([x, y], i) => <G key={i}>
      <Circle cx={x} cy={y} r={4.9} fill="#AD9672" />
      <Circle cx={x} cy={y - .5} r={4.1} fill="#32271E" />
      <Path d={`M${x - 2.8} ${y + 2.6}Q${x} ${y + 4.2} ${x + 2.8} ${y + 2.6}`} fill="none" stroke="#FFF1CD" strokeWidth={.7} />
    </G>)}
  </Svg>;
}

export function DominoTile({ a, b }: { a: number; b: number }) {
  const id = `domino${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <Svg width={82} height={46} viewBox="0 0 120 66" accessible={false}>
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#FFFCF0" /><Stop offset=".5" stopColor="#F1E5C9" /><Stop offset="1" stopColor="#CBB48B" />
    </LinearGradient></Defs>
    <Rect x={1} y={5} width={118} height={60} rx={9} fill="#755337" />
    <Rect x={1} y={1} width={118} height={60} rx={9} fill={`url(#${id})`} stroke="#F4E5C4" strokeWidth={1.5} />
    <Rect x={5} y={5} width={110} height={51} rx={6} fill="none" stroke="#C8B38C" strokeWidth={.6} />
    <Rect x={59.2} y={9} width={1.6} height={43} fill="#A68A5B" />
    {[a, b].map((value, side) => (pips[value] || []).map(([x, y], i) => <G key={`${side}-${i}`}>
      <Circle cx={x + side * 60} cy={y} r={4.5} fill="#8B7555" />
      <Circle cx={x + side * 60} cy={y - .5} r={3.8} fill="#2F241D" />
    </G>))}
    <Circle cx={60} cy={31} r={2.3} fill="#A98643" stroke="#F9E8B4" strokeWidth={.5} />
  </Svg>;
}

export const BoardDisc = React.memo(function BoardDisc({ color, dark = false, king = false, material = 'wood' }: { color: string; dark?: boolean; king?: boolean; material?: 'wood' | 'stone' }) {
  const id = `disc${useId().replace(/[^a-z0-9]/gi, "")}`;
  const obsidian = dark && material === 'stone';
  return <Svg width="84%" height="84%" viewBox="0 0 80 84" accessible={false}>
    <Defs><RadialGradient id={id} cx="28%" cy="22%" r="80%">
      <Stop offset="0" stopColor={obsidian ? "#849398" : dark ? "#D17A5E" : "#FFFEF2"} /><Stop offset=".35" stopColor={color}/><Stop offset=".82" stopColor={color}/><Stop offset="1" stopColor={obsidian ? "#111B21" : dark ? "#3D1512" : "#977544"}/>
    </RadialGradient></Defs>
    <Ellipse cx={41} cy={47} rx={35} ry={33} fill="#28140B" opacity={.4}/>
    <Circle cx={40} cy={44} r={35} fill={obsidian ? "#101B20" : dark ? "#481B13" : "#9E7846"}/>
    <Circle cx={40} cy={39} r={35} fill={`url(#${id})`} stroke={obsidian ? "#74858A" : dark ? "#C5875A" : "#F6DEAA"} strokeWidth={1.3}/>
    <Circle cx={40} cy={39} r={28} fill="none" stroke={obsidian ? "#A2B3B5" : dark ? "#E9A269" : "#8E673F"} strokeWidth={1.3} opacity={.65}/>
    <Circle cx={40} cy={39} r={24.5} fill="none" stroke={obsidian ? "#101C23" : dark ? "#4E2016" : "#FFF2CB"} strokeWidth={1} opacity={.65}/>
    <Path d="M15 31A28 28 0 0 1 54 15" fill="none" stroke={obsidian ? "#D6E3E2" : dark ? "#FFD4A2" : "#FFFFFF"} strokeWidth={2} opacity={.5}/>
    {king && <Path d="M23 32L29 47H51L57 32L46 39L40 27L34 39ZM29 51H51" fill={dark ? "#F1CE84" : "#906339"} stroke={dark ? "#F1CE84" : "#906339"} strokeWidth={2.5} strokeLinejoin="round"/>}
  </Svg>;
});

/** Glossy turned pawn. Kept inside its original board cell so touch geometry never changes. */
export function LudoPawn({ seat, x, y, selected = false }: { seat: number; x: number; y: number; selected?: boolean }) {
  const id = `pawn${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <G transform={`translate(${x} ${y})`}>
    <Defs><RadialGradient id={id} cx="28%" cy="18%" r="88%">
      <Stop offset="0" stopColor={ludoLights[seat]} /><Stop offset=".25" stopColor={LUDO_COLORS[seat]} /><Stop offset=".75" stopColor={LUDO_COLORS[seat]} /><Stop offset="1" stopColor={ludoShadows[seat]} />
    </RadialGradient></Defs>
    {selected && <Circle cy={1} r={15} fill="#FFF4BC" fillOpacity={.2} stroke="#FFF3C4" strokeWidth={2} />}
    <Ellipse cx={1} cy={10} rx={12} ry={5} fill="#3C2C13" opacity={.32}/>
    <Path d="M-7 0Q-7 5-10 7L-11 10Q0 16 11 10L10 7Q7 5 7 0Z" fill={`url(#${id})`} stroke={ludoShadows[seat]} strokeWidth={.7}/>
    <Ellipse cy={9} rx={10.7} ry={3.4} fill="none" stroke={ludoLights[seat]} strokeWidth={.9}/>
    <Circle cy={-6} r={7.5} fill={`url(#${id})`} stroke={ludoShadows[seat]} strokeWidth={.8}/>
    <Ellipse cx={-2.5} cy={-9} rx={2.6} ry={1.5} fill="#FFFFFF" opacity={.58}/>
    <Path d="M-4 2L-5.5 6" stroke={ludoLights[seat]} strokeWidth={1.5} strokeLinecap="round" opacity={.8}/>
  </G>;
}

export function MancalaStones({ count }: { count: number }) {
  const id = `stones${useId().replace(/[^a-z0-9]/gi, "")}`;
  const colors = ["#37A5A5", "#E4B55C", "#6D91CB", "#B76550"];
  return <Svg width="100%" height={34} viewBox="0 0 60 40" accessible={false}>
    <Defs>{colors.map((color, i) => <RadialGradient key={i} id={`${id}${i}`} cx="25%" cy="20%" r="85%"><Stop offset="0" stopColor="#FFF9D6"/><Stop offset=".35" stopColor={color}/><Stop offset="1" stopColor="#302A25"/></RadialGradient>)}</Defs>
    {Array.from({ length: Math.min(9, count) }, (_, i) => <G key={i} transform={`translate(${16 + (i % 3) * 13} ${10 + Math.floor(i / 3) * 10}) rotate(${i * 37})`}>
      <Ellipse cy={2} rx={7} ry={4.5} fill="#160D09" opacity={.6}/><Ellipse rx={6.7} ry={4.4} fill={`url(#${id}${i % colors.length})`} stroke="#FFE8B9" strokeWidth={.3}/>
    </G>)}
  </Svg>;
}
