import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { safeRNChild } from '../components/SafeRNChild';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Crown, Gift, Mic2, Sparkles, Flame, Trophy } from 'lucide-react-native';
import { PremiumHeader } from '../components/PremiumHeader';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { spacing } from '../theme/tokens';
type Ach = {
    id: string;
    sku: string;
    name: string;
    description: string;
    category: string;
    points: number;
    artwork_key: string;
};
export function AchievementsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Achievements'>) {
  const { tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);
 const { profile } = useAuth(); const [catalog, setCatalog] = useState<Ach[]>([]); const [owned, setOwned] = useState<any[]>([]); useEffect(() => { if (!profile)
    return; (async () => { const [{ data: c }, { data: o }] = await Promise.all([supabase.from('achievement_catalog').select('*').eq('active', true), supabase.from('user_achievements').select('achievement_id,progress,unlocked_at').eq('user_id', profile.id)]); setCatalog((c as Ach[]) || []); setOwned(o || []); })(); }, [profile]); const unlocked = new Map(owned.filter(x => x.unlocked_at).map(x => [x.achievement_id, x])); const total = catalog.filter(a => unlocked.has(a.id)).reduce((n, a) => n + a.points, 0); return <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 40 }}><PremiumHeader title="Achievements" subtitle="Hosting, social, gifting and legacy milestones" onBack={() => navigation.goBack()}/><View style={s.content}><View style={s.hero}><View><Text style={s.kicker}>ACHIEVEMENT SCORE</Text><Text style={s.big}>{total.toLocaleString()}</Text><Text style={s.sub}>{unlocked.size} / {catalog.length} unlocked</Text></View><View style={s.trophy}><Trophy size={30} color={colors.goldSoft}/></View></View><Text style={s.section}>Collection</Text>{safeRNChild(catalog.map(a => { const hit = unlocked.get(a.id); return <View key={a.id} style={[s.row, !hit && { opacity: .5 }]}><View style={s.icon}>{safeRNChild(art(colors, a.artwork_key))}</View><View style={{ flex: 1 }}><Text style={s.name}>{a.name}</Text><Text style={s.desc}>{a.description}</Text><Text style={s.category}>{a.category.toUpperCase()}</Text></View><View style={{ alignItems: 'flex-end' }}><Text style={s.points}>+{a.points}</Text><Text style={[s.state, { color: hit ? colors.green : colors.text3 }]}>{hit ? 'UNLOCKED' : 'LOCKED'}</Text></View></View>; }))}</View></ScrollView>; }
function art(colors: AppPalette["tokens"], k: string) { if (k === 'crown')
    return <Crown size={22} color={colors.goldSoft}/>; if (k === 'mic')
    return <Mic2 size={22} color={colors.green}/>; if (k === 'gifter')
    return <Gift size={22} color="#D8A8B5"/>; if (k === 'streak')
    return <Flame size={22} color="#D6A46D"/>; return <Sparkles size={22} color={colors.primary2}/>; }
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg }, content: { paddingHorizontal: spacing.md }, hero: { minHeight: 140, borderRadius: 25, padding: 20, backgroundColor: '#1D1B17', borderWidth: 1, borderColor: 'rgba(226,201,149,.14)', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, kicker: { color: colors.goldSoft, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 }, big: { color: colors.text, fontSize: 38, fontWeight: '900', marginTop: 5 }, sub: { color: colors.text3, fontSize: 9.5 }, trophy: { width: 66, height: 66, borderRadius: 23, backgroundColor: 'rgba(226,201,149,.07)', borderWidth: 1, borderColor: 'rgba(226,201,149,.14)', alignItems: 'center', justifyContent: 'center' }, section: { color: colors.text, fontSize: 16, fontWeight: '900', marginTop: 22, marginBottom: 10 }, row: { minHeight: 88, borderRadius: 19, padding: 13, marginBottom: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 11 }, icon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.045)', alignItems: 'center', justifyContent: 'center' }, name: { color: colors.text, fontSize: 11.5, fontWeight: '900' }, desc: { color: colors.text3, fontSize: 8.5, lineHeight: 13, marginTop: 3 }, category: { color: colors.text3, fontSize: 6.5, fontWeight: '900', letterSpacing: .8, marginTop: 5 }, points: { color: colors.goldSoft, fontSize: 10, fontWeight: '900' }, state: { fontSize: 6.5, fontWeight: '900', letterSpacing: .7, marginTop: 5 } });
