import React, { memo, useId } from "react";
import Svg, { Defs, LinearGradient, Stop, Path, Circle, Ellipse, G } from "react-native-svg";

type Part = { d?: string; c?: [number, number, number]; e?: [number, number, number, number] };
// Every piece stands on the same turned base, so a row of pieces reads as one set.
const base: Part[] = [
  { d: "M28 83Q28 78 34 77H66Q72 78 72 83Z" },
  { d: "M21 91Q21 84 28 83H72Q79 84 79 91Z" },
];
const shapes: Record<string, Part[]> = {
  p: [
    { d: "M42 50C42 60 37 68 34 77H66C63 68 58 60 58 50Z" },
    { e: [50, 48, 15, 5] },
    { c: [50, 31, 13.5] },
  ],
  r: [
    { d: "M36 38H64L66 68Q67 74 70 77H30Q33 74 34 68Z" },
    { d: "M26 15H39V23H44V15H56V23H61V15H74V32Q74 38 67 39H33Q26 38 26 32Z" },
  ],
  n: [
    { d: "M32 77C32 66 43 60 46 50C40 54 32 57 25 55C19 53 18 46 23 41C28 34 34 27 37 20L39 7L48 16C63 17 77 32 75 56C74 66 71 72 69 77Z" },
  ],
  b: [
    { d: "M43 55C43 63 38 70 34 77H66C62 70 57 63 57 55Z" },
    { e: [50, 53, 16, 5] },
    { d: "M50 15C65 27 69 40 61 51H39C31 40 35 27 50 15Z" },
    { c: [50, 11, 5.5] },
  ],
  q: [
    { d: "M33 60C36 66 36 72 32 77H68C64 72 64 66 67 60Z" },
    { d: "M19 30L31 57H69L81 30L68 42L64 22L57 40L50 19L43 40L36 22L32 42Z" },
    { e: [50, 58, 20, 5] },
    { c: [19, 27, 4.6] }, { c: [36, 19, 4.6] }, { c: [50, 15, 4.8] }, { c: [64, 19, 4.6] }, { c: [81, 27, 4.6] },
  ],
  k: [
    { d: "M34 61C37 67 37 72 32 77H68C63 72 63 67 66 61Z" },
    { d: "M50 28C57 22 77 22 77 39C77 48 68 53 66 58H34C32 53 23 48 23 39C23 22 43 22 50 28Z" },
    { e: [50, 59, 19, 5] },
    { d: "M46 3H54V10H61V17H54V27H46V17H39V10H46Z" },
  ],
};
// Engraved lines that make each piece recognisable at the size of a phone square.
const details: Record<string, string> = {
  p: "M40 68H60",
  r: "M36 46H64M35 68H65",
  n: "M52 20C64 27 70 42 66 62M46 50C49 45 47 39 42 37M27 50L30 48",
  b: "M57 24L47 39M40 68H60",
  q: "M33 51H67M35 69H65",
  k: "M50 30V57M35 69H65",
};
const draw = (parts: Part[], key: string) => parts.map((part, i) =>
  part.d ? <Path key={key + i} d={part.d}/>
    : part.c ? <Circle key={key + i} cx={part.c[0]} cy={part.c[1]} r={part.c[2]}/>
    : <Ellipse key={key + i} cx={part.e![0]} cy={part.e![1]} rx={part.e![2]} ry={part.e![3]}/>);

/**
 * Ivory and ebony pieces drawn to fill the square. Dark pieces carry a pale rim
 * so they stay readable on the dark wood squares.
 */
export const ChessPiece = memo(function ChessPiece({ piece }: { piece: string }) {
  const id = `chess${useId().replace(/[^a-z0-9]/gi, "")}`,
    white = piece[0] === "w", type = shapes[piece[1]] ? piece[1] : "p";
  const edge = white ? "#4A3421" : "#07090C", etch = white ? "#8E6F47" : "#E2C17A";
  const body = <>{draw(base, "b")}{draw(shapes[type], "s")}</>;
  return <Svg width="98%" height="98%" viewBox="0 0 100 100" accessible={false}>
    <Defs>
      <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor={white ? "#D8C49A" : "#14171C"}/>
        <Stop offset=".3" stopColor={white ? "#FFF8E6" : "#4A505A"}/>
        <Stop offset=".5" stopColor={white ? "#FFFDF4" : "#6A707A"}/>
        <Stop offset=".74" stopColor={white ? "#EFDDB5" : "#252931"}/>
        <Stop offset="1" stopColor={white ? "#C3A977" : "#0D0F13"}/>
      </LinearGradient>
    </Defs>
    <Ellipse cx={50} cy={92} rx={31} ry={5} fill="#120A05" opacity={.34}/>
    {!white && <G fill="none" stroke="#F6E6C2" strokeWidth={6} strokeLinejoin="round" opacity={.5}>{body}</G>}
    <G fill={`url(#${id})`} stroke={edge} strokeWidth={2.6} strokeLinejoin="round">{body}</G>
    <Path d={details[type]} stroke={etch} strokeWidth={2.2} fill="none" strokeLinecap="round" opacity={white ? .8 : .9}/>
    {type === "n" && <Circle cx={36} cy={31} r={2.6} fill={white ? "#3A2817" : "#F2D99C"}/>}
    <Path d={type === "n" ? "M60 24C68 32 71 44 70 54" : type === "p" ? "M43 24C40 28 40 34 42 37" : type === "r" ? "M40 42V66" : type === "b" ? "M42 30C40 36 40 42 43 46" : "M39 62C40 66 40 70 38 74"} fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" opacity={white ? .75 : .2}/>
  </Svg>;
});
