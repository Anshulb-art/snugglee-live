import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LiveRoomBackdrop } from "./LiveRoomBackdrop";

/** A miniature of the actual room background, never a palette-only swatch. */
export const RoomThemePreview = memo(function RoomThemePreview({
  themeKey,
  backgroundUrl,
  compact = false,
  portrait = false,
  roomId,
  hostId,
}: {
  themeKey?: string;
  backgroundUrl?: string | null;
  compact?: boolean;
  portrait?: boolean;
  roomId?: string;
  hostId?: string;
}) {
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={[styles.frame, compact && styles.compact, portrait && styles.portrait]}
    >
      <LiveRoomBackdrop themeKey={themeKey} backgroundUrl={backgroundUrl} roomId={roomId} hostId={hostId} />
      {!compact && (
        <View style={[styles.seats, portrait && { paddingTop: 36, gap: 16 }]}>
          <View style={styles.host} />
          <View style={styles.row}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={styles.seat}><Text style={styles.plus}>+</Text></View>
            ))}
          </View>
          <View style={styles.row}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={styles.seat}><Text style={styles.plus}>+</Text></View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
});
const styles = StyleSheet.create({
  frame: { height: 190, width: "100%", overflow: "hidden", borderRadius: 16, backgroundColor: "#0B121B" },
  compact: { height: 162, borderRadius: 0 },
  portrait: { height: "100%", borderRadius: 24 },
  seats: { flex: 1, paddingTop: 22, alignItems: "center", gap: 12 },
  row: { flexDirection: "row", justifyContent: "center", gap: 16 },
  host: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#F9F1DC30",
    borderColor: "#F9F1DC8A",
    borderWidth: 1,
  },
  plus: { color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 16, includeFontPadding: false },
  seat: {
    alignItems: "center", justifyContent: "center",
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#23192DAD",
    borderColor: "#FFFFFF50",
    borderWidth: 1,
  },
});
