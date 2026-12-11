import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, MoreHorizontal, Share2, Users } from "lucide-react-native";
import { RoomPhoto } from "../components/RoomPhoto";
import { RoomSnapshot } from "./api";
import { IconButton } from "./RoomSurface";

export const RoomHeader = memo(function RoomHeader({
  snapshot, onBack, onShare, onMore, onAudience, onHost,
}: {
  snapshot: RoomSnapshot;
  onBack: () => void;
  onShare: () => void;
  onMore: () => void;
  onAudience: () => void;
  onHost: () => void;
}) {
  const host = snapshot.members.find(member => member.user_id === snapshot.room.created_by);
  const metadata = [
    snapshot.room.room_id != null ? `ID ${snapshot.room.room_id}` : "Voice room",
    snapshot.room.language_code ? String(snapshot.room.language_code).toUpperCase() : null,
  ].filter(Boolean).join(" · ");
  return <View testID="room-header" style={h.root}>
    <View style={h.primary}>
      <IconButton icon={ChevronDown} color="#F5F1FA" label="Minimize room and keep listening" onPress={onBack} />
      <Pressable
        accessibilityLabel={`${snapshot.room.name}, hosted by ${host?.profiles.display_name ?? "the room host"}. Open room and host information`}
        accessibilityRole="button" onPress={onHost}
        style={({ pressed }) => [h.identity, { opacity: pressed ? .72 : 1 }]}
      >
        <View style={h.coverRim}>
          <RoomPhoto uri={snapshot.room.cover_url} category={snapshot.room.category} size={34} borderRadius={10} />
        </View>
        <View style={h.copy}>
          <Text numberOfLines={1} style={h.title}>{snapshot.room.name}</Text>
          <Text numberOfLines={1} style={h.metadataText}>{metadata}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${snapshot.members.length} people, open audience`} onPress={onAudience}
        style={({ pressed }) => [h.audience, { opacity: pressed ? .65 : 1 }]}>
        <Users size={16} color="#F4ECF8" strokeWidth={1.7} />
        <Text numberOfLines={1} style={h.audienceText}>{snapshot.members.length}</Text>
      </Pressable>
      <IconButton icon={Share2} color="#EEE8F5" label="Share room" onPress={onShare} />
      <IconButton icon={MoreHorizontal} color="#EEE8F5" label="More room controls" onPress={onMore} />
    </View>
  </View>;
});

const h = StyleSheet.create({
  root: { paddingHorizontal: 6, paddingTop: 2, paddingBottom: 2 },
  primary: { flexDirection: "row", alignItems: "center", gap: 1, minHeight: 46 },
  identity: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 5, paddingVertical: 4, borderRadius: 13, backgroundColor: "#13102235" },
  coverRim: { width: 36, height: 36, borderRadius: 11, padding: 1, flexShrink: 0, backgroundColor: "#FFFFFF25" },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: "700", color: "#FFF9FD", letterSpacing: -.15 },
  metadataText: { color: "#D6CCDFF2", fontSize: 9, marginTop: 2, flexShrink: 1 },
  audience: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 1 },
  audienceText: { color: "#EEE5F5", fontSize: 9, lineHeight: 12, fontWeight: "500", maxWidth: "100%" },
});
