import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, LockKeyhole, ShieldCheck } from 'lucide-react-native';
import { BadgeCrest, BadgeExplanation } from '../components/BadgeCrest';
import { ProfileSheet } from '../components/ProfilePresentation';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { setEquippedStyle } from '../services/customization';

type OwnedBadge = { badge_id: string; equipped: boolean; source: string; acquired_at: string };
type Badge = { id: string; name: string; description: string | null; rarity: string; artwork_key: string; active: boolean };
export function BadgesScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Badges'>) {
  const { profile } = useAuth();
  return <BadgeCollection key={profile?.id} navigation={navigation}/>;
}

function BadgeCollection({ navigation }: Pick<NativeStackScreenProps<RootStackParamList, 'Badges'>, 'navigation'>) {
  const { profile } = useAuth(), insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<Badge | null>(null);
  const columns = useWindowDimensions().width >= 700 ? 3 : 2;
  const [catalog, setCatalog] = useState<Badge[]>([]), [owned, setOwned] = useState<Record<string, OwnedBadge>>({});
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [collection, setCollection] = useState<'owned' | 'all'>('owned');
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = useRef(false), request = useRef(0);
  const load = useCallback(async (showLoading = true) => {
    if (!profile) { setLoading(false); return; }
    const ticket = ++request.current;
    if (showLoading) setLoading(true);
    try {
      const [a, b] = await Promise.all([
        supabase.from('badge_catalog').select('id,name,description,rarity,artwork_key,active').eq('active', true).order('name'),
        supabase.from('user_badges').select('badge_id,equipped,source,acquired_at').eq('user_id', profile.id),
      ]);
      if (ticket !== request.current) return;
      if (a.error || b.error) throw a.error || b.error;
      setCatalog((a.data || []) as Badge[]);
      setOwned(Object.fromEntries(((b.data || []) as OwnedBadge[]).map(row => [row.badge_id, row])));
      setError('');
    } catch (e: any) { if (ticket === request.current) setError(e?.message || 'Your badges could not load. Please try again.'); }
    finally { if (ticket === request.current) setLoading(false); }
  }, [profile?.id]);
  useFocusEffect(useCallback(() => { void load(); return () => { request.current++; }; }, [load]));
  const equipped = useMemo(() => catalog.find(b => owned[b.id]?.equipped &&
    (profile?.verified || b.artwork_key !== 'verified' || b.name !== 'Verified')), [catalog, owned, profile?.verified]);
  const visible = catalog.filter(b => collection === 'all' || owned[b.id]);
  async function toggle(badge: Badge) {
    const mine = owned[badge.id];
    if (!mine || pending.current) return;
    pending.current = true; setBusyId(badge.id);
    try { await setEquippedStyle('badge', badge.id, mine.equipped ? 'unequip' : 'equip'); await load(false); }
    catch (e: any) { Alert.alert('Could not update badge', e?.message || 'Please try again.'); }
    finally { pending.current = false; setBusyId(null); }
  }
  return <ScrollView style={s.root} contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 28,width:'100%',maxWidth:760,alignSelf:'center' }} showsVerticalScrollIndicator={false}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={22} color={t.text} /></Pressable><View style={{ flex: 1 }}><Text style={s.kicker}>YOUR ACHIEVEMENTS</Text><Text style={s.title}>Badges</Text></View><Text style={s.ownedCount}>{Object.keys(owned).length} owned</Text></View>
    <View style={s.featured}><View style={{ flex: 1 }}><Text style={s.kicker}>FEATURED ON YOUR PROFILE</Text><Text style={s.featuredName}>{equipped?.name || 'Choose your badge'}</Text><Text style={s.body}>{equipped ? 'A mark of your place in Snugglee.' : 'Equip an earned badge to make it part of your identity.'}</Text></View>{equipped ? <Pressable accessibilityRole="button" accessibilityLabel={'About '+equipped.name} onPress={() => setDetail(equipped)}><BadgeCrest name={equipped.name} artworkKey={equipped.artwork_key} size={82} /></Pressable> : <ShieldCheck size={38} color={t.muted} />}</View>
    <View style={s.tabs}>{(['owned', 'all'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: collection === value }} onPress={() => setCollection(value)} style={[s.tab, collection === value && s.tabOn]}><Text style={[s.tabText, collection === value && { color: t.text }]}>{value === 'owned' ? 'My badges' : 'All achievements'}</Text></Pressable>)}</View>
    {error ? <View style={s.error}><Text style={s.body}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={s.retry}><Text style={s.link}>Retry badges</Text></Pressable></View> : null}
    {loading ? <ActivityIndicator accessibilityLabel="Loading badges" color={t.teal} style={{ marginVertical: 38 }} /> : error && !catalog.length ? null : !visible.length ? <View style={s.empty}><ShieldCheck size={35} color={t.muted} /><Text style={s.featuredName}>Your achievements belong here</Text><Text style={s.body}>Badges you earn or receive will appear in your collection.</Text><Pressable accessibilityRole="button" onPress={() => setCollection('all')} style={s.retry}><Text style={s.link}>Explore achievements</Text></Pressable></View> : <View style={s.grid}>{visible.map(badge => {
      const mine = owned[badge.id], isEquipped = Boolean(mine?.equipped);
      return <View key={badge.id} style={[s.card,{flexBasis:`${100/columns-3}%`,maxWidth:`${100/columns-1}%`}, isEquipped && s.cardOn]}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Preview '+badge.name} onPress={() => setDetail(badge)} style={s.art}><BadgeCrest name={badge.name} artworkKey={badge.artwork_key} size={108} />{isEquipped ? <View style={s.equipped}><Check size={11} color={t.ink} /><Text style={s.equippedText}>Featured</Text></View> : null}</Pressable>
        <View style={s.copy}><Text style={s.rarity}>{badge.rarity}</Text><Text style={s.name}>{badge.name}</Text><Text numberOfLines={3} style={s.description}>{badge.description || 'An achievement in your Snugglee journey.'}</Text><Text style={s.source}>{mine ? `Received ${new Date(mine.acquired_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Earn this achievement'}</Text>
          {mine ? <Pressable accessibilityRole="button" accessibilityLabel={`${isEquipped ? 'Unequip' : 'Equip'} ${badge.name}`} disabled={busyId !== null} onPress={() => void toggle(badge)} style={[s.action, isEquipped && s.actionOff, busyId !== null && { opacity: .55 }]}>{busyId === badge.id ? <ActivityIndicator size="small" color={t.teal} /> : <Text style={[s.actionText, isEquipped && { color: t.text }]}>{isEquipped ? 'Unequip' : 'Equip'}</Text>}</Pressable> : <View style={s.locked}><LockKeyhole size={13} color={t.muted} /><Text style={s.lockedText}>Not received yet</Text></View>}
        </View>
      </View>;
    })}</View>}
    {detail ? <ProfileSheet title={detail.name} visible onClose={() => setDetail(null)}>
      <View style={s.detail}>
        <BadgeCrest name={detail.name} artworkKey={detail.artwork_key} size={160} reveal />
        <Text style={s.rarity}>{detail.rarity}</Text>
        <BadgeExplanation name={detail.name} artworkKey={detail.artwork_key} description={detail.description}/>
        <Text style={s.body}>{owned[detail.id]?.equipped ? 'Featured on your profile' : owned[detail.id] ? 'In your collection' : 'Not received yet'}</Text>
      </View>
    </ProfileSheet> : null}
  </ScrollView>;
}
const t = { ink: '#121B20', surface: '#1B282F', text: '#F0EEE9', muted: '#A8B6BC', teal: '#A5D0C2', gold: '#DCC48F', border: '#30424C' };
const s = StyleSheet.create({
  detail: { alignItems:'center', gap:12, paddingBottom:20 },
  root: { flex: 1, backgroundColor: t.ink }, header: { flexDirection: 'row', alignItems: 'center', gap: 10 }, back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, title: { color: t.text, fontSize: 26, fontWeight: '700', marginTop: 4 }, kicker: { color: t.gold, fontSize: 9, lineHeight: 14, fontWeight: '700', letterSpacing: 1.2 }, ownedCount: { color: t.muted, fontSize: 11 },
  featured: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, marginTop: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 16 }, featuredName: { color: t.text, fontSize: 18, lineHeight: 24, fontWeight: '600', marginTop: 7, marginBottom: 6 }, body: { color: t.muted, fontSize: 12, lineHeight: 18 }, tabs: { flexDirection: 'row', gap: 22, marginTop: 14, marginBottom: 14 }, tab: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, tabOn: { borderBottomColor: t.teal }, tabText: { color: t.muted, fontSize: 13, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, card: { flexBasis: '47%', flexGrow: 1, maxWidth: '49%', borderRadius: 16, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, overflow: 'hidden' }, cardOn: { borderColor: '#91B9AB' }, art: { height: 145, backgroundColor: '#142128', alignItems: 'center', justifyContent: 'center' }, equipped: { position: 'absolute', bottom: 7, left: 9, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5, backgroundColor: t.teal }, equippedText: { color: t.ink, fontSize: 10, fontWeight: '700' }, copy: { padding: 11 }, rarity: { color: t.gold, fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: .8 }, name: { color: t.text, fontSize: 14, lineHeight: 19, fontWeight: '600', marginTop: 5, minHeight: 38 }, description: { color: t.muted, fontSize: 11, lineHeight: 16, minHeight: 48, marginTop: 6 }, source: { color: t.muted, fontSize: 10, lineHeight: 15, marginTop: 10 }, action: { minHeight: 44, marginTop: 10, paddingHorizontal: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.teal }, actionOff: { backgroundColor: '#2B3D45', borderWidth: 1, borderColor: '#455D68' }, actionText: { color: t.ink, fontSize: 12, fontWeight: '700' }, locked: { minHeight: 44, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, lockedText: { color: t.muted, fontSize: 10 },
  empty: { padding: 22, gap: 8, backgroundColor: t.surface, borderRadius: 16, alignItems: 'center' }, error: { padding: 16, marginBottom: 12, backgroundColor: '#382A2D', borderRadius: 12 }, retry: { minHeight: 44, justifyContent: 'center' }, link: { color: t.teal, fontSize: 13, fontWeight: '600' },
});
