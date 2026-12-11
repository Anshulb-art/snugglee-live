import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronRight, Crown, Gift } from 'lucide-react-native';
import { Avatar } from '../components/Avatar';
import { SnuggleeCoin } from '../components/SnuggleeCoin';
import { profilePalette as p } from '../components/ProfilePresentation';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth, Profile } from '../context/AuthContext';
import { supabase } from '../services/supabase';

type Gifter = { sender_id: string; total_coin_value: number; gifts_count: number; profile?: { id: string; display_name: string; username: string; avatar_url: string | null; verified: boolean; role: Profile["role"] } };
export function TopGiftersScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'TopGifters'>) {
  const { profile } = useAuth(), insets = useSafeAreaInsets();
  const recipientId = route.params?.userId ?? profile?.id ?? '';
  const identity = `${profile?.id ?? ''}:${recipientId}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const [data, setData] = useState<{ identity: string; rows: Gifter[]; loading: boolean; error: boolean }>({ identity, rows: [], loading: true, error: false });
  const generation = useRef(0);
  const current = data.identity === identity;
  const rows = current ? data.rows : [], loading = !current || data.loading, error = current && data.error;
  const load = useCallback(async () => {
    const request = ++generation.current;
    const isCurrent = () => request === generation.current && identityRef.current === identity;
    if (!profile?.id || !recipientId) { setData({ identity, rows: [], loading: false, error: false }); return; }
    setData(previous => ({ identity, rows: previous.identity === identity ? previous.rows : [], loading: true, error: false }));
    try {
      // Public lists use the same authenticated visibility rules as profiles.
      // Do not reveal a former public list after its member becomes unavailable.
      const recipient = await supabase.from('profiles').select('id').eq('id', recipientId).maybeSingle();
      if (recipient.error || !recipient.data) throw recipient.error ?? new Error('Profile unavailable');
      if (!isCurrent()) return;
      const totals = await supabase.from('gift_supporter_totals').select('sender_id,total_coin_value,gifts_count').eq('recipient_id', recipientId).order('total_coin_value', { ascending: false }).limit(50);
      if (totals.error) throw totals.error;
      if (!isCurrent()) return;
      const base = (totals.data ?? []) as Gifter[], ids = base.map(row => row.sender_id);
      const people = ids.length ? await supabase.from('profiles').select('id,display_name,username,avatar_url,verified,role').in('id', ids) : { data: [], error: null };
      if (people.error) throw people.error;
      const index = new Map((people.data ?? []).map(person => [person.id, person]));
      if (isCurrent()) setData({ identity, rows: base.filter(row => index.has(row.sender_id)).map(row => ({ ...row, profile: index.get(row.sender_id) })), loading: false, error: false });
    } catch { if (isCurrent()) setData({ identity, rows: [], loading: false, error: true }); }
  }, [profile?.id, recipientId, identity]);
  useFocusEffect(useCallback(() => { void load(); return () => { generation.current++; }; }, [load]));
  return <View style={[s.root, { paddingTop: insets.top }]}>
    <StatusBar style="light" />
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={22} color={p.text} /></Pressable><Text style={s.title}>Top gifters</Text><View style={s.back} /></View>
    <FlatList data={error ? [] : rows} keyExtractor={row => row.sender_id} showsVerticalScrollIndicator={false}
      contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 24 }]}
      refreshControl={<RefreshControl refreshing={loading && rows.length > 0} onRefresh={() => void load()} tintColor={p.teal} />}
      ListHeaderComponent={<View style={s.intro}><Text style={s.eyebrow}>GIFT LEADERBOARD</Text><Text style={s.heading}>The people behind the gifts.</Text><Text style={s.subtitle}>Up to 50 gifters, ranked by total gift value.</Text>{rows.length > 0 && !error ? <View style={s.featured}>{rows.slice(0, 3).map((row, rank) => <Pressable accessibilityRole="button" accessibilityLabel={`View ${row.profile?.display_name || 'member'} profile`} key={row.sender_id} style={s.featuredPerson} onPress={() => navigation.navigate('MemberProfile', { userId: row.sender_id })}><Crown size={16} color={rank === 0 ? p.gold : p.subtle} /><Avatar name={row.profile?.display_name || 'Member'} uri={row.profile?.avatar_url} size={54} verified={row.profile?.verified} role={row.profile?.role} /><Text numberOfLines={1} style={s.featuredName}>{row.profile?.display_name || 'Member'}</Text><Text style={s.featuredRank}>No. {rank + 1}</Text></Pressable>)}</View> : null}</View>}
      ListEmptyComponent={loading ? <ActivityIndicator style={s.loading} color={p.teal} accessibilityLabel="Loading gifters" /> : error ? <Pressable accessibilityRole="button" onPress={() => void load()} style={s.empty}><Text style={s.emptyTitle}>Gifters couldn’t load</Text><Text style={s.subtitle}>Tap to try again.</Text></Pressable> : <View style={s.empty}><Gift size={32} color={p.gold} /><Text style={s.emptyTitle}>No gifters yet</Text><Text style={s.emptyText}>People who send this member gifts will appear here.</Text></View>}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={`View ${item.profile?.display_name || 'member'} profile`} onPress={() => navigation.navigate('MemberProfile', { userId: item.sender_id })} style={s.row}><Text style={s.rank}>{index + 1}</Text><Avatar name={item.profile?.display_name || 'Member'} uri={item.profile?.avatar_url} size={40} verified={item.profile?.verified} role={item.profile?.role} /><View style={s.person}><Text numberOfLines={1} style={s.name}>{item.profile?.display_name || 'Member'}</Text><Text style={s.detail}>{Number(item.gifts_count).toLocaleString()} gifts</Text></View><View style={s.value}><SnuggleeCoin size={14} /><Text style={s.valueText}>{Number(item.total_coin_value).toLocaleString()}</Text></View><ChevronRight size={15} color={p.subtle} /></Pressable>} />
  </View>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: p.bg }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, minHeight: 58 }, back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, title: { color: p.text, fontSize: 16, fontWeight: '600' }, content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16 }, intro: { paddingTop: 22, paddingBottom: 22 }, eyebrow: { color: p.gold, fontSize: 10, letterSpacing: 1.7, fontWeight: '600' }, heading: { color: p.text, fontSize: 27, lineHeight: 34, fontWeight: '700', letterSpacing: -.5, marginTop: 12 }, subtitle: { color: p.muted, fontSize: 13, lineHeight: 20, marginTop: 8 }, featured: { flexDirection: 'row', gap: 8, backgroundColor: p.surface, borderRadius: 20, marginTop: 24, padding: 18 }, featuredPerson: { flex: 1, minWidth: 0, alignItems: 'center', gap: 9 }, featuredName: { color: p.text, fontSize: 12, maxWidth: '100%', fontWeight: '600' }, featuredRank: { color: p.gold, fontSize: 11 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 80, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border }, rank: { width: 22, textAlign: 'center', color: p.subtle, fontSize: 13 }, person: { flex: 1, minWidth: 0 }, name: { color: p.text, fontSize: 14, fontWeight: '600' }, detail: { color: p.subtle, fontSize: 11, marginTop: 5 }, value: { flexDirection: 'row', gap: 5, alignItems: 'center', maxWidth: '29%' }, valueText: { color: p.gold, fontSize: 12, fontWeight: '600', flexShrink: 1 }, loading: { margin: 40 }, empty: { minHeight: 240, backgroundColor: p.surface, padding: 26, borderRadius: 20, justifyContent: 'center', alignItems: 'center' }, emptyTitle: { fontSize: 18, lineHeight: 25, color: p.text, fontWeight: '600', textAlign: 'center', marginTop: 14 }, emptyText: { color: p.muted, fontSize: 13, lineHeight: 21, textAlign: 'center', marginTop: 9 },
});
