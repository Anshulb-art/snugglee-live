import React, { memo, useContext, useEffect, useId, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";
import type { Disc, PoolTable } from "../../shared/game-types";
import type { BoardProps } from "./BoardPrimitives";
import { useGameMotion } from "./useGameMotion";
import { PoolCueArt, PoolCuePreview, usePoolCues } from "./PoolCue";
import { poolCueStyle } from "./poolCues";
import { BoardRoomContext, poolLayout } from "./boardFit";

const ballColours = ["#FBF7E9", "#E6B83C", "#3D77BC", "#C54F51", "#8866AB", "#D98740", "#498A75", "#9D4A3B", "#252C35"];
const pocketNames = ["Top left", "Top right", "Middle left", "Middle right", "Bottom left", "Bottom right"];
const groupOf = (id: number) => id >= 1 && id <= 7 ? 0 : id >= 9 && id <= 15 ? 1 : -1;
const colourOf = (id: number) => ballColours[id > 8 ? id - 8 : id];
const normalize = (angle: number) => ((angle + 540) % 360) - 180;

const PoolBall = memo(function PoolBall({ id, x, y, radius = 22, prefix, opacity = 1 }: {
  id: number; x: number; y: number; radius?: number; prefix: string; opacity?: number;
}) {
  return <G opacity={opacity} transform={`translate(${x} ${y})`}>
    <Circle cx={3} cy={6} r={radius + 1} fill="#03130F" opacity={0.34} />
    <Circle r={radius} fill={`url(#${prefix}-ball-${id})`} stroke={id === 8 ? "#71807C" : "#F3E8CE"} strokeWidth={0.7} />
    {id > 8 ? <G clipPath={`url(#${prefix}-ball-clip)`}>
      <Rect x={-radius} y={-radius * 0.62} width={radius * 2} height={radius * 1.24} fill={colourOf(id)} />
      <Circle r={radius} fill={`url(#${prefix}-stripe-shine)`} />
    </G> : null}
    {id > 0 ? <>
      <Circle r={radius * 0.48} fill="#FAF5E7" opacity={0.95} />
      <SvgText x={0} y={radius * 0.2} textAnchor="middle" fontSize={radius * 0.62} fontWeight="700" fill="#20242A">{id}</SvgText>
    </> : <Circle cx={5} cy={-3} r={2} fill="#BB443A" opacity={0.85} />}
    <Circle cx={-radius * 0.32} cy={-radius * 0.4} r={radius * 0.22} fill="#FFFFFF" opacity={id === 0 ? 0.45 : 0.36} />
    <Path d={`M${radius * 0.3} ${-radius * 0.75}Q${radius * 0.7} ${-radius * 0.65} ${radius * 0.76} ${-radius * 0.3}`} fill="none" stroke="#FFFAEB" strokeWidth={1.8} opacity={0.54} />
  </G>;
});

const TableSurface = memo(function TableSurface({ t, prefix }: { t: PoolTable; prefix: string }) {
  return <>
    <Defs>
      <LinearGradient id={`${prefix}-rail`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#906044" /><Stop offset="0.2" stopColor="#40291F" /><Stop offset="0.58" stopColor="#68412D" /><Stop offset="1" stopColor="#2E201A" />
      </LinearGradient>
      <RadialGradient id={`${prefix}-cloth`} cx="46%" cy="38%" r="85%">
        <Stop offset="0" stopColor="#2C8066" /><Stop offset="0.6" stopColor="#1B604C" /><Stop offset="1" stopColor="#0D3E32" />
      </RadialGradient>
      <LinearGradient id={`${prefix}-cushion`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor="#54A081" /><Stop offset="0.3" stopColor="#287E60" /><Stop offset="1" stopColor="#174D38" />
      </LinearGradient>
      <LinearGradient id={`${prefix}-brass`} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#F1D58D" /><Stop offset="0.32" stopColor="#98703D" /><Stop offset="0.6" stopColor="#DBC282" /><Stop offset="1" stopColor="#6B4B2B" />
      </LinearGradient>
      <RadialGradient id={`${prefix}-stripe-shine`} cx="28%" cy="24%" r="85%">
        <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.75} /><Stop offset="0.38" stopColor="#FFFFFF" stopOpacity={0} /><Stop offset="0.8" stopColor="#051B12" stopOpacity={0.1} /><Stop offset="1" stopColor="#03180F" stopOpacity={0.65} />
      </RadialGradient>
      <LinearGradient id={`${prefix}-cue`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FFF0CA" /><Stop offset="0.45" stopColor="#D6B379" /><Stop offset="1" stopColor="#806143" />
      </LinearGradient>
      <ClipPath id={`${prefix}-table-clip`}><Rect x={18} y={18} width={964} height={1764} rx={64} /></ClipPath>
      <ClipPath id={`${prefix}-ball-clip`}><Circle r={t.ballRadius} /></ClipPath>
      {Array.from({ length: 16 }, (_, id) => <RadialGradient key={id} id={`${prefix}-ball-${id}`} cx="28%" cy="24%" r="80%">
        <Stop offset="0" stopColor={id === 8 ? "#77828B" : "#FFFFFF"} />
        <Stop offset="0.34" stopColor={id > 8 || id === 0 ? "#F9F4E6" : colourOf(id)} />
        <Stop offset="0.8" stopColor={id > 8 || id === 0 ? "#E2DDCD" : colourOf(id)} />
        <Stop offset="1" stopColor={id === 8 ? "#10171D" : id > 8 || id === 0 ? "#9B9D90" : "#363B31"} />
      </RadialGradient>)}
    </Defs>
    <Rect x={5} y={5} width={990} height={1790} rx={68} fill="#0B1413" />
    <Rect x={14} y={14} width={972} height={1772} rx={66} fill={`url(#${prefix}-rail)`} stroke="#967957" strokeWidth={3} />
    {Array.from({ length: 6 }, (_, i) => <Rect key={i} x={25 + i * 5} y={25 + i * 5} width={950 - i * 10} height={1740 - i * 10} rx={58 - i * 3} fill="none" stroke="#C5AB7F" strokeWidth={0.8} opacity={0.08} />)}
    <Rect x={61} y={66} width={878} height={1668} rx={31} fill="#0A3026" stroke="#121F1A" strokeWidth={8} />
    <Rect x={t.left} y={t.top} width={t.right - t.left} height={t.bottom - t.top} fill={`url(#${prefix}-cloth)`} />
    <Path d="M91 101L112 124H888L910 101Z M91 1699L112 1676H888L910 1699Z M91 101L112 124V876L91 884Z M91 916L112 924V1676L91 1699Z M910 101L888 124V876L910 884Z M910 916L888 924V1676L910 1699Z" fill={`url(#${prefix}-cushion)`} />
    <Path d="M126 124H874 M126 1676H874 M112 138V865 M112 936V1662 M888 138V865 M888 936V1662" fill="none" stroke="#7CBD9B" strokeWidth={1.5} opacity={0.38} />
    {Array.from({ length: 54 }, (_, i) => <Line key={i} x1={120} x2={880} y1={145 + i * 28} y2={145 + i * 28} stroke="#DAF9E2" strokeWidth={0.6} opacity={0.026} />)}
    <Line x1={114} x2={886} y1={1300} y2={1300} stroke="#C8E6D6" opacity={0.13} strokeWidth={1.6} />
    <Circle cx={500} cy={480} r={4} fill="#BCD8C4" opacity={0.36} />
    <Circle cx={500} cy={1300} r={4} fill="#BCD8C4" opacity={0.36} />
    {[300, 500, 700, 1100, 1300, 1500].flatMap((y) => [45, 955].map((x) => <Path key={`${x}-${y}`} d={`M${x} ${y - 5}l4 5-4 5-4-5Z`} fill="#C9B486" opacity={0.85} />))}
    {[300, 500, 700].flatMap((x) => [45, 1750].map((y) => <Path key={`${x}-${y}`} d={`M${x} ${y - 5}l4 5-4 5-4-5Z`} fill="#C9B486" opacity={0.85} />))}
    {t.pockets.map(([x, y], i) => <G key={i}>
      <Circle cx={x} cy={y} r={50} fill={`url(#${prefix}-brass)`} /><Circle cx={x} cy={y + 2} r={44} fill="#142019" />
      <Circle cx={x} cy={y + 3} r={36} fill="#050D0B" /><Path d={`M${x - 27} ${y + 19}Q${x} ${y + 33} ${x + 27} ${y + 19}`} fill="none" stroke="#374239" strokeWidth={2} />
      <Path d={`M${x - 38} ${y - 19}Q${x} ${y - 48} ${x + 36} ${y - 20}`} fill="none" stroke="#F0DDAA" strokeWidth={1.8} opacity={0.55} />
    </G>)}
    <SvgText x={500} y={957} textAnchor="middle" fontSize={19} letterSpacing={7} fontWeight="600" fill="#A5D0B7" opacity={0.12}>SNUGGLEE</SvgText>
  </>;
});

function aimGuide(pieces: Disc[], cue: Disc, angle: number, t: PoolTable) {
  const radians = angle * Math.PI / 180, dx = Math.cos(radians), dy = Math.sin(radians);
  const rail = Math.min(dx > 0.0001 ? (t.right - t.ballRadius - cue.x) / dx : dx < -0.0001 ? (t.left + t.ballRadius - cue.x) / dx : Infinity,
    dy > 0.0001 ? (t.bottom - t.ballRadius - cue.y) / dy : dy < -0.0001 ? (t.top + t.ballRadius - cue.y) / dy : Infinity);
  let distance = Math.max(0, rail), target: Disc | undefined;
  for (const d of pieces) {
    if (d.id === 0 || d.pocketed) continue;
    const bx = d.x - cue.x, by = d.y - cue.y, projection = bx * dx + by * dy;
    const perpendicular = bx * bx + by * by - projection * projection;
    if (projection <= 0 || perpendicular > 4 * t.ballRadius ** 2) continue;
    const hit = projection - Math.sqrt(Math.max(0, 4 * t.ballRadius ** 2 - perpendicular));
    if (hit >= 0 && hit < distance) { distance = hit; target = d; }
  }
  return { x: cue.x + dx * distance, y: cue.y + dy * distance, target, dx, dy };
}

export function PoolBoard({ table, uid, busy, onMove, availableHeight }: BoardProps) {
  const extra = table.state.extra!, pool = extra.pool!;
  const t = pool.table, me = table.players.findIndex((p) => p.id === uid);
  const prefix = `pool${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const reduced = useGameMotion();
  // Cues are looks only. Each player's choice is loaded once per table, not per shot.
  const cues = usePoolCues(), seats = table.players.map((p) => p.id).join(",");
  useEffect(() => { cues.watch(seats ? seats.split(",") : []); }, [cues, seats]);
  const [angle, setAngle] = useState(-90), [power, setPower] = useState(pool.breakShot ? 1 : 0.65);
  // A soft opening shot fails the four-cushion break requirement.
  useEffect(() => { setPower(pool.breakShot ? 1 : 0.65); }, [pool.breakShot, table.id]);
  const [pocket, setPocket] = useState<number | undefined>();
  const [placement, setPlacement] = useState<{ x: number; y: number } | null>(null);
  const [frame, setFrame] = useState<number[] | null>(null);
  const [width, setWidth] = useState(320), [powerWidth, setPowerWidth] = useState(220);
  const lastShot = useRef({ table: table.id, shot: extra.shot });
  useEffect(() => {
    const previous = lastShot.current;
    lastShot.current = { table: table.id, shot: extra.shot };
    setPlacement(null); setPocket(undefined);
    if (reduced || previous.table !== table.id || previous.shot === extra.shot || !extra.frames.length) {
      setFrame(null); return;
    }
    const frames = extra.frames, start = Date.now();
    const duration = Math.max(1, pool.durationMs);
    let request = 0;
    setFrame(frames[0]);
    const animate = () => {
      const elapsed = Date.now() - start;
      if (elapsed >= duration) { setFrame(null); return; }
      const step = elapsed / pool.frameStepMs, index = Math.min(frames.length - 2, Math.floor(step));
      const a = frames[index], b = frames[index + 1], ratio = Math.min(1, step - index);
      setFrame(a.map((v, i) => v < 0 || b[i] < 0 ? b[i] : v + (b[i] - v) * ratio));
      request = requestAnimationFrame(animate);
    };
    request = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(request);
  }, [table.id, extra.shot, reduced]);
  const play = table.status === "running" && me === table.state.turn && !busy && !frame;
  const cue = extra.pieces.find((d) => d.id === 0)!;
  const shownCue = pool.ballInHand && placement ? { ...cue, ...placement } : cue;
  const group = pool.groups[me] ?? -1;
  const onEight = group >= 0 && extra.pieces.filter((d) => groupOf(d.id) === group).every((d) => d.pocketed);
  const guide = aimGuide(extra.pieces, shownCue, angle, t);
  const validPlacement = !placement || (placement.x >= t.left + t.ballRadius && placement.x <= t.right - t.ballRadius &&
    placement.y >= t.top + t.ballRadius && placement.y <= t.bottom - t.ballRadius &&
    t.pockets.every(([x, y]) => Math.hypot(x - placement.x, y - placement.y) > t.pocketRadius + 2) &&
    extra.pieces.every((d) => d.id === 0 || d.pocketed || Math.hypot(d.x - placement.x, d.y - placement.y) >= t.ballRadius * 2 + 1));
  const interact = (event: { nativeEvent: { locationX: number; locationY: number } }) => {
    if (!play) return;
    const x = event.nativeEvent.locationX / width * t.width;
    const y = event.nativeEvent.locationY / width * t.width;
    if (pool.ballInHand) { setPlacement({ x, y }); return; }
    const nearPocket = t.pockets.findIndex(([px, py]) => Math.hypot(px - x, py - y) < 78);
    if (onEight && nearPocket >= 0) { setPocket(nearPocket); return; }
    if (Math.hypot(x - cue.x, y - cue.y) > 6) setAngle(Math.atan2(y - cue.y, x - cue.x) * 180 / Math.PI);
  };
  const adjustPower = (event: { nativeEvent: { locationX: number } }) => {
    if (play && !pool.ballInHand) setPower(Math.max(0.02, Math.min(1, event.nativeEvent.locationX / powerWidth)));
  };
  const canSend = play && (pool.ballInHand ? validPlacement : !onEight || pocket !== undefined);
  const send = () => {
    if (!canSend) return;
    if (pool.ballInHand) onMove({ action: "place", cueX: shownCue.x, cueY: shownCue.y });
    else onMove({ action: "shoot", angle, power: Math.round(power * 1000) / 1000, pocket });
  };
  // Inside the game screen the table is sized so the shot controls stay on screen (boardFit).
  // Anywhere else it keeps the plain stacked layout, with a margin left for scrolling.
  const fit = poolLayout(useContext(BoardRoomContext)), side = !!fit?.side;
  const tableWidth = fit ? fit.tableWidth : availableHeight ? Math.max(240,(availableHeight-280)*t.width/t.height) : undefined;
  const statusText = frame ? "Shot in motion" : extra.history[0];
  const hint = play && pool.ballInHand ? (validPlacement ? "Ball in hand · drag the white ball onto clear cloth, then confirm." : "Choose clear cloth away from other balls and pockets.") : play ? onEight ? "Call one of the six pockets, aim, then shoot the eight." : "Drag on the cloth to aim. Set the power below." : me < 0 ? "Spectating · watch the table live" : "Your controls return on your turn.";
  const playerCards = <>
      {table.players.map((p, index) => <View key={p.id} style={[styles.player, side && styles.sidePlayer, table.status === "running" && table.state.turn === index && styles.activePlayer]}>
        <View style={styles.playerTop}><View style={[styles.dot, { backgroundColor: index === table.state.turn ? "#96D2B6" : "#51645E" }]} /><Text numberOfLines={1} style={styles.playerName}>{p.id === uid ? "You" : p.name}</Text></View>
        <Text style={styles.group}>{pool.groups[index] < 0 ? "OPEN TABLE" : pool.groups[index] === 0 ? "SOLIDS · 1–7" : "STRIPES · 9–15"}</Text>
        {pool.groups[index] >= 0 ? <View style={styles.ballRow} accessibilityLabel={`${extra.pieces.filter((d) => groupOf(d.id) === pool.groups[index] && !d.pocketed).length} balls remaining`}>
          {extra.pieces.filter((d) => groupOf(d.id) === pool.groups[index]).map((d) => <View key={d.id} style={[styles.miniBall, { backgroundColor: d.pocketed ? "#283A33" : d.id > 8 ? "#E5DDC9" : colourOf(d.id), opacity: d.pocketed ? 0.3 : 1 }]}>
            {d.id > 8 && !d.pocketed ? <View style={[styles.miniStripe, { backgroundColor: colourOf(d.id) }]} /> : null}<View style={styles.miniNumberDisc}><Text style={styles.miniNumber}>{d.id}</Text></View>
          </View>)}
        </View> : <Text style={styles.openHint}>{pool.breakShot ? "Opening break" : "Groups set after a legal pot"}</Text>}
        <View style={[styles.cueRow, side && styles.sideCue]}>
          <View style={[styles.cueArt, side && styles.sideCueArt]} accessible accessibilityLabel={`Cue: ${poolCueStyle(cues.cueOf(p.id)).name}`}><PoolCuePreview sku={cues.cueOf(p.id)} height={12} /></View>
          {p.id === uid && cues.open ? <Pressable onPress={cues.open} accessibilityRole="button" accessibilityLabel="Choose your cue" hitSlop={10} style={[styles.cueButton, side && styles.sideCueButton]}><Text style={styles.cueButtonText}>CUES</Text></Pressable> : null}
        </View>
      </View>)}
  </>;
  const turnRow = <View style={styles.turnRow}><View style={[styles.turnDot, !play && styles.waitingDot]} /><Text style={styles.turnLabel} accessibilityLiveRegion="polite">{frame ? "Shot in motion" : table.status !== "running" ? "Match complete" : busy && me === table.state.turn ? "Sending shot…" : play ? pool.ballInHand ? "Your turn · ball in hand" : "Your turn" : `${table.players[table.state.turn]?.name || `Seat ${table.state.turn + 1}`}'s turn`}</Text>{side ? null : <Text style={styles.tableLabel}>CLASSIC 8-BALL</Text>}</View>;
  const tableView = (
    <View style={tableWidth ? [styles.table,{alignSelf:"center",maxWidth:tableWidth}] : styles.table} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => play} onMoveShouldSetResponder={() => play}
      onResponderTerminationRequest={() => false} onResponderGrant={interact} onResponderMove={interact}
      accessible accessibilityLabel={pool.ballInHand ? "Pool table. Drag to place the cue ball." : "Pool table. Drag on the cloth to aim. Use fine aim controls below for precision."}>
      <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${t.width} ${t.height}`}>
        <TableSurface t={t} prefix={prefix} />
        {play && !pool.ballInHand ? <G clipPath={`url(#${prefix}-table-clip)`}>
          <Line x1={cue.x} y1={cue.y} x2={guide.x} y2={guide.y} stroke="#F4EFCE" strokeWidth={2.3} strokeDasharray="10 12" opacity={0.65} />
          <Circle cx={guide.x} cy={guide.y} r={22} fill="none" stroke="#F4EFCE" strokeWidth={1.7} opacity={0.55} />
          {guide.target ? <Line x1={guide.target.x} y1={guide.target.y} x2={guide.target.x + (guide.target.x - guide.x) * 2.6} y2={guide.target.y + (guide.target.y - guide.y) * 2.6} stroke="#CFEBD8" strokeWidth={2} opacity={0.55} /> : null}
          <G transform={`translate(${cue.x} ${cue.y}) rotate(${angle})`}>
            <PoolCueArt cue={poolCueStyle(cues.cueOf(uid))} tip={-40 - power * 30} length={330} id={`${prefix}-stick`} />
          </G>
        </G> : null}
        {extra.pieces.map((d, index) => {
          const px = frame ? frame[index * 2] : d.id === 0 ? shownCue.x : d.x;
          const py = frame ? frame[index * 2 + 1] : d.id === 0 ? shownCue.y : d.y;
          if (px < 0 || (!frame && d.pocketed)) return null;
          return <PoolBall key={d.id} id={d.id} x={px} y={py} prefix={prefix} />;
        })}
        {play && pool.ballInHand ? <Circle cx={shownCue.x} cy={shownCue.y} r={35} fill="none" stroke={validPlacement ? "#B7E9C8" : "#E99A89"} strokeWidth={3} strokeDasharray="8 6" /> : null}
        {play && onEight && !pool.ballInHand ? t.pockets.map(([x, y], i) => <G key={i}>
          <Circle cx={x} cy={y} r={54} fill="none" stroke={pocket === i ? "#EAD19B" : "#CFE0D2"} strokeWidth={pocket === i ? 6 : 2} opacity={pocket === i ? 1 : 0.3} />
          <SvgText x={x} y={y + 9} textAnchor="middle" fontSize={25} fontWeight="700" fill="#EADFC4">{i + 1}</SvgText>
        </G>) : null}
      </Svg>
    </View>
  );
  const pockets = play && onEight && !pool.ballInHand ? <View style={styles.pockets}>
      {pocketNames.map((name, index) => <Pressable key={name} onPress={() => setPocket(index)} accessibilityRole="button" accessibilityLabel={`Call ${name} pocket`} accessibilityState={{ selected: pocket === index }} style={[styles.pocket, fit && styles.pocketCompact, pocket === index && styles.selectedPocket]}>
        <Text style={styles.pocketText}>{index + 1} · {name}</Text>
      </Pressable>)}
    </View> : null;
  const fineAim = (
      <View style={fit ? styles.fineAimCompact : styles.fineAim}>
        <Pressable accessibilityRole="button" accessibilityLabel="Aim one degree anticlockwise" disabled={!play || pool.ballInHand} accessibilityState={{ disabled: !play || pool.ballInHand }} onPress={() => setAngle(normalize(angle - 1))} style={styles.fineButton}><Text style={styles.arrow}>−</Text></Pressable>
        <View style={fit ? styles.aimLabelCompact : styles.aimLabel}><Text style={styles.controlTitle}>FINE AIM</Text><Text style={styles.aimNumber}>{Math.round(angle)}°</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Aim one degree clockwise" disabled={!play || pool.ballInHand} accessibilityState={{ disabled: !play || pool.ballInHand }} onPress={() => setAngle(normalize(angle + 1))} style={styles.fineButton}><Text style={styles.arrow}>+</Text></Pressable>
      </View>
  );
  const powerHead = <View style={fit ? styles.powerHead : styles.powerRow}><Text style={styles.controlTitle}>POWER</Text><Text style={styles.powerValue}>{Math.round(power * 100)}%</Text></View>;
  const powerSlider = (
      <View style={fit ? styles.powerTouchCompact : styles.powerTouch} onLayout={(e) => setPowerWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => play && !pool.ballInHand} onMoveShouldSetResponder={() => play && !pool.ballInHand}
        onResponderTerminationRequest={() => false} onResponderGrant={adjustPower} onResponderMove={adjustPower}
        accessible accessibilityRole="adjustable" accessibilityLabel="Shot power" accessibilityValue={{ min: 2, max: 100, now: Math.round(power * 100) }} accessibilityState={{ disabled: !play || pool.ballInHand }}
        accessibilityActions={[{ name: "increment", label: "Increase power" }, { name: "decrement", label: "Decrease power" }]}
        onAccessibilityAction={(event) => { if (play && !pool.ballInHand) setPower(Math.max(0.02, Math.min(1, power + (event.nativeEvent.actionName === "increment" ? 0.05 : -0.05)))); }}>
        <View style={styles.powerTrack}><View style={[styles.powerFill, { width: `${power * 100}%` }]} /></View>
        <View style={[styles.powerThumb, { left: `${power * 100}%`, marginLeft: -9 }]} />
      </View>
  );
  const shootButton = (
      <Pressable disabled={!canSend} onPress={send} accessibilityRole="button" accessibilityLabel={pool.ballInHand ? "Confirm cue ball placement" : "Shoot cue ball"}
        accessibilityState={{ disabled: !canSend }}
        style={[styles.shoot, fit && styles.shootCompact, (!canSend) && styles.disabled]}>
        <Text style={[styles.shootText, fit && styles.shootTextCompact]}>{frame ? "Shot in motion…" : busy ? "Sending…" : pool.ballInHand ? "Place cue ball" : "Take shot"}</Text>
      </Pressable>
  );
  if (fit) return <View style={styles.container}>
    {side ? <View style={styles.fitRow}>
      <View style={[styles.sideColumn, { width: fit.sideWidth }]}>{turnRow}{playerCards}</View>
      <View style={{ width: fit.tableWidth }}>{tableView}</View>
    </View> : <>
      <View style={styles.players}>{playerCards}</View>
      {turnRow}
      {tableView}
    </>}
    <Text style={styles.info} numberOfLines={3}><Text style={[styles.infoStatus, pool.foul && !frame && styles.foul]} accessibilityLiveRegion="polite">{statusText}</Text>{"  ·  "}{hint}</Text>
    {pockets}
    <View style={styles.controls}>
      <View style={styles.controlRow}>{fineAim}{shootButton}</View>
      <View style={styles.controlRow}>{powerHead}{powerSlider}</View>
    </View>
  </View>;
  return <View style={styles.container}>
    <View style={styles.players}>{playerCards}</View>
    {turnRow}
    {tableView}
    <Text style={[styles.status, pool.foul && !frame && styles.foul]} accessibilityLiveRegion="polite">{statusText}</Text>
    <Text style={styles.instruction}>{hint}</Text>
    {pockets}
    <View style={styles.controls}>
      {fineAim}
      {powerHead}
      {powerSlider}
      {shootButton}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  fitRow: { flexDirection: "row", justifyContent: "center", alignItems: "flex-start", gap: 10 }, sideColumn: { gap: 8 }, sidePlayer: { flex: 0 },
  sideCue: { flexDirection: "column", alignItems: "stretch", gap: 5 }, sideCueArt: { flex: 0 }, sideCueButton: { alignSelf: "flex-start" },
  info: { fontSize: 12, lineHeight: 18, color: "#9FB3A6" }, infoStatus: { color: "#DDE6D9", fontWeight: "600" },
  controlRow: { flexDirection: "row", alignItems: "center", gap: 10 }, fineAimCompact: { flexDirection: "row", alignItems: "center", gap: 6 }, aimLabelCompact: { alignItems: "center", gap: 2, minWidth: 44 },
  shootCompact: { flex: 1, minWidth: 0, paddingHorizontal: 6 }, shootTextCompact: { fontSize: 14, textAlign: "center" },
  powerHead: { width: 52, gap: 2 }, powerTouchCompact: { flex: 1, minWidth: 0, height: 44, justifyContent: "center", marginHorizontal: 9 }, pocketCompact: { minWidth: "30%", minHeight: 40 },
  cueRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 24 }, cueArt: { flex: 1, minWidth: 0 },
  cueButton: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, borderWidth: 1, borderColor: "#84B59B", backgroundColor: "#223C31" }, cueButtonText: { color: "#DDEFE3", fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  container: { gap: 12 }, players: { flexDirection: "row", gap: 8 }, player: { flex: 1, minWidth: 0, padding: 10, gap: 5, borderRadius: 13, borderWidth: 1, borderColor: "#33443F", backgroundColor: "#1B2C27" }, activePlayer: { borderColor: "#84B59B", backgroundColor: "#223C31" }, playerTop: { flexDirection: "row", alignItems: "center", gap: 6 }, playerName: { flex: 1, fontSize: 13, fontWeight: "700", color: "#EBEEE4" }, dot: { width: 6, height: 6, borderRadius: 3 }, group: { fontSize: 9, fontWeight: "700", letterSpacing: 0.6, color: "#B1BEAE" }, ballRow: { flexDirection: "row", flexWrap: "wrap", gap: 3 }, miniBall: { width: 15, height: 15, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 0.5, borderColor: "#C3C1A4" }, miniStripe: { position: "absolute", width: "100%", height: 8 }, miniNumberDisc: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#FAF3DF", alignItems: "center", justifyContent: "center" }, miniNumber: { fontSize: 6, fontWeight: "800", color: "#252A23" }, openHint: { fontSize: 9, color: "#97AEA2" },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 6 }, turnDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#A5D1B5" }, waitingDot: { backgroundColor: "#A79D83" }, turnLabel: { flex: 1, fontSize: 11, color: "#D8DFCF" }, tableLabel: { color: "#A5997D", fontSize: 8, fontWeight: "700", letterSpacing: 1 },
  table: { width: "100%", aspectRatio: 1000 / 1800 }, status: { fontSize: 13, color: "#DDE6D9", lineHeight: 19 }, foul: { color: "#E3B59E" }, instruction: { fontSize: 12, color: "#9FB3A6", lineHeight: 18 }, controls: { padding: 12, borderRadius: 16, backgroundColor: "#1D2C27", gap: 4, borderWidth: 1, borderColor: "#43513A" }, fineAim: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }, fineButton: { width: 48, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#2E4238", borderWidth: 1, borderColor: "#4A5B47" }, arrow: { color: "#E1E7D7", fontSize: 24 }, aimLabel: { alignItems: "center", gap: 2 }, controlTitle: { color: "#A7B8AB", fontSize: 10, fontWeight: "700", letterSpacing: 1 }, aimNumber: { color: "#E7EADD", fontSize: 14, fontWeight: "600" }, powerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, powerValue: { color: "#DFCF9D", fontSize: 12, fontWeight: "700" }, powerTouch: { height: 44, justifyContent: "center", marginHorizontal: 9 }, powerTrack: { height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: "#0E1C16" }, powerFill: { height: 6, backgroundColor: "#C6B580", borderRadius: 3 }, powerThumb: { position: "absolute", width: 18, height: 18, borderRadius: 9, top: 13, backgroundColor: "#E8DDAC", borderWidth: 3, borderColor: "#77866A" }, shoot: { minHeight: 48, justifyContent: "center", alignItems: "center", borderRadius: 12, backgroundColor: "#C9B580", borderWidth: 1, borderColor: "#DFCC91" }, shootText: { color: "#202D22", fontSize: 15, fontWeight: "700" }, disabled: { opacity: 0.4 }, pockets: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, pocket: { minWidth: "45%", flexGrow: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: "#263B31", borderWidth: 1, borderColor: "#476051" }, selectedPocket: { borderColor: "#D7C38B", backgroundColor: "#4A4A2E" }, pocketText: { fontSize: 11, color: "#E0E8DA" },
});
