import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { GameMove, Table } from "./catalog";
import { ChessPiece } from "./ChessPiece";
import { ClassicBoardMaterial } from "./ClassicBoardMaterial";
import { chessLastMove, chessMaterial, chessMoveRows, chessStatus } from "./chessView";
import { gamePresentation } from "./gamePresentation";

const PROMOTIONS = { q: "queen", r: "rook", b: "bishop", n: "knight" } as const;

/**
 * The chess table: board, both players' bars with captured pieces, the
 * promotion choice, a status line and the latest moves. It holds no state, so
 * every view of a position can be drawn and checked from its props alone.
 */
export const ChessBoard = memo(function ChessBoard({
  table,
  seat,
  play,
  busy,
  selected,
  promotion,
  onSelect,
  onPromotion,
  onMove,
}: {
  table: Table;
  /** The viewer's seat: 0 white, 1 black, -1 for a spectator. */
  seat: number;
  /** True only while the viewer may move. */
  play: boolean;
  busy: boolean;
  selected: string | null;
  promotion: string;
  onSelect: (square: string | null) => void;
  onPromotion: (piece: string) => void;
  onMove: (move: GameMove) => void;
}) {
  const { state: s } = table,
    material = gamePresentation("chess"),
    running = table.status === "running";
  // Black sees the board from Black's side; spectators see it from White's.
  const order = Array.from({ length: 64 }, (_, i) => (seat === 1 ? 63 - i : i));
  const last = chessLastMove(s),
    balance = chessMaterial(s.chessBoard),
    bottom = seat === 1 ? 1 : 0;
  // Each player's bar sits on their side of the board and shows what they have captured.
  const bar = (who: number) => {
    const taken = balance.lost[who === 0 ? "b" : "w"],
      lead = who === 0 ? balance.lead : -balance.lead,
      side = who === 0 ? "White" : "Black",
      name = seat === who ? "You" : table.players[who]?.name || "Player";
    return (
      <View
        accessible
        accessibilityLabel={`${side}, ${name}. Captured ${taken.length} ${taken.length === 1 ? "piece" : "pieces"}${lead > 0 ? `, ahead by ${lead}` : ""}`}
        style={c.bar}
      >
        <View style={c.side}><ChessPiece piece={who === 0 ? "wp" : "bp"} /></View>
        <Text numberOfLines={1} style={[c.name, { color: running && s.turn === who ? material.light : material.muted }]}>
          {side} · {name}
        </Text>
        <View style={c.taken}>
          {taken.length > 0 && <View style={c.tray}>
            {taken.map((type, i) => (
              <View key={i} style={[c.takenPiece, i > 0 && { marginLeft: taken.length > 9 ? -10 : -7 }]}>
                <ChessPiece piece={(who === 0 ? "b" : "w") + type} />
              </View>
            ))}
          </View>}
          {lead > 0 && <Text style={[c.lead, { color: material.light }]}>+{lead}</Text>}
        </View>
      </View>
    );
  };
  return (
    <View>
      {bar(1 - bottom)}
      <View style={[c.rail, { backgroundColor: material.raised, borderColor: material.trim }]}><View style={c.board}>
        <ClassicBoardMaterial game="chess" />
        {order.map((i, displayIndex) => {
          const square = "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)),
            piece = s.chessBoard?.[i],
            legal = s.legal.some((m) => m.from === selected && m.to === square),
            picked = selected === square,
            movable = s.legal.some((m) => m.from === square),
            actionable = play && (movable || legal),
            checked = s.check && piece === (s.turn === 0 ? "wk" : "bk"),
            moved = square === last.from || square === last.to,
            coordInk = (Math.floor(i / 8) + (i % 8)) % 2 ? "#F2E4C6" : "#62482D";
          return (
            <Pressable
              key={square}
              accessibilityRole="button"
              accessibilityLabel={`${square} ${piece || "empty"}${checked ? ", in check" : ""}${moved ? ", last move" : ""}${legal ? ", legal destination" : ""}`}
              accessibilityHint={legal ? "Move here" : movable ? "Select this piece" : undefined}
              accessibilityState={{ disabled: !actionable, selected: picked }}
              disabled={!actionable}
              onPress={() => {
                if (!actionable) return;
                if (legal) {
                  const candidates = s.legal.filter((m) => m.from === selected && m.to === square);
                  onMove(candidates.find((m) => m.promotion === promotion) || candidates[0]);
                } else onSelect(picked ? null : square);
              }}
              style={[
                c.square,
                moved && c.moved,
                picked && c.picked,
                checked && c.checked,
              ]}
            >
              {piece ? <ChessPiece piece={piece} /> : null}
              {legal ? <View style={piece ? c.capture : c.dot} /> : null}
              {displayIndex % 8 === 0 && <Text style={[c.coord, { top: 2, left: 2, color: coordInk }]}>{square[1]}</Text>}
              {displayIndex >= 56 && <Text style={[c.coord, { bottom: 1, right: 3, color: coordInk }]}>{square[0]}</Text>}
            </Pressable>
          );
        })}
      </View></View>
      {bar(bottom)}
      {s.legal.some((move) => move.promotion) && <View style={c.promotion}>
        <Text style={[c.hint, { color: material.muted }]}>Promote</Text>
        {(Object.keys(PROMOTIONS) as (keyof typeof PROMOTIONS)[]).map((p) => (
          <Pressable
            key={p}
            accessibilityRole="button"
            accessibilityLabel={`Promote to ${PROMOTIONS[p]}`}
            accessibilityState={{ selected: promotion === p, disabled: !play }}
            disabled={!play}
            onPress={() => play && onPromotion(p)}
            style={[c.choice, { backgroundColor: material.surface, borderColor: material.trim }, promotion === p && { backgroundColor: material.raised, borderColor: material.accent, borderWidth: 2 }]}
          >
            <View style={c.choicePiece}>
              <ChessPiece piece={(seat === 1 ? "b" : "w") + p} />
            </View>
          </Pressable>
        ))}
      </View>}
      <Text accessibilityLiveRegion="polite" style={[c.status, { color: material.light }, running && s.check && c.alarm]}>
        {chessStatus({ running, busy, myTurn: play, turn: s.turn, check: s.check, selected, result: s.result, winners: s.winners })}
      </Text>
      {!!s.moves.length && <View style={[c.history, { backgroundColor: material.surface }]}>
        {chessMoveRows(s.moves).map((row) => (
          <Text key={row.number} style={[c.move, { color: material.muted }]}>
            {row.number}. <Text style={row.last === "white" ? [c.latest, { color: material.light }] : undefined}>{row.white}</Text>
            {row.black ? " " : ""}
            {row.black ? <Text style={row.last === "black" ? [c.latest, { color: material.light }] : undefined}>{row.black}</Text> : null}
          </Text>
        ))}
      </View>}
    </View>
  );
});

const c = StyleSheet.create({
  rail: {
    borderRadius: 17,
    borderWidth: 2,
    padding: 7,
    shadowColor: "#000000",
    shadowOpacity: 0.38,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 8,
    elevation: 5,
  },
  board: {
    position: "relative",
    flexDirection: "row",
    flexWrap: "wrap",
    overflow: "hidden",
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "#E4C69A",
  },
  square: {
    width: "12.5%",
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
    borderColor: "#2E190D12",
    borderWidth: 0.3,
  },
  moved: { backgroundColor: "#F2CF4F70" },
  picked: { backgroundColor: "#F0B93AC4" },
  checked: { backgroundColor: "#D9443CC8" },
  coord: { position: "absolute", fontSize: 9, fontWeight: "700" },
  dot: {
    position: "absolute",
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: "#FFE7B0D9",
    borderWidth: 1.5,
    borderColor: "#6E4E28",
  },
  capture: {
    position: "absolute",
    width: "94%",
    height: "94%",
    borderWidth: 3,
    borderColor: "#FF7A5C",
    borderRadius: 100,
    backgroundColor: "transparent",
  },
  bar: { flexDirection: "row", alignItems: "center", height: 30, paddingHorizontal: 4, gap: 5 },
  side: { width: 20, height: 20 },
  name: { flexShrink: 1, fontSize: 13, fontWeight: "700" },
  taken: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", minWidth: 0 },
  // A pale tray keeps captured dark pieces visible on the dark page.
  tray: { flexDirection: "row", alignItems: "center", height: 26, paddingHorizontal: 5, borderRadius: 9, backgroundColor: "#E9DBBE3D" },
  takenPiece: { width: 22, height: 22 },
  lead: { marginLeft: 6, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  promotion: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 6, alignItems: "center" },
  choice: {
    minWidth: 42,
    minHeight: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 7,
    borderWidth: 1,
  },
  choicePiece: { width: 32, height: 32 },
  hint: { fontSize: 12, lineHeight: 19 },
  status: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  alarm: { color: "#FFB399", fontWeight: "700" },
  history: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, paddingVertical: 10, marginTop: 8, borderRadius: 12, columnGap: 14, rowGap: 6 },
  move: { fontSize: 13, fontWeight: "600" },
  latest: { fontWeight: "800" },
});
