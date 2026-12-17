import { useRoomTone } from "./RoomTone";
import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, MoreHorizontal, Share2, Users } from "../components/VoiceIcons";
import { Avatar } from "../components/Avatar";
import { RoomPhoto } from "../components/RoomPhoto";
import { RoomSnapshot } from "./api";
import { IconButton } from "./RoomSurface";

export const RoomHeader = memo(function RoomHeader({
  snapshot,
  onBack,
  onShare,
  onMore,
  onAudience,
  onHost,
}: {
  snapshot: RoomSnapshot;
  onBack: () => void;
  onShare?: () => void;
  onMore: () => void;
  onAudience: () => void;
  onHost: () => void;
}) {
  const tone = useRoomTone();
  const host = snapshot.members.find((member) => member.user_id === snapshot.room.created_by);
  // Show listeners only, speakers already have portraits on stage.
  const listeners = snapshot.members
    .filter((member) => member.seat_number == null && member.profiles?.avatar_url)
    .slice(0, 2);
  const metadata = [
    snapshot.room.room_id != null ? `ID ${snapshot.room.room_id}` : "Voice room",
    snapshot.room.language_code ? String(snapshot.room.language_code).toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View testID="room-header" style={h.root}>
      <View style={h.primary}>
        <IconButton
          icon={ChevronDown}
          color={tone.light}
          label="Minimize room and keep listening"
          onPress={onBack}
        />
        <Pressable
          accessibilityLabel={`${snapshot.room.name}, hosted by ${host?.profiles.display_name ?? "the room host"}. Open room and host information`}
          accessibilityRole="button"
          onPress={onHost}
          style={({ pressed }) => [
            h.identity,
            { backgroundColor: tone.base + "C9", borderColor: tone.edge, opacity: pressed ? 0.72 : 1 },
          ]}
        >
          <View style={[h.coverRim, { backgroundColor: tone.accent + "70" }]}>
            <RoomPhoto
              uri={snapshot.room.cover_url}
              category={snapshot.room.category}
              size={34}
              borderRadius={17}
            />
          </View>
          <View style={h.copy}>
            <Text numberOfLines={2} style={[h.title, { color: tone.text }]}>
              {snapshot.room.name}
            </Text>
            <Text numberOfLines={1} style={[h.metadataText, { color: tone.muted }]}>
              {metadata}
            </Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${snapshot.members.length} people, open audience`}
          onPress={onAudience}
          style={({ pressed }) => [h.audience, { opacity: pressed ? 0.65 : 1 }]}
        >
          {listeners.length && !onShare && snapshot.members.length < 100 ? (
            <View accessible={false} pointerEvents="none" style={{ flexDirection: "row" }}>
              {listeners.map((member, index) => (
                <View
                  key={member.user_id}
                  style={{
                    marginLeft: index ? -8 : 0,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: tone.panel,
                    backgroundColor: tone.panel,
                  }}
                >
                  <Avatar name={member.profiles.display_name} uri={member.profiles.avatar_url} size={24} />
                </View>
              ))}
            </View>
          ) : (
            <Users size={19} color={tone.light} accent={tone.accent} />
          )}
          <Text numberOfLines={1} style={[h.audienceText, { color: tone.text }]}>
            {snapshot.members.length}
          </Text>
        </Pressable>
        {onShare ? (
          <IconButton icon={Share2} color={tone.light} label="Share room" onPress={onShare} />
        ) : null}
        <IconButton icon={MoreHorizontal} color={tone.light} label="More room controls" onPress={onMore} />
      </View>
    </View>
  );
});

const h = StyleSheet.create({
  root: { paddingHorizontal: 6, paddingTop: 2, paddingBottom: 2 },
  primary: { flexDirection: "row", alignItems: "center", gap: 1, minHeight: 46 },
  identity: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 22,
    borderWidth: 1,
  },
  coverRim: {
    width: 36,
    height: 36,
    borderRadius: 18,
    padding: 1,
    flexShrink: 0,
  },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700", letterSpacing: -0.15 },
  metadataText: { fontSize: 11, marginTop: 2, flexShrink: 1 },
  audience: {
    minWidth: 44,
    maxWidth: 82,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  audienceText: { fontSize: 12, lineHeight: 15, fontWeight: "700", flexShrink: 1 },
});
