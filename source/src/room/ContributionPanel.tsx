import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, useWindowDimensions, View } from "react-native";
import { Avatar } from "../components/Avatar";
import { RankingPodium } from "../components/RankingPodium";
import { supabase } from "../services/supabase";
import { useLiveRoom } from "./LiveRoomProvider";
import type { RoomPerson } from "./api";
import { roomStyles as s } from "./RoomSurface";
import { useRoomTone } from "./RoomTone";

type Period = "day" | "week" | "all";
type Supporter = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  public_id: number | null;
  coins: number;
};
const periods: { key: Period; label: string }[] = [
  { key: "day", label: "Today" },
  { key: "week", label: "This week" },
  { key: "all", label: "All time" },
];
const emptyCopy: Record<Period, string> = {
  day: "No gifts yet today.",
  week: "No gifts yet this week.",
  all: "No gifts in this room yet.",
};

type Props = { onPerson: (p: RoomPerson) => void };

export function ContributionPanel({ onPerson }: Props) {
  const { snapshot } = useLiveRoom();
  const tone = useRoomTone();
  const roomId: string | undefined = snapshot?.room?.id;
  const [period, setPeriod] = useState<Period>("day");
  const [version, setVersion] = useState(0);
  return (
    <View style={{ flexShrink: 1 }}>
      <View style={[s.row, { gap: 5, marginBottom: 8 }]}>
        {periods.map((p) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={p.label}
            accessibilityState={{ selected: p.key === period }}
            key={p.key}
            onPress={() => setPeriod(p.key)}
            style={{
              minHeight: 44, flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 22,
              backgroundColor: p.key === period ? tone.accent : tone.panel,
            }}
          >
            <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.5}
              style={{ color: p.key === period ? tone.onAccent : tone.muted, fontSize: 13, fontWeight: "600" }}>
              {p.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {roomId && snapshot ? (
        <Contributions key={`${roomId}:${period}:${version}`} roomId={roomId} members={snapshot.members}
          onPerson={onPerson} period={period} retry={() => setVersion((n) => n + 1)} />
      ) : <Text style={{ color: tone.muted, paddingVertical: 24 }}>Room unavailable.</Text>}
    </View>
  );
}

function Contributions({ roomId, period, members, onPerson, retry }: Props & {
  roomId: string; period: Period; members: RoomPerson[]; retry: () => void;
}) {
  const tone = useRoomTone();
  const { height, fontScale } = useWindowDimensions();
  const [rows, setRows] = useState<Supporter[] | "failed" | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await supabase.rpc("room_contribution_ranking", {
          p_room: roomId,
          p_period: period,
          p_limit: 20,
        }).abortSignal(controller.signal);
        if (!controller.signal.aborted) setRows(error || !Array.isArray(data?.rows) ? "failed" : data.rows);
      } catch {
        if (!controller.signal.aborted) setRows("failed");
      }
    }
    void load();
    return () => controller.abort();
  }, [roomId, period]);

  if (rows === "failed") {
    return (
      <Pressable accessibilityRole="button" onPress={retry} style={{ paddingVertical: 24 }}>
        <Text style={[s.muted, { color: tone.muted, textAlign: "center" }]}>Couldn’t load supporters. Tap to retry.</Text>
      </Pressable>
    );
  }
  if (rows === null) return <ActivityIndicator accessibilityLabel="Loading supporters" color={tone.accent} style={{ paddingVertical: 24 }} />;
  if (!rows.length) return <Text style={[s.muted, { color: tone.muted, textAlign: "center", paddingVertical: 24 }]}>{emptyCopy[period]}</Text>;

  // Quiet view and larger text use the simple, full-width list for every rank.
  const top = tone.key === "quiet" || fontScale > 1.4 ? 0 : Math.min(rows.length, 3);
  const present = new Map(members.map((member) => [member.user_id, member]));
  const podium = rows.slice(0, top).map((row) => {
    const member = present.get(row.user_id);
    return {
      id: row.user_id, name: row.display_name || "Member", uri: row.avatar_url, points: Number(row.coins),
      verified: member?.profiles.verified, onPress: member ? () => onPerson(member) : undefined,
    };
  });

  return (
    <FlatList
      style={{ maxHeight: Math.floor(height * 0.55), flexShrink: 1 }}
      data={rows.slice(top)}
      keyExtractor={(row) => row.user_id}
      initialNumToRender={9}
      ListHeaderComponent={top ? <RankingPodium compact unit="coins" entries={podium} /> : null}
      renderItem={({ item, index }) => {
        const member = present.get(item.user_id);
        return (
          <Pressable
            accessible accessibilityRole={member ? "button" : "text"}
            accessibilityLabel={`Rank ${index + top + 1}, ${item.display_name}, ${Number(item.coins).toLocaleString()} coins${member ? ", in this room" : ""}`}
            disabled={!member}
            onPress={() => member && onPerson(member)}
            style={[s.row, { paddingVertical: 10, borderBottomWidth: 1, borderColor: tone.edge, gap: 8 }]}
          >
            <Text style={{ minWidth: 25, textAlign: "center", fontSize: 15, fontWeight: "700", color: index + top < 3 ? tone.accent : tone.muted }}>
              {index + top + 1}
            </Text>
            <Avatar name={item.display_name || "Member"} uri={item.avatar_url} size={32} verified={member?.profiles.verified} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[s.text, { color: tone.text }]}>{item.display_name || "Member"}</Text>
              {member ? <Text style={[s.muted, { color: tone.muted }]}>In the room now</Text> : null}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: tone.accent, fontSize: 14, fontWeight: "700", maxWidth: "35%" }}>
              {Number(item.coins).toLocaleString()}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}
