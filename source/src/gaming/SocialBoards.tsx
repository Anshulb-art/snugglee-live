import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { resampleStroke } from "./drawingPaths";
import type { Point, Stroke } from "../../shared/game-types";
import { BoardProps, Button, ui } from "./BoardPrimitives";
import { gamePresentation } from "./gamePresentation";
import { ParchmentSurface, PrivateRoleSeal, socialStyles as styles } from "./SocialBoardArt";
const colours = [
  "#263A37",
  "#B84343",
  "#3A73A5",
  "#488662",
  "#C19D46",
  "#855BA2",
];
export function SocialBoards({ table, uid, busy, onMove }: BoardProps) {
  const palette = gamePresentation(table.game_key),
    tableStyle = [styles.table, { backgroundColor: palette.background, borderColor: palette.trim }],
    sectionStyle = [styles.section, { backgroundColor: palette.surface, borderColor: palette.trim + "55" }],
    bodyStyle = [styles.body, { color: palette.text }],
    hintStyle = [styles.caption, { color: palette.muted }],
    inputStyle = [styles.input, { backgroundColor: palette.dark, color: palette.text, borderColor: palette.trim + "66" }];
  const x = table.state.extra!,
    me = table.players.findIndex((p) => p.id === uid),
    drawer = me === table.state.turn,
    seated = me >= 0,
    active = table.status === "running" && !busy;
  const [text, setText] = useState(""),
    [reveal, setReveal] = useState(false),
    [colour, setColour] = useState(colours[0]),
    [width, setWidth] = useState(8),
    [size, setSize] = useState(320),
    [line, setLine] = useState<Point[]>([]),
    [pending, setPending] = useState(false),
    [now, setNow] = useState(Date.now());
  const points = useRef<Point[]>([]), pendingStroke = useRef<Point[] | null>(null), wasBusy = useRef(false);
  useEffect(() => {
    if (!pendingStroke.current) return;
    if (busy) wasBusy.current = true;
    const acknowledged = x.strokes.some((stroke) =>
      stroke.points.length === pendingStroke.current!.length &&
      stroke.points.every((p, i) => p[0] === pendingStroke.current![i][0] && p[1] === pendingStroke.current![i][1]));
    if (acknowledged || (wasBusy.current && !busy)) {
      pendingStroke.current = null;
      wasBusy.current = false;
      setPending(false);
      setLine([]);
    }
  }, [x.strokes, busy]);
  useEffect(() => {
    const tick = () => setNow(Date.now() + (table.clockOffset || 0));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [table.clockOffset]);
  useEffect(() => {
    setText("");
    setLine([]);
    setReveal(false);
    points.current = [];
    pendingStroke.current = null;
    wasBusy.current = false;
    setPending(false);
  }, [table.id, x.round, uid]);
  const canDraw = active && !pending && drawer && x.phase === "draw" && now < x.deadline && x.strokes.length < 80;
  const point = (e: {
    nativeEvent: { locationX: number; locationY: number };
  }): Point => [
    Math.round(
      Math.max(0, Math.min(1000, (e.nativeEvent.locationX / size) * 1000)),
    ),
    Math.round(
      Math.max(0, Math.min(1000, (e.nativeEvent.locationY / size) * 1000)),
    ),
  ];
  const submit = () => {
    if (!active || !seated || !text.trim() || (table.game_key === "draw" && (drawer || x.phase !== "draw" || now >= x.deadline))) return;
    onMove({ action: "guess", text });
    setText("");
  };
  if (table.game_key === "spy")
    return (
      <View style={tableStyle}>
        <View style={styles.top}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.eyebrow, { color: palette.accent }]}>THE PRIVATE CLUB</Text>
            <Text style={[styles.heading, { color: palette.text }]}>Who’s the Spy?</Text>
          </View>
          <View style={[styles.clock, { borderColor: palette.trim + "66", backgroundColor: palette.surface }]}>
            <Text style={[styles.caption, { color: palette.light, fontWeight: "700" }]}>{Math.max(0, Math.ceil((x.deadline - now) / 1000))}s</Text>
          </View>
        </View>
        <View style={[styles.roleCard, { backgroundColor: palette.surface, borderColor: palette.trim }]}>
          <PrivateRoleSeal accent={palette.accent} trim={palette.trim} />
          <Text style={[styles.eyebrow, { color: palette.accent }]}>{seated ? "YOUR PRIVATE ROLE" : "WATCHING THE TABLE"}</Text>
          <Text style={[styles.roleTitle, { color: palette.light }]}>
            {seated ? reveal ? x.role || "Waiting for role" : "For your eyes only" : "Every player has a secret"}
          </Text>
          {seated && reveal && x.word ? (
            <View style={{ gap: 3, alignItems: "center" }}>
              <Text style={[styles.eyebrow, { color: palette.muted }]}>THE LOCATION</Text>
              <Text style={[styles.heading, { color: palette.light, textAlign: "center" }]}>{x.word}</Text>
            </View>
          ) : null}
          {seated && reveal && x.role === "Spy" ? (
            <Text style={[styles.roleText, { color: palette.muted }]}>
              Listen to the questions. Find the location without being discovered.
            </Text>
          ) : seated && !reveal ? <Text style={[styles.roleText, { color: palette.muted }]}>Reveal your card privately, then hide it before the discussion.</Text> : null}
          {seated ? (
            <Button title={reveal ? "Hide role" : "Reveal my role"} onPress={() => setReveal(!reveal)} />
          ) : null}
        </View>
        <View style={sectionStyle}>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>{x.phase === "vote" ? "THE VOTE" : "AT THE TABLE"}</Text>
          <Text style={bodyStyle}>
            {x.phase === "vote" ? "Voting is open. Each vote is final." : "Ask questions in the voice room. Do not say the location aloud."}
          </Text>
          <Text style={hintStyle}>Votes cast · {x.counters.filter(Boolean).length}/{table.players.length}</Text>
        </View>
        {seated && x.myVote! < 0 ? (
          <View style={sectionStyle}>
            <Text style={[styles.heading, { color: palette.text }]}>Who is the spy?</Text>
            {table.players.map((p, i) => i !== me ? (
              <Button key={p.id} title={`Vote ${p.name}`} disabled={!active || now < x.deadline - 150000}
                onPress={() => onMove({ action: "vote", target: i })} />
            ) : null)}
          </View>
        ) : <Text style={hintStyle}>{seated ? "Your vote is locked. Waiting for the others." : "Roles and votes stay private."}</Text>}
        {seated && table.status === "running" && now >= x.deadline ? (
          <View style={sectionStyle}>
            <Text style={bodyStyle}>Time is up. Anyone who has not voted sits this one out.</Text>
            <Button title="Count the votes" disabled={!active} onPress={() => onMove({ action: "tally" })} />
          </View>
        ) : null}
        {seated && reveal && x.role === "Spy" && x.phase === "discuss" ? (
          <View style={sectionStyle}>
            <TextInput style={inputStyle} accessibilityLabel="Spy location guess" placeholder="Your one location guess"
              placeholderTextColor={palette.muted} value={text} onChangeText={setText} maxLength={50} editable={active}
              returnKeyType="send" onSubmitEditing={submit} />
            <Button title="Guess location · final answer" disabled={!active || !text.trim()} onPress={submit} />
          </View>
        ) : null}
        {x.spy !== undefined ? <Text style={bodyStyle}>Spy: {table.players[x.spy]?.name} · {x.word}</Text> : null}
      </View>
    );
  return (
    <View style={tableStyle}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.eyebrow, { color: palette.accent }]}>THE DRAWING ROOM</Text>
          <Text style={[styles.heading, { color: palette.text }]}>Round {x.round}/8</Text>
        </View>
        <View style={[styles.clock, { borderColor: palette.trim + "66", backgroundColor: palette.surface }]}>
          <Text style={[styles.caption, { color: palette.light, fontWeight: "700" }]}>{Math.max(0, Math.ceil((x.deadline - now) / 1000))}s</Text>
        </View>
      </View>
      <View style={[styles.word, { backgroundColor: palette.surface, borderColor: palette.trim + "66" }]}>
        <Text style={[styles.eyebrow, { color: palette.accent }]}>{drawer ? "YOUR SECRET WORD" : x.phase === "reveal" ? "THE WORD WAS" : "GUESS THE WORD"}</Text>
        <Text style={[styles.heading, { color: palette.light, letterSpacing: drawer || x.phase === "reveal" ? 0 : 3 }]}>
          {x.word || x.mask || "Waiting for the drawer"}
        </Text>
        <Text style={hintStyle}>
          {drawer ? "Draw it without letters. Only you can see the word." : `${table.players[table.state.turn]?.name} is drawing.`}
        </Text>
      </View>
      <View style={[styles.canvasFrame, { backgroundColor: palette.raised, borderColor: palette.trim }]}>
      <View
        style={styles.canvas}
        onLayout={(e) => setSize(e.nativeEvent.layout.width)}
        accessibilityLabel="Drawing canvas"
        onStartShouldSetResponder={() => canDraw}
        onMoveShouldSetResponder={() => canDraw}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          points.current = [point(e)];
          setLine([...points.current]);
        }}
        onResponderMove={(e) => {
          if (!canDraw) return;
          // Keep a bounded preview without cutting off the user's gesture.
          if (points.current.length >= 512) points.current = resampleStroke(points.current, 256);
          const p = point(e),
            last = points.current.at(-1);
          if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 5) {
            points.current.push(p);
            setLine([...points.current]);
          }
        }}
        onResponderRelease={() => {
          if (!canDraw) { points.current = []; setLine([]); return; }
          const stroke = resampleStroke(points.current);
          if (stroke.length === 1)
            stroke.push([Math.min(1000, stroke[0][0] + 1), stroke[0][1]]);
          if (stroke.length > 1) {
            pendingStroke.current = stroke;
            setPending(true);
            setLine(stroke);
            onMove({ action: "stroke", points: stroke, colour, width });
          }
          points.current = [];
        }}
        onResponderTerminate={() => {
          points.current = [];
          setLine([]);
        }}
      >
        <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1000 1000">
          <ParchmentSurface />
          <SavedDrawing strokes={x.strokes} />
          <Polyline
            points={line.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke={colour}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
      </View>
      {drawer && x.phase === "draw" ? (
        <View style={[styles.tools, { backgroundColor: palette.surface, borderColor: palette.trim + "55" }]}>
          <View style={styles.colourRow}>
            {colours.map((c, i) => (
              <Pressable key={c} accessibilityRole="button" accessibilityLabel={`${["Ink", "Red", "Blue", "Green", "Gold", "Violet"][i]} brush`}
                accessibilityState={{ selected: colour === c, disabled: pending }} disabled={pending}
                onPress={() => setColour(c)} style={[styles.swatchButton, { backgroundColor: colour === c ? palette.raised : "transparent" }]}>
                <View style={[styles.swatch, { backgroundColor: c, borderColor: colour === c ? palette.light : palette.trim + "66" }]}>
                  {colour === c && <Text style={{ color: "#FFFFFF", fontSize: 16, lineHeight: 20 }}>✓</Text>}
                </View>
              </Pressable>
            ))}
          </View>
          <View style={[ui.row, { justifyContent: "space-between" }]}>
            <View style={[ui.row, { gap: 2 }]}>
              {[4, 8, 14].map((w, i) => (
                <Pressable key={w} accessibilityRole="button" accessibilityLabel={`${["Fine", "Medium", "Broad"][i]} brush`}
                  accessibilityState={{ selected: width === w, disabled: pending }} disabled={pending}
                  onPress={() => setWidth(w)} style={[styles.brush, { backgroundColor: width === w ? palette.raised : palette.dark, borderColor: width === w ? palette.accent : palette.trim + "44" }]}>
                  <View style={{ width: w + 3, height: w + 3, borderRadius: 12, backgroundColor: palette.light }} />
                </Pressable>
              ))}
            </View>
            <Button title="Clear" disabled={!active || pending || x.counters[me] >= 8 || !x.strokes.length}
              onPress={() => onMove({ action: "clear" })} />
          </View>
          <Text style={hintStyle}>{pending ? "Saving stroke…" : x.strokes.length >= 80 ? "Canvas is full. Clear it to continue." : "Draw directly on the canvas. Lift your finger to share each stroke."}</Text>
        </View>
      ) : null}
      {!drawer && seated && x.phase === "draw" && !x.revealed.includes(me) ? (
        <View style={sectionStyle}>
          <TextInput
            accessibilityLabel="Drawing guess"
            style={inputStyle}
            placeholder="Type your guess…"
            placeholderTextColor={palette.muted}
            maxLength={50}
            value={text}
            onChangeText={setText}
            editable={active && now < x.deadline}
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button
            title="Send guess"
            disabled={!active || !text.trim() || now >= x.deadline}
            onPress={submit}
          />
        </View>
      ) : null}
      {x.guesses.length > 0 && <View style={[styles.guesses, { backgroundColor: palette.surface, borderColor: palette.trim + "55" }]}><Text style={[styles.eyebrow, { color: palette.accent }]}>AT THE TABLE</Text>
        {x.guesses.slice(-5).map((g, i) => (
          <Text key={i} style={bodyStyle}>
            {table.players[g.player]?.name}: {g.text}
          </Text>
        ))}
      </View>}
      {seated && x.phase === "draw" && (drawer || now >= x.deadline) ? (
        <Button
          title="Reveal word · end round"
          disabled={!active}
          onPress={() => onMove({ action: "end" })}
        />
      ) : null}
      {seated && table.status === "running" && x.phase === "reveal" ? (
        // The drawer continues at once. Everyone else can a few seconds later,
        // so a drawer who has left cannot hold up the table.
        drawer || now >= x.deadline ? (
          <Button
            title="Next drawing round"
            disabled={!active}
            onPress={() => onMove({ action: "next" })}
          />
        ) : (
          <Text style={hintStyle}>
            {table.players[table.state.turn]?.name} starts the next round. You can continue in {Math.max(1, Math.ceil((x.deadline - now) / 1000))}s.
          </Text>
        )
      ) : null}
    </View>
  );
}

// A moving finger only updates its preview; completed paths do not rerender.
const SavedDrawing = React.memo(function SavedDrawing({ strokes }: { strokes: Stroke[] }) {
  return <>{strokes.map((stroke, i) => <Polyline key={i} points={stroke.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={stroke.colour} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />)}</>;
});
