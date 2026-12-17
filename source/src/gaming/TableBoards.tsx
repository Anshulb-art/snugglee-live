import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Svg from "react-native-svg";
import { BoardProps, Button, ui } from "./BoardPrimitives";
import { PlayingCard } from "./PlayingCard";
import { BoardDisc, DiceFace, DominoTile, LudoPawn, LUDO_COLORS, MancalaStones } from "./TablePieces";
import { LudoBoardSurface, SnakesRoutes, TableMaterial } from "./TableSurfaces";
import { cardName } from "./catalog";
import { gamePlayerColors } from "./gamePresentation";
const dominoes = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, b) => [a, a + b]),
).flat();
const trickName = (n: number) =>
  ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][n % 13] +
  ["♠", "♥", "♣", "♦"][Math.floor(n / 13)];

export function TableBoards({ table, uid, busy, onMove }: BoardProps) {
  const s = table.state,
    x = s.extra!,
    key = table.game_key,
    me = table.players.findIndex((p) => p.id === uid);
  const play = table.status === "running" && me === s.turn && !busy;
  const [from, setFrom] = useState<string | null>(null),
    [suit, setSuit] = useState(0);
  useEffect(() => {
    setFrom(null);
    setSuit(0);
  }, [table.id, table.version, uid]);
  if (key === "checkers")
    return (
      <View style={ui.panel}>
        <Text style={ui.hint}>
          {table.status !== "running" ? "Final position" : !play ? "Waiting for the next move" :
            s.legal.some((m) => Math.abs(Number(m.from) - Number(m.to)) > 10)
            ? "Capture required. Choose a marked piece to jump."
            : "Select a piece, then a highlighted square."}
        </Text>
        <View style={{ borderRadius: 15, padding: 7, overflow: "hidden", borderWidth: 1, borderColor: "#D1AB72", backgroundColor: "#7F4B2B" }}>
        <TableMaterial />
        <View style={[ui.grid, { borderColor: "#4A2619", borderRadius: 6 }]}>
          {s.board.map((piece, i) => {
            const to = s.legal.find(
              (m) => m.from === from && m.to === String(i),
            );
            const movable = s.legal.some(m=>m.from===String(i));
            const actionable = play && (movable || !!to);
            return (
              <Pressable
                accessibilityRole="button"
                key={i}
                accessibilityLabel={`Checkers square ${i + 1}${piece >= 0 ? `, seat ${(piece % 2) + 1}${piece >= 2 ? " king" : ""}` : " empty"}`}
                accessibilityHint={to ? "Move here" : movable ? "Select this piece" : undefined}
                accessibilityState={{disabled: !actionable,selected:from===String(i)}}
                disabled={!actionable}
                onPress={() => {
                  if (!actionable) return;
                  if (to) onMove(to);
                  else setFrom(from===String(i)?null:String(i));
                }}
                style={[
                  ui.cell,
                  {
                    width: "12.5%",
                    backgroundColor:
                      from === String(i)
                        ? "#C29B52"
                        : to
                          ? "#AA934E"
                          : (Math.floor(i / 8) + (i % 8)) % 2
                            ? "#63351EEB"
                            : "#E5C593D9",
                    borderWidth: actionable ? 2 : 0.5,
                    borderColor: actionable ? "#FACF78" : "#603D271C",
                  },
                ]}
              >
                {piece >= 0 ? (
                  <BoardDisc color={piece % 2 ? "#783126" : "#F0D9A6"} dark={piece % 2 === 1} king={piece >= 2} />
                ) : to ? (
                  <View
                    style={{
                      height: 8,
                      width: 8,
                      borderRadius: 4,
                      backgroundColor: "#D9C48B",
                    }}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        </View>
      </View>
    );
  if (key === "mancala")
    return (
      <View style={ui.panel}>
        <Text style={ui.hint}>
          {me < 0 ? "Seat 2 plays the upper row. Seat 1 plays the lower row." : me === 0 ? "Your pits are on the lower row." : "Your pits are on the upper row."}
        </Text>
        <View
          style={{
            backgroundColor: "#A67643",
            borderRadius: 24,
            padding: 14,
            gap: 12,
            overflow: "hidden",
            borderWidth: 2,
            borderColor: "#DAB77A",
          }}
        >
          <TableMaterial />
          <View style={{ flexDirection: "row", gap: 12 }}>
            {[{ seat: 2, count: s.board[13] }, { seat: 1, count: s.board[6] }].map((store) => <View key={store.seat} style={{ flex: 1, backgroundColor: "#3B2017B8", padding: 8, borderRadius: 18, borderWidth: 1, borderColor: "#D2A76C" }}>
              <Text style={[ui.small, { textAlign: "center", color: "#FFE7B9" }]}>SEAT {store.seat} STORE · {store.count}</Text>
              <MancalaStones count={store.count} />
            </View>)}
          </View>
          {[
            [12, 11, 10, 9, 8, 7],
            [0, 1, 2, 3, 4, 5],
          ].map((row, r) => (
            <View key={r} style={{ flexDirection: "row", gap: 6 }}>
              {row.map((cell) => (
                <Pressable
                  accessibilityRole="button"
                  key={cell}
                  accessibilityLabel={`Pit ${cell + 1}, ${s.board[cell]} stones`}
                  disabled={!play || !s.legal.some((v) => v.cell === cell)}
                  onPress={() => onMove({ cell })}
                  style={{
                    flex: 1,
                    minHeight: 62,
                    backgroundColor: "#3B2218E8",
                    borderRadius: 30,
                    borderWidth: 1,
                    borderColor:
                      play && s.legal.some((v) => v.cell === cell)
                        ? "#FFE1A3"
                        : "#BF8F57",
                    borderTopWidth: 3,
                    borderBottomWidth: 1,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <MancalaStones count={s.board[cell]} />
                  <Text
                    style={[
                      ui.tile,
                      { color: "#E8D8AE", fontSize: 16, marginTop: 4 },
                    ]}
                  >
                    {s.board[cell]}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      </View>
    );
  if (key === "dominoes")
    return (
      <View style={ui.panel}>
        <Text style={ui.hint}>
          Boneyard: {s.deckCount} · open ends:{" "}
          {x.ends.join(" / ") || "any tile"}
        </Text>
        <ScrollView
          horizontal
          contentContainerStyle={{ gap: 6, padding: 14, minWidth: "100%", minHeight: 110, alignItems: "center" }}
          style={{ borderRadius: 15, backgroundColor: "#381E2F", borderWidth: 1, borderColor: "#9E774E" }}
        >
          {x.chain.length ? (
            x.chain.map((pair, i) => (
              <View
                key={i}
                style={{
                  paddingVertical: 10,
                  justifyContent: "center",
                }}
              >
                <DominoTile a={pair[0]} b={pair[1]} />
              </View>
            ))
          ) : (
            <Text style={ui.hint}>The first tile starts the chain.</Text>
          )}
        </ScrollView>
        <Text style={ui.heading}>
          {me >= 0 ? "Your tiles" : "Private hands"}
        </Text>
        <View style={ui.row}>
          {s.hand.map((id, card) => (
            <View
              key={id}
              style={{
                backgroundColor: "#3E2934",
                borderColor: "#846145",
                borderWidth: 1,
                padding: 8,
                borderRadius: 10,
                gap: 8,
              }}
            >
              <DominoTile a={dominoes[id][0]} b={dominoes[id][1]} />
              <View style={ui.row}>
                {[0, 1].map((side) => (
                  <Button
                    key={side}
                    title={side ? "Right" : "Left"}
                    disabled={
                      !play ||
                      !s.legal.some((m) => m.card === card && m.side === side)
                    }
                    onPress={() => onMove({ card, side })}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
        {s.legal
          .filter((m) => m.action)
          .map((m) => (
            <Button
              key={m.action}
              title={m.action === "draw" ? "Draw tile" : "Pass turn"}
              disabled={!play}
              onPress={() => onMove(m)}
            />
          ))}
      </View>
    );
  if (["crazy8", "hearts", "spades"].includes(key)) {
    const name = key === "crazy8" ? cardName : trickName;
    return (
      <View style={ui.panel}>
        {key === "crazy8" ? (
          <View style={[ui.inset, { overflow: "hidden", borderWidth: 1, borderColor: "#B38D5B", backgroundColor: "#421D31" }]}>
            <TableMaterial kind="felt" />
            <Text style={ui.small}>
              TOP CARD · ACTIVE SUIT {["♠", "♥", "♦", "♣"][x.active]}
            </Text>
            {s.lastCard !== null ? (
              <PlayingCard face={name(s.lastCard)} />
            ) : null}
            <Text style={ui.hint}>
              For a wild eight, select its next suit before playing.
            </Text>
            <View style={ui.row}>
              {["♠", "♥", "♦", "♣"].map((n, i) => (
                <Button
                  key={n}
                  title={n}
                  selected={suit === i}
                  disabled={!play || !s.legal.some(m => m.choice === i)}
                  onPress={() => setSuit(i)}
                />
              ))}
            </View>
          </View>
        ) : (
          <View style={[ui.inset, { overflow: "hidden", borderWidth: 1, borderColor: "#B38D5B", backgroundColor: "#421D31" }]}>
            <TableMaterial kind="felt" />
            <Text style={ui.heading}>Trick {Math.min(13, x.round)} of 13</Text>
            <View style={ui.row}>
              {x.trick.map((t) => (
                <View key={t.player} style={{ padding: 10 }}>
                  <Text style={ui.small}>{table.players[t.player]?.name}</Text>
                  <PlayingCard face={name(t.card)} small />
                </View>
              ))}
            </View>
            <Text style={ui.hint}>
              {x.history[0] ||
                (key === "spades"
                  ? "Bid, then follow suit. Spades are trump."
                  : "Two of clubs leads. Avoid point cards.")}
            </Text>
            {key === "spades" ? (
              <Text style={ui.hint}>
                {x.choices
                  .map(
                    (bid, i) =>
                      `Seat ${i + 1}: ${x.counters[i]}/${bid < 0 ? "?" : bid}`,
                  )
                  .join(" · ")}
              </Text>
            ) : null}
          </View>
        )}
        {x.phase === "bid" ? (
          <>
            <Text style={ui.heading}>Your bid</Text>
            <View style={ui.row}>
              {Array.from({ length: 14 }, (_, choice) => (
                <Button
                  key={choice}
                  title={choice === 0 ? "Nil" : String(choice)}
                  disabled={!play}
                  onPress={() => onMove({ choice })}
                />
              ))}
            </View>
          </>
        ) : null}
        <Text style={ui.hint}>
          {me < 0 ? "Hands stay private" : !play || x.phase==="bid" ? "Your hand" : s.legal.some(m=>m.card!==undefined) ? "Your hand · tap a highlighted card" : "No playable cards"}
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 10 }}
        >
          {s.hand.map((c, card) => {
            const legal = s.legal.find(
              (m) =>
                m.card === card &&
                (m.choice === undefined || m.choice === suit),
            );
            return (
              <Pressable
                accessibilityRole="button"
                key={c}
                accessibilityLabel={`Play ${name(c)}`}
                disabled={!play || !legal}
                accessibilityState={{disabled:!play || !legal}}
                onPress={() => { if (play && legal) onMove(legal) }}
                style={{
                  width: 72,
                  height: 100,
                  backgroundColor: "transparent",
                  borderRadius: 8,
                  borderWidth: 2,
                  borderColor: legal && play ? "#68CAB0" : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: legal && play ? 1 : 0.78,
                }}
              >
                <PlayingCard face={name(c)} selected={!!legal && play} />
              </Pressable>
            );
          })}
        </ScrollView>
        {s.legal
          .filter((m) => m.action)
          .map((m) => (
            <Button
              key={m.action}
              title={m.action === "draw" ? "Draw one · end turn" : "Pass turn"}
              disabled={!play}
              onPress={() => onMove(m)}
            />
          ))}
      </View>
    );
  }
  return null;
}

const track: [number, number][] = [
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0],
];
export function RaceBoard({ table, uid, busy, onMove }: BoardProps) {
  const x = table.state.extra!,
    me = table.players.findIndex((p) => p.id === uid),
    play = table.status === "running" && me === table.state.turn && !busy;
  if (table.game_key === "snakes") {
    const links: Record<number, number> = {
      4: 14,
      9: 31,
      20: 38,
      28: 84,
      40: 59,
      51: 67,
      63: 81,
      71: 91,
      17: 7,
      54: 34,
      62: 19,
      64: 60,
      87: 24,
      93: 73,
      95: 75,
      99: 78,
    };
    return (
      <View style={ui.panel}>
        <View style={ui.row}>
          <DiceFace value={x.dice[0] || 0} size={38} />
          <Text style={ui.hint}>An exact roll brings you home.</Text>
        </View>
        <View style={{ aspectRatio: 1 }}>
        <View style={[ui.grid, { borderColor: "#CDA965", borderRadius: 12 }]}>
          {Array.from({ length: 100 }, (_, i) => {
            const row = 9 - Math.floor(i / 10),
              col = i % 10,
              n = row * 10 + (row % 2 ? 10 - col : col + 1);
            return (
              <View
                key={n}
                style={[
                  ui.cell,
                  {
                    width: "10%",
                    backgroundColor: links[n]
                      ? links[n] > n
                        ? "#698551"
                        : "#85664D"
                      : (row + col) % 2
                        ? "#CCB979"
                        : "#E4D5A0",
                    borderColor: "#715D3860",
                  },
                ]}
              >
                <Text style={{ color: "#3F3D27", fontSize: 9, alignSelf: "flex-start", marginLeft: 2, position: "absolute", top: 1 }}>{n}</Text>
                {links[n] ? (
                  <Text style={{ fontSize: 7, color: "#F7F2CE", position: "absolute", bottom: 1, right: 2 }}>
                    {links[n] > n ? "↑" : "↓"}
                    {links[n]}
                  </Text>
                ) : null}
                <View
                  style={{
                    flexDirection: "row",
                    position: "absolute",
                    bottom: 2,
                  }}
                >
                  {x.positions.map((pos, p) =>
                    pos === n ? (
                      <View
                        key={p}
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: gamePlayerColors("snakes")[p],
                          borderWidth: 1,
                          borderColor: "#EEE7C9",
                        }}
                      />
                    ) : null,
                  )}
                </View>
              </View>
            );
          })}
        </View>
        <SnakesRoutes links={links} />
        </View>
        <Text style={ui.text}>
          {x.positions
            .map((n, i) => `${table.players[i]?.name}: ${n}`)
            .join(" · ")}
        </Text>
        <Button
          title="Roll dice"
          disabled={!play}
          onPress={() => onMove({ action: "roll" })}
        />
      </View>
    );
  }
  const coord = (id: number, pos: number): [number, number] => {
    const p = Math.floor(id / 4),
      token = id % 4;
    if (pos < 0) {
      const home = [
        [1, 1],
        [1, 10],
        [10, 10],
        [10, 1],
      ][p];
      return [
        home[0] + (token > 1 ? 2 : 0) + 1,
        home[1] + (token % 2 ? 2 : 0) + 1,
      ];
    }
    if (pos < 51) return track[(pos + p * 13) % 52];
    const n = Math.min(5, pos - 51);
    return (
      [
        [7, 1 + n],
        [1 + n, 7],
        [7, 13 - n],
        [13 - n, 7],
      ] as [number, number][]
    )[p];
  };
  return (
    <View style={ui.panel}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#251B31", borderWidth: 1, borderColor: LUDO_COLORS[table.state.turn] + "AA", borderRadius: 16, padding: 12 }}>
        <View style={{ backgroundColor: "#120F1A", borderRadius: 12, padding: 5 }}><DiceFace value={x.dice[0] || 0} size={44} /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text accessibilityLiveRegion="polite" style={[ui.heading, { fontSize: 16, color: "#F7EBCD" }]}>{table.status !== "running" ? "Match complete" : busy ? "Updating the board…" : play ? x.phase === "roll" ? "Your turn to roll" : "Choose your token" : `${table.players[table.state.turn]?.name || `Player ${table.state.turn + 1}`}'s turn`}</Text>
          <Text style={[ui.hint, { color: "#C7B9CA" }]}>{table.status !== "running" ? "Final token positions" : x.phase === "roll" ? "A six launches a new token" : play ? `${table.state.legal.length} ${table.state.legal.length === 1 ? "token can" : "tokens can"} move · tap a glowing pawn` : "Follow the highlighted player"}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {table.players.map((player, p) => {
          const home = x.positions.slice(p * 4, p * 4 + 4).filter(pos => pos === 56).length, activePlayer = table.status === "running" && table.state.turn === p;
          return <View key={player.id} accessibilityLabel={`${player.name}${player.id === uid ? ", you" : ""}: ${home} of 4 tokens home${activePlayer ? ", current turn" : ""}`} style={{ width: "22%", flexGrow: 1, minWidth: 0, gap: 4, padding: 7, borderRadius: 10, borderWidth: 1, borderColor: activePlayer ? LUDO_COLORS[p] : "#A98A5B44", backgroundColor: activePlayer ? "#322239" : "#211A29" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: LUDO_COLORS[p] }} />
              <Text numberOfLines={1} style={[ui.hint, { flex: 1, minWidth: 0, color: "#F3E4D0", fontSize: 11 }]}>{player.id === uid ? "You" : player.name}</Text>
            </View>
            <Text style={[ui.small, { color: "#D8C6A4", fontVariant: ["tabular-nums"] }]}>{home}/4 home</Text>
          </View>;
        })}
      </View>
      <View style={{ aspectRatio: 1 }}>
        <Svg pointerEvents="none" viewBox="0 0 450 450" width="100%" height="100%">
          <LudoBoardSurface track={track} lane={(p, offset) => coord(p * 4, 51 + offset)} />
          {x.positions.map((pos, id) => {
            const [r, c] = coord(id, pos),
              same = x.positions.filter((v, j) => {
                const [rr, cc] = coord(j, v);
                return rr === r && cc === c;
              }).length,
              offset = same > 1 ? ((id % 4) - 1.5) * 4 : 0;
            return <LudoPawn key={id} seat={Math.floor(id / 4)} x={c * 30 + 15 + offset} y={r * 30 + 15 + offset}
              selected={play && table.state.legal.some((move) => move.marble === id)} />;
          })}
        </Svg>
        {x.positions.map((pos, id) => {
          if (!play || !table.state.legal.some((move) => move.marble === id)) return null;
          const [row, col] = coord(id, pos);
          return <Pressable key={id} accessibilityRole="button" accessibilityLabel={`Move token ${id % 4 + 1} on board`}
            accessibilityHint="Move this highlighted token using the current die" accessibilityState={{ disabled: !play }}
            onPress={() => { if (play && table.state.legal.some(move => move.marble === id)) onMove({ marble: id }); }} style={{ position: "absolute", left: `${(col * 30 + 15) / 4.5}%`, top: `${(row * 30 + 15) / 4.5}%`, width: 44, height: 44, marginLeft: -22, marginTop: -22, borderRadius: 22 }} />;
        })}
      </View>
      {x.phase === "roll" ? (
        <Button
          title="Roll dice"
          disabled={!play}
          onPress={() => onMove({ action: "roll" })}
        />
      ) : (
        <View style={ui.row}>
          {[0, 1, 2, 3].map((i) => (
            <Button
              key={i}
              title={`Token ${i + 1}`}
              disabled={
                !play || !table.state.legal.some((m) => m.marble === me * 4 + i)
              }
              onPress={() => { if (play && table.state.legal.some(move => move.marble === me * 4 + i)) onMove({ marble: me * 4 + i }); }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function SeaBoard({ table, uid, busy, onMove }: BoardProps) {
  const x = table.state.extra!,
    me = table.players.findIndex((p) => p.id === uid),
    seated = me >= 0,
    play = table.status === "running" && !busy;
  const [placed, setPlaced] = useState<number[]>([]),
    [vertical, setVertical] = useState(false),
    [placementError, setPlacementError] = useState("");
  useEffect(() => { setPlaced([]); setPlacementError(""); }, [table.id]);
  const sizes = [4, 3, 2, 2],
    count =
      placed.length < 4 ? 0 : placed.length < 7 ? 1 : placed.length < 9 ? 2 : 3,
    length = sizes[count];
  const setup = x.phase === "setup",
    locked = seated && !!x.counters[me],
    fleet = locked ? x.myFleet || [] : placed;
  const place = (cell: number) => {
    if (placed.length === 11) return;
    const ship = Array.from(
      { length },
      (_, i) => cell + i * (vertical ? 8 : 1),
    );
    if (
      ship.some(
        (n) =>
          n > 63 ||
          (!vertical && Math.floor(n / 8) !== Math.floor(cell / 8)) ||
          placed.includes(n),
      )
    ) {
      setPlacementError("This ship needs clear space. Try another square or rotate it.");
      return;
    }
    setPlacementError("");
    setPlaced([...placed, ...ship]);
  };
  return (
    <View style={ui.panel}>
      <Text style={ui.heading}>
        {setup
          ? locked
            ? "Fleet locked · waiting for opponent"
            : "Place your fleet"
          : "Opponent waters"}
      </Text>
      <Text style={ui.hint}>
        {setup
          ? `Ships 4 / 3 / 2 / 2 · ${placed.length === 11 ? "ready to lock" : `next ship: ${length} squares`}`
          : "Blue is a miss, gold a hit. Tap an untried square."}
      </Text>
      <View style={{ borderRadius: 15, overflow: "hidden", borderWidth: 2, borderColor: "#B6A36C", backgroundColor: "#122F50" }}>
      <TableMaterial kind="water" />
      <View style={[ui.grid, { borderWidth: 0, borderRadius: 12 }]}>
        {Array.from({ length: 64 }, (_, cell) => {
          const shot = seated ? x.owners[me * 64 + cell] : -1;
          return (
            <Pressable
              accessibilityRole="button"
              key={cell}
              accessibilityLabel={`${setup ? "Place ship" : "Fire"} ${String.fromCharCode(65 + (cell % 8))}${Math.floor(cell / 8) + 1}`}
              disabled={
                !play ||
                !seated ||
                (setup ? !!locked : me !== table.state.turn || shot >= 0)
              }
              onPress={() => (setup ? place(cell) : onMove({ cell }))}
              style={[
                ui.cell,
                {
                  width: "12.5%",
                  backgroundColor:
                    setup && fleet.includes(cell)
                      ? "#ADC0C8"
                      : !setup && shot === 1
                        ? "#9C532D"
                        : !setup && shot === 0
                          ? "#426D8A88"
                          : "#15385844",
                  borderColor: "#B9D8DA33",
                },
              ]}
            >
              <Text style={{ color: "#D6DED2", fontSize: 12 }}>
                {!setup && shot >= 0
                  ? shot === 1
                    ? "×"
                    : "·"
                  : `${String.fromCharCode(65 + (cell % 8))}${Math.floor(cell / 8) + 1}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      </View>
      {setup && !locked && seated ? (
        <>
          <View style={ui.row}>
            <Button
              title={vertical ? "Vertical" : "Horizontal"}
              onPress={() => setVertical(!vertical)}
            />
            <Button title="Undo ship" disabled={!placed.length} onPress={() => {
              const remove = placed.length === 11 ? 2 : placed.length === 9 ? 2 : placed.length === 7 ? 3 : 4;
              setPlaced(placed.slice(0, -remove)); setPlacementError("");
            }} />
            <Button title="Reset" disabled={!placed.length} onPress={() => { setPlaced([]); setPlacementError(""); }} />
          </View>
          {placementError ? <Text accessibilityRole="alert" style={[ui.hint, { color: "#EAC198" }]}>{placementError}</Text> : null}
          <Button
            title="Lock fleet"
            disabled={!play || placed.length !== 11}
            onPress={() => onMove({ path: placed })}
          />
        </>
      ) : null}
      {!setup && seated ? (
        <>
          <Text style={ui.hint}>Your fleet · incoming shots</Text>
          <View style={[ui.grid, { maxWidth: 210 }]}>
            {Array.from({ length: 64 }, (_, cell) => (
              <View
                key={cell}
                style={[
                  ui.cell,
                  {
                    width: "12.5%",
                    backgroundColor: x.myFleet?.includes(cell)
                      ? "#7C9179"
                      : "#293E44",
                  },
                ]}
              >
                <Text style={{ fontSize: 12, color: "#E3C18F" }}>
                  {x.owners[(1 - me) * 64 + cell] === 1
                    ? "×"
                    : x.owners[(1 - me) * 64 + cell] === 0
                      ? "·"
                      : ""}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}
