import React, { memo, useContext, useEffect, useId, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Rect,
  Line,
  Defs,
  LinearGradient,
  Stop,
  Path,
  RadialGradient,
  Image as SvgImage,
  ClipPath,
  G,
} from "react-native-svg";
import type { BoardProps } from "./BoardPrimitives";
import { useGameMotion } from "./useGameMotion";
import { BoardRoomContext, carromBoardWidth } from "./boardFit";

const CarromSurface = memo(function CarromSurface({ prefix }: { prefix: string }) {
  return <>
          <Defs>
            <ClipPath id={`${prefix}-wood-clip`}>
              <Rect x={35} y={35} width={930} height={930} rx={30} />
            </ClipPath>
            <LinearGradient id={`${prefix}-wood`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#F3D6A2" /><Stop offset=".48" stopColor="#DFBD82" />
              <Stop offset="1" stopColor="#C79B61" />
            </LinearGradient>
            <LinearGradient id={`${prefix}-rail`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#786044" /><Stop offset=".18" stopColor="#372E24" />
              <Stop offset=".52" stopColor="#594331" /><Stop offset="1" stopColor="#231C17" />
            </LinearGradient>
            <LinearGradient id={`${prefix}-brass`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#F7DF9E" /><Stop offset=".3" stopColor="#AD7B39" />
              <Stop offset=".56" stopColor="#EACB81" /><Stop offset="1" stopColor="#73522D" />
            </LinearGradient>
            {["ivory", "ebony", "queen", "striker"].map((name, i) => (
              <RadialGradient key={name} id={`${prefix}-${name}`} cx="30%" cy="25%" r="75%">
                <Stop
                  offset="0"
                  stopColor={["#FFFCEC", "#778797", "#FF93A1", "#FFF8DC"][i]}
                />
                <Stop
                  offset=".55"
                  stopColor={["#EAD6AC", "#263441", "#BF344E", "#E9C976"][i]}
                />
                <Stop
                  offset="1"
                  stopColor={["#B99B67", "#111C25", "#621728", "#947034"][i]}
                />
              </RadialGradient>
            ))}
          </Defs>
          <Rect x={2} y={5} width={996} height={995} rx={45} fill="#0E1511" />
          <Rect x={2} y={2} width={996} height={987} rx={43} fill={`url(#${prefix}-rail)`} stroke="#9B7B4B" strokeWidth={3} />
          <Rect
            x={35}
            y={35}
            width={930}
            height={930}
            rx={30}
            fill={`url(#${prefix}-wood)`}
          />
          <SvgImage
            href={require("../../assets/games/maple-surface.jpg")}
            x={35}
            y={35}
            width={930}
            height={930}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${prefix}-wood-clip)`}
            opacity={0.42}
          />
          {Array.from({ length: 18 }, (_, i) => (
            <Path
              key={i}
              d={`M65 ${85 + i * 46} Q340 ${55 + i * 46} 520 ${90 + i * 46} T935 ${75 + i * 46}`}
              stroke="#906C39"
              strokeWidth={1.4}
              fill="none"
              opacity={0.09}
            />
          ))}
          <Rect
            x={16}
            y={16}
            width={968}
            height={968}
            rx={35}
            fill="none"
            stroke={`url(#${prefix}-brass)`}
            strokeWidth={3}
          />
          <Rect
            x={60}
            y={60}
            width={880}
            height={880}
            rx={28}
            fill="none"
            stroke="#756444"
            strokeWidth={3}
          />
          <Circle
            cx={500}
            cy={500}
            r={102}
            fill="none"
            stroke="#7E6447"
            strokeWidth={2}
          />
          <Circle cx={500} cy={500} r={91} fill="none" stroke="#876C42" strokeWidth={1} opacity={0.55} />
          {Array.from({ length: 12 }, (_, i) => i * 30).map((a) => (
            <Path
              key={a}
              d="M500 500Q458 452 500 410Q542 452 500 500Z"
              transform={`rotate(${a} 500 500)`}
              fill="#7B6244"
              stroke="#E4C48B"
              strokeWidth={1}
              opacity={0.34}
            />
          ))}
          <Circle cx={500} cy={500} r={29} fill="#806543" opacity={0.34} />
          {[0, 90, 180, 270].map((a) => <G key={a} transform={`rotate(${a} 500 500)`}>
            <Path d="M500 22Q489 13 500 5Q511 13 500 22Z M500 113Q482 94 500 79Q518 94 500 113Z M485 109Q467 108 469 91Q488 91 485 109Z M515 109Q533 108 531 91Q512 91 515 109Z" fill="#AC8A55" opacity={0.7} />
          </G>)}
          {[195, 805].map((v) => (
            <React.Fragment key={v}>
              <Rect
                x={195}
                y={v - 24}
                width={610}
                height={48}
                rx={24}
                fill="none"
                stroke="#775841"
                strokeWidth={3}
              />
              <Line
                x1={220}
                y1={v}
                x2={780}
                y2={v}
                stroke="#846747"
                strokeWidth={1.5}
              />
              {[220, 780].map((a) => (
                <Circle
                  key={a}
                  cx={a}
                  cy={v}
                  r={17}
                  fill="#8E4C40"
                  opacity={0.7}
                />
              ))}
            </React.Fragment>
          ))}
          {[
            [55, 55],
            [945, 55],
            [55, 945],
            [945, 945],
          ].map(([a, b]) => (
            <G key={`${a},${b}`}>
              <Circle cx={a} cy={b} r={40} fill={`url(#${prefix}-brass)`} />
              <Circle cx={a} cy={b + 1} r={34} fill="#0F1410" stroke="#534833" strokeWidth={2} />
              <Path d={`M${a - 24} ${b + 15}Q${a} ${b + 29} ${a + 24} ${b + 15}`} fill="none" stroke="#373C2D" strokeWidth={2} />
            </G>
          ))}
  </>;
});

export function CarromBoard({ table, uid, busy, onMove }: BoardProps) {
  const reduced = useGameMotion();
  // Inside the game screen the board shrinks on short phones so the shoot button stays on screen.
  const boardWidth = carromBoardWidth(useContext(BoardRoomContext));
  const prefix = `carrom${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const x = table.state.extra!,
    me = table.players.findIndex((p) => p.id === uid),
    [position, setPosition] = useState(500),
    [angle, setAngle] = useState(0),
    [power, setPower] = useState(0.6),
    [frame, setFrame] = useState<number[] | null>(null),
    [size, setSize] = useState(320);
  const animated = useRef(""),
    play =
      table.status === "running" && me === table.state.turn && !busy && !frame;
  useEffect(() => {
    const stamp = `${table.id}:${x.shot}`;
    if (reduced) {
      animated.current = stamp;
      setFrame(null);
      return;
    }
    if (!x.shot || animated.current === stamp || !x.frames.length) return;
    animated.current = stamp;
    const frames = x.frames,
      start = Date.now(),
      duration = Math.min(4500, frames.length * 65);
    setFrame(frames[0]);
    const timer = setInterval(() => {
      const progress = ((Date.now() - start) / duration) * (frames.length - 1),
        index = Math.floor(progress);
      if (index >= frames.length - 1) {
        clearInterval(timer);
        setFrame(null);
        return;
      }
      const a = frames[index],
        b = frames[index + 1],
        part = progress - index;
      setFrame(
        a.map((v, i) => (v < 0 || b[i] < 0 ? b[i] : v + (b[i] - v) * part)),
      );
    }, 32);
    return () => clearInterval(timer);
  }, [x.shot, table.id, reduced]);
  const shooter = table.state.turn,
    y = shooter === 0 ? 805 : 195;
  const clearStriker = x.pieces.every((d) => d.pocketed || Math.hypot(d.x - position, d.y - y) > 45);
  const queenStatus = x.queen >= 0 ? `Queen covered by ${table.players[x.queen]?.id === uid ? "you" : table.players[x.queen]?.name || `seat ${x.queen + 1}`}` :
    x.cover >= 0 ? `${table.players[x.cover]?.id === uid ? "You must" : `${table.players[x.cover]?.name || `Seat ${x.cover + 1}`} must`} cover the queen` : "Queen on the board";
  const aim = (event: {
    nativeEvent: { locationX: number; locationY: number };
  }) => {
    if (!play) return;
    const touchX = event.nativeEvent.locationX / size * 1000,
      touchY = event.nativeEvent.locationY / size * 1000;
    if (Math.abs(touchY - y) < 55) {
      setPosition(Math.max(220, Math.min(780, touchX)));
      return;
    }
    const dx = touchX - position,
      dy =
        ((event.nativeEvent.locationY / size) * 1000 - y) *
        (shooter === 0 ? -1 : 1);
    setAngle(
      Math.max(
        -80,
        Math.min(80, (Math.atan2(dx, Math.max(1, dy)) * 180) / Math.PI),
      ),
    );
  };
  return (
    <View style={styles.container}>
      <View style={styles.players}>
        {table.players.map((p, index) => <View key={p.id} style={[styles.player, table.status === "running" && shooter === index && styles.activePlayer]}>
          <View style={styles.playerTop}><View style={[styles.pieceMarker, index === 1 && styles.darkMarker]} /><Text numberOfLines={1} style={styles.playerName}>{p.id === uid ? "You" : p.name}</Text></View>
          <Text style={styles.pieceGroup}>{index === 0 ? "IVORY" : "CHARCOAL"} <Text style={styles.remaining}>· {x.pieces.filter((d) => d.owner === index && !d.pocketed).length} left</Text></Text>
        </View>)}
      </View>
      <View style={styles.turnRow}><View style={[styles.turnDot, !play && styles.waitingDot]} /><Text style={styles.turnLabel} accessibilityLiveRegion="polite">{frame ? "Shot in motion" : table.status !== "running" ? "Match complete" : busy && me === shooter ? "Sending shot…" : play ? "Your turn" : `${table.players[shooter]?.name || `Seat ${shooter + 1}`}'s turn`}</Text><Text style={styles.tableLabel}>CLASSIC CARROM</Text></View>
      <View
        onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        style={boardWidth ? [styles.table, { maxWidth: boardWidth, alignSelf: "center" }] : styles.table}
        onStartShouldSetResponder={() => play}
        onMoveShouldSetResponder={() => play}
        onResponderTerminationRequest={() => false}
        onResponderGrant={aim}
        onResponderMove={aim}
        accessible accessibilityLabel="Carrom board. Drag on the board to aim your striker."
      >
        <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1000 1000">
          <CarromSurface prefix={prefix} />
          {play ? (
            <Line
              x1={position}
              y1={y}
              x2={position + Math.sin((angle * Math.PI) / 180) * 350}
              y2={
                y +
                (shooter === 0 ? -1 : 1) *
                  Math.cos((angle * Math.PI) / 180) *
                  350
              }
              stroke="#375449"
              strokeWidth={4}
              strokeDasharray="14 14"
            />
          ) : null}
          {x.pieces.map((d, i) => {
            const px = frame ? frame[i * 2] : d.x,
              py = frame ? frame[i * 2 + 1] : d.y;
            if (px < 0 || (!frame && d.pocketed)) return null;
            return (
              <React.Fragment key={d.id}>
                <Circle
                  cx={px + 2}
                  cy={py + 4}
                  r={18}
                  fill="#352D26"
                  opacity={0.3}
                />
                <Circle
                  cx={px}
                  cy={py}
                  r={17}
                  fill={`url(#${prefix}-${d.owner === 2 ? "queen" : d.owner === 0 ? "ivory" : "ebony"})`}
                  stroke={d.owner === 0 ? "#7C7459" : "#D0BC88"}
                  strokeWidth={2}
                />
                <Circle
                  cx={px}
                  cy={py}
                  r={11}
                  fill="none"
                  stroke={d.owner === 0 ? "#B9AC83" : d.owner === 2 ? "#FF8E9C" : "#667568"}
                  strokeWidth={1.4}
                />
                <Circle cx={px} cy={py} r={7} fill="none" stroke={d.owner === 0 ? "#B9AC83" : d.owner === 2 ? "#FF8E9C" : "#667568"} strokeWidth={0.8} opacity={0.55} />
                <Path d={`M${px - 9} ${py - 5}Q${px} ${py - 13} ${px + 7} ${py - 7}`} fill="none" stroke="#FFF9E8" strokeWidth={1.7} opacity={d.owner === 1 ? 0.27 : 0.55} />
              </React.Fragment>
            );
          })}
          {frame && frame[38] >= 0 ? (
            <CarromStriker x={frame[38]} y={frame[39]} prefix={prefix} />
          ) : !frame && table.status === "running" ? (
            <CarromStriker x={position} y={y} prefix={prefix} invalid={play && !clearStriker} />
          ) : null}
        </Svg>
      </View>
      <View style={styles.notes}>
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {frame
          ? "Shot in motion…"
          : x.history[0] || "Move the striker, aim on the board, then shoot."}
      </Text>
      <Text style={styles.queenStatus}>{queenStatus}</Text>
      <Text style={styles.instruction}>{play ? clearStriker ? "Slide the striker along your baseline. Drag toward a pocket to aim." : "Move the striker clear of the discs before shooting." : me < 0 ? "Spectating · watch the board live" : "Your controls return on your turn."}</Text>
      </View>
      <View style={styles.controls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Shoot striker" accessibilityState={{ disabled: !play || !clearStriker }}
          disabled={!play || !clearStriker} style={[styles.shoot, (!play || !clearStriker) && styles.disabled]}
          onPress={() => onMove({ action: "shoot", position, angle, power })}>
          <Text style={styles.shootText}>{frame ? "Shot in motion…" : busy ? "Sending…" : "Shoot striker"}</Text>
        </Pressable>
        <CarromControl label="Striker" value={position} min={220} max={780} disabled={!play} onChange={setPosition} display={`${Math.round((position - 220) / 5.6)}%`} />
        <CarromControl label="Aim" value={angle} min={-80} max={80} disabled={!play} onChange={setAngle} display={`${Math.round(angle)}°`} />
        <CarromControl label="Power" value={power} min={.05} max={1} disabled={!play} onChange={setPower} display={`${Math.round(power * 100)}%`} />
      </View>
    </View>
  );
}

function CarromStriker({ x, y, prefix, invalid = false }: { x: number; y: number; prefix: string; invalid?: boolean }) {
  return <G transform={`translate(${x} ${y})`}>
    <Circle cx={2} cy={4} r={25} fill="#3D2D19" opacity={0.3} />
    <Circle r={24} fill={`url(#${prefix}-striker)`} stroke={invalid ? "#B94E42" : "#82652F"} strokeWidth={2} />
    <Circle r={19} fill="#3D3C29" stroke="#E7CC83" strokeWidth={1.4} />
    {[0, 60, 120, 180, 240, 300].map((a) => <Path key={a} d="M0 0Q-9 -10 0 -15Q9 -10 0 0Z" transform={`rotate(${a})`} fill="#CDB16C" opacity={0.9} />)}
    <Circle r={3} fill="#F2DA91" />
    <Path d="M-17 -13Q-1 -27 17 -13" fill="none" stroke="#FFF4CC" strokeWidth={2} opacity={0.7} />
  </G>;
}

function CarromControl({ label, value, min, max, disabled, onChange, display }: {
  label: string; value: number; min: number; max: number; disabled: boolean; onChange: (value: number) => void; display: string;
}) {
  const [width, setWidth] = useState(240), ratio = (value - min) / (max - min),
    update = (e: { nativeEvent: { locationX: number } }) => {
      if (!disabled) onChange(min + Math.max(0, Math.min(1, (e.nativeEvent.locationX - 10) / Math.max(1, width - 20))) * (max - min));
    };
  return <View style={{ opacity: disabled ? .5 : 1 }}>
    <View style={styles.controlHeader}><Text style={styles.controlTitle}>{label.toUpperCase()}</Text><Text style={styles.controlValue}>{display}</Text></View>
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value, text: display }} accessibilityState={{ disabled }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => { if (!disabled) onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === "increment" ? 1 : -1) * (max - min) / 20))); }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 44, justifyContent: "center", paddingHorizontal: 10 }}
      onStartShouldSetResponder={() => !disabled} onMoveShouldSetResponder={() => !disabled} onResponderTerminationRequest={() => false} onResponderGrant={update} onResponderMove={update}>
      <View pointerEvents="none" style={{ height: 5, borderRadius: 3, backgroundColor: "#3F544B" }}>
        <View style={{ width: `${ratio * 100}%`, height: 5, borderRadius: 3, backgroundColor: "#CCB779" }} />
        <View style={{ position: "absolute", left: `${ratio * 100}%`, marginLeft: -10, top: -8, width: 21, height: 21, borderRadius: 11, backgroundColor: "#F4E8C5", borderWidth: 2, borderColor: "#B29B60" }} />
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 12 }, notes: { gap: 2 },
  players: { flexDirection: "row", gap: 8 },
  player: { flex: 1, minWidth: 0, padding: 10, gap: 6, borderRadius: 13, borderWidth: 1, borderColor: "#514537", backgroundColor: "#292A24" },
  activePlayer: { borderColor: "#B99B60", backgroundColor: "#36382A" },
  playerTop: { flexDirection: "row", alignItems: "center", gap: 7 },
  playerName: { flex: 1, fontSize: 13, fontWeight: "700", color: "#F0EADF" },
  pieceMarker: { width: 15, height: 15, borderRadius: 8, backgroundColor: "#EAD5A4", borderWidth: 2, borderColor: "#B99B67" },
  darkMarker: { backgroundColor: "#27312C", borderColor: "#778176" },
  pieceGroup: { fontSize: 9, fontWeight: "700", letterSpacing: 0.6, color: "#D2BE96" },
  remaining: { color: "#B8BDAE", letterSpacing: 0, fontWeight: "500" },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 6 }, turnDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#A5D1B5" }, waitingDot: { backgroundColor: "#A79D83" },
  turnLabel: { flex: 1, fontSize: 11, color: "#D8DFCF" }, tableLabel: { color: "#A5997D", fontSize: 8, fontWeight: "700", letterSpacing: 1 },
  table: { width: "100%", aspectRatio: 1 }, status: { fontSize: 13, color: "#E4E1D4", lineHeight: 19 },
  queenStatus: { color: "#D6B794", fontSize: 11, lineHeight: 16 }, instruction: { fontSize: 12, color: "#ADB7A6", lineHeight: 18 },
  controls: { gap: 6, padding: 12, borderRadius: 16, backgroundColor: "#262D25", borderWidth: 1, borderColor: "#4E513A" },
  controlHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, controlTitle: { color: "#B8BCA7", fontSize: 10, fontWeight: "700", letterSpacing: 1 }, controlValue: { color: "#E4D09A", fontSize: 12, fontWeight: "700" },
  shoot: { minHeight: 48, justifyContent: "center", alignItems: "center", borderRadius: 12, backgroundColor: "#D2B77B", borderWidth: 1, borderColor: "#E3CB92" },
  shootText: { color: "#2B2D21", fontSize: 15, fontWeight: "700" }, disabled: { opacity: 0.4 },
});
