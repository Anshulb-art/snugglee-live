import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowLeft, ChevronRight, RefreshCw, Trophy } from "lucide-react-native";
import { Avatar } from "../components/Avatar";
import { RankingPodium, type PodiumEntry } from "../components/RankingPodium";
import { useAuth } from "../context/AuthContext";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { useAppTheme } from "../theme/appearance";

type Props = NativeStackScreenProps<RootStackParamList, "Rankings">;
const tracks = { user: "Members", host: "Hosts", gifter: "Gifters" } as const;
type Track = keyof typeof tracks;
type Entry = Omit<PodiumEntry, "onPress"> & { detail?: string; hasProfile: boolean };
type Board = { state: "loading" | "failed" } | { state: "ready"; entries: Entry[] };
const night = "#150F21";

async function loadBoard(track: Track, signal: AbortSignal): Promise<Entry[]> {
  const column = `${track}_points` as const;
  const scores = await supabase.from("level_progress")
    .select(`user_id,points:${column}`)
    .gt(column, 0)
    .order(column, { ascending: false })
    .order("user_id", { ascending: true })
    .limit(50)
    .abortSignal(signal);
  if (scores.error) throw scores.error;
  if (signal.aborted || !scores.data.length) return [];

  const people = await supabase.from("profiles")
    .select("id,display_name,username,avatar_url,verified,public_id")
    .in("id", scores.data.map((row) => row.user_id))
    .abortSignal(signal);
  if (people.error) throw people.error;
  const profiles = new Map(people.data.map((person) => [person.id, person]));
  return scores.data.map((row) => {
    const p = profiles.get(row.user_id);
    const detail = [p?.username ? `@${p.username}` : "", p?.public_id ? `ID ${p.public_id}` : ""]
      .filter(Boolean).join("  ·  ");
    return {
      id: row.user_id,
      points: Number(row.points),
      name: p?.display_name || p?.username || "Member",
      uri: p?.avatar_url,
      verified: p?.verified,
      hasProfile: !!p,
      detail,
    };
  });
}

export function RankingsScreen({ navigation }: Props) {
  const { session } = useAuth();
  const viewer = session?.user.id;
  const insets = useSafeAreaInsets();
  const [track, setTrack] = useState<Track>("user");
  const [revision, setRevision] = useState(0);
  const retry = () => setRevision((n) => n + 1);
  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={[s.header, { marginLeft: insets.left, marginRight: insets.right }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" style={s.icon} onPress={() => navigation.goBack()}>
          <ArrowLeft size={22} color="#FFFAF1" />
        </Pressable>
        <Text accessibilityRole="header" style={s.title}>Rankings</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Refresh rankings" style={s.icon} onPress={retry}>
          <RefreshCw size={18} color="#EAD1A5" />
        </Pressable>
      </View>
      <View style={[s.tabs, { marginLeft: 16 + insets.left, marginRight: 16 + insets.right }]}>
        {(Object.keys(tracks) as Track[]).map((key) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityLabel={tracks[key]}
            accessibilityState={{ selected: track === key }} onPress={() => setTrack(key)} style={s.tab}>
            {track === key ? (
              <LinearGradient colors={["#FFF0CA", "#EABB79"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
            ) : null}
            <Text adjustsFontSizeToFit maxFontSizeMultiplier={1.5} numberOfLines={1}
              style={[s.tabLabel, track === key && s.selected]}>{tracks[key]}</Text>
          </Pressable>
        ))}
      </View>
      {viewer ? (
        <BoardView key={`${viewer}:${track}:${revision}`} {...{ viewer, track, retry, navigation }} />
      ) : null}
    </View>
  );
}

type BoardProps = Pick<Props, "navigation"> & { viewer: string; track: Track; retry: () => void };
function BoardView({ navigation, viewer, track, retry }: BoardProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const [board, setBoard] = useState<Board>({ state: "loading" });
  useEffect(() => {
    const request = new AbortController();
    loadBoard(track, request.signal).then(
      (entries) => { if (!request.signal.aborted) setBoard({ state: "ready", entries }); },
      () => { if (!request.signal.aborted) setBoard({ state: "failed" }); },
    );
    return () => request.abort();
  }, [track]);
  const entries = board.state === "ready" ? board.entries : [];
  const first = entries[0];
  const open = (entry: Entry) => entry.hasProfile
    ? () => navigation.navigate("MemberProfile", { userId: entry.id })
    : undefined;
  const safe = { paddingLeft: insets.left + 12, paddingRight: insets.right + 12 };

  // A member's database permissions can limit progress to their own row.
  // Never label that private score as a first-place result.
  let stage: React.ReactNode;
  if (board.state === "loading") {
    stage = <ActivityIndicator accessibilityLabel="Loading rankings" color="#FFDC97" style={s.status} />;
  } else if (board.state === "failed") {
    stage = (
      <View style={s.status}>
        <Text accessibilityLiveRegion="polite" style={s.message}>Couldn’t load the rankings.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Retry" onPress={retry} style={s.action}>
          <Text style={s.actionText}>Try again</Text>
        </Pressable>
      </View>
    );
  } else if (!first) {
    stage = (
      <View style={s.status}>
        <Trophy size={38} color="#FFE0A4" />
        <Text style={s.message}>No scores to show yet</Text>
      </View>
    );
  } else if (entries.length === 1 && first.id === viewer) {
    stage = (
      <View style={s.status}>
        <Avatar name={first.name} uri={first.uri} verified={first.verified} size={78} />
        <Text style={s.message}>Your points</Text>
        <Text style={s.personal}>{first.points.toLocaleString()}</Text>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Progression")} style={s.action}>
          <Text style={s.actionText}>My levels</Text>
          <ChevronRight color="#FFE0A4" size={16} />
        </Pressable>
      </View>
    );
  } else {
    stage = <RankingPodium unit="points" entries={entries.slice(0, 3).map((entry) => ({ ...entry, onPress: open(entry) }))} />;
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: board.state === "ready" && entries.length > 3 ? colors.surface : night }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 18 }}
      data={entries.slice(3)}
      keyExtractor={(row) => row.id}
      initialNumToRender={8}
      ListHeaderComponent={
        <>
          <View style={[s.sky, safe]}>
            <Image style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false}
              source={require("../../assets/room-scenes/skyloft.jpg")} />
            <LinearGradient style={StyleSheet.absoluteFill}
              locations={[0, .35, .68, 1]} colors={[night, "#180E264D", "#150D22C9", night]} />
            <View style={s.eyebrow}>
              <View style={s.line} />
              <Text style={s.period}>ALL-TIME POINTS</Text>
              <View style={s.line} />
            </View>
            {stage}
          </View>
          {entries.length > 3 ? (
            <View style={{ backgroundColor: night }}>
              <View style={[s.columns, safe, { backgroundColor: colors.surface }]}>
                <Text style={[s.column, { color: colors.muted }]}>Rank</Text>
                <Text style={[s.column, { color: colors.muted, flex: 1, paddingLeft: 12 }]}>Member</Text>
                <Text style={[s.column, { color: colors.muted }]}>Points</Text>
              </View>
            </View>
          ) : null}
        </>
      }
      renderItem={({ item, index }) => (
        <Pressable
          accessible accessibilityLabel={`Rank ${index + 4}, ${item.name}${item.verified ? ", verified" : ""}, ${item.points.toLocaleString()} points`}
          accessibilityRole={item.hasProfile ? "button" : "text"}
          disabled={!item.hasProfile} onPress={open(item)}
          style={({ pressed }) => [s.row, safe, { borderColor: colors.line,
            backgroundColor: pressed ? colors.raised : item.id === viewer ? colors.lilac : colors.surface }]}>
          <Text maxFontSizeMultiplier={1.6} style={[s.rank, { color: colors.muted }]}>{index + 4}</Text>
          <Avatar size={37} name={item.name} uri={item.uri} verified={item.verified} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[s.name, { color: colors.text }]}>{item.name}</Text>
            {item.detail ? <Text numberOfLines={1} style={[s.detail, { color: colors.muted }]}>{item.detail}</Text> : null}
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[s.points, { color: colors.gold }]}>
            {item.points.toLocaleString()}
          </Text>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: night },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, paddingVertical: 5 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  title: { color: "#FFFAF1", fontWeight: "700", fontSize: 20 },
  tabs: { flexDirection: "row", backgroundColor: "#2B2138", borderWidth: 1, borderColor: "#FFFFFF22", borderRadius: 26, padding: 3 },
  tab: { flex: 1, minHeight: 44, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  tabLabel: { color: "#DFD7E8", fontSize: 14, fontWeight: "600" },
  selected: { color: "#382636", fontWeight: "700" },
  sky: { backgroundColor: night, paddingBottom: 8 },
  eyebrow: { alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 12, paddingVertical: 20 },
  period: { color: "#FFE5AA", letterSpacing: 1.7, fontSize: 11, fontWeight: "700" },
  line: { height: 1, width: 24, backgroundColor: "#EFD19A70" },
  columns: { flexDirection: "row", gap: 5, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignItems: "center", paddingVertical: 14 },
  column: { fontWeight: "600", fontSize: 12 },
  row: { minHeight: 69, paddingVertical: 10, alignItems: "center", flexDirection: "row", gap: 11, borderTopWidth: StyleSheet.hairlineWidth },
  rank: { textAlign: "center", fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"], minWidth: 29 },
  name: { fontWeight: "600", fontSize: 15 },
  detail: { marginTop: 4, fontSize: 12 },
  points: { textAlign: "right", fontWeight: "700", fontVariant: ["tabular-nums"], fontSize: 15, maxWidth: "32%" },
  status: { minHeight: 270, alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 16 },
  message: { color: "#FFF7EE", fontSize: 17, fontWeight: "600", textAlign: "center" },
  personal: { color: "#FFE0A4", fontSize: 27, fontWeight: "700" },
  action: { minHeight: 44, flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 20, borderRadius: 22, backgroundColor: "#352639" },
  actionText: { color: "#FFE0A4", fontSize: 14, fontWeight: "600" },
});
