import { useThemeStyles, type AppPalette, useAppTheme } from "../theme/appearance";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { AudioLines, ChevronRight, Headphones, Plus, Users } from "./VoiceIcons";
import type { DiscoverRoom } from "../services/discovery";
import { roomLooks } from "../room/roomThemes";
import { LiveRoomBackdrop } from "./LiveRoomBackdrop";
import { DiscoveryPortrait } from "./DiscoveryPortrait";
import { RoomPhoto } from "./RoomPhoto";
import { Avatar } from "./Avatar";

const languages: Record<string, string> = {
  hi: "Hindi", en: "English", id: "Indonesian", ar: "Arabic", de: "German",
};
const language = (room: DiscoverRoom) => {
  const code = room.languageCode.trim().toLowerCase();
  return languages[code] || code.toUpperCase();
};

type Filter = { key: string; label: string; matches: (r: DiscoverRoom) => boolean };
const all: Filter = { key: "all", label: "All rooms", matches: () => true };
const small: Filter = {
  key: "small", label: "1–5 people", matches: r => r.listenerCount > 0 && r.listenerCount <= 5,
};

function availableFilters(rooms: DiscoverRoom[]) {
  const options = [all];
  if (rooms.some(small.matches) && !rooms.every(small.matches)) options.push(small);
  const codes = new Set(rooms.map(language));
  if (codes.size > 1) {
    for (const label of codes) {
      if (label) options.push({ key: "lang:" + label, label, matches: r => language(r) === label });
    }
  }
  const categories = new Map(rooms.map(r => [r.category.trim().toLowerCase(), r.category.trim()]));
  if (categories.size > 1) {
    for (const [key, label] of categories) {
      if (key) options.push({ key: "topic:" + key, label, matches: r => r.category.trim().toLowerCase() === key });
    }
  }
  return options;
}

type Props = {
  rooms: DiscoverRoom[];
  loading: boolean;
  failed: boolean;
  onJoin: (id: string) => void;
  onStart: () => void;
  onScene?: (scene: (typeof roomLooks)[number]["scene"]) => void;
  onRetry: () => void;
};

const sceneColors = {
  pavilion: { base: "#072E42", paper: "#F6D898", shadow: "#032239" },
  peachfm: { base: "#FFD3A3", paper: "#FFF1C9", shadow: "#6E2F16" },
  slipstream: { base: "#102A79", paper: "#CCFF52", shadow: "#061749" },
};
const scenes = [...roomLooks].sort((a, b) => {
  const order = { pavilion: 0, peachfm: 1, slipstream: 2 };
  return order[a.scene] - order[b.scene];
});

/** Choosing the illustrated backdrop opens the editable creation form. Never start a live session from Home. */
function SceneChoices({ onScene, empty }: { onScene: NonNullable<Props["onScene"]>; empty: boolean }) {
  const s = useThemeStyles(buildStyles);
  return (
    <View style={s.hostSection}>
      <Text accessibilityRole="header" style={s.heading}>Host a room</Text>
      {empty && (
        <Text accessibilityLiveRegion="polite" style={s.invite}>
          No public rooms are live yet. Pick a scene and invite a friend.
        </Text>
      )}
      <View style={s.posters}>
        {scenes.map(({ name, scene }) => {
          const colors = sceneColors[scene];
          return (
            <Pressable key={scene} accessibilityRole="button"
              accessibilityLabel={`Create a room with ${name}`}
              accessibilityHint="Review the room name, theme and privacy before going live"
              onPress={() => onScene(scene)}
              style={({ pressed }) => [s.poster, { backgroundColor: colors.base }, pressed && s.pressed]}>
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <LiveRoomBackdrop themeKey={scene} preview />
                <LinearGradient colors={[colors.shadow + "E3", colors.shadow + "80", colors.shadow + "00"]}
                  locations={[0, 0.5, 1]} style={s.posterShade} />
              </View>
              <Text adjustsFontSizeToFit minimumFontScale={.76} maxFontSizeMultiplier={1.3}
                numberOfLines={2} style={[s.posterTitle, scene === "slipstream" && s.speed]}>
                {name}
              </Text>
              <View style={[s.plus, { backgroundColor: colors.paper }]}>
                <Plus size={18} strokeWidth={2.6} color={colors.shadow} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function HomeRooms({ rooms, loading, failed, onJoin, onStart, onRetry, onScene }: Props) {
  const s = useThemeStyles(buildStyles);

  const [filterKey, setFilterKey] = useState(all.key);
  const filters = useMemo(() => availableFilters(rooms), [rooms]);
  const active = filters.find(f => f.key === filterKey) || all;
  React.useEffect(() => {
    if (filterKey !== active.key) setFilterKey(active.key);
  }, [active.key, filterKey]);
  const list = rooms.filter(active.matches);
  // Keep the backend order within each group. Don't spotlight an empty room.
  const featured = list.find(r => r.activeSpeakers > 0) || list.find(r => r.listenerCount > 0);
  const rest = list.filter(r => r !== featured);
  if (failed || !rooms.length) {
    const waiting = loading && !failed;
    if (onScene) {
      return (
        <View>
          {failed || waiting ? (
            <View style={s.notice} accessibilityLiveRegion="polite">
              <Text style={s.noticeText}>{failed ? "Couldn’t load live rooms." : "Finding live rooms…"}</Text>
              {failed && (
                <Pressable accessibilityRole="button" onPress={onRetry} style={s.retry}>
                  <Text style={s.retryText}>Try again</Text>
                </Pressable>
              )}
            </View>
          ) : null}
          <SceneChoices empty={!waiting && !failed} onScene={onScene} />
        </View>
      );
    }
    return (
      <View style={[s.spotlight, s.empty]} accessibilityLiveRegion="polite">
        <Scene themeKey="skyloft" />
        <Text style={s.title}>
          {failed ? "Couldn’t load rooms" : waiting ? "Finding live rooms…" : "Be the first host"}
        </Text>
        {!waiting && <>
          <Text style={s.subtitle}>
            {failed ? "Check your connection and try again." : "No rooms are live yet. Start one and invite a friend."}
          </Text>
          <Pressable accessibilityRole="button" onPress={failed ? onRetry : onStart} style={s.join}>
            {!failed && <Plus size={18} color="#31215F" />}
            <Text style={s.joinText}>{failed ? "Try again" : "Start a room"}</Text>
          </Pressable>
        </>}
      </View>
    );
  }
  return (
    <View>
      {filters.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          {filters.map(f => (
            <Pressable key={f.key} accessibilityRole="button" accessibilityLabel={f.label + " room filter"}
              accessibilityState={{ selected: active.key === f.key }} onPress={() => setFilterKey(f.key)}
              style={({ pressed }) => [s.hitArea, pressed && s.pressed]}>
              <View style={[s.chip, active.key === f.key && s.selected]}>
                <Text numberOfLines={1} style={[s.chipText, active.key === f.key && s.selectedText]}>{f.label}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {featured && <RoomCard key={featured.id} room={featured} onJoin={onJoin} spotlight />}
      {onScene && <SceneChoices empty={false} onScene={onScene} />}
      {rest.length > 0 && (
        <View style={s.list}>
          <Text style={s.heading}>{featured ? "More rooms" : "Open rooms"}</Text>
          {rest.map(room => <RoomCard key={room.id} room={room} onJoin={onJoin} />)}
        </View>
      )}
    </View>
  );
}

function Scene({ themeKey }: { themeKey: string }) {
  const panoramic = roomLooks.some(look => look.scene === themeKey);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, panoramic && { top: "-50%" }]}>
        <LiveRoomBackdrop themeKey={themeKey} preview />
      </View>
      <LinearGradient colors={["#100C26DF", "#1109239A", "#11092300"]}
        locations={[0, 0.49, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill} />
      <LinearGradient colors={["#070B2066", "#070B2000", "#070B2066"]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

function RoomCard({ room, onJoin, spotlight }: Pick<Props, "onJoin"> & { room: DiscoverRoom; spotlight?: boolean }) {
  const { colors: palette } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const host = room.creator?.display_name?.trim();
  const byline = host ? "With " + host : "Room " + room.publicId;
  const details = [language(room), room.category].filter(Boolean).join("  ·  ");
  const people = room.listenerCount + (room.listenerCount === 1 ? " person" : " people");
  const stage = room.activeSpeakers + " on stage";
  const label = ["Join " + room.name, byline, details, people, stage, room.themeName].filter(Boolean).join(", ");
  if (spotlight) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        onPress={() => onJoin(room.id)} style={({ pressed }) => [s.spotlight, pressed && s.pressed]}>
        <Scene themeKey={room.themeKey} />
        <View style={s.top}>
          <View style={s.live}>
            <AudioLines size={15} strokeWidth={2.6} color="#95FFD9" />
            <Text style={s.liveText}>LIVE</Text>
          </View>
          <Text numberOfLines={1} style={s.details}>{details}</Text>
          {room.themeName && (
            <View style={s.sceneLabel}>
              <Text numberOfLines={1} style={s.sceneName}>{room.themeName}</Text>
            </View>
          )}
        </View>
        <View style={s.featureInfo}>
          <View style={s.flex}>
            <Text style={s.title} numberOfLines={2}>{room.name}</Text>
            <View style={s.host}>
              {host && room.creator?.avatar_url ? (
                <Avatar name={host} uri={room.creator.avatar_url} size={28} />
              ) : null}
              <Text style={s.subtitle} numberOfLines={1}>{byline}</Text>
            </View>
          </View>
          {room.coverUrl ? (
            <View style={s.photoFrame}>
              <RoomPhoto uri={room.coverUrl} category={room.category} size={62} />
            </View>
          ) : null}
        </View>
        <View style={s.bottom}>
          <View style={s.join}>
            <Headphones size={18} color="#31215F" strokeWidth={2.3} />
            <Text style={s.joinText}>Join room</Text>
          </View>
          <View style={s.attendance}>
            <Text style={s.people}>{people}</Text>
            {room.activeSpeakers > 0 && <Text style={s.stage}>{stage}</Text>}
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      onPress={() => onJoin(room.id)} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <DiscoveryPortrait room={room} size={64} />
      <View style={s.flex}>
        <Text style={s.rowTitle} numberOfLines={2}>{room.name}</Text>
        <Text style={s.byline} numberOfLines={1}>{byline}</Text>
        <Text style={s.meta} numberOfLines={1}>{details}</Text>
      </View>
      <View style={s.rowEnd}>
        <View style={s.count}>
          <Users size={14} color="#176651" />
          <Text style={s.countText}>{room.listenerCount}</Text>
        </View>
        <ChevronRight size={18} color={palette.muted} />
      </View>
    </Pressable>
  );
}

const buildStyles = ({ colors: palette }: AppPalette) => StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  hostSection: { marginHorizontal: 16, marginTop: 16 },
  invite: { fontSize: 14, lineHeight: 20, color: palette.muted, marginLeft: 2, marginTop: 3 },
  posters: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 10 },
  poster: { flex: 1, minWidth: 0, overflow: "hidden", aspectRatio: .62, maxHeight: 228, minHeight: 138,
    borderRadius: 19, justifyContent: "space-between", paddingVertical: 11, paddingHorizontal: 7 },
  posterShade: { position: "absolute", top: 0, left: 0, right: 0, height: "55%" },
  posterTitle: { fontSize: 15, fontWeight: "800", textAlign: "center", color: "white", letterSpacing: -.35,
    textShadowColor: "#10092380", textShadowOffset: {width: 0, height: 1}, textShadowRadius: 4 },
  speed: { fontStyle: "italic", fontWeight: "900" },
  plus: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", alignSelf: "flex-end" },
  notice: { marginHorizontal: 16, marginTop: 10, paddingHorizontal: 12, paddingVertical: 3, minHeight: 48, borderRadius: 15,
    backgroundColor: palette.surface, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  noticeText: { flex: 1, fontSize: 14, color: palette.muted },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  retryText: { color: palette.violet, fontWeight: "700" },
  filters: { paddingHorizontal: 18, gap: 8, paddingTop: 6 },
  hitArea: { minHeight: 44, justifyContent: "center" },
  chip: { minHeight: 35, maxWidth: 200, paddingHorizontal: 15, paddingVertical: 6, borderRadius: 22,
    alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  selected: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipText: { color: palette.muted, fontSize: 13, fontWeight: "600" },
  selectedText: { color: palette.onAccent },
  spotlight: { borderRadius: 24, overflow: "hidden", backgroundColor: "#201938", padding: 18,
    marginHorizontal: 16, marginTop: 10 },
  empty: { alignItems: "flex-start", justifyContent: "center", minHeight: 176, gap: 10, paddingRight: 48 },
  top: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  sceneLabel: { marginLeft: "auto", maxWidth: "100%", backgroundColor: "#100B25C4", borderRadius: 15,
    paddingHorizontal: 10, paddingVertical: 5, borderColor: "#FFDBAD70", borderWidth: 1 },
  sceneName: { color: "#FFE6C8", fontSize: 12, fontWeight: "700" },
  live: { flexDirection: "row", gap: 5, alignItems: "center", borderRadius: 8, paddingHorizontal: 8,
    paddingVertical: 5, backgroundColor: "#103D3A" },
  liveText: { color: "#95FFD9", fontSize: 11, letterSpacing: 0.8, fontWeight: "800" },
  details: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#F6F2FF",
    textShadowColor: "#100923CE", textShadowOffset: {width: 0, height: 1}, textShadowRadius: 5 },
  featureInfo: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 23 },
  title: { color: "white", fontSize: 26, letterSpacing: -0.65, fontWeight: "800", textShadowColor: "#100923AA", textShadowOffset: {width: 0, height: 1}, textShadowRadius: 6 },
  host: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 6 },
  subtitle: { color: "#F8F5FF", fontSize: 14, flexShrink: 1, fontWeight: "500" },
  photoFrame: { padding: 3, borderRadius: 18, backgroundColor: "#FFFFFF42", borderWidth: 1, borderColor: "#FFFFFF80" },
  bottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  join: { backgroundColor: "white", borderRadius: 24, paddingHorizontal: 18, gap: 8, minHeight: 44, paddingVertical: 9,
    flexDirection: "row", alignItems: "center", justifyContent: "center", maxWidth: "100%" },
  joinText: { color: "#31215F", fontWeight: "700", fontSize: 15, flexShrink: 1 },
  attendance: { alignItems: "flex-end", backgroundColor: "#160E3799", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  people: { color: "white", fontWeight: "700", fontSize: 13 },
  stage: { color: "#ECE7FF", fontSize: 12, marginTop: 2 },
  list: { marginHorizontal: 16, marginTop: 22 },
  heading: { fontWeight: "700", fontSize: 21, letterSpacing: -0.55, color: palette.text, marginLeft: 2, marginBottom: 2 },
  row: { backgroundColor: palette.surface, marginTop: 10, borderWidth: 1, borderColor: palette.line, borderRadius: 20,
    padding: 12, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 94 },
  rowTitle: { color: palette.text, fontSize: 16, letterSpacing: -0.25, fontWeight: "700" },
  byline: { color: palette.muted, fontSize: 13, marginTop: 4 },
  meta: { color: palette.violet, fontSize: 12, fontWeight: "600", marginTop: 6 },
  rowEnd: { gap: 9, alignItems: "flex-end" },
  count: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 9, backgroundColor: "#DEF7EE", paddingVertical: 4, paddingHorizontal: 7 },
  countText: { color: "#176651", fontSize: 12, fontWeight: "700" },
});
