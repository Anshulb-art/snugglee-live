import React, { useId } from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Line, Path, RadialGradient, Rect, Stop } from "react-native-svg";

/** Static materials only: drawing gestures never animate or regenerate a texture. */
export function ParchmentSurface() {
  const id = useId().replace(/:/g, "");
  return <G>
    <Defs>
      <RadialGradient id={`${id}paper`} cx="44%" cy="35%" rx="75%" ry="80%">
        <Stop offset="0" stopColor="#FFFDF5" />
        <Stop offset="1" stopColor="#E4D8BE" />
      </RadialGradient>
    </Defs>
    <Rect width={1000} height={1000} fill={`url(#${id}paper)`} />
    <Rect x={14} y={14} width={972} height={972} rx={20} fill="none" stroke="#B1986A" strokeOpacity={0.24} strokeWidth={2} />
    <Path d="M30 76V30H76 M924 30H970V76 M30 924V970H76 M924 970H970V924" fill="none" stroke="#A9874E" strokeOpacity={0.48} strokeWidth={4} />
  </G>;
}

export function PrivateRoleSeal({ accent, trim }: { accent: string; trim: string }) {
  const id = useId().replace(/:/g, "");
  return <Svg pointerEvents="none" accessible={false} width={76} height={76} viewBox="0 0 100 100">
    <Defs>
      <LinearGradient id={`${id}metal`} x1="0%" y1="0%" x2="100%" y2="100%">
        <Stop offset="0" stopColor="#F5DCAD" />
        <Stop offset="0.4" stopColor={trim} />
        <Stop offset="1" stopColor={accent} />
      </LinearGradient>
    </Defs>
    <Circle cx={50} cy={50} r={46} fill={accent} fillOpacity={0.08} stroke={trim} strokeOpacity={0.5} />
    <Circle cx={50} cy={50} r={39} fill="none" stroke={trim} strokeOpacity={0.25} />
    <Path d="M50 20L73 30V49C73 64 62 74 50 81C38 74 27 64 27 49V30Z" fill={`url(#${id}metal)`} />
    <Path d="M50 26L67 34V49C67 61 59 69 50 75C41 69 33 61 33 49V34Z" fill="#132330" />
    <Circle cx={50} cy={44} r={7} fill="#EED8B3" />
    <Path d="M47 49H53L56 62H44Z" fill="#EED8B3" />
    <Line x1={10} y1={50} x2={17} y2={50} stroke={trim} />
    <Line x1={83} y1={50} x2={90} y2={50} stroke={trim} />
  </Svg>;
}

export const socialStyles = StyleSheet.create({
  table: { padding: 14, borderRadius: 22, borderWidth: 1, gap: 14 },
  heading: { fontSize: 18, fontWeight: "700", lineHeight: 25 },
  body: { fontSize: 14, lineHeight: 21 },
  caption: { fontSize: 12, lineHeight: 18 },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5, lineHeight: 15 },
  top: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  clock: { minWidth: 56, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20, borderWidth: 1, alignItems: "center" },
  word: { paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, borderWidth: 1, gap: 4 },
  canvasFrame: { padding: 5, borderRadius: 17, borderWidth: 1 },
  canvas: { aspectRatio: 1, backgroundColor: "#F5EFDF", borderRadius: 11, overflow: "hidden" },
  tools: { padding: 7, borderRadius: 15, borderWidth: 1, gap: 6 },
  colourRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", alignItems: "center", gap: 0 },
  swatchButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  brush: { width: 44, height: 44, borderWidth: 1, borderRadius: 11, justifyContent: "center", alignItems: "center" },
  roleCard: { padding: 18, borderRadius: 17, borderWidth: 1, gap: 10, alignItems: "center" },
  roleTitle: { fontSize: 25, lineHeight: 32, fontWeight: "700", textAlign: "center" },
  roleText: { fontSize: 14, lineHeight: 21, textAlign: "center" },
  section: { borderRadius: 15, borderWidth: 1, padding: 12, gap: 10 },
  input: { minHeight: 48, borderRadius: 12, paddingHorizontal: 13, fontSize: 15, borderWidth: 1 },
  guesses: { borderRadius: 13, borderWidth: 1, padding: 12, gap: 7 },
});
