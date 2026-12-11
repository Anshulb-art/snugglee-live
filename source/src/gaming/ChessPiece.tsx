import React, { memo, useId } from "react";
import Svg, { Defs, LinearGradient, Stop, Path, Circle, Ellipse, G } from "react-native-svg";

const shapes: Record<string, string> = {
  p: "M25 27C22 32 23 38 18 44H42C37 38 38 32 35 27Z",
  r: "M15 11H22V18H27V11H33V18H38V11H45V25H40L38 43H22L20 25H15Z",
  n: "M17 43C17 35 27 31 31 24L23 28L14 25L18 18L22 12L28 9L29 4L35 9L40 10C48 17 47 33 42 43ZM23 17L21 21",
  b: "M30 6C18 15 15 21 21 28L26 31L22 43H38L34 31L39 28C46 21 42 14 30 6Z",
  q: "M15 18L22 42H38L45 18L35 26L30 13L25 26Z",
  k: "M27 5H33V11H39V17H33V22C41 19 46 22 43 28L37 33L39 42H21L23 33L17 28C14 22 19 19 27 22V17H21V11H27Z",
};
const details: Record<string, string> = {
  p: "M25 30H35M23 39H37",
  r: "M20 24H40M23 29H37M24 38H36",
  n: "M38 14C43 22 42 32 38 39M26 30C31 29 35 24 35 19M35 11L32 17",
  b: "M34 13L27 24M24 30H36M24 38H36",
  q: "M22 33H38M23 38H37M23 27L25 32M37 27L35 32",
  k: "M23 29H37M25 34H35M24 38H36",
};

/** Ivory and polished ebony share one silhouette across both native platforms. */
export const ChessPiece = memo(function ChessPiece({ piece }: { piece: string }) {
  const id = `chess${useId().replace(/[^a-z0-9]/gi, "")}`,
    white = piece[0] === "w", type = piece[1], body = shapes[type] || shapes.p;
  const edge = white ? "#96774F" : "#080B10", etch = white ? "#B29466" : "#B9975F";
  return <Svg width="96%" height="96%" viewBox="0 0 60 60" accessible={false}>
    <Defs>
      <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor={white ? "#BAA27E" : "#080D14"}/>
        <Stop offset=".26" stopColor={white ? "#F5E8CB" : "#3C424A"}/>
        <Stop offset=".44" stopColor={white ? "#FFF9E6" : "#626264"}/>
        <Stop offset=".6" stopColor={white ? "#EFE0BC" : "#1F242B"}/>
        <Stop offset=".82" stopColor={white ? "#D2BC91" : "#070C13"}/>
        <Stop offset="1" stopColor={white ? "#A38962" : "#323035"}/>
      </LinearGradient>
      <LinearGradient id={`${id}gold`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F3DC9E"/><Stop offset=".4" stopColor="#B59054"/><Stop offset=".7" stopColor="#F1D19A"/><Stop offset="1" stopColor="#7D5B35"/></LinearGradient>
    </Defs>
    <Ellipse cx={31} cy={54} rx={22} ry={4.5} fill="#150D08" opacity={.36}/>
    <G transform="translate(1 1.5)" fill={white ? "#8E714B" : "#04080D"}>
      {type === "p" && <Circle cx={30} cy={18} r={9}/>}<Path d={body}/><Path d="M21 42H39L42 47H18ZM17 47H43L47 52H13Z"/>
    </G>
    <G fill={`url(#${id})`} stroke={edge} strokeWidth={1.05} strokeLinejoin="round">
      {type === "p" && <Circle cx={30} cy={18} r={9}/>}<Path d={body}/>
      {type === "q" && <><Circle cx={15} cy={17} r={2.8}/><Circle cx={30} cy={12} r={2.8}/><Circle cx={45} cy={17} r={2.8}/></>}
      <Path d="M21 42H39L42 47H18ZM17 47H43L47 52H13Z"/>
    </G>
    <Path d={details[type] || details.p} stroke={etch} strokeWidth={.9} fill="none" opacity={white ? .65 : .75} strokeLinecap="round"/>
    <Path d="M20 44H40M17 49H43" stroke={white ? "#FFF2D3" : `url(#${id}gold)`} strokeWidth={1.15} opacity={.9}/>
    <Path d="M24 42H36" stroke={`url(#${id}gold)`} strokeWidth={1.6}/>
    {type === "n" && <><Circle cx={29} cy={16} r={1.2} fill={white ? "#473420" : "#E7CF97"}/><Path d="M17 24L23 24" stroke={edge} strokeWidth={1}/></>}
    {type === "b" && <Path d="M34 13L27 24" stroke={white ? "#8F744D" : "#060B12"} strokeWidth={1.8} strokeLinecap="round"/>}
    {type === "k" && <Path d="M28.7 7H31.3V13H37V15H31.3V20H28.7V15H23V13H28.7Z" fill={white ? "#E4D2A5" : `url(#${id}gold)`} opacity={.9}/>}
    <Path d={type === "p" ? "M24 13C22 16 22 20 24 22" : type === "n" ? "M38 15C41 23 41 30 38 35" : "M24 33L23 39"} fill="none" stroke="#FFF5D9" strokeWidth={1.3} strokeLinecap="round" opacity={white ? .7 : .22}/>
  </Svg>;
});
