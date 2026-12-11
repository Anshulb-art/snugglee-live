import React, { memo, useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, G, Rect, Defs, LinearGradient as SvgGradient, Stop, Text as SvgText } from "react-native-svg";

const suitPaths: Record<string, string> = {
  "♥": "M12 21C10 18 1 12 1 6C1-1 10-2 12 4C14-2 23-1 23 6C23 12 14 18 12 21Z",
  "♦": "M12 0L22 11L12 23L2 11Z",
  "♠": "M12 0C9 5 1 10 1 15C1 21 8 22 11 17L9 24H15L13 17C16 22 23 21 23 15C23 10 15 5 12 0Z",
  "♣": "M12 1C5 1 5 9 9 11C1 6-3 17 4 20C7 22 10 19 11 17L9 24H15L13 17C14 19 17 22 20 20C27 17 23 6 15 11C19 9 19 1 12 1Z",
};
const layouts: Record<string, [number, number][]> = {
  "A": [[50, 50]], "2": [[50, 18], [50, 82]],
  "3": [[50, 18], [50, 50], [50, 82]],
  "4": [[24, 18], [76, 18], [24, 82], [76, 82]],
  "5": [[24, 18], [76, 18], [50, 50], [24, 82], [76, 82]],
  "6": [[24, 18], [76, 18], [24, 50], [76, 50], [24, 82], [76, 82]],
  "7": [[24, 18], [76, 18], [50, 34], [24, 50], [76, 50], [24, 82], [76, 82]],
  "8": [[24, 18], [76, 18], [50, 34], [24, 50], [76, 50], [50, 66], [24, 82], [76, 82]],
  "9": [[24, 14], [76, 14], [24, 38], [76, 38], [50, 50], [24, 62], [76, 62], [24, 86], [76, 86]],
  "10": [[24, 14], [76, 14], [50, 26], [24, 38], [76, 38], [24, 62], [76, 62], [50, 74], [24, 86], [76, 86]],
};

/** Uses explicit suit paths so card faces remain legible across Android fonts. */
export const PlayingCard = memo(function PlayingCard({ face, small = false, selected = false }: {
  face: string; small?: boolean; selected?: boolean;
}) {
  const id = `court${useId().replace(/[^a-z0-9]/gi, "")}`;
  const suit = face.slice(-1), rank = face.slice(0, -1), red = suit === "♥" || suit === "♦",
    ink = red ? "#AB263F" : "#192B38", path = suitPaths[suit], court = !layouts[rank];
  return (
    <LinearGradient colors={["#FFFEF6", "#F3E8D1", "#E5D3AD"]} style={[s.card, small && s.small]}>
      <View pointerEvents="none" style={s.cardBorder}>
        <Svg width="100%" height="100%" viewBox="0 0 68 96" preserveAspectRatio="none" accessible={false}>
          <Rect x={3.5} y={3.5} width={61} height={89} rx={5.5} fill="none" stroke="#BE9C64" strokeWidth={.45}/>
          <Path d="M24 5H44M24 91H44" stroke="#DDC28C" strokeWidth={.7}/>
        </Svg>
      </View>
      <View style={[s.corner, small && s.smallCorner]}>
        <Text style={[s.rank, { color: ink }, small && s.smallRank]}>{rank}</Text>
        <Svg width={small ? 8 : 10} height={small ? 9 : 11} viewBox="0 0 24 24"><Path d={path} fill={ink} /></Svg>
      </View>
      <View style={s.face}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" accessible={false}>
          {court ? <>
            <Defs><SvgGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F1DBA0"/><Stop offset=".5" stopColor="#A97D3B"/><Stop offset="1" stopColor="#DBC084"/></SvgGradient></Defs>
            <Rect x={8} y={3} width={84} height={94} rx={5} fill={red ? "#AB263F0A" : "#192B380A"} stroke={`url(#${id})`} strokeWidth={1.5} />
            <Path d="M12 16L24 5H76L88 16M12 84L24 95H76L88 84M15 22V78M85 22V78" fill="none" stroke={`url(#${id})`} strokeWidth={1.3}/>
            <Path d={rank === "J" ? "M35 21L50 13L65 21L50 29Z" : "M32 14L37 26H63L68 14L58 20L50 10L42 20Z"} fill={`url(#${id})`} />
            <SvgText x={50} y={63} textAnchor="middle" fill={ink} fontSize={38} fontWeight="bold" fontFamily="serif">{rank}</SvgText>
            <G transform="translate(42 72) scale(.65)"><Path d={path} fill={ink} /></G>
          </> : layouts[rank].map(([x, y], i) => {
            const scale = rank === "A" ? 1.8 : .72;
            return <G key={i} transform={`translate(${x} ${y}) rotate(${y > 50 ? 180 : 0}) scale(${scale}) translate(-12 -12)`}><Path d={path} fill={ink} /></G>;
          })}
        </Svg>
      </View>
      <View style={[s.corner, s.bottom, small && s.smallBottom]}>
        <Text style={[s.rank, { color: ink }, small && s.smallRank]}>{rank}</Text>
        <Svg width={small ? 8 : 10} height={small ? 9 : 11} viewBox="0 0 24 24"><Path d={path} fill={ink} /></Svg>
      </View>
      {selected && <View pointerEvents="none" style={s.selection} />}
    </LinearGradient>
  );
});
const s = StyleSheet.create({
  card: { width: 68, height: 96, borderRadius: 8, borderWidth: 1, borderColor: "#C3A875", shadowColor: "#000", shadowOpacity: .23, shadowRadius: 4, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  cardBorder: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  small: { width: 47, height: 68, borderRadius: 6 },
  corner: { position: "absolute", top: 4, left: 4, alignItems: "center" },
  smallCorner: { top: 3, left: 3 },
  rank: { fontSize: 16, fontWeight: "800", lineHeight: 18 },
  smallRank: { fontSize: 12, lineHeight: 13 },
  bottom: { top: undefined, left: undefined, bottom: 4, right: 4, transform: [{ rotate: "180deg" }] },
  smallBottom: { bottom: 3, right: 3 },
  face: { position: "absolute", left: "23%", right: "23%", top: "18%", bottom: "18%" },
  selection: { position: "absolute", top: -1, bottom: -1, left: -1, right: -1, borderRadius: 8, borderWidth: 2, borderColor: "#7FDCBF" },
});
