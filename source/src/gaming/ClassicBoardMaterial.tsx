import React, { memo, useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, Image as SvgImage, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import type { GameKey } from "./catalog";

/** Static material lighting stays behind the native hit targets. */
export const ClassicBoardMaterial = memo(function ClassicBoardMaterial({ game }: { game: GameKey }) {
  const id = `classic${useId().replace(/[^a-z0-9]/gi, "")}`;
  const chess = game === "chess", reversi = game === "reversi", connect = game === "connect4", dots = game === "dots";
  const w = connect ? 700 : 800, h = connect ? 600 : 800;
  return <Svg pointerEvents="none" style={{ position: "absolute", inset: 0 }} width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" accessible={false}>
    <Defs>
      <LinearGradient id={`${id}base`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor={connect ? "#1767DC" : reversi ? "#164F38" : dots ? "#183550" : "#785039"} />
        <Stop offset=".46" stopColor={connect ? "#1046B2" : reversi ? "#28704C" : dots ? "#0E1C33" : "#3F251B"} />
        <Stop offset="1" stopColor={connect ? "#082B80" : reversi ? "#103B2C" : dots ? "#1D3652" : "#69402B"} />
      </LinearGradient>
      <LinearGradient id={`${id}cream`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F4E9D2"/><Stop offset=".5" stopColor="#DCCAAB"/><Stop offset="1" stopColor="#EDE0C5"/></LinearGradient>
      <LinearGradient id={`${id}wood`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#6F4A37"/><Stop offset=".48" stopColor="#42281F"/><Stop offset="1" stopColor="#79543B"/></LinearGradient>
      <LinearGradient id={`${id}brass`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF0B8"/><Stop offset=".35" stopColor="#B68A4D"/><Stop offset=".67" stopColor="#E6C886"/><Stop offset="1" stopColor="#886335"/></LinearGradient>
      <RadialGradient id={`${id}hole`} cx="50%" cy="75%" r="80%"><Stop offset="0" stopColor="#04183F"/><Stop offset=".75" stopColor="#061D51"/><Stop offset="1" stopColor="#010B25"/></RadialGradient>
      <LinearGradient id={`${id}sheen`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF" stopOpacity=".12"/><Stop offset=".48" stopColor="#FFF" stopOpacity="0"/><Stop offset="1" stopColor="#FFF" stopOpacity=".03"/></LinearGradient>
    </Defs>
    <Rect width={w} height={h} fill={`url(#${id}base)`}/>
    {chess && Array.from({ length: 64 }, (_, i) => <Rect key={i} x={(i % 8) * 100} y={Math.floor(i / 8) * 100} width={100} height={100} fill={`url(#${id}${(Math.floor(i / 8) + i % 8) % 2 ? "wood" : "cream"})`}/>)}
    {(chess || game === "tictactoe") && <SvgImage href={require("../../assets/games/maple-surface.jpg")} x={0} y={0} width={800} height={800} preserveAspectRatio="xMidYMid slice" opacity={.095}/>}
    {!connect && Array.from({ length: 22 }, (_, i) => <Path key={i} d={`M-20 ${i * 39 + 8}C190 ${i * 39 - 13} 390 ${i * 39 + 23} 820 ${i * 39 - 3}`} fill="none" stroke={reversi ? "#8DB49A" : dots ? "#72B2D4" : "#DAB78C"} strokeWidth={i % 3 ? 1.4 : 3} opacity={chess ? .1 : .045}/>)}
    {connect && Array.from({ length: 42 }, (_, i) => <G key={i}>
      <Circle cx={i % 7 * 100 + 50} cy={Math.floor(i / 7) * 100 + 53} r={39} fill="#5F9AFF" opacity={.6}/>
      <Circle cx={i % 7 * 100 + 50} cy={Math.floor(i / 7) * 100 + 49} r={38} fill={`url(#${id}hole)`} stroke="#08285D" strokeWidth={3}/>
      <Path d={`M${i % 7 * 100 + 18} ${Math.floor(i / 7) * 100 + 35}A35 35 0 0 1 ${i % 7 * 100 + 73} ${Math.floor(i / 7) * 100 + 19}`} fill="none" stroke="#020E32" strokeWidth={2.5}/>
    </G>)}
    {reversi && Array.from({ length: 7 }, (_, i) => <G key={i}>
      <Path d={`M${(i + 1) * 100} 0V800M0 ${(i + 1) * 100}H800`} fill="none" stroke="#06281E" strokeWidth={3}/>
      <Path d={`M${(i + 1) * 100 + 2} 0V800M0 ${(i + 1) * 100 + 2}H800`} fill="none" stroke="#A1BE99" strokeWidth={1} opacity={.25}/>
    </G>)}
    {reversi && [250, 550].flatMap(x => [250, 550].map(y => <Circle key={`${x}-${y}`} cx={x} cy={y} r={6} fill="#041F17"/>))}
    {game === "tictactoe" && <G>
      {[1, 2].map(i => <G key={i}>
        <Path d={`M${i * 800 / 3} 22V778M22 ${i * 800 / 3}H778`} stroke="#1F100B" strokeWidth={14} opacity={.7}/>
        <Path d={`M${i * 800 / 3 - 2} 22V778M22 ${i * 800 / 3 - 2}H778`} stroke={`url(#${id}brass)`} strokeWidth={8}/>
      </G>)}
      {[1, 2].flatMap(x => [1, 2].map(y => <Circle key={`${x}-${y}`} cx={x * 800 / 3} cy={y * 800 / 3} r={15} fill={`url(#${id}brass)`} stroke="#6B482E" strokeWidth={3}/>))}
    </G>}
    <Rect width={w} height={h} fill={`url(#${id}sheen)`}/>
    <Rect x={1.5} y={1.5} width={w - 3} height={h - 3} fill="none" stroke={connect ? "#6AA7FF" : reversi ? "#8EA897" : "#E5C792"} strokeWidth={3} opacity={.55}/>
  </Svg>;
});

export const ClassicMark = memo(function ClassicMark({ player }: { player: number }) {
  const id = `mark${useId().replace(/[^a-z0-9]/gi, "")}`, cross = player === 0;
  if (player < 0) return null;
  const shape = cross ? "M25 16L50 41L75 16L84 25L59 50L84 75L75 84L50 59L25 84L16 75L41 50L16 25Z" : "M50 10A40 40 0 1 1 49.99 10M50 27A23 23 0 1 0 50.01 27";
  return <Svg width="76%" height="76%" viewBox="0 0 100 106" accessible={false}>
    <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={cross ? "#FFB395" : "#9AEEE0"}/><Stop offset=".35" stopColor={cross ? "#EB7862" : "#46BCAE"}/><Stop offset="1" stopColor={cross ? "#A7352B" : "#15776E"}/></LinearGradient></Defs>
    <Ellipse cx={51} cy={91} rx={36} ry={8} fill="#140B06" opacity={.4}/>
    <Path d={shape} transform="translate(0 5)" fill={cross ? "#772D26" : "#12564F"} fillRule="evenodd"/>
    <Path d={shape} fill={`url(#${id})`} fillRule="evenodd" stroke={cross ? "#FFD0A9" : "#BAF5DC"} strokeWidth={1.5} strokeLinejoin="round"/>
    {cross ? <Path d="M25 20L50 45L75 20M20 75L45 50" fill="none" stroke="#FFD4B0" strokeWidth={1.7} opacity={.7}/> : <Path d="M18 45A33 33 0 0 1 68 21" fill="none" stroke="#C1FFEB" strokeWidth={2} opacity={.8}/>}
  </Svg>;
});

export const BrassDot = memo(function BrassDot() {
  const id = `dot${useId().replace(/[^a-z0-9]/gi, "")}`;
  return <Svg width="65%" height="65%" viewBox="0 0 30 34" accessible={false}><Defs><RadialGradient id={id} cx="30%" cy="22%" r="78%"><Stop offset="0" stopColor="#FFFADE"/><Stop offset=".3" stopColor="#D9B76E"/><Stop offset=".7" stopColor="#A37E42"/><Stop offset="1" stopColor="#4D371F"/></RadialGradient></Defs><Ellipse cx={15} cy={27} rx={12} ry={5} fill="#02070E" opacity={.6}/><Ellipse cx={15} cy={24} rx={12} ry={6} fill="#604525" stroke="#D4B675" strokeWidth={1}/><Circle cx={15} cy={15} r={11} fill={`url(#${id})`} stroke="#E3C98A" strokeWidth={.7}/></Svg>;
});
