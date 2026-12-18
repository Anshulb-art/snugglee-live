import React from "react";
import { StyleSheet, View } from "react-native";
import type { DiscoverRoom } from "../services/discovery";
import { useAppTheme } from "../theme/appearance";
import { LiveRoomBackdrop } from "./LiveRoomBackdrop";
import { RoomPhoto } from "./RoomPhoto";
import { Avatar } from "./Avatar";

/** Preserve the host's cover. Otherwise open a window onto the actual room preset. */
export function DiscoveryPortrait({ room, size }: { room: DiscoverRoom; size: number }) {
  const { colors } = useAppTheme();
  const host = room.creator;
  const showSetting = !room.coverUrl && !!room.themeName && room.listenerCount > 0;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {showSetting ? (
        <View style={[s.arch, { borderColor: colors.line, backgroundColor: colors.tint }]}>
          <LiveRoomBackdrop themeKey={room.themeKey} preview />
        </View>
      ) : (
        <RoomPhoto uri={room.coverUrl} category={room.category} size={size} />
      )}
      {host?.avatar_url && room.listenerCount > 0 ? (
        <View style={[s.portrait, { backgroundColor: colors.surface }]}>
          <Avatar name={host.display_name} uri={host.avatar_url} size={Math.round(size * .4)} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  arch: {
    flex: 1, overflow: "hidden", borderTopLeftRadius: 58, borderTopRightRadius: 58,
    borderBottomLeftRadius: 15, borderBottomRightRadius: 15, borderWidth: 1,
  },
  portrait: { position: "absolute", bottom: -3, right: -4, borderRadius: 40, padding: 2 },
});
