import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { VerificationBadge } from './VerificationBadge';

export const OfficialTag = memo(function OfficialTag({ compact = false }: { compact?: boolean }) {
  return <View accessible accessibilityLabel="Official account" style={[s.tag, compact && s.compact]}>
    <VerificationBadge size={compact ? 12 : 14} decorative />
    <Text numberOfLines={1} style={[s.text, compact && s.compactText]}>OFFICIAL</Text>
  </View>;
});
export function isOfficialIdentity(profile: { verified?: boolean; role?: string | null }) {
  return Boolean(profile.verified && ['owner', 'super_admin', 'official'].includes(profile.role ?? ''));
}
const s = StyleSheet.create({
  tag: { minHeight: 25, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#234C60', borderWidth: 1, borderColor: '#4E7B8E', flexShrink: 0, alignSelf: 'center' },
  compact: { minHeight: 21, paddingHorizontal: 6, paddingVertical: 2, gap: 4, borderRadius: 6 },
  text: { color: '#EEF7FA', fontSize: 10, fontWeight: '700', letterSpacing: .65 },
  compactText: { fontSize: 9, letterSpacing: .4 },
});
