import React from "react";
import { Pressable, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { X, ChevronUp } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLiveRoom, useRoomVoice } from "./LiveRoomProvider";
import { RoomMicrophone } from "./RoomActionBar";
import { getRoomTone, RoomToneProvider } from "./RoomTone";
import { IconButton, roomStyles } from "./RoomSurface";

export function RoomMiniPlayer() {
  const room = useLiveRoom(),
    voice = useRoomVoice(),
    nav = useNavigation<any>(),
    insets = useSafeAreaInsets();
  if (!room.active || room.visible) return null;
  const tone = getRoomTone(room.snapshot?.room.theme_key, room.snapshot?.room.background_url);
  const title = room.snapshot?.room.name || "Live room";
  const members = room.snapshot?.members ?? [];
  const status = voice.network === "connecting"
    ? "Reconnecting…"
    : !voice.joined
      ? "Audio disconnected"
      : !room.snapshot
        ? "Connected"
        : `${members.filter((m) => m.seat_number != null).length} on mic · ${members.length} ${members.length === 1 ? "person" : "people"}`;
  return (
    <RoomToneProvider value={tone}>
      <View
        testID="room-mini-player"
        style={[
          roomStyles.row,
          {
            flexShrink: 0,
            backgroundColor: tone.base,
            borderTopWidth: 1,
            borderTopColor: tone.edge,
            paddingTop: 6,
            paddingBottom: insets.bottom + 6,
            paddingLeft: (insets.left ?? 0) + 10,
            paddingRight: (insets.right ?? 0) + 6,
            gap: 2,
          },
        ]}
      >
        <RoomMicrophone mini />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Return to live room"
          accessibilityValue={{ text: title + ". " + status }}
          onPress={() => nav.navigate("Room", room.active)}
          style={[roomStyles.row, { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 8, gap: 4 }]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: tone.text, fontWeight: "700", fontSize: 14 }}>
              {title}
            </Text>
            <Text numberOfLines={1} style={{ color: tone.muted, fontSize: 11, marginTop: 3 }}>
              {status}
            </Text>
          </View>
          <ChevronUp size={19} color={tone.muted} />
        </Pressable>
        <IconButton icon={X} label="Leave room" onPress={room.leave} />
      </View>
    </RoomToneProvider>
  );
}
