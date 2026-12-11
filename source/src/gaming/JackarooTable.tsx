import React, { memo, useId } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
  ClipPath,
  Image as SvgImage,
} from "react-native-svg";
import { cardName, type Table } from "./catalog";
import { PlayingCard } from "./PlayingCard";
import { gamePresentation } from "./gamePresentation";

export const marbleColors = ["#31A9F1", "#F8AE3D", "#D975ED", "#40CE9A"];
export function jackarooPoint(index: number): [number, number] {
  const angle = (index * Math.PI) / 32 - Math.PI / 2;
  const radius = 128 + 42 * Math.cos(angle * 4);
  return [200 + Math.cos(angle) * radius, 200 + Math.sin(angle) * radius];
}
const outline =
  Array.from({ length: 128 }, (_, i) => {
    const a = (i * Math.PI) / 64 - Math.PI / 2,
      r = 172 + 15 * Math.cos(a * 4);
    return `${i ? "L" : "M"}${200 + Math.cos(a) * r},${200 + Math.sin(a) * r}`;
  }).join(" ") + " Z";

export function jackarooMarblePoint(marbles: readonly number[], m: number): [number, number] {
    const p = Math.floor(m / 4),
      value = marbles[m],
      a = (p * Math.PI) / 2 - Math.PI / 2;
    if (value >= 0 && value < 64) return jackarooPoint((p * 16 + value) % 64);
    if (value >= 64)
      return [
        200 + Math.cos(a) * (145 - (value - 64) * 19),
        200 + Math.sin(a) * (145 - (value - 64) * 19),
      ];
    const yard = [
      [110, 110],
      [290, 110],
      [290, 290],
      [110, 290],
    ][p];
    return [yard[0] + (m % 2 ? 12 : -12), yard[1] + (m % 4 > 1 ? 12 : -12)];
}

export const JackarooTable = memo(function JackarooTable({
  table,
  selectedCard,
  selectedMarble,
  enabled,
  onMarble,
}: {
  table: Table;
  selectedCard: number | null;
  selectedMarble: number | null;
  enabled: boolean;
  onMarble: (id: number) => void;
}) {
  const id = `jack${useId().replace(/[^a-z0-9]/gi, "")}`,
    state = table.state;
  const position = (m: number) => jackarooMarblePoint(state.marbles, m);
  const material = gamePresentation("jackaroo");
  return (
    <View style={[j.surface, { borderColor: material.trim }]}>
      <View style={j.board}>
        <Svg
          viewBox="0 0 400 400"
          width="100%"
          height="100%"
          accessibilityLabel="Jackaroo marble track"
        >
          <Defs>
            <ClipPath id={`${id}clip`}>
              <Path d={outline} />
            </ClipPath>
            <LinearGradient id={`${id}wood`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#F2D7A4" />
              <Stop offset=".45" stopColor="#C9A36B" />
              <Stop offset=".7" stopColor="#E5C18A" />
              <Stop offset="1" stopColor="#B48C54" />
            </LinearGradient>
            <LinearGradient id={`${id}brass`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FBE6AC" />
              <Stop offset=".45" stopColor="#9F743C" />
              <Stop offset=".7" stopColor="#F8D998" />
              <Stop offset="1" stopColor="#664324" />
            </LinearGradient>
            <LinearGradient id={`${id}edge`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#A27642"/><Stop offset=".35" stopColor="#684324"/><Stop offset="1" stopColor="#2E1C13"/></LinearGradient>
            <RadialGradient id={`${id}felt`} cx="45%" cy="15%" r="100%"><Stop offset="0" stopColor="#234D3B"/><Stop offset="1" stopColor="#0A231D"/></RadialGradient>
            <RadialGradient id={`${id}pit`} cx="65%" cy="80%">
              <Stop offset="0" stopColor="#A47D43" />
              <Stop offset=".48" stopColor="#7D542D" />
              <Stop offset="1" stopColor="#422917" />
            </RadialGradient>
            {marbleColors.map((color, p) => (
              <RadialGradient
                key={p}
                id={`${id}m${p}`}
                cx="30%"
                cy="25%"
                r="75%"
              >
                <Stop offset="0" stopColor="#F2FFF0" />
                <Stop offset=".14" stopColor={color} />
                <Stop offset=".45" stopColor={color} />
                <Stop offset=".68" stopColor={["#0866AA", "#B57313", "#81308F", "#09784C"][p]} />
                <Stop
                  offset="1"
                  stopColor={["#06558A", "#A1520B", "#642A81", "#076743"][p]}
                />
              </RadialGradient>
            ))}
          </Defs>
          <Rect width={400} height={400} rx={20} fill={`url(#${id}felt)`}/>
          {Array.from({ length: 6 }, (_, i) => <Path key={`felt${i}`} d={`M0 ${80 + i * 60}Q210 ${i * 60 - 60} 400 ${80 + i * 60}`} stroke="#7FA187" opacity={.025} strokeWidth={20} fill="none"/>)}
          <Path
            d={outline}
            transform="translate(0,7)"
            fill="#040D0B"
            opacity={0.65}
            stroke="#040D0B"
            strokeWidth={10}
          />
          <Path
            d={outline}
            transform="translate(0,5)"
            fill={`url(#${id}edge)`}
            stroke="#382016"
            strokeWidth={11}
          />
          <Path
            d={outline}
            fill={`url(#${id}wood)`}
            stroke={`url(#${id}brass)`}
            strokeWidth={8}
          />
          <SvgImage
            href={require("../../assets/games/maple-surface.jpg")}
            x={10}
            y={10}
            width={380}
            height={380}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${id}clip)`}
            opacity={0.67}
          />
          <Path
            d={outline}
            fill="none"
            stroke={`url(#${id}brass)`}
            strokeWidth={7}
          />
          <Path d={outline} transform="translate(200 200) scale(.955) translate(-200 -200)" fill="none" stroke="#744B2B" strokeWidth={1.3} opacity={.8}/>
          <Path d={outline} transform="translate(200 200) scale(.94) translate(-200 -200)" fill="none" stroke="#F3DAB0" strokeWidth={1} opacity={.55}/>
          {[[110,110],[290,110],[290,290],[110,290]].map(([x,y],p) => <G key={`yard${p}`}><Circle cx={x} cy={y} r={33} fill="#A77A42" stroke="#F4D7A0" strokeWidth={1.2}/><Circle cx={x} cy={y} r={29.5} fill={`url(#${id}pit)`} stroke="#694522" strokeWidth={1}/></G>)}
          {Array.from({ length: 15 }, (_, i) => (
            <Ellipse
              key={i}
              cx={200}
              cy={200}
              rx={35 + i * 8}
              ry={25 + i * 10}
              stroke="#825B2A"
              opacity={0.07}
              fill="none"
              strokeWidth={1}
            />
          ))}
          {Array.from({ length: 64 }, (_, i) => {
            const [x, y] = jackarooPoint(i);
            return (
              <G key={i}>
                <Circle
                  cx={x}
                  cy={y + 1}
                  r={6.9}
                  fill="#F8DEB0"
                  opacity={0.8}
                />
                <Circle
                  cx={x}
                  cy={y}
                  r={6.5}
                  fill={`url(#${id}pit)`}
                  stroke={i % 16 === 0 ? marbleColors[i / 16] : "#BA8D51"}
                  strokeWidth={i % 16 === 0 ? 2 : 0.5}
                />
              </G>
            );
          })}
          {[0, 1, 2, 3].map((p) => (
            <G key={p}>
              {[0, 1, 2, 3].map((h) => {
                const a = (p * Math.PI) / 2 - Math.PI / 2,
                  x = 200 + Math.cos(a) * (145 - h * 19),
                  y = 200 + Math.sin(a) * (145 - h * 19);
                return (
                  <Circle
                    key={h}
                    cx={x}
                    cy={y}
                    r={7}
                    fill={`url(#${id}pit)`}
                    stroke={marbleColors[p]}
                    strokeWidth={1.5}
                  />
                );
              })}
            </G>
          ))}
          {state.marbles.map((value, m) => {
            const [x, y] = position(m),
              p = Math.floor(m / 4),
              legal =
                enabled &&
                state.legal.some(
                  (move) => move.card === selectedCard && move.marble === m,
                );
            return (
              <G key={m}>
                {legal && (
                  <Circle
                    cx={x}
                    cy={y}
                    r={13}
                    stroke={selectedMarble === m ? "#FFFFFF" : "#FFD98E"}
                    strokeWidth={2}
                    fill="none"
                  />
                )}
                <Ellipse
                  cx={x + 1}
                  cy={y + 3}
                  rx={9.5}
                  ry={8.5}
                  fill="#402611"
                  opacity={0.4}
                />
                <Circle
                  cx={x}
                  cy={y}
                  r={9}
                  fill={`url(#${id}m${p})`}
                  stroke="#FFFFFF66"
                  strokeWidth={0.7}
                />
                <Ellipse cx={x - 2.6} cy={y - 4.1} rx={3.1} ry={1.8} fill="#F6FFF4" opacity={.65} transform={`rotate(-25 ${x - 2.6} ${y - 4.1})`}/>
                <Path d={`M${x - 4} ${y + 5}Q${x} ${y + 8} ${x + 5} ${y + 3}`} fill="none" stroke={marbleColors[p]} strokeWidth={1.1} opacity={.75}/>
                <SvgText
                  x={x}
                  y={y + 3}
                  textAnchor="middle"
                  fontSize={8}
                  fill="#FFF"
                  fontWeight="bold"
                >
                  {(m % 4) + 1}
                </SvgText>
              </G>
            );
          })}
          <Rect
            x={177}
            y={168}
            width={43}
            height={63}
            rx={5}
            fill="#12392A"
            stroke={`url(#${id}brass)`}
            strokeWidth={2}
            transform="rotate(-8 200 200)"
          />
          <Rect
            x={181}
            y={173}
            width={36}
            height={53}
            rx={3}
            fill="none"
            stroke="#C5A068"
            transform="rotate(-8 200 200)"
          />
          <G transform="rotate(-8 200 200)" fill={`url(#${id}brass)`}>
            <Path d="M200 188C189 177 186 192 194 197C180 194 184 208 195 204L191 214H209L205 204C216 208 220 194 206 197C214 192 211 177 200 188Z"/>
            <Rect x={186} y={177} width={4} height={1} rx={.5}/><Rect x={209} y={222} width={4} height={1} rx={.5}/>
          </G>
        </Svg>
        {state.marbles.map((_, m) => {
          const [x, y] = position(m),
            legal =
              enabled &&
              state.legal.some(
                (move) => move.card === selectedCard && move.marble === m,
              );
          return legal ? (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={`Select marble ${(m % 4) + 1} for seat ${Math.floor(m / 4) + 1}`}
              accessibilityState={{ selected: selectedMarble === m }}
              onPress={() => onMarble(m)}
              style={[j.marbleTouch, { left: `${x / 4}%`, top: `${y / 4}%` }]}
            />
          ) : null;
        })}
        {table.players.map((player, p) => (
          <View
            key={player.id}
            style={[
              j.player,
              p === 0 ? j.tl : p === 1 ? j.tr : p === 2 ? j.br : j.bl,
            ]}
          >
            <View
              style={[
                j.avatar,
                { borderColor: marbleColors[p] },
                state.turn === p && j.active,
              ]}
            >
              <Text style={j.initial}>
                {player.name.slice(0, 1).toUpperCase()}
              </Text>
              <View style={[j.team, { backgroundColor: marbleColors[p] }]}>
                <Text style={j.teamText}>{p % 2 === 0 ? "A" : "B"}</Text>
              </View>
            </View>
            <Text style={j.name} numberOfLines={1}>
              {player.name}
            </Text>
            <Text style={j.count}>{state.handCounts[p] || 0} cards</Text>
          </View>
        ))}
      </View>
      <View style={j.deck}>
        <Text style={j.deckText}>TEAM A · 1 + 3</Text>
        {state.lastCard !== null ? (
          <PlayingCard face={cardName(state.lastCard)} small />
        ) : (
          <Text style={j.deckText}>{state.deckCount ?? "—"} in deck</Text>
        )}
        <Text style={j.deckText}>TEAM B · 2 + 4</Text>
      </View>
    </View>
  );
});
const j = StyleSheet.create({
  surface: {
    backgroundColor: "#102B22",
    borderRadius: 20,
    padding: 5,
    borderWidth: 1.5,
    borderColor: "#A3814B",
    shadowColor: "#000000",
    shadowOpacity: .35,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 8,
    elevation: 4,
  },
  board: { width: "100%", aspectRatio: 1 },
  marbleTouch: {
    position: "absolute",
    width: 36,
    height: 36,
    marginLeft: -18,
    marginTop: -18,
    borderRadius: 18,
  },
  player: {
    position: "absolute",
    width: 62,
    alignItems: "center",
    pointerEvents: "none",
  },
  tl: { left: 0, top: 0 },
  tr: { right: 0, top: 0 },
  br: { right: 0, bottom: 0 },
  bl: { left: 0, bottom: 0 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    backgroundColor: "#163B2B",
    alignItems: "center",
    justifyContent: "center",
  },
  active: { backgroundColor: "#4D6039", borderWidth: 3 },
  initial: { color: "#FFF3D8", fontSize: 17, fontWeight: "700" },
  team: {
    position: "absolute",
    bottom: -3,
    right: -5,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  teamText: { fontSize: 9, fontWeight: "800", color: "#092621" },
  name: {
    color: "#FFF2D7",
    fontSize: 10,
    marginTop: 5,
    fontWeight: "600",
    maxWidth: 62,
  },
  count: { color: "#A9C8B6", fontSize: 9, marginTop: 2 },
  deck: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingVertical: 8,
  },
  deckText: { fontSize: 8, letterSpacing: 1, color: "#C6CEB2" },
});
