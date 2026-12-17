import React, { useEffect, useRef, useState, useId } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import Svg, {
  Circle,
  Ellipse,
  Path,
  Text as SvgText,
  G,
  Defs,
  RadialGradient,
  LinearGradient,
  Stop,
} from "react-native-svg";
import { BoardProps, Button, ui } from "./BoardPrimitives";
import { DiceFace } from "./TablePieces";
import { playerColors } from "./catalog";
import { useGameMotion } from "./useGameMotion";
import { JewelFruit, WheelOrnament, GemCard, MineTile } from "./ArcadeGameArt";
import { gamePresentation } from "./gamePresentation";

export { JewelFruit as Fruit } from "./ArcadeGameArt";
const categories = [
  "Ones",
  "Twos",
  "Threes",
  "Fours",
  "Fives",
  "Sixes",
  "Three of a kind",
  "Four of a kind",
  "Full house",
  "Small straight",
  "Large straight",
  "Five of a kind",
  "Chance",
];
const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
export function Wheel({
  roulette,
  last,
  shot,
  onSpinning,
}: {
  roulette: boolean;
  last: number;
  shot: number;
  onSpinning?: (value: boolean) => void;
}) {
  const reduced = useGameMotion();
  const values = roulette
      ? [
          0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
          5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
        ]
      : [0, 10, 20, 30, 0, 40, 20, 60],
    count = values.length;
  const landing = () => {
    const index = roulette ? values.indexOf(last) : last;
    return index < 0 ? 0 : (360 - index * 360 / count) % 360;
  };
  const rotation = useRef(new Animated.Value(landing())).current,
    id = useRef(shot), [spinning, setSpinning] = useState(false),
    brassId = `wheel${useId().replace(/[^a-z0-9]/gi, "")}`;

  useEffect(() => {
    if (reduced || last < 0) {
      id.current = shot;
      rotation.setValue(landing());
      setSpinning(false);
      onSpinning?.(false);
      return;
    }
    if (shot === id.current) return;
    id.current = shot;
    let mounted = true;
    setSpinning(true);
    onSpinning?.(true);
    rotation.stopAnimation((start) => {
      if (!mounted) return;
      const target = start + 1080 + ((landing() - (start % 360) + 360) % 360);
      Animated.timing(rotation, { toValue: target, duration: 2200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (mounted && finished) {
          setSpinning(false);
          onSpinning?.(false);
        }
      });
    });
    return () => { mounted = false; rotation.stopAnimation(); onSpinning?.(false); };
  }, [shot, last, roulette, reduced, rotation, onSpinning]);
  const result = spinning ? "…" : last < 0 ? "PLAY" : roulette ? last : values[last] === 0 ? "BUST" : values[last];
  const enamel = roulette ? ["#226457", "#9E344E", "#20142E"] : ["#A23C48", "#173C5B", "#25563C", "#6F441B", "#194F47", "#63318B", "#4D2671", "#BB8B32"];
  return (
    <View accessibilityLabel={`Wheel result: ${spinning ? "spinning" : result}`} style={{ width: "100%", aspectRatio: 1, maxWidth: 330, alignSelf: "center" }}>
      <Svg width="100%" height="100%" viewBox="0 0 360 360" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Defs>
          <LinearGradient id={brassId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFF4BD" /><Stop offset=".24" stopColor="#C28A32" /><Stop offset=".5" stopColor="#FFE5A2" /><Stop offset=".75" stopColor="#936120" /><Stop offset="1" stopColor="#E4BD6A" />
          </LinearGradient>
        </Defs>
        <Circle cx={180} cy={185} r={173} fill="#08050D" opacity={.65} />
        <Circle cx={180} cy={180} r={171} fill={`url(#${brassId})`} />
        <Circle cx={180} cy={180} r={167} fill="none" stroke="#FFF1BA" strokeWidth={1} />
        <Circle cx={180} cy={180} r={162} fill={roulette ? "#25102E" : "#27150D"} stroke="#70451F" strokeWidth={3} />
        <Circle cx={180} cy={180} r={159} fill="none" stroke="#F5D58B" strokeWidth={2} />
        {Array.from({length:48}, (_,i) => <Circle key={i} cx={180 + Math.sin(i*Math.PI/24)*166} cy={180 + Math.cos(i*Math.PI/24)*166} r={1.3} fill="#FFF1B4" opacity={i % 2 ? .5 : 1} />)}
      </Svg>
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
        transform: [{ rotate: rotation.interpolate({ inputRange: [0, 360], outputRange: ["0deg", "360deg"] }) }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 360 360" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Defs>
            {enamel.map((color,i)=><RadialGradient key={i} id={`${brassId}enamel${i}`} cx="34%" cy="20%" r="95%"><Stop offset="0" stopColor="#FFF0BB" stopOpacity={.32}/><Stop offset=".28" stopColor={color}/><Stop offset="1" stopColor="#120A16"/></RadialGradient>)}
            <LinearGradient id={`${brassId}ornament`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF7C7"/><Stop offset=".3" stopColor="#EEC76A"/><Stop offset=".56" stopColor="#A86E20"/><Stop offset=".7" stopColor="#FFE9A0"/><Stop offset="1" stopColor="#BE8A36"/></LinearGradient>
          </Defs>
          {values.map((n, i) => {
            const a = ((i - 0.5) * Math.PI * 2) / count - Math.PI / 2,
              b = ((i + 0.5) * Math.PI * 2) / count - Math.PI / 2,
              mid = (i * Math.PI * 2) / count - Math.PI / 2,
              r = 157;
            const fill = `url(#${brassId}enamel${roulette ? n === 0 ? 0 : red.includes(n) ? 1 : 2 : i})`;
            return <G key={i}>
              <Path d={`M180 180 L${180 + Math.cos(a) * r} ${180 + Math.sin(a) * r} A${r} ${r} 0 0 1 ${180 + Math.cos(b) * r} ${180 + Math.sin(b) * r} Z`} fill={fill} stroke="#E2BB6F" strokeWidth={roulette ? .9 : 2} />
              {!roulette && <G transform={`translate(${180 + Math.cos(mid)*110},${180 + Math.sin(mid)*110}) rotate(${i*360/count}) scale(.62)`}><WheelOrnament kind={i} fill={`url(#${brassId}ornament)`}/></G>}
              <SvgText x={180 + Math.cos(mid) * (roulette ? 142 : 141)} y={184 + Math.sin(mid) * (roulette ? 142 : 141)} textAnchor="middle" fill="#FFF3CF" fontSize={roulette ? 10 : 11} fontWeight="bold" rotation={(i * 360) / count} origin={`${180 + Math.cos(mid) * (roulette ? 142 : 141)},${180 + Math.sin(mid) * (roulette ? 142 : 141)}`}>
                {!roulette && n === 0 ? "BUST" : n}
              </SvgText>
            </G>;
          })}
          <Circle cx={180} cy={180} r={roulette ? 129 : 75} fill="none" stroke="#D6AC61" strokeWidth={roulette ? 1 : 2} />
          {roulette && Array.from({length:12},(_,i) => <G key={i} transform={`translate(180,180) rotate(${i*30}) translate(0,-100) scale(.52)`}><WheelOrnament kind={i % 2 ? 7 : 6} fill={i % 2 ? "#CA9B5F" : "#D2A0ED"} /></G>)}
        </Svg>
      </Animated.View>
      <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 360 360" style={{ position: "absolute", top: 0, left: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Defs><LinearGradient id={`${brassId}hub`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF4BD"/><Stop offset=".4" stopColor="#C28A32"/><Stop offset=".7" stopColor="#FFE5A2"/><Stop offset="1" stopColor="#936120"/></LinearGradient></Defs>
        <Circle cx={180} cy={180} r={roulette ? 74 : 65} fill={`url(#${brassId}hub)`} stroke="#FFF0B9" strokeWidth={1} />
        <Circle cx={180} cy={180} r={roulette ? 67 : 58} fill={roulette ? "#2D1836" : "#523315"} stroke="#A57437" strokeWidth={2} />
        {roulette ? <G fill="#D6AE68" opacity={.8}>
          <Circle cx={159} cy={150} r={10}/><Circle cx={201} cy={150} r={10}/><Ellipse cx={180} cy={166} rx={31} ry={25}/>
          <Ellipse cx={168} cy={166} rx={7} ry={10} fill="#2D1836" rotation={35} origin="168,166"/><Ellipse cx={192} cy={166} rx={7} ry={10} fill="#2D1836" rotation={-35} origin="192,166"/>
          <Path d="M176 175 184 175 180 180Z" fill="#2D1836"/>
        </G> : <G opacity={.52}>
          {Array.from({length:12}, (_,i)=><Ellipse key={i} cx={180} cy={145} rx={7} ry={14} rotation={i*30} origin="180,180" fill="#D4A343" stroke="#FFDC87" strokeWidth={.5}/>)}
        </G>}
        <SvgText x={180} y={roulette ? 207 : 181} fill="#FFF0C7" textAnchor="middle" fontSize={last < 0 ? 12 : 23} fontWeight="bold" letterSpacing={last < 0 ? 2 : 0}>{result}</SvgText>
        {!roulette && <SvgText x={180} y={201} fill="#F4D690" textAnchor="middle" fontSize={8} letterSpacing={2}>POINTS</SvgText>}
        <Path d="M180 1 192 16 180 42 168 16Z" fill={roulette ? "#AB72D3" : "#F0C15A"} stroke="#FFF0B6" strokeWidth={2} />
        <Path d="M180 4V36M170 16H190" fill="none" stroke="#FFF2BB" strokeWidth={.9} opacity={.7}/>
      </Svg>
    </View>
  );
}
export function ArcadeBoards({ table, uid, busy, onMove }: BoardProps) {
  const s = table.state,
    x = s.extra!,
    key = table.game_key,
    me = table.players.findIndex((p) => p.id === uid),
    active = table.status === "running" && me >= 0 && !busy,
    play = active && me === s.turn;
  const material = gamePresentation(key),
    panel = [ui.panel, { backgroundColor: material.background, borderRadius: 20, padding: 12, borderWidth: 1, borderColor: `${material.trim}66` }],
    hint = [ui.hint, { color: material.muted }],
    heading = [ui.heading, { color: material.text }];
  const [selected, setSelected] = useState(-1),
    [held, setHeld] = useState<number[]>([]),
    [choice, setChoice] = useState(37),
    [wheelSpinning, setWheelSpinning] = useState(false),
    [numberOpen, setNumberOpen] = useState(false),
    [dieSize, setDieSize] = useState(32);
  useEffect(() => setSelected(-1), [table.id, table.version, key, uid]);
  useEffect(
    () => setHeld([]),
    [s.turn, table.id, uid, x.choices.filter((n) => n >= 0).length],
  );
  if (key === "greedy" || key === "roulette")
    return (
      <View style={panel}>
        <Wheel key={table.id} roulette={key === "roulette"} last={x.last} shot={x.shot} onSpinning={setWheelSpinning} />
        <Text style={hint}>Match points only · no wallet winnings</Text>
        {key === "greedy" ? (
          <>
            <Text style={heading}>Unbanked: {x.active} points</Text>
            <Text style={hint}>
              {x.counters
                .map((n, i) => `${table.players[i]?.name}: ${n}/5 rounds`)
                .join(" · ")}
            </Text>
            <View style={ui.row}>
              <Button
                title={wheelSpinning ? "Spinning…" : "Spin wheel"}
                disabled={!play || wheelSpinning}
                onPress={() => onMove({ action: "spin" })}
              />
              <Button
                title={`Bank ${x.active}`}
                disabled={!play || wheelSpinning || x.active <= 0}
                onPress={() => onMove({ action: "bank" })}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={heading}>
              Round {Math.min(10, x.round)}/10 · choose a prediction
            </Text>
            <View style={ui.row}>
              <Button
                title="Red · 2 points"
                selected={choice === 37}
                disabled={!active || wheelSpinning || x.choices[me] !== -1}
                onPress={() => setChoice(37)}
              />
              <Button
                title="Black · 2 points"
                selected={choice === 38}
                disabled={!active || wheelSpinning || x.choices[me] !== -1}
                onPress={() => setChoice(38)}
              />
            </View>
            <Button title={choice < 37 ? `Number ${choice} · 36 points` : "Choose a number · 36 points"}
              selected={choice < 37} disabled={!active || wheelSpinning || x.choices[me] !== -1}
              onPress={() => setNumberOpen(!numberOpen)} />
            {numberOpen && <View style={ui.row}>
              {Array.from({ length: 37 }, (_, n) => (
                <Pressable
                  accessibilityRole="button"
                  key={n}
                  accessibilityLabel={`Predict ${n}`}
                  accessibilityState={{ selected: choice === n, disabled: !active || wheelSpinning || x.choices[me] !== -1 }}
                  disabled={!active || wheelSpinning || x.choices[me] !== -1}
                  onPress={() => { setChoice(n); setNumberOpen(false); }}
                  style={{
                    flexGrow: 1,
                    minWidth: 36,
                    width: "14%",
                    minHeight: 44,
                    borderRadius: 8,
                    backgroundColor:
                      n === 0
                        ? "#355E47"
                        : red.includes(n)
                          ? "#9E344E"
                          : "#21142E",
                    borderWidth: choice === n ? 2 : 1,
                    borderColor: choice === n ? "#FFE6A5" : "#926A87",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={ui.text}>{n}</Text>
                </Pressable>
              ))}
            </View>}
            <Button
              title={
                me >= 0 && x.choices[me] >= 0
                  ? "Prediction locked · waiting"
                  : "Lock prediction"
              }
              disabled={!active || wheelSpinning || x.choices[me] !== -1}
              onPress={() => onMove({ choice })}
            />
            <Text style={hint}>{wheelSpinning ? "Settling the wheel…" : x.history[0]}</Text>
          </>
        )}
      </View>
    );
  if (key === "dice") {
    const rollsUsed = Math.max(0, Math.min(3, x.active + 1));
    const scoreAvailable = (category: number) => play && x.dice.length === 5 && x.choices[me * 13 + category] === -1;
    const chosen = selected >= 0 && scoreAvailable(selected);
    const turnName = table.players[s.turn]?.name || `Player ${s.turn + 1}`;
    return (
      <View style={panel}>
        <View style={{ gap: 8, backgroundColor: material.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: material.trim + "55" }}>
          <View style={[ui.row, { justifyContent: "space-between" }]}>
            <Text style={[heading, { fontSize: 16, flex: 1 }]}>{table.status !== "running" ? "Final scorecard" : busy ? "Saving your move…" : play ? "Your roll, your choice" : `${turnName}'s turn`}</Text>
            <View accessibilityLabel={`${rollsUsed} of 3 rolls used`} style={{ flexDirection: "row", gap: 5 }}>
              {[0, 1, 2].map(i => <View key={i} style={{ width: 20, height: 5, borderRadius: 3, backgroundColor: i < rollsUsed ? material.accent : material.raised }} />)}
            </View>
          </View>
          <Text style={hint}>{rollsUsed}/3 rolls used · {rollsUsed === 3 ? "Choose a score category" : "Keep your best dice, then roll again"}</Text>
        </View>
        <View onLayout={(event) => setDieSize(Math.max(16, Math.min(48, (event.nativeEvent.layout.width - 44) / 5 - 4)))} style={{ backgroundColor: "#0B1A35", padding: 10, borderRadius: 18, borderWidth: 2, borderColor: material.trim, flexDirection: "row", gap: 5 }}>
          {(x.dice.length ? x.dice : [0, 0, 0, 0, 0]).map((n, i) => (
            <Pressable
              accessibilityRole="button"
              key={i}
              accessibilityLabel={`Die ${i + 1}: ${n}${held.includes(i) ? ", held" : ""}`}
              accessibilityHint="Tap to keep this die or release it for the next roll"
              accessibilityState={{ disabled: !play || !n, selected: held.includes(i) }}
              disabled={!play || !n}
              onPress={() => { if (play && n) setHeld(current => current.includes(i) ? current.filter(v => v !== i) : [...current, i]); }}
              style={{ flex: 1, minWidth: 0, minHeight: 64, paddingVertical: 6, gap: 2, backgroundColor: held.includes(i) ? "#BDA36D" : "#F2DFC0", borderWidth: 2, borderColor: held.includes(i) ? "#FFF2B4" : "#9E7E4D", borderRadius: 12, alignItems: "center", justifyContent: "center" }}
            >
              <DiceFace value={n || 0} size={dieSize} />
              <Text maxFontSizeMultiplier={1.4} style={{ color: "#4C371C", fontSize: 8, fontWeight: "800", letterSpacing: .5 }}>{held.includes(i) ? "HELD" : n ? "KEEP" : "READY"}</Text>
            </Pressable>
          ))}
        </View>
        <Button title="Roll dice" disabled={!play || x.active >= 2} onPress={() => { if (play && x.active < 2) onMove({ action: "roll", held }); }} />
        <View style={[ui.inset, { backgroundColor: material.surface, borderWidth: 1, borderColor: material.trim + "55" }]}>
          <Text style={[heading, { fontSize: 15 }]}>{chosen ? categories[selected] : "Choose where to score"}</Text>
          <Text style={hint}>Choose a category below. Locking it saves your score for this turn.</Text>
          <Button title="Lock selected score" disabled={!chosen} onPress={() => { if (chosen) onMove({ action: "score", choice: selected }); }} />
        </View>
        <Text style={heading}>Scorecard</Text>
        <View style={{ gap: 0, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: material.trim + "55" }}>
          <View style={{ flexDirection: "row", padding: 12, gap: 6, backgroundColor: material.raised }}>
            <Text style={[hint, { flex: 1 }]}>CATEGORY</Text>
            {[0, 1].map(p => <Text key={p} numberOfLines={1} style={[hint, { width: 55, textAlign: "right", color: playerColors[p] }]}>{table.players[p]?.id === uid ? "You" : table.players[p]?.name || `Player ${p + 1}`}</Text>)}
          </View>
          {categories.map((name, i) => {
            const available = scoreAvailable(i), picked = selected === i && available;
            return <Pressable accessibilityRole="button" key={name} accessibilityLabel={`Score ${name}`} accessibilityHint="Select this category; use Lock selected score to confirm" accessibilityState={{ disabled: !available, selected: picked }} disabled={!available}
              onPress={() => { if (available) setSelected(i); }}
              style={{ flexDirection: "row", alignItems: "center", minHeight: 48, padding: 12, gap: 6, backgroundColor: picked ? material.raised : i % 2 ? "#22324E" : "#19263E", borderLeftWidth: 3, borderLeftColor: picked ? material.accent : "transparent", borderTopWidth: i === 6 ? 2 : 0, borderTopColor: material.trim + "55" }}>
              <Text style={[ui.text, { flex: 1, color: picked ? material.light : material.text }]}>{name}</Text>
              {[0, 1].map(p => <Text key={p} style={[ui.text, { width: 55, color: playerColors[p], textAlign: "right", fontVariant: ["tabular-nums"] }]}>{x.choices[p * 13 + i] < 0 ? "—" : x.choices[p * 13 + i]}</Text>)}
            </Pressable>;
          })}
          <View style={{ flexDirection: "row", padding: 12, gap: 6, backgroundColor: material.raised }}>
            <Text style={[hint, { flex: 1 }]}>UPPER BONUS · +35 AT 63</Text>
            {[0, 1].map(p => {
              const total = x.choices.slice(p * 13, p * 13 + 6).reduce((sum, value) => sum + Math.max(0, value), 0);
              return <Text key={p} accessibilityLabel={`${table.players[p]?.name || `Player ${p + 1}`} upper section ${total} of 63${total >= 63 ? ", bonus earned" : ""}`} style={[hint, { width: 55, color: total >= 63 ? material.accent : playerColors[p], textAlign: "right" }]}>{total >= 63 ? "+35" : `${total}/63`}</Text>;
            })}
          </View>
        </View>
      </View>
    );
  }
  if (key === "fruit")
    return (
      <View style={panel}>
        <Text style={hint}>
          Moves {x.counters[0]}/15 · {x.counters[1]}/15 · tap fruit, then an
          adjacent match.
        </Text>
        <View style={[ui.grid, { backgroundColor: "#240A1A", borderColor: material.trim, borderWidth: 2, borderRadius: 18, padding: 3 }]}>
          {s.board.map((kind, cell) => {
            const movable = s.legal.some(m=>m.cell===cell||m.target===cell);
            const possible = s.legal.find(
              (m) =>
                (m.cell === selected && m.target === cell) ||
                (m.target === selected && m.cell === cell),
            );
            return (
              <Pressable
                accessibilityRole="button"
                key={cell}
                accessibilityLabel={`Fruit ${kind + 1} row ${Math.floor(cell / 6) + 1} column ${(cell % 6) + 1}`}
                accessibilityHint={possible ? "Swap with the selected fruit" : movable ? "Select this fruit" : undefined}
                accessibilityState={{ disabled: !play || !movable, selected: selected === cell }}
                disabled={!play || !movable}
                onPress={() => {
                  if (!play || !movable) return;
                  if (possible) onMove(possible);
                  else setSelected(selected===cell?-1:cell);
                }}
                style={[
                  ui.cell,
                  {
                    width: "16.6667%",
                    borderRadius: 10, borderWidth: selected === cell ? 2 : 1,
                    borderColor: selected === cell ? "#FFF0AC" : possible ? "#EAB968" : "#A3476744",
                    backgroundColor: selected === cell ? "#843C58" : possible ? "#613046" : (Math.floor(cell / 6) + cell) % 2 ? "#48172D" : "#381022",
                  },
                ]}
              >
                <JewelFruit kind={kind} />
              </Pressable>
            );
          })}
        </View>
        <Button
          title="Show a possible swap"
          disabled={!play || !s.legal.length}
          onPress={() => setSelected(s.legal[0].cell!)}
        />
      </View>
    );
  if (key === "memory")
    return (
      <View style={panel}>
        <Text style={hint}>
          Find twelve pairs. Matched cards stay face up.
        </Text>
        <View style={[ui.grid, { borderColor: material.trim, backgroundColor: material.background, borderWidth: 1, borderRadius: 18, padding: 3 }]}>
          {s.board.map((n, cell) => (
            <Pressable
              accessibilityRole="button"
              key={cell}
              accessibilityLabel={`Memory card ${cell + 1}${n >= 0 ? `, gem ${n + 1}` : ", face down"}`}
              accessibilityState={{ disabled: !play || x.phase === "miss" || x.owners[cell] >= 0 || x.revealed.includes(cell) }}
              disabled={
                !play ||
                x.phase === "miss" ||
                x.owners[cell] >= 0 ||
                x.revealed.includes(cell)
              }
              onPress={() => onMove({ cell })}
              style={[
                ui.cell,
                {
                  width: "25%",
                  borderWidth: 0, backgroundColor: "transparent",
                },
              ]}
            >
              <GemCard kind={n >= 0 ? n : 0} faceUp={n >= 0} matched={x.owners[cell] >= 0} />
            </Pressable>
          ))}
        </View>
        {x.phase === "miss" ? (
          <Button
            title="Continue · turn cards over"
            disabled={!play}
            onPress={() => onMove({ action: "continue" })}
          />
        ) : null}
      </View>
    );
  if (key === "mines")
    return (
      <View style={panel}>
        <Text style={hint}>Safe +1 · mine −3 · ten mines in the field.</Text>
        <View style={[ui.grid, { borderColor: material.trim, backgroundColor: "#09252D", borderWidth: 1, borderRadius: 14, padding: 3 }]}>
          {s.board.map((n, cell) => (
            <Pressable
              accessibilityRole="button"
              key={cell}
              accessibilityLabel={`Mine square ${cell + 1}${n < 0 ? ", hidden" : n === 9 ? ", mine" : `, ${n} adjacent mines`}`}
              accessibilityState={{ disabled: !play || x.owners[cell] >= 0 }}
              disabled={!play || x.owners[cell] >= 0}
              onPress={() => onMove({ cell })}
              style={[
                ui.cell,
                {
                  width: "12.5%",
                  backgroundColor: "transparent", borderWidth: 0,
                },
              ]}
            >
              <MineTile value={n} />
            </Pressable>
          ))}
        </View>
      </View>
    );
  return null;
}
