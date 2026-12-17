import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Timer } from "lucide-react-native";
import { gameInfo, type Table } from "./catalog";
import { gamePlayerColors, gamePresentation } from "./gamePresentation";

export function MatchClock({ table, seconds }: { table: Table; seconds: number }) {
  const palette = gamePresentation(table.game_key);
  const urgent = seconds <= 15;
  if (!Number.isFinite(seconds)) return null;
  const ink = urgent ? "#FFB399" : palette.light;
  return (
    <View
      accessible
      accessibilityLabel={`${seconds} seconds left on the table clock`}
      style={[
        styles.clock,
        { backgroundColor: urgent ? "#492A2F" : palette.surface, borderColor: ink + "40" },
      ]}
    >
      <Timer size={15} color={ink} />
      <Text style={{ color: ink, fontVariant: ["tabular-nums"], fontSize: 15, fontWeight: "700" }}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </Text>
    </View>
  );
}

// Never infer readiness from turn alone. Some games accept simultaneous private actions.
export function matchPrompt(table: Table, me: number) {
  const { game_key: key, state: s } = table,
    x = s.extra;
  if (table.status === "lobby") return "WAITING FOR PLAYERS";
  if (me < 0) return "SPECTATING";
  if (key === "draw") {
    if (x?.phase === "reveal") return "WORD REVEALED";
    if (s.turn === me) return "YOU ARE DRAWING";
    return x?.revealed.includes(me) ? "GUESSED CORRECTLY" : "GUESS THE DRAWING";
  }
  if (key === "spy")
    return (x?.myVote ?? -1) >= 0
      ? "VOTE LOCKED"
      : x?.phase === "vote"
        ? "VOTE FOR THE SPY"
        : "DISCUSS IN VOICE";
  if (key === "roulette") return (x?.choices[me] ?? -1) >= 0 ? "PREDICTION LOCKED" : "LOCK YOUR PREDICTION";
  if (key === "seabattle" && x?.phase === "setup")
    return x.counters[me] ? "FLEET LOCKED" : "PLACE YOUR FLEET";
  if (s.turn !== me) return `${table.players[s.turn]?.name || "Player"}’s turn`;
  if (key === "spades" && x?.phase === "bid") return "PLACE YOUR BID";
  if (key === "memory" && x?.phase === "miss") return "TURN THE CARDS BACK";
  return "YOUR TURN";
}

function seatValue(table: Table, i: number) {
  const { state: s, game_key: key } = table;
  switch (key) {
    case "reversi":
      return s.board.filter((n) => n === i).length;
    case "dots":
      return s.boxes.filter((n) => n === i).length;
    case "mancala":
      return s.board[i === 0 ? 6 : 13];
    case "snakes":
      return s.extra?.positions[i];
    case "checkers":
      return s.board.filter((n) => n >= 0 && n % 2 === i).length;
    case "crazy8":
    case "dominoes":
      return s.handCounts[i] !== undefined ? `${s.handCounts[i]} left` : undefined;
    case "seabattle":
      if(s.extra?.phase==="setup") return s.extra.counters[i] ? "Ready" : undefined;
      return s.extra?.scores[i];
    case "spy":
      return undefined;
    default:
      return s.extra?.scores[i];
  }
}

function seatSymbol(table: Table, index: number) {
  switch (table.game_key) {
    case "tictactoe":
      return index === 0 ? "X" : "O";
    case "dots":
      return index === 0 ? "A" : "B";
    case "chess":
      return index === 0 ? "W" : "B";
    default:
      return String(index + 1);
  }
}

export function MatchHeader({ table, uid, busy }: { table: Table; uid: string; busy: boolean }) {
  const { state: s, game_key: key } = table;
  const m = gamePresentation(key),
    colors = gamePlayerColors(key),
    seats = gameInfo(key).seats;
  const me = table.players.findIndex((p) => p.id === uid);
  const running = table.status === "running";
  // These tables include custom scoreboards alongside their shot or dice controls.
  if (running && ["pool", "carrom", "ludo"].includes(key)) return null;
  const together = key === "roulette" || key === "spy" || (key === "seabattle" && s.extra?.phase === "setup");
  const prompt = matchPrompt(table, me);
  const hint =
    running && s.turn === me && !busy
      ? (
          {
            connect4: "Tap a column to drop a disc",
            reversi: "Choose a marked square",
            dots: "Tap an edge to close a box",
            tictactoe: `Place your ${seatSymbol(table, me)}`,
            chess: s.check ? "Check · protect your king" : me === 0 ? "Playing white" : "Playing black",
            greedy: s.extra?.active ? "Spin again or bank your points" : "Spin to earn points",
            snakes: "You need an exact roll to finish",
            dominoes: "Match either end",
            crazy8: "Match the suit or rank",
          } as Partial<Record<Table["game_key"], string>>
        )[key]
      : null;
  return (
    <View style={styles.group}>
      <View style={styles.strip}>
        <View
          style={[
            styles.indicator,
            { backgroundColor: running && me >= 0 && (together || me === s.turn) ? m.accent : m.muted },
          ]}
        />
        <Text numberOfLines={1} accessibilityLiveRegion="polite" style={[styles.turn, { color: m.light }]}>
          {prompt}
        </Text>
        {hint ? <Text style={[styles.hint, { color: m.muted }]}>{hint}</Text> : null}
      </View>
      {running && key === "jackaroo" ? null : (
        <View style={styles.roster}>
          {Array.from({ length: seats }, (_, i) => {
            const p = table.players[i],
              current = running && s.turn === i && !together,
              compact = running && seats > 2;
            const value = running ? seatValue(table, i) : null;
            const color = colors[i % colors.length];
            const darkChip = ["#29323B", "#783126"].includes(color);
            return (
              <View
                key={i}
                style={[
                  styles.seat,
                  {
                    backgroundColor: current ? m.surface : m.raised,
                    borderColor: current ? m.accent : m.light + "26",
                  },
                  compact && styles.compact,
                ]}
              >
                {!compact ? (
                  <View
                    style={[
                      styles.chip,
                      {
                        backgroundColor: p ? color : m.background,
                        borderColor: darkChip ? m.light + "A0" : "#FFFFFF38",
                      },
                    ]}
                  >
                    <Text style={[styles.symbol, { color: !p ? m.muted : darkChip ? "#FFFFFF" : "#131820" }]}>
                      {p ? seatSymbol(table, i) : "+"}
                    </Text>
                  </View>
                ) : null}
                <Text
                  style={[styles.name, { color: p ? m.text : m.muted }, compact && styles.compactName]}
                  numberOfLines={1}
                >
                  {p ? (p.id === uid ? "You" : p.name) : `Seat ${i + 1} · open`}
                </Text>
                {value != null ? <Text style={[styles.value, { color: m.light }]}>{value}</Text> : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 9 },
  strip: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", minHeight: 20 },
  indicator: { width: 7, height: 7, borderRadius: 4 },
  turn: { fontSize: 12, letterSpacing: 1, fontWeight: "800", flexShrink: 1, textTransform: "uppercase" },
  hint: { fontSize: 12, lineHeight: 17, marginLeft: "auto", flexShrink: 1 },
  clock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    minHeight: 35,
  },
  roster: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  seat: {
    flexDirection: "row",
    flexBasis: "47%",
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  compact: { flexBasis: "21%", paddingHorizontal: 4, flexDirection: "column", gap: 3 },
  chip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  symbol: { fontWeight: "800", fontSize: 13 },
  name: { flex: 1, fontSize: 14, fontWeight: "600" },
  compactName: { flex: 0, fontSize: 13, maxWidth: "100%" },
  value: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
