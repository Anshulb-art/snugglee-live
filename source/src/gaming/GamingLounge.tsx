import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ArrowRight,
  ChevronLeft,
  Gem,
  Headphones,
  Info,
  Search,
  X,
} from "lucide-react-native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { type GameKey, gameInfo } from "./catalog";
import { GameArtwork } from "./GameArtwork";
import { GameLobby } from "./GameLobby";
import {
  discoverGames,
  gameCategories,
  type GameCategory,
  validRecentGames,
} from "./discovery";

type Navigation = Pick<
  NativeStackNavigationProp<RootStackParamList>,
  "navigate" | "goBack"
>;
type Props = {
  navigation: Navigation;
  route?: { params?: { game?: GameKey } };
  embedded?: boolean;
};
const panel = "#1B2931",
  ink = "#F0EDE5",
  muted = "#AEB7BC",
  gold = "#D5BD86";
const featured: GameKey[] = ["pool"];

export function GamingLounge({ navigation, route, embedded = false }: Props) {
  const { wallet, session } = useAuth(),
    insets = useSafeAreaInsets(),
    { width } = useWindowDimensions();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState<GameCategory>("All");
  const [selected, setSelected] = useState<GameKey | null>(
    route?.params?.game ?? null,
  );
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
        const next = validRecentGames([
          ...history.current,
          ...validRecentGames(stored),
        ]);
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
  const results = discoverGames(search, category),
    isBrowsing = !search.trim() && category === "All";
  const columns = width >= 900 ? 4 : width >= 650 ? 3 : 2;
  const tileWidth = (Math.min(width, 960) - 36 - (columns - 1) * 10) / columns;
  const card = (key: GameKey, hero = false) => {
    const game = gameInfo(key);
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={`Play ${game.title}`}
        accessibilityHint="Choose Free, Coins or Crystals and find players"
        onPress={() => setSelected(key)}
        style={({ pressed }) => [
          s.card,
          hero ? { width: "100%" } : { width: tileWidth },
          pressed && s.pressed,
        ]}
      >
        <GameArtwork
          game={key}
          height={hero ? 182 : Math.round(tileWidth * 0.78)}
        />
        {hero ? (
          <LinearGradient
            colors={["transparent", "rgba(8,19,24,.94)"]}
            style={s.heroShade}
          />
        ) : null}
        <View style={[s.cardCopy, hero && s.heroCopy]}>
          <Text style={[s.gameTitle, hero && s.heroTitle]} numberOfLines={2}>
            {game.title}
          </Text>
          <Text style={s.meta}>{game.seats} players</Text>
          {hero ? (
            <View style={s.cardFoot}>
              <Text style={s.cardHint}>
                {key === "pool" || key === "carrom"
                  ? "Aim. Strike. Celebrate."
                  : "Your team. Your next move."}
              </Text>
              <ArrowRight color={gold} size={16} />
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };
  return (
    <View style={[s.root, { paddingTop: embedded ? 0 : insets.top }]}>
      {!embedded ? <StatusBar style="light" /> : null}
      <View style={s.header}>
        {!embedded ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={s.icon}
          >
            <ChevronLeft color={ink} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={s.overline}>SNUGGLEE PLAY</Text>
          <Text style={s.title}>Let’s play.</Text>
        </View>
        <View style={s.voice}>
          <Headphones color="#ABD1BC" size={15} />
          <Text style={s.voiceText}>With voice</Text>
        </View>
      </View>
      <FlatList
        key={`games-${columns}`}
        data={results}
        numColumns={columns}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          s.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        columnWrapperStyle={s.gridRow}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
        windowSize={3}
        ListHeaderComponent={
          <>
            <View style={s.walletRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Coin wallet"
                accessibilityHint={`Balance: ${Number(wallet?.coins || 0).toLocaleString()} Coins`}
                onPress={() => navigation.navigate("Wallet")}
                style={s.balance}
              >
                <SnuggleeCoin size={23} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.balanceLabel}>Coins</Text>
                  <Text
                    style={s.balanceValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {Number(wallet?.coins || 0).toLocaleString()}
                  </Text>
                </View>
                <ArrowRight size={14} color={muted} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Crystal wallet"
                accessibilityHint={`Balance: ${Number(wallet?.crystals || 0).toLocaleString()} Crystals`}
                onPress={() => navigation.navigate("Wallet")}
                style={s.balance}
              >
                <Gem color="#97C3D3" size={23} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.balanceLabel}>Crystals</Text>
                  <Text
                    style={s.balanceValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {Number(wallet?.crystals || 0).toLocaleString()}
                  </Text>
                </View>
                <ArrowRight size={14} color={muted} />
              </Pressable>
            </View>
            <View style={s.search}>
              <Search size={18} color={muted} />
              <TextInput
                accessibilityLabel="Search game catalogue"
                value={search}
                onChangeText={setSearch}
                placeholder="Find your next game"
                placeholderTextColor={muted}
                style={s.searchInput}
                autoCorrect={false}
                returnKeyType="search"
              />
              {search ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear game search"
                  onPress={() => setSearch("")}
                  style={s.icon}
                >
                  <X size={17} color={muted} />
                </Pressable>
              ) : null}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.filters}
            >
              {gameCategories.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="tab"
                  accessibilityLabel={`${c} games`}
                  accessibilityState={{ selected: category === c }}
                  onPress={() => setCategory(c)}
                  style={[s.filter, category === c && s.filterOn]}
                >
                  <Text
                    style={[s.filterText, category === c && s.filterTextOn]}
                  >
                    {c}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {isBrowsing && recent.length ? (
              <>
                <Text style={s.sectionTitle}>Recently opened</Text>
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
                      style={s.recentItem}
                    >
                      <View style={s.recentArt}>
                        <GameArtwork game={key} height={64} />
                      </View>
                      <Text style={s.recentTitle} numberOfLines={2}>
                        {gameInfo(key).title}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}
            {isBrowsing ? (
              <>
                <View style={s.sectionHeading}>
                  <Text style={s.sectionTitle}>Take your shot</Text>
                  <Text style={s.caption}>8-BALL · TWO PLAYERS</Text>
                </View>
                <View style={s.featured}>
                  {featured.map((key) => card(key, true))}
                </View>
                <View style={s.entryNote}>
                  <Text style={s.entryTitle}>Free · Coins · Crystals</Text>
                  <Text style={s.caption}>
                    Match with real players. Voice and music are optional.
                  </Text>
                </View>
              </>
            ) : null}
            <View style={s.sectionHeading}>
              <Text style={s.sectionTitle}>
                {isBrowsing
                  ? "All games"
                  : category === "All"
                    ? "Search results"
                    : `${category} games`}
              </Text>
              <Text accessibilityLiveRegion="polite" style={s.caption}>
                {results.length} {results.length === 1 ? "game" : "games"}
              </Text>
            </View>
          </>
        }
        renderItem={({ item }) => card(item.key)}
        ListEmptyComponent={
          <View style={s.empty}>
            <Text style={s.emptyTitle}>No games found</Text>
            <Text style={s.caption}>
              Try a different name or browse all games.
            </Text>
            <Action
              label="Reset game filters"
              onPress={() => {
                setCategory("All");
                setSearch("");
              }}
            />
          </View>
        }
        ListFooterComponent={
          <View style={s.footer}>
            <Headphones size={16} color={muted} />
            <Text style={s.footerText}>
              Pick a game. Find your people. Play together.
            </Text>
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

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.action, pressed && s.pressed]}
    >
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#10191F" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
  },
  title: {
    fontSize: 27,
    fontWeight: "700",
    letterSpacing: -0.65,
    color: ink,
    marginTop: 4,
  },
  overline: { fontSize: 9, letterSpacing: 1.7, fontWeight: "700", color: gold },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  voice: { flexDirection: "row", alignItems: "center", gap: 5 },
  voiceText: { fontSize: 11, color: "#ABD1BC", fontWeight: "600" },
  content: {
    paddingHorizontal: 18,
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
  },
  walletRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  balance: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: panel,
    borderWidth: 1,
    borderColor: "#2B3C44",
    flexDirection: "row",
    gap: 9,
    alignItems: "center",
    paddingHorizontal: 12,
  },
  balanceLabel: { fontSize: 10, color: muted },
  balanceValue: { fontSize: 15, color: ink, fontWeight: "700", marginTop: 2 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 13,
    backgroundColor: panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2B3C44",
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    color: ink,
    fontSize: 14,
    paddingVertical: 11,
  },
  filters: { gap: 8, paddingVertical: 14 },
  filter: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: panel,
  },
  filterOn: { backgroundColor: "#8BDAC3" },
  filterText: { fontSize: 12, fontWeight: "600", color: muted },
  filterTextOn: { color: "#222729" },
  sectionHeading: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    marginTop: 6,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: ink,
  },
  caption: { fontSize: 11, color: muted, lineHeight: 17 },
  featured: { flexDirection: "row", gap: 12, marginBottom: 14 },
  card: {
    backgroundColor: panel,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#2B3C44",
  },
  heroShade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 135,
  },
  heroCopy: { position: "absolute", bottom: 0, left: 0, right: 0, padding: 17 },
  heroTitle: { fontSize: 26, lineHeight: 30 },
  cardCopy: { paddingHorizontal: 12, paddingVertical: 12, minHeight: 67 },
  gameTitle: { fontSize: 15, fontWeight: "700", color: ink, lineHeight: 18 },
  meta: { fontSize: 11, color: muted, marginTop: 4 },
  cardFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 4,
    alignItems: "center",
    marginTop: 12,
  },
  cardHint: { fontSize: 10, color: gold, flex: 1, lineHeight: 14 },
  gridRow: { gap: 10, marginBottom: 12 },
  entryNote: { paddingBottom: 17, gap: 5 },
  entryTitle: { color: gold, fontSize: 12, fontWeight: "600" },
  recent: { gap: 12, paddingTop: 12, paddingBottom: 18 },
  recentItem: { width: 78, alignItems: "center" },
  recentArt: { width: 70, height: 64, borderRadius: 14, overflow: "hidden" },
  recentTitle: {
    color: muted,
    fontSize: 10,
    lineHeight: 14,
    textAlign: "center",
    marginTop: 6,
  },
  footer: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    paddingVertical: 18,
  },
  footerText: { fontSize: 11, lineHeight: 17, color: muted, flex: 1 },
  pressed: { opacity: 0.75 },
  empty: { padding: 18, alignItems: "center", gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: "600", color: ink },
  action: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: gold,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { color: "#222729", fontSize: 14, fontWeight: "700" },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,.65)",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sheet: {
    width: "100%",
    maxWidth: 620,
    backgroundColor: "#1A2128",
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: "#39424A",
  },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#65707A",
    marginTop: 10,
    marginBottom: 9,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 14,
  },
  sheetContent: { gap: 14 },
  sheetIntro: { color: muted, fontSize: 12, lineHeight: 19 },
  rulePanel: { padding: 15, borderRadius: 14, backgroundColor: panel },
  ruleText: { color: ink, fontSize: 13, lineHeight: 21 },
  loading: { gap: 10, padding: 20, alignItems: "center" },
  room: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#37424B",
  },
  roomIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#304139",
    alignItems: "center",
    justifyContent: "center",
  },
  roomName: { color: ink, fontSize: 14, fontWeight: "600", marginBottom: 4 },
  sheetFoot: {
    fontSize: 10,
    color: muted,
    textAlign: "center",
    lineHeight: 16,
  },
});
