import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { safeRNChild } from '../components/SafeRNChild';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Lock, Mic2, Plus, RefreshCw, Users } from '../components/VoiceIcons';
import { RoomPhoto } from '../components/RoomPhoto';
import { DiscoverRoom, listLiveRooms } from '../services/discovery';
const filters = ['For you', 'Music', 'Friends', 'Games'];
export function LiveScreen() {
  const { clean, dark } = useAppTheme();
  const s = useThemeStyles(buildStyles);
  // Devices with a tall status area (camera island, punch hole) need more room than the fixed top gap.
  const topInset = useSafeAreaInsets().top;

    const navigation = useNavigation<any>();
    const [active, setActive] = useState('For you');
    const [rooms, setRooms] = useState<DiscoverRoom[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const load = useCallback(async () => {
        try {
            setError('');
            setRooms(await listLiveRooms(50));
        }
        catch (e: any) {
            setError(e?.message ?? 'Could not load live rooms.');
        }
        finally {
            setLoading(false);
        }
    }, []);
    useFocusEffect(useCallback(() => { void load(); }, [load]));
    const visible = useMemo(() => {
        if (active === 'For you')
            return rooms;
        const q = active.toLowerCase();
        return rooms.filter(r => r.category.toLowerCase().includes(q));
    }, [rooms, active]);
    return <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: Math.max(54, topInset + 12) }]} showsVerticalScrollIndicator={false}>
    <StatusBar style={dark ? "light":"dark"}/>
    <View style={s.top}><View><Text style={s.title}>Live</Text><Text style={s.sub}>Real rooms happening right now.</Text></View><Pressable onPress={() => navigation.navigate('CreateRoom')} style={s.create}><Plus size={17} color="#fff"/><Text style={s.createText}>Create</Text></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{safeRNChild(filters.map(t => <Pressable key={t} onPress={() => setActive(t)} style={[s.filter, active === t && s.filterOn]}><Text style={[s.filterText, active === t && s.filterTextOn]}>{t}</Text></Pressable>))}</ScrollView>

    {safeRNChild(loading ? <View style={s.center}><ActivityIndicator color={clean.purple}/><Text style={s.centerText}>Loading live rooms…</Text></View> : error ? <View style={s.center}><Text style={s.emptyTitle}>Could not load rooms</Text><Text style={s.centerText}>{error}</Text><Pressable onPress={() => { setLoading(true); void load(); }} style={s.retry}><RefreshCw size={14} color="#fff"/><Text style={s.retryText}>Try again</Text></Pressable></View> : visible.length === 0 ? <View style={s.center}><Text style={s.emptyTitle}>No rooms in {active}</Text><Text style={s.centerText}>Switch filters or create the first room.</Text></View> : visible.map(r => <Pressable key={r.id} onPress={() => navigation.navigate('Room', { roomId: r.id })} style={s.card}>
      <RoomPhoto uri={r.coverUrl} category={r.category} size={88}/>
      <View style={s.body}><View style={s.titleRow}><Text style={s.roomTitle}>{r.name}</Text>{safeRNChild(r.locked ? <Lock size={13} color={clean.gold}/> : null)}</View><Text style={s.topic} numberOfLines={2}>{r.description}</Text><View style={s.meta}><Mic2 size={13} color={clean.green}/><Text style={s.metaText}>{r.activeSpeakers} on stage</Text><Users size={13} color={clean.text3}/><Text style={s.metaText}>{r.listenerCount}</Text><Text style={s.roomId}>ID {r.publicId}</Text></View></View><View style={s.liveDot}/>
    </Pressable>))}
    <View style={{ height: 90 }}/>
  </ScrollView>;
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
    root: { flex: 1, backgroundColor: clean.bg }, content: { paddingHorizontal: 17, paddingTop: 54, paddingBottom: 30 }, top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { color: clean.text, fontSize: 30, fontWeight: '900', letterSpacing: -.8 }, sub: { color: clean.text3, fontSize: 11.5, marginTop: 4 }, create: { height: 40, borderRadius: 20, backgroundColor: clean.purple, paddingHorizontal: 14, flexDirection: 'row', gap: 6, alignItems: 'center' }, createText: { color: '#fff', fontSize: 11, fontWeight: '900' }, filters: { gap: 7, marginTop: 18, marginBottom: 7 }, filter: { height: 34, borderRadius: 17, paddingHorizontal: 14, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, alignItems: 'center', justifyContent: 'center' }, filterOn: { backgroundColor: clean.purple, borderColor: clean.purple }, filterText: { color: clean.text2, fontSize: 10.5, fontWeight: '800' }, filterTextOn: { color: '#fff' }, card: { minHeight: 112, backgroundColor: clean.card, borderBottomWidth: 1, borderBottomColor: clean.line, paddingVertical: 12, flexDirection: 'row', gap: 13, alignItems: 'center' }, body: { flex: 1 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, roomTitle: { color: clean.text, fontWeight: '900', fontSize: 16, flexShrink: 1 }, topic: { color: clean.text3, fontSize: 10.5, marginTop: 5, lineHeight: 15 }, meta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 }, metaText: { color: clean.text3, fontSize: 9.5, marginRight: 7 }, roomId: { color: clean.purple, fontSize: 8.5, fontWeight: '900' }, liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#FF5F70', marginRight: 2 }, center: { minHeight: 230, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 }, centerText: { color: clean.text3, fontSize: 10.5, lineHeight: 16, textAlign: 'center', marginTop: 7 }, emptyTitle: { color: clean.text, fontSize: 15, fontWeight: '900' }, retry: { height: 38, borderRadius: 19, backgroundColor: clean.purple, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }, retryText: { color: '#fff', fontSize: 10, fontWeight: '900' }
});
