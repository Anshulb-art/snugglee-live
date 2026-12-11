import { safeRNChild } from './SafeRNChild';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Crown, Shield, Sparkles } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
export function StatusCrest({ kind, title, subtitle, compact = false }: {
    kind: 'vip' | 'aristocracy' | 'owner';
    title: string;
    subtitle: string;
    compact?: boolean;
}) {
    const palette = kind === 'vip' ? ['#463B26', '#211E18', '#17191D'] : kind === 'aristocracy' ? ['#40302D', '#241C20', '#17191D'] : ['#433821', '#211E17', '#15171B'];
    const accent = kind === 'vip' ? '#E6C987' : kind === 'aristocracy' ? '#E0A995' : '#F0D594';
    return <LinearGradient colors={palette as [
        string,
        string,
        string
    ]} style={[styles.card, compact && styles.compact]}>
    <View style={[styles.orb, { borderColor: `${accent}44` }]}>{safeRNChild(kind === 'aristocracy' ? <Shield size={compact ? 18 : 23} color={accent}/> : kind === 'owner' ? <Crown size={compact ? 18 : 23} color={accent}/> : <Sparkles size={compact ? 18 : 23} color={accent}/>)}</View>
    <View style={{ flex: 1 }}><Text style={[styles.kicker, { color: accent }]}>{kind === 'aristocracy' ? 'ARISTOCRACY' : kind === 'owner' ? 'PLATFORM' : 'VIP STATUS'}</Text><Text style={[styles.title, compact && { fontSize: 15 }]}>{title}</Text><Text numberOfLines={compact ? 1 : 2} style={styles.subtitle}>{subtitle}</Text></View>
  </LinearGradient>;
}
const styles = StyleSheet.create({ card: { minHeight: 112, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 13, borderWidth: 1, borderColor: 'rgba(232,204,147,.15)', overflow: 'hidden' }, compact: { minHeight: 94, padding: 14, borderRadius: 19 }, orb: { width: 50, height: 50, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.045)', borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, kicker: { fontSize: 8, fontWeight: '900', letterSpacing: 1.25 }, title: { color: '#F2EFE7', fontSize: 18, fontWeight: '900', marginTop: 4 }, subtitle: { color: '#AAA49A', fontSize: 9.5, lineHeight: 14, marginTop: 3 } });
