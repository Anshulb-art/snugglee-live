import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, ChevronDown, Crown, Gem, Gift, Images, PackageOpen, Trophy, WalletCards } from 'lucide-react-native';

export type QuickActionKey = 'Rankings' | 'Wallet' | 'VIP' | 'Aristocracy' | 'CrystalCenter' | 'Cosmetics' | 'Moments' | 'Events';
type Action = {
    key: QuickActionKey;
    label: string;
    icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
};
const primary: Action[] = [
    { key: 'Moments', label: 'Moments', icon: Images },
    { key: 'Cosmetics', label: 'My Bag', icon: PackageOpen },
    { key: 'Events', label: 'Events', icon: CalendarDays },
];
const secondary: Action[] = [
    { key: 'Rankings', label: 'Rankings', icon: Trophy },
    { key: 'Wallet', label: 'Recharge', icon: WalletCards },
    { key: 'VIP', label: 'VIP', icon: Crown },
    { key: 'Aristocracy', label: 'Royal', icon: Gem },
    { key: 'CrystalCenter', label: 'Rewards', icon: Gift },
];

export function HomeQuickActions({ onPress }: { onPress: (key: QuickActionKey) => void }) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

    const [expanded, setExpanded] = useState(false);
    const action = ({ key, label, icon: Icon }: Action) => (
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={label === 'Recharge' ? 'Recharge wallet' : label}
            onPress={() => onPress(key)} style={s.action}>
            <Icon size={21} color={clean.text2} strokeWidth={1.7} />
            <Text style={s.label}>{label}</Text>
        </Pressable>
    );
    return (
        <View style={s.wrap}>
            <Text style={s.title}>Your corner</Text>
            <View style={s.row}>
                {primary.map(action)}
                <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Show fewer shortcuts' : 'Show more shortcuts'}
                    accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={s.action}>
                    <View style={expanded ? { transform: [{ rotate: '180deg' }] } : undefined}><ChevronDown size={21} color={clean.text2} strokeWidth={1.7} /></View>
                    <Text style={s.label}>{expanded ? 'Less' : 'More'}</Text>
                </Pressable>
            </View>
            {expanded ? <View style={s.expanded}>{secondary.map(action)}</View> : null}
        </View>
    );
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
    wrap: { marginHorizontal: 18, marginTop: 22, paddingTop: 18, borderTopWidth: 1, borderTopColor: clean.line },
    title: { color: clean.text, fontSize: 17, fontWeight: '700', marginBottom: 10 },
    row: { flexDirection: 'row', alignItems: 'center' },
    action: { flex: 1, minHeight: 68, minWidth: 60, alignItems: 'center', justifyContent: 'center', gap: 7 },
    label: { color: clean.text2, fontSize: 12, fontWeight: '500' },
    expanded: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderTopColor: clean.line, paddingTop: 8, marginTop: 8 },
});
