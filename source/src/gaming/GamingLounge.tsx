import React, { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ArrowRight, ChevronLeft, Gem } from "lucide-react-native";
import { Headphones, Users, Search, X } from "../components/VoiceIcons";
import { useAppTheme } from "../theme/appearance";
import type { RootStackParamList } from "../navigation/RootNavigator";

import { useAuth } from "../context/AuthContext";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { type GameKey, gameInfo, games } from "./catalog";
import { GameArtwork } from "./GameArtwork";
import { GameLobby } from "./GameLobby";
import { discoverGames, gameCategories, type GameCategory, validRecentGames } from "./discovery";

type Navigation = Pick<NativeStackNavigationProp<RootStackParamList>, "navigate" | "goBack">;
type Props = {
  navigation: Navigation;
  route?: { params?: { game?: GameKey } };
  embedded?: boolean;
};
const featured: readonly GameKey[] = ["pool", "draw", "ludo"];
const firstRows: readonly GameKey[] = [
  "carrom",
  "spy",
  "chess",
  "ludo",
  "crazy8",
  "seabattle",
  "draw",
  "fruit",
  "jackaroo",
];
function position(key: GameKey) {
  const index = firstRows.indexOf(key);
  return index < 0 ? firstRows.length : index;
}
export function GamingLounge({ navigation, route, embedded = false }: Props) {
  const { wallet, session } = useAuth(),
    insets = useSafeAreaInsets(),
    { width, fontScale } = useWindowDimensions();
  const { dark, colors } = useAppTheme();
  const [seats, setSeats] = useState<2 | 4 | null>(null);
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState<GameCategory>("All");
  const [selected, setSelected] = useState<GameKey | null>(route?.params?.game ?? null);
  const [recent, setRecent] = useState<GameKey[]>([]);
  const history = useRef<GameKey[]>([]),
    writes = useRef(Promise.resolve());
  const historyKey = `snugglee.games.recent.v1.${session?.user.id || "guest"}`;
  useEffect(() => {
    let active = true;
    history.current = [];
    setRecent([]);
    AsyncStorage.getItem(historyKey)
      .then((value) => {
        if (!active) return;
        let stored: unknown = [];
        try {
          stored = value ? JSON.parse(value) : [];
        } catch {}
        const next = validRecentGames([...history.current, ...validRecentGames(stored)]);
        history.current = next;
        setRecent(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [historyKey]);
  useEffect(() => {
    if (route?.params?.game) setSelected(route.params.game);
  }, [route?.params?.game]);
  function remember(key: GameKey) {
    const next = validRecentGames([key, ...history.current]);
    history.current = next;
    setRecent(next);
    writes.current = writes.current
      .catch(() => {})
      .then(() => AsyncStorage.setItem(historyKey, JSON.stringify(next)))
      .catch(() => {});
  }
  const isBrowsing = !search.trim() && category === "All" && seats === null;
  const results = discoverGames(search, category).filter((game) => seats === null || game.seats === seats);
  // Lead with room games, across different genres, without implying live popularity.
  if (isBrowsing) results.sort((a, b) => position(a.key) - position(b.key));
  const usable = Math.min(width, 960) - 32;
  const largeType = fontScale > 1.25;
  const columns = Math.max(2, Math.min(6, Math.floor((usable + 10) / (largeType ? 155 : 112))));
  const tileWidth = Math.floor((usable - (columns - 1) * 10) / columns);
  const featureWidth = Math.round(Math.min(415, usable - 24));
  const featureHeight = Math.round(Math.min(219, Math.max(160, featureWidth * 0.58)));
  const compact = width < 360 || largeType;
  const row = { backgroundColor: colors.surface, borderColor: colors.line };
  const main = { color: colors.text };
  const muted = { color: colors.muted };
  const walletButton = (coin: boolean) => {
    const amount = Number(coin ? wallet?.coins || 0 : wallet?.crystals || 0).toLocaleString();
    const label = coin ? "Coin" : "Crystal";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${label} wallet`}
        accessibilityHint={`Balance: ${amount} ${label}s`}
        onPress={() => navigation.navigate("Wallet")}
        style={({ pressed }) => [s.balance, pressed && s.pressed]}
      >
        <View style={[s.walletChip, row]}>
          {coin ? <SnuggleeCoin size={19} /> : <Gem size={18} color={dark ? "#8FE0FD" : "#13799B"} />}
          <Text style={[s.balanceValue, main]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
            {amount}
          </Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View style={[s.root, { paddingTop: embedded ? 0 : insets.top, backgroundColor: colors.background }]}>
      {!embedded && <StatusBar style={dark ? "light" : "dark"} />}
      <View style={[s.header, embedded && s.embeddedHeader]}>
        {!embedded && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={[s.icon, { marginLeft: -10 }]}
          >
            <ChevronLeft color={colors.text} />
          </Pressable>
        )}
        {embedded ? (
          <View style={s.voice}>
            <Headphones size={18} color={colors.accent} />
            <Text style={[s.voiceText, muted]}>Voice optional</Text>
          </View>
        ) : (
          <Text style={[s.title, main, compact && { fontSize: 21 }]}>Games</Text>
        )}
        {walletButton(true)}
        {walletButton(false)}
      </View>
      <FlatList
        key={`games-${columns}`}
        data={results}
        numColumns={columns}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 24 }]}
        columnWrapperStyle={s.gridRow}
        initialNumToRender={9}
        maxToRenderPerBatch={6}
        windowSize={3}
        ListHeaderComponent={
          <>
            <View style={s.toolbar}>
              <View style={[s.search, row]}>
                <Search size={18} color={colors.muted} />
                <TextInput
                  accessibilityLabel="Search game catalogue"
                  value={search}
                  onChangeText={setSearch}
                  placeholder={compact ? "Search" : `Search ${games.length} games`}
                  placeholderTextColor={colors.muted}
                  style={[s.searchInput, main]}
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {!!search && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear game search"
                    onPress={() => setSearch("")}
                    style={s.icon}
                  >
                    <X size={17} color={colors.muted} />
                  </Pressable>
                )}
              </View>
              {([2, 4] as const).map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: seats === n }}
                  accessibilityLabel={`Games for ${n} players`}
                  accessibilityHint={seats === n ? "Show all player counts" : "Filter by player count"}
                  onPress={() => setSeats((old) => (old === n ? null : n))}
                  style={[
                    s.seats,
                    row,
                    seats === n && { backgroundColor: colors.tint, borderColor: colors.accent },
                  ]}
                >
                  <Users size={18} color={seats === n ? colors.accent : colors.muted} />
                  <Text style={[s.seatCount, main]}>{n}</Text>
                </Pressable>
              ))}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.filters}
            >
              {gameCategories.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="tab"
                  accessibilityLabel={`${c} games`}
                  accessibilityState={{ selected: category === c }}
                  onPress={() => setCategory(c)}
                  style={s.filter}
                >
                  <Text style={[s.filterText, category === c ? main : muted]}>{c}</Text>
                  <View style={[s.underline, category === c && { backgroundColor: colors.accent }]} />
                </Pressable>
              ))}
            </ScrollView>
            {isBrowsing && !!recent.length && (
              <>
                <Text style={[s.sectionTitle, main]}>Play again</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.recent}
                >
                  {recent.map((key) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={`Reopen ${gameInfo(key).title}`}
                      onPress={() => setSelected(key)}
                      style={[s.recentItem, row]}
                    >
                      <View style={s.recentArt}>
                        <GameArtwork game={key} height={40} />
                      </View>
                      <Text style={[s.recentTitle, main]}>{gameInfo(key).title}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}
            {isBrowsing && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={featureWidth + 12}
                disableIntervalMomentum
                contentContainerStyle={s.spotlights}
              >
                {featured.map((key) => {
                  const game = gameInfo(key);
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={`Featured game, ${game.title}`}
                      accessibilityHint={`${game.seats} players. Choose a table or create a voice room`}
                      onPress={() => setSelected(key)}
                      style={({ pressed }) => [s.spotlight, { width: featureWidth }, pressed && s.pressed]}
                    >
                      <GameArtwork game={key} height={featureHeight} />
                      <LinearGradient
                        colors={["#09071508", "#09071518", "#090715EA"]}
                        locations={[0, 0.3, 1]}
                        style={s.full}
                      />
                      <View style={s.tag}>
                        <Headphones size={15} color="#FFFFFF" />
                        <Text style={s.tagText}>{game.seats} players</Text>
                      </View>
                      <View style={s.overlay}>
                        <Text numberOfLines={2} style={s.featureTitle}>
                          {game.title}
                        </Text>
                        <View style={s.arrow}>
                          <ArrowRight size={22} strokeWidth={2.2} color="#1F1422" />
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            <View style={s.sectionHeading}>
              <Text style={[s.sectionTitle, main]}>
                {isBrowsing
                  ? "All games"
                  : search.trim()
                    ? "Search results"
                    : seats
                      ? `${seats}-player games`
                      : `${category} games`}
              </Text>
              <Text accessibilityLiveRegion="polite" style={[s.caption, muted]}>
                {results.length} {results.length === 1 ? "game" : "games"}
              </Text>
            </View>
          </>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Play ${item.title}`}
            accessibilityHint={`${item.seats} players. Choose Free, Coins or Crystals and find players`}
            onPress={() => setSelected(item.key)}
            style={({ pressed }) => [s.card, { width: tileWidth }, pressed && s.pressed]}
          >
            <View style={s.art}>
              <GameArtwork game={item.key} height={Math.round(tileWidth * 0.93)} />
              <View style={s.badge}>
                <Users color="#FFF" size={14} />
                <Text style={s.badgeText}>{item.seats}</Text>
              </View>
              <View pointerEvents="none" style={[s.full, s.edge]} />
            </View>
            <Text style={[s.gameTitle, main]} numberOfLines={largeType ? 3 : 2}>
              {item.title}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={s.empty}>
            <Text style={[s.sectionTitle, main]}>No games found</Text>
            <Text style={[s.caption, muted]}>Try a different name or player count.</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset game filters"
              onPress={() => {
                setCategory("All");
                setSearch("");
                setSeats(null);
              }}
              style={({ pressed }) => [s.reset, { backgroundColor: colors.accent }, pressed && s.pressed]}
            >
              <Text style={[s.resetText, { color: colors.onAccent }]}>Show all games</Text>
            </Pressable>
          </View>
        }
      />
      <GameLobby
        game={selected}
        onClose={() => setSelected(null)}
        onMatched={remember}
        onRoomPlay={() => {
          if (!selected) return;
          remember(selected);
          navigation.navigate("CreateRoom", { game: selected });
          setSelected(null);
        }}
      />
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  embeddedHeader: { paddingVertical: 6 },
  title: { flex: 1, fontSize: 28, fontWeight: "700", letterSpacing: -0.85 },
  icon: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  balance: { minHeight: 44, justifyContent: "center", maxWidth: "27%" },
  walletChip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 9,
    minHeight: 34,
    gap: 5,
  },
  balanceValue: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"], flexShrink: 1 },
  voice: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1 },
  voiceText: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
  content: { width: "100%", maxWidth: 960, alignSelf: "center", paddingHorizontal: 16 },
  toolbar: { flexDirection: "row", alignItems: "stretch", gap: 7 },
  search: {
    minWidth: 0,
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 13,
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 9, fontSize: 15 },
  seats: {
    flexDirection: "row",
    minHeight: 46,
    minWidth: 54,
    gap: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  seatCount: { fontSize: 14, fontWeight: "700" },
  filters: { gap: 18, minWidth: "100%", paddingBottom: 12, paddingTop: 3, justifyContent: "space-between" },
  filter: { minHeight: 45, justifyContent: "center", alignItems: "center", paddingHorizontal: 4 },
  filterText: { fontSize: 15, fontWeight: "600" },
  underline: { height: 3, width: 24, position: "absolute", bottom: 2, borderRadius: 4 },
  recent: { gap: 8, paddingTop: 10, paddingBottom: 18 },
  recentItem: {
    minHeight: 48,
    paddingLeft: 3,
    paddingRight: 14,
    gap: 8,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 17,
  },
  recentArt: { width: 40, borderRadius: 13, overflow: "hidden" },
  recentTitle: { fontSize: 14, fontWeight: "600" },
  spotlights: { gap: 12 },
  spotlight: { borderRadius: 23, overflow: "hidden", backgroundColor: "#201A21" },
  full: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  tag: {
    position: "absolute",
    top: 13,
    left: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#0E0D18BC",
  },
  tagText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  overlay: {
    position: "absolute",
    bottom: 16,
    left: 17,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureTitle: { flex: 1, color: "#FFF", fontSize: 25, fontWeight: "700", letterSpacing: -0.85 },
  arrow: {
    width: 42,
    height: 42,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFB191",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 18,
    paddingBottom: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: "700", letterSpacing: -0.6, flexShrink: 1 },
  caption: { fontSize: 13, fontWeight: "500" },
  gridRow: { gap: 10, marginBottom: 15 },
  card: { gap: 7, alignItems: "center" },
  art: { borderRadius: 19, overflow: "hidden", width: "100%" },
  edge: { borderRadius: 19, borderWidth: 1, borderColor: "#FFFFFF26" },
  badge: {
    position: "absolute",
    right: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4,
    backgroundColor: "#0B0917CF",
    borderRadius: 12,
  },
  badgeText: { fontSize: 11, color: "#FFF", fontWeight: "700" },
  gameTitle: { textAlign: "center", fontSize: 14, fontWeight: "600", lineHeight: 18, letterSpacing: -0.2 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 30 },
  reset: {
    minHeight: 46,
    paddingHorizontal: 20,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  resetText: { fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
