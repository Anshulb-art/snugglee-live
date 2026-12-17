import React, { createContext, useContext } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { GameMove, Table } from "./catalog";
import type { GameKey } from "./catalog";
import { gamePlayerColors, gamePresentation } from "./gamePresentation";

const GameMaterialContext = createContext<GameKey>('pool');
export function GamePresentationProvider({ game, children }: { game: GameKey; children: React.ReactNode }) {
  return <GameMaterialContext.Provider value={game}>{children}</GameMaterialContext.Provider>;
}
export function useBoardPresentation() {
  return gamePresentation(useContext(GameMaterialContext));
}
export type BoardProps = {
  availableHeight?: number;
  table: Table;
  uid: string;
  busy: boolean;
  onMove: (m: GameMove) => void;
};
export function Button({
  title,
  onPress,
  disabled = false,
  selected = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  const material = useBoardPresentation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={() => { if (!disabled) onPress(); }}
      style={[
        ui.button,
        { backgroundColor: material.surface, borderColor: material.trim + '70', borderBottomColor: material.dark },
        selected && { backgroundColor: material.raised, borderColor: material.accent, borderBottomColor: material.trim },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[ui.buttonText, { color: selected ? material.light : material.text }]}>{title}</Text>
    </Pressable>
  );
}
export function ScoreRow({ table }: { table: Table }) {
  const material = gamePresentation(table.game_key), colors = gamePlayerColors(table.game_key);
  return (
    <View style={ui.row}>
      {table.state.extra!.scores.map((score, i) => (
        <View key={i} style={[ui.score, { backgroundColor: material.surface, borderColor: table.state.turn === i ? colors[i % colors.length] : material.trim + '32' }]}>
          <Text style={[ui.small, { color: material.muted, fontSize:12, fontWeight:"600" }]} numberOfLines={1}>
            {table.players[i]?.name || `Seat ${i + 1}`}
          </Text>
          <Text style={[ui.scoreNumber, { color: material.light }]}>{score}</Text>
        </View>
      ))}
    </View>
  );
}
export const ui = StyleSheet.create({
  panel: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  heading: { fontSize: 18, fontWeight: "700", color: "#E1E8E2" },
  text: { fontSize: 14, color: "#D2DCD5", lineHeight: 21 },
  hint: { fontSize: 12, color: "#9BAFA4", lineHeight: 19 },
  small: { fontSize: 10, color: "#A4B6AB" },
  button: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#23463D",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderBottomWidth: 3,
    borderColor: "#40544A",
  },
  selected: { backgroundColor: "#367D68", borderColor: "#8EDBC0" },
  buttonText: { fontSize: 13, color: "#E3E9DE", fontWeight: "600" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#B29461",
  },
  cell: {
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 0.5,
    borderColor: "#526B5A66",
  },
  tile: { color: "#E4E8E1", fontSize: 22, fontWeight: "600" },
  score: {
    flex: 1,
    minWidth: 50,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#173B33",
    borderWidth: 1,
  },
  scoreNumber: {
    color: "#DCC899",
    fontSize: 21,
    fontWeight: "700",
    fontVariant:["tabular-nums"],
    marginTop: 3,
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#22382D",
    color: "#EDF0E7",
    borderWidth: 1,
    borderColor: "#496253",
    paddingHorizontal: 14,
    fontSize: 15,
  },
  inset: { padding: 14, borderRadius: 12, backgroundColor: "#213329", gap: 8 },
});
