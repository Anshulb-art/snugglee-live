import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ArrowUpRight, Headphones } from "lucide-react-native";
import { GameArtwork } from "../gaming/GameArtwork";
import { homeGames } from "../gaming/discovery";
import { games, gameInfo, type GameKey } from "../gaming/catalog";

export function HomeGamesSection({
  onBrowse,
  onGame,
}: {
  onBrowse: () => void;
  onGame: (game: GameKey) => void;
}) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return (
    <View style={s.section}>
      <View style={s.heading}>
        <View>
          <Text style={s.title}>Play together</Text>
          <View style={s.subRow}>
            <Headphones size={13} color={clean.text2} />
            <Text style={s.sub}>Your friends. Your next game.</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Browse all ${games.length} games`}
          onPress={onBrowse}
          style={s.all}
        >
          <Text style={s.allText}>All {games.length}</Text>
          <ArrowUpRight size={16} color={clean.purple} />
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.row}
      >
        {homeGames.map((key) => {
          const game = gameInfo(key);
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`Play ${game.title}`}
              accessibilityHint="Choose a voice room for this game"
              onPress={() => onGame(key)}
              style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}
            >
              <GameArtwork game={key} height={132} />
              <View style={s.copy}>
                <Text style={s.name} numberOfLines={1}>
                  {game.title}
                </Text>
                <Text style={s.meta}>{game.seats} players · Voice optional</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
  section: { paddingTop: 18, paddingBottom: 12 },
  heading: {
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.5,
    color: clean.text,
  },
  subRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 5 },
  sub: { fontSize: 11, color: clean.text2 },
  all: {
    minHeight: 44,
    minWidth: 66,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  allText: { fontSize: 12, fontWeight: "700", color: clean.purple },
  row: { paddingHorizontal: 18, gap: 12 },
  card: {
    width: 182,
    borderRadius: 17,
    overflow: "hidden",
    backgroundColor: "#172930",
    borderWidth: 1,
    borderColor: "#394046",
  },
  copy: { padding: 11 },
  name: { fontSize: 15, fontWeight: "700", color: "#F3EDE1" },
  meta: { fontSize: 10, color: "#C3C7C6", marginTop: 5 },
});
