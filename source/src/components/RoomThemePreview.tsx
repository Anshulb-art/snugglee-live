import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LiveRoomBackdrop } from './LiveRoomBackdrop';

/** A miniature of the actual room background, never a palette-only swatch. */
export const RoomThemePreview = memo(function RoomThemePreview({ themeKey, backgroundUrl, compact = false }: {
  themeKey?: string;
  backgroundUrl?: string | null;
  compact?: boolean;
}) {
  return <View accessible={false} pointerEvents="none" style={[styles.frame, compact && styles.compact]}>
    <LiveRoomBackdrop themeKey={themeKey} backgroundUrl={backgroundUrl} />
    <View style={styles.seats}>
      <View style={styles.host} />
      <View style={styles.row}>{[0, 1, 2, 3].map(n => <View key={n} style={styles.seat} />)}</View>
      <View style={styles.row}>{[0, 1, 2, 3].map(n => <View key={n} style={styles.seat} />)}</View>
    </View>
  </View>;
});
const styles = StyleSheet.create({
  frame: { height: 190, width: '100%', overflow: 'hidden', borderRadius: 16, backgroundColor: '#0B121B' },
  compact: { height: 164 },
  seats: { flex: 1, paddingTop: 22, alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  host: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#F9F1DC30', borderColor: '#F9F1DC8A', borderWidth: 1 },
  seat: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF18', borderColor: '#FFFFFF50', borderWidth: 1 },
});
