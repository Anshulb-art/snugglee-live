import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { safeRNChild } from '../components/SafeRNChild';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MessageCircle, Search, Users } from '../components/VoiceIcons';
import { Avatar } from '../components/Avatar';
import { OfficialTag, isOfficialIdentity } from '../components/OfficialTag';
import { RoomPhoto } from '../components/RoomPhoto';
import { DiscoverProfile, DiscoverRoom, filterPeople, listLiveRooms, listPeople } from '../services/discovery';
import { getOrCreateDirectConversation } from '../services/messaging';
import { useAuth } from '../context/AuthContext';
const languageFilters = [['🌍', 'All', ''], ['🇬🇧', 'English', 'en'], ['🇮🇳', 'Hindi', 'hi'], ['🇩🇪', 'German', 'de'], ['🇮🇩', 'Indonesian', 'id'], ['🇸🇦', 'Arabic', 'ar']];
export function ExploreScreen() {
  const { clean, dark } = useAppTheme();
  const s = useThemeStyles(buildStyles);
  // Devices with a tall status area (camera island, punch hole) need more room than the fixed top gap.
  const topInset = useSafeAreaInsets().top;

    const nav = useNavigation<any>();
    const { profile } = useAuth();
    const [query, setQuery] = useState('');
    const [language, setLanguage] = useState('');
    const [people, setPeople] = useState<DiscoverProfile[]>([]);
    const [rooms, setRooms] = useState<DiscoverRoom[]>([]);
    const [loading, setLoading] = useState(true);
    const [opening, setOpening] = useState<string | null>(null);
    const [error, setError] = useState('');
    const load = useCallback(async () => { try {
        setError('');
        const [p, r] = await Promise.all([listPeople(100), listLiveRooms(30)]);
        setPeople(p);
        setRooms(r);
    }
    catch (e: any) {
        setError(e?.message ?? 'Could not load discovery.');
    }
    finally {
        setLoading(false);
    } }, []);
    useFocusEffect(useCallback(() => { void load(); }, [load]));
    const users = useMemo(() => filterPeople(people.filter(p => p.id !== profile?.id), query), [people, query, profile?.id]);
    const live = useMemo(() => { const q = query.trim().toLowerCase(); return rooms.filter(r => (!language || r.languageCode === language) && (!q || `${r.name} ${r.description} ${r.category} ${r.publicId}`.toLowerCase().includes(q))); }, [rooms, query, language]);
    const openPerson = async (p: DiscoverProfile) => { if (opening)
        return; try {
        setOpening(p.id);
        const conversationId = await getOrCreateDirectConversation(p.id);
        nav.navigate('Conversation', { conversationId, title: p.display_name, peerId: p.id });
    }
    catch (e: any) {
        Alert.alert('Could not open chat', e?.message ?? 'Please try again.');
    }
    finally {
        setOpening(null);
    } };
    return <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: Math.max(54, topInset + 12) }]} showsVerticalScrollIndicator={false}><StatusBar style={dark ? "light":"dark"}/>
   <Text style={s.title}>Explore</Text><Text style={s.sub}>Find real people, languages and live communities.</Text>
   <View style={s.search}><Search size={19} color={clean.text3}/><TextInput value={query} onChangeText={setQuery} placeholder="Name, username, Snugglee ID or room" placeholderTextColor={clean.text3} style={s.input}/></View>
   <Pressable accessibilityRole="button" onPress={() => nav.navigate('JoinRoom')} style={s.retry}><Text style={s.retryText}>Join by room ID</Text></Pressable><Text style={s.section}>Languages</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.languageRow}>{safeRNChild(languageFilters.map(([flag, name, code]) => <Pressable key={name} onPress={() => setLanguage(code)} style={[s.languageChip, language === code && s.languageChipOn]}><Text style={s.flag}>{flag}</Text><Text style={[s.languageText, language === code && s.languageTextOn]}>{name}</Text></Pressable>))}</ScrollView>
   {safeRNChild(loading ? <View style={s.center}><ActivityIndicator color={clean.purple}/></View> : error ? <View style={s.center}><Text style={s.emptyTitle}>Discovery unavailable</Text><Text style={s.emptyText}>{error}</Text><Pressable onPress={() => { setLoading(true); void load(); }} style={s.retry}><Text style={s.retryText}>Try again</Text></Pressable></View> : <>
    <View style={s.sectionRow}><Text style={s.section}>People</Text><Text style={s.link}>{users.length} found</Text></View>{users.slice(0, 12).map(p => <Pressable key={p.id} onPress={() => void openPerson(p)} style={s.person}><Avatar name={p.display_name} uri={p.avatar_url} size={48} verified={p.verified}/><View style={{ flex: 1 }}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={s.name}>{p.display_name}</Text>{isOfficialIdentity(p)?<OfficialTag compact/>:null}</View><Text style={s.handle}>@{p.username} · ID {p.public_id}</Text></View>{safeRNChild(opening === p.id ? <ActivityIndicator color={clean.purple}/> : <View style={s.add}><MessageCircle size={18} color={clean.purple}/></View>)}</Pressable>)}
    {users.length === 0 ? <View style={s.smallEmpty}><Text style={s.emptyText}>No real users match this search yet.</Text></View> : null}
    <View style={s.sectionRow}><Text style={s.section}>Live rooms</Text><Text style={s.link}>{live.length} live</Text></View>{live.slice(0, 16).map(r => <Pressable key={r.id} onPress={() => nav.navigate('Room', { roomId: r.id })} style={s.room}><RoomPhoto uri={r.coverUrl} category={r.category} size={62}/><View style={{ flex: 1 }}><Text style={s.name}>{r.name}</Text><Text style={s.handle} numberOfLines={1}>{r.description}</Text><View style={s.count}><Users size={13} color={clean.text3}/><Text style={s.countText}>{r.listenerCount} in room · {r.activeSpeakers} on stage · ID {r.publicId}</Text></View></View></Pressable>)}
    {live.length === 0 ? <View style={s.smallEmpty}><Text style={s.emptyText}>No live rooms match this language/search.</Text></View> : null}
   </>)}
   <View style={{ height: 90 }}/>
 </ScrollView>;
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: clean.bg }, content: { paddingHorizontal: 18, paddingTop: 54, paddingBottom: 30 }, title: { color: clean.text, fontSize: 30, fontWeight: '900', letterSpacing: -.8 }, sub: { color: clean.text3, fontSize: 12, marginTop: 4 }, search: { height: 50, borderRadius: 16, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, marginTop: 18 }, input: { flex: 1, color: clean.text, fontSize: 14 }, section: { color: clean.text, fontSize: 18, fontWeight: '900', marginTop: 24, marginBottom: 11 }, sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }, link: { color: clean.purple, fontSize: 11, fontWeight: '900', marginBottom: 12 }, languageRow: { gap: 8, paddingRight: 12 }, languageChip: { height: 42, borderRadius: 21, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }, languageChipOn: { backgroundColor: clean.purple, borderColor: clean.purple }, flag: { fontSize: 18 }, languageText: { fontSize: 10.5, fontWeight: '900', color: clean.text2 }, languageTextOn: { color: '#fff' }, person: { height: 68, backgroundColor: clean.card, borderBottomWidth: 1, borderBottomColor: clean.line, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 10 }, name: { color: clean.text, fontWeight: '900', fontSize: 14 }, handle: { color: clean.text3, fontSize: 11, marginTop: 3 }, add: { width: 38, height: 38, borderRadius: 19, backgroundColor: clean.purpleSoft, alignItems: 'center', justifyContent: 'center' }, room: { minHeight: 82, borderRadius: 18, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, padding: 10, marginBottom: 9, flexDirection: 'row', gap: 11, alignItems: 'center' }, count: { flexDirection: 'row', gap: 5, alignItems: 'center', marginTop: 5 }, countText: { color: clean.text3, fontSize: 9.5 }, center: { minHeight: 180, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 25 }, emptyTitle: { color: clean.text, fontSize: 14, fontWeight: '900' }, emptyText: { color: clean.text3, fontSize: 10.5, lineHeight: 16, textAlign: 'center', marginTop: 5 }, smallEmpty: { minHeight: 80, alignItems: 'center', justifyContent: 'center', backgroundColor: clean.card, borderRadius: 16, borderWidth: 1, borderColor: clean.line, padding: 15 }, retry: { height: 38, borderRadius: 19, backgroundColor: clean.purple, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, retryText: { color: '#fff', fontSize: 10, fontWeight: '900' } });
