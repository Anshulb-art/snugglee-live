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
  return (
    <RoomToneProvider value={tone}>
      <View
        style={[
          roomStyles.row,
          {
            position: "absolute",
            bottom: insets.bottom + 66,
            left: 12,
            right: 12,
            backgroundColor: tone.base,
            borderRadius: 16,
            padding: 7,
            borderWidth: 1,
            borderColor: tone.edge,
            elevation: 10,
            shadowOpacity: 0.25,
            shadowRadius: 12,
            gap: 1,
          },
        ]}
      >
        <RoomMicrophone mini />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Return to live room"
          onPress={() => nav.navigate("Room", room.active)}
          style={{ flex: 1, minWidth: 0, padding: 6 }}
        >
          <Text numberOfLines={1} style={{ color: tone.text, fontWeight: "700", fontSize: 13 }}>
            {room.snapshot?.room.name ?? "Live room"}
          </Text>
          <Text numberOfLines={1} style={{ color: tone.muted, fontSize: 11, marginTop: 4 }}>
            {voice.joined && voice.network !== "connecting"
              ? `${room.snapshot?.members.filter((m) => m.seat_number !== null).length ?? 0} on mic · ${room.snapshot?.members.length ?? 0} people`
              : voice.network === "connecting"
                ? "Reconnecting…"
                : "Audio disconnected"}
          </Text>
        </Pressable>
        <IconButton
          icon={ChevronUp}
          label="Return to room"
          onPress={() => nav.navigate("Room", room.active)}
        />
        <IconButton icon={X} label="Leave room" onPress={room.leave} />
      </View>
    </RoomToneProvider>
  );
}
