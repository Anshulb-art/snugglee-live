import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { Avatar } from "../components/Avatar";
import { supabase } from "../services/supabase";
import { useLiveRoom } from "./LiveRoomProvider";
import { RoomPerson } from "./api";
import { ink, roomStyles as s } from "./RoomSurface";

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
  day: "No gifts yet today. Send the first one.",
  week: "No gifts yet this week. Send the first one.",
  all: "No gifts in this room yet. Send the first one.",
};

export function ContributionPanel({ onPerson }: { onPerson: (p: RoomPerson) => void }) {
  const { snapshot } = useLiveRoom(),
    roomId: string | undefined = snapshot?.room?.id,
    [period, setPeriod] = useState<Period>("day"),
    [rows, setRows] = useState<Supporter[] | null>(null),
    [failed, setFailed] = useState(false),
    request = useRef(0);

  const load = useCallback(async () => {
    if (!roomId) return;
    const current = ++request.current;
    setRows(null);
    setFailed(false);
    const { data, error } = await supabase.rpc("room_contribution_ranking", {
      p_room: roomId,
      p_period: period,
      p_limit: 20,
    });
    if (current !== request.current) return;
    if (error || !Array.isArray(data?.rows)) {
      setFailed(true);
      return;
    }
    setRows(data.rows as Supporter[]);
  }, [roomId, period]);

  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, [load]);

  return (
    <View>
      <View style={[s.row, { gap: 6 }]}>
        {periods.map((p) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: p.key === period }}
            key={p.key}
            onPress={() => setPeriod(p.key)}
            style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: p.key === period ? ink.raised : "transparent",
            }}
          >
            <Text style={{ color: p.key === period ? ink.text : ink.muted, fontSize: 13 }}>
              {p.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {failed ? (
        <Pressable accessibilityRole="button" onPress={() => void load()} style={{ paddingVertical: 24 }}>
          <Text style={[s.muted, { textAlign: "center" }]}>Could not load supporters. Tap to try again.</Text>
        </Pressable>
      ) : rows === null ? (
        <ActivityIndicator color={ink.gold} style={{ paddingVertical: 24 }} />
      ) : rows.length === 0 ? (
        <Text style={[s.muted, { textAlign: "center", paddingVertical: 24 }]}>{emptyCopy[period]}</Text>
      ) : (
        <FlatList
          style={{ maxHeight: 390 }}
          data={rows}
          keyExtractor={(row) => row.user_id}
          initialNumToRender={12}
          renderItem={({ item, index }) => {
            const present = snapshot?.members.find((m) => m.user_id === item.user_id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rank ${index + 1}, ${item.display_name}, ${Number(item.coins).toLocaleString()} coins`}
                disabled={!present}
                onPress={() => present && onPerson(present)}
                style={[s.row, { paddingVertical: 10, borderBottomWidth: 1, borderColor: ink.line }]}
              >
                <Text
                  style={{
                    width: 26,
                    textAlign: "center",
                    fontSize: 15,
                    fontWeight: "700",
                    color: index < 3 ? ink.gold : ink.muted,
                  }}
                >
                  {index + 1}
                </Text>
                <Avatar name={item.display_name} uri={item.avatar_url} size={32} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={s.text}>{item.display_name}</Text>
                  <Text style={s.muted}>{present ? "In the room now" : "Not in the room"}</Text>
                </View>
                <Text style={{ color: ink.gold, fontSize: 14, fontWeight: "700" }}>
                  {Number(item.coins).toLocaleString()}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}
