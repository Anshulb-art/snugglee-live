import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Trophy } from 'lucide-react-native';
import { Avatar } from './Avatar';
type Row = { user_id: string; points: number; profile?: { display_name?: string; avatar_url?: string; verified?: boolean } };

export function HomeRankingStrip({ rows, onPress }: { rows: Row[]; onPress: () => void }) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

    return (
        <Pressable accessibilityRole="button" accessibilityLabel="Community rankings" onPress={onPress} style={s.card}>
            <Trophy size={19} color="#8A744A" />
            <View style={s.copy}><Text style={s.title}>Community rankings</Text><Text style={s.sub}>A little appreciation goes a long way.</Text></View>
            <View style={s.people}>{rows.slice(0, 2).map((row, index) => (
                <View key={row.user_id} style={[s.avatarWrap, index > 0 && { marginLeft: -7 }]}>
                    <Avatar name={row.profile?.display_name || 'Member'} uri={row.profile?.avatar_url} size={28} verified={row.profile?.verified} />
                </View>
            ))}</View>
            <ChevronRight size={18} color={clean.text3} />
        </Pressable>
    );
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
    card: { marginHorizontal: 18, marginTop: 16, minHeight: 72, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
    copy: { flex: 1, minWidth: 0 },
    title: { color: clean.text, fontSize: 14, fontWeight: '600' },
    sub: { color: clean.text2, fontSize: 11, lineHeight: 16, marginTop: 3 },
    people: { flexDirection: 'row', alignItems: 'center' },
    avatarWrap: { borderWidth: 2, borderColor: clean.card, borderRadius: 20 },
});
