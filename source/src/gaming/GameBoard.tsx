import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { cardName, Table, GameMove } from "./catalog";
import { ClassicBoardMaterial, ClassicMark, BrassDot } from "./ClassicBoardMaterial";
import { gamePresentation, gamePlayerColors } from "./gamePresentation";
import { BoardDisc } from "./TablePieces";
import { ChessPiece } from "./ChessPiece";
import { JackarooTable } from "./JackarooTable";
import { PlayingCard } from "./PlayingCard";
import { ExpandedBoard } from "./ExpandedBoard";
export const GameBoard = React.memo(function GameBoard({
  table,
  availableHeight,
  uid,
  busy,
  onMove,
}: {
  table: Table;
  availableHeight?: number;
  uid: string;
  busy: boolean;
  onMove: (move: GameMove) => void;
}) {
  const { state: s, game_key: key } = table,
    material = gamePresentation(key),
    colors = gamePlayerColors(key),
    seat = table.players.findIndex((p) => p.id === uid),
    play = table.status === "running" && seat === s.turn && !busy;
  const [selected, setSelected] = useState<string | null>(null),
    [promotion, setPromotion] = useState("q"),
    [card, setCard] = useState<number | null>(null),
    [marble, setMarble] = useState<number | null>(null);
  useEffect(() => {
    setSelected(null);
    setPromotion("q");
    setCard(null);
    setMarble(null);
  }, [table.id, table.version, uid]);
  const send = (move: GameMove) => {
    if (play) onMove(move);
  };
  if (s.extra)
    return (
      <ExpandedBoard availableHeight={availableHeight} key={`${table.id}:${uid}`} table={table} uid={uid} busy={busy} onMove={onMove} />
    );
  if (key === "chess") {
    const order = Array.from({ length: 64 }, (_, i) =>
      seat === 1 ? 63 - i : i,
    );
    return (
      <View>
        <View style={[b.boardRail, { backgroundColor: material.raised, borderColor: material.trim }]}><View style={b.chess}>
          <ClassicBoardMaterial game={key} />
          {order.map((i, displayIndex) => {
            const square = "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)),
              piece = s.chessBoard?.[i],
              legal = s.legal.some(
                (m) => m.from === selected && m.to === square,
              ),
              picked = selected === square,
              movable = s.legal.some((m) => m.from === square),
              actionable = play && (movable || legal),
              checked = s.check && piece === (s.turn === 0 ? "wk" : "bk"),
              coordInk = (Math.floor(i / 8) + (i % 8)) % 2 ? "#F2E4C6" : "#62482D";
            return (
              <Pressable
                key={square}
                accessibilityRole="button"
                accessibilityLabel={`${square} ${piece || "empty"}${checked ? ", in check" : ""}${legal ? ", legal destination" : ""}`}
                accessibilityHint={legal ? "Move here" : movable ? "Select this piece" : undefined}
                accessibilityState={{ disabled: !actionable, selected: picked }}
                disabled={!actionable}
                onPress={() => {
                  if (!actionable) return;
                  if (legal) {
                    const candidates = s.legal.filter(
                      (m) => m.from === selected && m.to === square,
                    );
                    send(
                      candidates.find((m) => m.promotion === promotion) ||
                        candidates[0],
                    );
                  } else
                    setSelected(picked ? null : square);
                }}
                style={[
                  b.square,
                  {
                    backgroundColor: "transparent",
                    borderColor: "#2E190D12",
                    borderWidth: 0.3,
                  },
                  picked && { backgroundColor: "#DAB25B88" },
                  checked && { backgroundColor: "#BF504AA0" },
                ]}
              >
                {piece ? <ChessPiece piece={piece} /> : null}
                {legal ? <View style={[b.dot, piece && b.capture]} /> : null}
                {displayIndex % 8 === 0 && <Text style={[b.coord, { top: 2, bottom: undefined, color: coordInk }]}>{square[1]}</Text>}
                {displayIndex >= 56 && <Text style={[b.coord, { left: undefined, right: 3, color: coordInk }]}>{square[0]}</Text>}

              </Pressable>
            );
          })}
        </View></View>
        {s.legal.some((move) => move.promotion) && <View style={b.row}>
          <Text style={b.hint}>Promotion</Text>
          {["q", "r", "b", "n"].map((p) => (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityLabel={`Promote to ${{ q: "queen", r: "rook", b: "bishop", n: "knight" }[p]}`}
              accessibilityState={{ selected: promotion === p, disabled: !play }}
              disabled={!play}
              onPress={() => play && setPromotion(p)}
              style={[b.pill, { backgroundColor: material.surface, borderColor: material.trim }, promotion === p && { backgroundColor: material.raised, borderColor: material.accent }]}
            >
              <View style={{ width: 30, height: 34 }}>
                <ChessPiece piece={(seat === 1 ? "b" : "w") + p} />
              </View>
            </Pressable>
          ))}
        </View>}
        <Text accessibilityLiveRegion="polite" style={[b.hint, { marginTop: 10, color: material.light }]}>
          {table.status !== "running" ? "Final position" : busy ? "Updating the board…"
            : play ? selected ? `Selected ${selected} · choose a highlighted square` : "Tap a piece, then a highlighted square"
            : `${s.turn === 0 ? "White" : "Black"} ${s.check ? "is in check" : "to move"}`}
        </Text>
        {!!s.moves.length && <View style={[b.history,{backgroundColor:material.surface}]}>
          {s.moves.slice(-6).map((move,i) => {
            const index = Math.max(0, s.moves.length - 6) + i;
            return <Text key={index} style={{color:index===s.moves.length-1 ? material.light : material.muted,fontSize:13,fontWeight:"600"}}>
              {index%2===0 ? `${1+index/2}. ` : ""}{move}
            </Text>
          })}
        </View>}
      </View>
    );
  }
  if (key === "jackaroo") {
    const options = s.legal.filter(
      (m) => m.card === card && (marble === null || m.marble === marble),
    );
    const describe = (m: GameMove) =>
      m.target !== undefined
        ? `Swap ${(m.marble! % 4) + 1} ↔ seat ${Math.floor(m.target / 4) + 1}, marble ${(m.target % 4) + 1}`
        : m.steps === 0
          ? `Launch marble ${(m.marble! % 4) + 1}`
          : m.split && m.split < 7
            ? `Marble ${(m.marble! % 4) + 1}: ${m.split} · marble ${(m.second! % 4) + 1}: ${7 - m.split}`
            : `Marble ${(m.marble! % 4) + 1}: ${m.steps === -4 ? "back 4" : "forward " + (m.split || m.steps)}`;
    return (
      <View>
        <JackarooTable
          table={table}
          selectedCard={card}
          selectedMarble={marble}
          enabled={play}
          onMarble={setMarble}
        />
        <Text style={b.hint}>
          {seat < 0
            ? "Spectating · hands remain private"
            : play
              ? "Your hand · choose a card, then a legal move"
              : "Your hand · waiting for your turn"}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[b.row, { flexWrap: "nowrap", paddingTop: 6, paddingBottom: 4 }]}>
          {s.hand.map((c, i) => (
            <Pressable
              key={`${i}-${c}`}
              disabled={!play}
              onPress={() => {
                setCard(i);
                setMarble(null);
              }}
              style={[
                { marginTop: 8 },
                card === i && { transform: [{ translateY: -6 }] },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Card ${cardName(c)}`}
              accessibilityState={{ selected: card === i, disabled: !play }}
            >
              <PlayingCard face={cardName(c)} selected={card === i} />
            </Pressable>
          ))}
        </ScrollView>
        {play && card !== null && s.legal.length > 0 ? (
          <>
            <View style={b.row}>
              {[
                ...new Set(
                  s.legal.filter((m) => m.card === card).map((m) => m.marble!),
                ),
              ].map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityLabel={`Marble ${(m % 4) + 1}`}
                  accessibilityState={{selected:marble===m}}
                  style={[b.pill, { backgroundColor: material.surface, borderColor: material.trim }, marble === m && { backgroundColor: material.raised, borderColor: material.accent }]}
                  onPress={() => setMarble(m)}
                >
                  <Text style={b.text}>Marble {(m % 4) + 1}</Text>
                </Pressable>
              ))}
            </View>
            {options.length ? (
              <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
                {options.map((m, i) => (
                  <Pressable
                    key={i}
                    onPress={() => send(m)}
                    style={[b.moveOption, { backgroundColor: material.surface, borderColor: material.trim }]}
                    accessibilityRole="button"
                    accessibilityLabel={describe(m)}
                  >
                    <Text style={b.text}>{describe(m)} →</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={b.hint}>No legal move with this card.</Text>
            )}
          </>
        ) : null}
        {play && !s.legal.length && s.hand.length > 0 ? (
          <Pressable
            style={[b.moveOption, { backgroundColor: material.surface, borderColor: material.trim }]}
            accessibilityRole="button"
            accessibilityLabel={`Discard ${cardName(s.hand[card ?? 0])}`}
            onPress={() => send({ card: card ?? 0, discard: true })}
          >
            <Text style={b.text}>
              No legal moves · discard {cardName(s.hand[card ?? 0])}
            </Text>
          </Pressable>
        ) : null}
        <Text style={b.notation}>
          {s.lastCard === null ? "No cards played yet" : `Last card · ${cardName(s.lastCard)}`}
        </Text>
      </View>
    );
  }
  if (key === "dots")
    return (
      <View style={[b.boardRail, { backgroundColor: material.raised, borderColor: material.trim }]}><View style={b.dots}>
        <ClassicBoardMaterial game={key} />
        {Array.from({ length: 49 }, (_, i) => {
          const r = Math.floor(i / 7),
            c = i % 7,
            node = r % 2 === 0 && c % 2 === 0,
            box = r % 2 === 1 && c % 2 === 1,
            edge =
              r % 2 === 0
                ? (r / 2) * 3 + (c - 1) / 2
                : 12 + ((r - 1) / 2) * 4 + c / 2,
            owner = box
              ? s.boxes[((r - 1) / 2) * 3 + (c - 1) / 2]
              : s.edges[edge];
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={
                node
                  ? "Dot"
                  : box
                    ? `Box ${owner < 0 ? "unclaimed" : owner + 1}`
                    : `${r % 2 === 0 ? "Horizontal" : "Vertical"} edge ${edge + 1}`
              }
              accessibilityState={{disabled:!play || node || box || owner >= 0}}
              disabled={!play || node || box || owner >= 0}
              onPress={() => { if(!node && !box && owner < 0) send({ cell: edge }) }}
              style={b.dotCell}
            >
              {node ? (
                <BrassDot />
              ) : box ? (
                <View
                  style={[
                    b.box,
                    {
                      backgroundColor:
                        owner < 0 ? "transparent" : `${colors[owner]}40`,
                      borderColor: owner < 0 ? "transparent" : colors[owner],
                      borderWidth: owner < 0 ? 0 : 1,
                    },
                  ]}
                >
                  <Text style={[b.text, { color: owner === 0 ? "#A1F6FF" : "#FFD4C0", fontSize: 18, fontWeight: "800" }]}>
                    {owner < 0 ? "" : owner === 0 ? "A" : "B"}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    b.line,
                    r % 2 === 0
                      ? { height: 6, width: "100%" }
                      : { width: 6, height: "100%" },
                    {
                      backgroundColor:
                        owner < 0 ? "#4C6B8877" : colors[owner],
                      borderColor: owner < 0 ? "#83B2D329" : ["#B4F9FF", "#FFD8C6"][owner],
                      borderWidth: 1,
                    },
                  ]}
                />
              )}
            </Pressable>
          );
        })}
      </View></View>
    );
  const cols = key === "connect4" ? 7 : key === "reversi" ? 8 : 3;
  return (
    <View style={[b.boardRail, { backgroundColor: material.raised, borderColor: material.trim }, key === "connect4" && b.connectRail]}><View style={[b.grid, key === "tictactoe" && { borderRadius: 5 }]}>
      <ClassicBoardMaterial game={key} />
      {s.board.map((p, i) => {
        const legal = key === "connect4" ? s.board[i % 7] === -1
          : p < 0 && (key !== "reversi" || s.legal.some((m) => m.cell === i));
        const landing = key === "connect4" && legal && p < 0 && (i >= 35 || s.board[i + 7] >= 0);
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`${key === "connect4" ? "Column " + ((i % 7) + 1) : "Square " + (i + 1)} ${p < 0 ? "empty" : "player " + (p + 1)}${legal ? "" : " not legal"}`}
            accessibilityState={{ disabled: !play || !legal }}
            accessibilityHint={landing ? "The disc will land here" : undefined}
            disabled={!play || !legal}
            onPress={() => { if (legal) send({ cell: key === "connect4" ? i % 7 : i }) }}
            style={[
              b.cell,
              {
                width: `${100 / cols}%`,
                backgroundColor: "transparent",
              },
            ]}
          >
            {key === "tictactoe" ? (
              <ClassicMark player={p} />
            ) : p >= 0 ? (
              <BoardDisc color={colors[p]} dark={key === "reversi" && p === 0} material={key === "reversi" ? "stone" : "wood"} />
            ) : (
              key === "reversi" && play && legal ? <View style={b.legalReversi} /> :
              landing && play ? <View style={[b.landing,{backgroundColor:colors[seat]}]} /> : null
            )}
          </Pressable>
        );
      })}
    </View></View>
  );
});
const b = StyleSheet.create({
  text: { color: "#E8ECE9", fontSize: 14, fontWeight: "600" },
  hint: { color: "#99ABA8", fontSize: 12, lineHeight: 19 },
  small: { color: "#D8E3DE", fontSize: 11 },
  row: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
    marginVertical: 10,
    alignItems: "center",
  },
  pill: {
    minWidth: 42,
    minHeight: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: "#25312F",
    borderWidth: 1,
  },
  landing: { width: 10, height: 10, borderRadius: 5, borderColor: "#FFFFFF88", borderWidth: 1 },
  history: {flexDirection:"row",flexWrap:"wrap",paddingHorizontal:12,paddingVertical:10,marginTop:8,borderRadius:12,gap:12},
  boardRail: {
    borderRadius: 17,
    borderWidth: 2,
    padding: 7,
    shadowColor: "#000000",
    shadowOpacity: 0.38,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 8,
    elevation: 5,
  },
  connectRail: { paddingTop: 8, paddingBottom: 12, borderColor: "#5B96EC" },
  chess: {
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
  },
  piece: {
    fontSize: 30,
    lineHeight: 34,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  coord: {
    position: "absolute",
    bottom: 1,
    left: 2,
    fontSize: 8,
    fontWeight: "600",
    color: "#23362A",
  },
  dot: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 6,
    backgroundColor: "#FFE2A8A0",
    borderWidth: 1,
    borderColor: "#8F693B",
  },
  capture: {
    width: "90%",
    height: "90%",
    borderWidth: 2,
    borderColor: "#FFE4A0",
    borderRadius: 100,
    backgroundColor: "transparent",
  },
  notation: { fontSize: 12, color: "#8B9F99", lineHeight: 20, marginTop: 8 },
  jackBoard: { width: "100%", aspectRatio: 1 },
  seat: { flex: 1, minWidth: 55, padding: 6, borderBottomWidth: 2 },
  card: {
    minWidth: 56,
    minHeight: 76,
    backgroundColor: "#E2E8DF",
    borderWidth: 3,
    borderColor: "#E2E8DF",
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },
  cardOn: { borderColor: "#71B59D", transform: [{ translateY: -4 }] },
  cardText: { fontSize: 23, fontWeight: "700" },
  moveOption: {
    padding: 14,
    borderRadius: 10,
    backgroundColor: "#293936",
    borderWidth: 1,
    marginBottom: 6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    position: "relative",
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#153F31",
  },
  cell: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0,
    borderColor: "transparent",
  },
  disc: { width: "76%", height: "76%", borderRadius: 100, borderWidth: 2 },
  legalReversi: {
    width: "18%", height: "18%", borderRadius: 100,
    backgroundColor: "#C6D8AF", borderWidth: 1, borderColor: "#E7EBC5",
  },
  xo: { fontSize: 58, fontWeight: "300" },
  dots: {
    flexDirection: "row",
    flexWrap: "wrap",
    position: "relative",
    padding: 9,
    backgroundColor: "#142B45",
    borderRadius: 8,
    overflow: "hidden",
  },
  dotCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  node: { height: 9, width: 9, borderRadius: 5, backgroundColor: "#D3DBD7" },
  line: { borderRadius: 4 },
  box: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 4,
  },
});
