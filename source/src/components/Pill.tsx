import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme/tokens';

export function Pill({ text, tone = 'purple' }: { text: string; tone?: 'purple' | 'gold' | 'green' | 'pink' }) {
  const bg = tone === 'gold' ? 'rgba(247,199,91,.14)' : tone === 'green' ? 'rgba(93,226,165,.14)' : tone === 'pink' ? 'rgba(255,93,162,.14)' : 'rgba(139,92,246,.16)';
  const fg = tone === 'gold' ? colors.gold : tone === 'green' ? colors.green : tone === 'pink' ? colors.accent : colors.primary2;
  return <View style={[styles.pill, { backgroundColor: bg }]}><Text style={[styles.text, { color: fg }]}>{text}</Text></View>;
}

const styles = StyleSheet.create({ pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill }, text: { fontSize: 11, fontWeight: '800' } });
