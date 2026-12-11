import { safeRNChild } from './SafeRNChild';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Megaphone } from 'lucide-react-native';
import { colors } from '../theme/tokens';
export type BannerItem = {
    id: string;
    label: string;
    title: string;
    action?: string;
    colors?: [
        string,
        string
    ];
};
export function AnnouncementTicker({ items, onPress }: {
    items: BannerItem[];
    onPress?: (item: BannerItem) => void;
}) {
    const [index, setIndex] = useState(0);
    useEffect(() => { if (items.length <= 1)
        return; const t = setInterval(() => setIndex(i => (i + 1) % items.length), 3400); return () => clearInterval(t); }, [items.length]);
    const item = items[index];
    return <Pressable onPress={() => onPress?.(item)} style={styles.wrap}>
    <View style={styles.rail}/><View style={styles.icon}><Megaphone size={14} color={colors.goldSoft}/></View>
    <View style={styles.copy}><Text style={styles.label}>{item.label}</Text><Text numberOfLines={1} style={styles.title}>{item.title}</Text></View>
    {safeRNChild(item.action ? <Text style={styles.action}>{item.action.toUpperCase()}</Text> : null)}
    <View style={styles.dots}>{safeRNChild(items.map((b, i) => <View key={b.id} style={[styles.dot, i === index && styles.dotOn]}/>))}</View>
  </Pressable>;
}
const styles = StyleSheet.create({
    wrap: { marginTop: 16, minHeight: 58, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft, paddingLeft: 14, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 10, overflow: 'hidden' }, rail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: colors.gold }, icon: { width: 31, height: 31, borderRadius: 10, backgroundColor: 'rgba(201,166,107,.07)', alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1 }, label: { color: colors.goldSoft, fontSize: 7.5, fontWeight: '900', letterSpacing: 1.1 }, title: { color: colors.text2, fontSize: 11.5, fontWeight: '700', marginTop: 3 }, action: { color: colors.text3, fontSize: 8, fontWeight: '900', letterSpacing: .7 }, dots: { position: 'absolute', right: 10, bottom: 5, flexDirection: 'row', gap: 3 }, dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.border }, dotOn: { width: 9, backgroundColor: colors.gold }
});
