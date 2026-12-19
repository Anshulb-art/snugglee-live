import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronRight, LockKeyhole } from 'lucide-react-native';
import { BadgeCrest, BadgeExplanation } from '../components/BadgeCrest';
import { ProfileSheet } from '../components/ProfilePresentation';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth, type Levels } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { setEquippedStyle } from '../services/customization';

type OwnedBadge = { badge_id: string; equipped: boolean; acquired_at: string };
type Badge = { id: string; name: string; description: string | null; rarity: string; artwork_key: string; active: boolean };
type Props = NativeStackScreenProps<RootStackParamList, 'Badges'>;
type Track = 'gifter' | 'host' | 'user' | 'honors';
type Entry = { badge: Badge; track: Track; goal: number; owned?: OwnedBadge };
const groups: Track[] = ['gifter', 'host', 'user', 'honors'];
const collection = {
  gifter: { title: 'Gifter', accent: '#FFB7CF', glow: '#65264A' },
  host: { title: 'Host', accent: '#8EEBEE', glow: '#115264' },
  user: { title: 'User', accent: '#ABCAFF', glow: '#344887' },
  honors: { title: 'Special honors', accent: '#FFDA93', glow: '#71412B' },
};
const rarityColors: Record<string, string> = {
  common: '#C7D3DE', rare: '#9AD8FF', epic: '#D5B6FF',
  legendary: '#FFD28C', mythic: '#FFA4D3', royal: '#FFE7AC',
};

function badgeGroup(badge: Badge): Pick<Entry, 'track' | 'goal'> {
  const match = /^level_(user|host|gifter)_([1-9]0|100)$/.exec(badge.artwork_key);
  return match ? { track: match[1] as Track, goal: Number(match[2]) } : { track: 'honors', goal: 0 };
}

function trackLevel(track: Track, levels: Levels | null) {
  if (track === 'honors' || !levels) return null;
  const n = levels[`${track}_level`];
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
}

function received(row: OwnedBadge) {
  const date = new Date(row.acquired_at);
  return row.acquired_at && Number.isFinite(date.getTime())
    ? 'Received ' + date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'In your collection';
}

export function BadgesScreen({ navigation }: Props) {
  const { profile } = useAuth();
  return <BadgeCollection key={profile?.id} navigation={navigation}/>;
}

function BadgeCollection({ navigation }: Pick<Props, 'navigation'>) {
  const { profile, levels } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, fontScale = 1 } = useWindowDimensions();
  const available = Math.min(716, width - insets.left - insets.right);
  const roomyText = fontScale > 1.32 || available < 314;
  const columns = roomyText ? 2 : available >= 600 ? 5 : available >= 485 ? 4 : 3;
  const heroSize = roomyText ? 110 : Math.min(148, Math.round(available * .35));
  const size = Math.max(50, Math.min(98, Math.floor((available - 28) / columns - 19)));
  const [detailId, setDetailId] = useState('');
  const [catalog, setCatalog] = useState<Badge[]>([]);
  const [owned, setOwned] = useState<Map<string, OwnedBadge>>(new Map());
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [tab, setTab] = useState<'owned' | 'all' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = useRef(false), request = useRef(0), focused = useRef(false);
  const load = useCallback(async (showLoading = true) => {
    const ticket = ++request.current;
    if (!profile?.id) { setLoading(false); setError('Sign in to see your badges.'); return; }
    if (showLoading) setLoading(true);
    try {
      const [a, b] = await Promise.all([
        supabase.from('badge_catalog').select('id,name,description,rarity,artwork_key,active').eq('active', true).order('name'),
        supabase.from('user_badges').select('badge_id,equipped,acquired_at').eq('user_id', profile.id),
      ]);
      if (ticket !== request.current) return;
      if (a.error || b.error) throw a.error || b.error;
      setCatalog((a.data || []) as Badge[]);
      setOwned(new Map(((b.data || []) as OwnedBadge[]).map(row => [row.badge_id, row])));
      setError('');
    } catch {
      if (ticket === request.current) setError('Couldn’t refresh your badges. Check your connection and try again.');
    } finally { if (ticket === request.current) setLoading(false); }
  }, [profile?.id]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    void load();
    return () => { focused.current = false; request.current++; };
  }, [load]));

  const entries = useMemo(() => catalog.map((badge): Entry => {
    // A legacy hosting reward uses the same art key as the identity badge.
    const unavailable = !profile?.verified && badge.artwork_key === 'verified' && badge.name === 'Verified';
    return { badge, ...badgeGroup(badge), owned: unavailable ? undefined : owned.get(badge.id) };
  }), [catalog, owned, profile?.verified]);
  const earned = entries.filter(row => row.owned);
  const selectedTab = tab ?? (earned.length ? 'owned' : 'all');
  const detail = entries.find(row => row.badge.id === detailId);
  const featured = earned.find(row => row.owned?.equipped);
  // A suggestion gets its own label. Only a confirmed server row can be featured.
  const hero = featured ?? earned.find(row => row.badge.artwork_key === 'founder') ??
    earned.slice().sort((a, b) => (b.owned?.acquired_at || '').localeCompare(a.owned?.acquired_at || ''))[0] ??
    entries.find(row => row.track === 'user' && row.goal === 10) ?? entries[0];

  async function toggle({ badge, owned: mine }: Entry) {
    if (!mine || pending.current || !focused.current || loading || error) return;
    pending.current = true;
    setBusyId(badge.id);
    try {
      await setEquippedStyle('badge', badge.id, mine.equipped ? 'unequip' : 'equip');
      if (focused.current) await load(false);
    } catch {
      if (focused.current) Alert.alert('Could not update badge', 'Check your connection and try again.');
    } finally {
      pending.current = false;
      setBusyId(null);
    }
  }

  const equip = (entry: Entry) => {
    const action = entry.owned?.equipped ? 'Unequip' : 'Equip';
    const disabled = Boolean(busyId || loading || error);
    return <Pressable accessibilityRole="button" accessibilityLabel={action + ' ' + entry.badge.name}
      accessibilityState={{ disabled, busy: busyId === entry.badge.id }}
      disabled={disabled} onPress={() => void toggle(entry)}
      style={({ pressed }) => [s.equip, entry.owned?.equipped && s.remove, (disabled || pressed) && s.dim]}>
      {busyId === entry.badge.id
        ? <ActivityIndicator size="small" color={entry.owned?.equipped ? t.gold : t.ink}/>
        : <Text style={[s.equipText, entry.owned?.equipped && { color: t.gold }]}>{action}</Text>}
    </Pressable>;
  };
  const problem = error ? <View style={s.error}>
    <Text accessibilityLiveRegion="polite" style={s.body}>{error}</Text>
    <Pressable accessibilityRole="button" onPress={() => void load()} style={s.retry}>
      <Text style={s.link}>Retry badges</Text>
    </Pressable>
  </View> : null;

  return <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.back}>
        <ArrowLeft size={22} color={t.text}/>
      </Pressable>
      <Text accessibilityRole="header" style={s.title}>Badges</Text>
      {!loading && !error ? <Text style={s.ownedCount}>{earned.length} earned</Text> : null}
    </View>
    <ScrollView contentContainerStyle={s.content}
      contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
      {loading ? <ActivityIndicator accessibilityLabel="Loading badges" color={t.gold} style={s.loader}/> : <>
        {problem}
        {hero ? <>
          <LinearGradient colors={[collection[hero.track].glow, '#2B2038', '#19172E']}
            start={{ x: 0, y: .25 }} end={{ x: 1, y: .6 }} style={[s.hero, roomyText && s.stack]}>
            <Pressable accessibilityRole="button" accessibilityLabel={'About ' + hero.badge.name}
              onPress={() => setDetailId(hero.badge.id)} style={s.art}>
              <View pointerEvents="none" style={[s.halo, { left: -heroSize * .22, top: -heroSize * .22 }]}>
                <Svg width={heroSize * 1.44} height={heroSize * 1.44} viewBox="0 0 180 180" accessible={false}>
                  <Circle cx="90" cy="90" r="77" stroke="#FFDBA8" strokeWidth=".7" opacity=".22" fill="none"/>
                  <Circle cx="90" cy="90" r="68" stroke="#FFDBA8" strokeWidth="1.5" opacity=".3" fill="none"/>
                  <Circle cx="90" cy="90" r="61" fill="#FFD098" opacity=".08"/>
                  <Path d="M33 18l2 9 9 2-9 2-2 9-2-9-9-2 9-2Z M145 139l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z M140 24l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" fill="#FFE3A7"/>
                </Svg>
              </View>
              <BadgeCrest name={hero.badge.name} artworkKey={hero.badge.artwork_key} size={heroSize}/>
            </Pressable>
            <View style={[s.heroCopy, roomyText && s.centered]}>
              <Text style={s.kicker}>{featured ? 'On your profile' : hero.owned ? 'Ready to feature' : 'Badge preview'}</Text>
              <Text style={[s.heroName, roomyText && s.center]}>{hero.badge.name}</Text>
              <View style={[s.actions, roomyText && { justifyContent: 'center' }]}>
                {hero.owned ? equip(hero) : null}
                <Pressable accessibilityRole="button" accessibilityLabel={'Details for ' + hero.badge.name}
                  onPress={() => setDetailId(hero.badge.id)} style={s.details}>
                  <Text style={s.link}>{hero.owned ? 'Details' : 'How to earn'}</Text>
                  <ChevronRight size={14} color={t.gold}/>
                </Pressable>
              </View>
            </View>
          </LinearGradient>
          <View style={s.tabs}>
            {(['owned', 'all'] as const).map(value => <Pressable key={value} accessibilityRole="tab"
              accessibilityState={{ selected: selectedTab === value }} onPress={() => setTab(value)}
              style={[s.tab, selectedTab === value && s.tabOn]}>
              <Text style={[s.tabText, selectedTab === value && s.tabActive]}>{value === 'owned' ? 'My badges' : 'All achievements'}</Text>
            </Pressable>)}
          </View>
          {selectedTab === 'owned' && !earned.length ? <View style={s.empty}>
            <Text style={s.body}>Your earned badges will appear here.</Text>
            <Pressable accessibilityRole="button" onPress={() => setTab('all')} style={s.retry}>
              <Text style={s.link}>Explore achievements</Text>
            </Pressable>
          </View> : null}
          {groups.map(track => {
            const all = entries.filter(entry => entry.track === track).sort((a, b) => a.goal - b.goal);
            const mine = all.filter(entry => entry.owned);
            const rows = selectedTab === 'owned' ? mine : all;
            if (!rows.length) return null;
            const tone = collection[track], level = trackLevel(track, levels);
            return <View key={track} testID={'badge-group-' + track}>
              <View style={s.section}>
                <Text accessibilityRole="header" style={s.sectionTitle}>{tone.title}</Text>
                {level !== null ? <Text style={[s.level, { color: tone.accent }]}>Lv. {level}</Text> : null}
                <View style={s.rule}/>
                <Text style={s.count}>{mine.length}/{all.length} earned</Text>
              </View>
              <View style={s.grid}>{rows.map(row => {
                const { badge, owned: item, goal } = row;
                return <View key={badge.id} style={{ width: `${100 / columns}%`, padding: 4 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={'Preview ' + badge.name}
                    accessibilityHint={item?.equipped ? 'Featured on your profile' : item ? 'Earned. See details and equip' : 'Locked. See how to earn'}
                    accessibilityState={{ selected: !!item?.equipped }}
                    onPress={() => setDetailId(badge.id)}
                    style={({ pressed }) => [s.tile, item?.equipped && s.tileOn, pressed && s.dim]}>
                    <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
                      colors={[item ? tone.glow + '6A' : '#1E2131', '#191B2A']}/>
                    <View style={!item && s.locked}>
                      <BadgeCrest name={badge.name} artworkKey={badge.artwork_key} size={size}/>
                    </View>
                    {!item ? <View style={s.corner}><LockKeyhole color="#F1EDFE" size={12}/></View>
                      : item.equipped ? <View style={[s.corner, s.check]}><Check size={13} color={t.ink} strokeWidth={3}/></View> : null}
                    <Text style={s.caption} numberOfLines={2}>{goal ? 'Level ' + goal : badge.name}</Text>
                    <Text style={[s.rarity, { color: rarityColors[badge.rarity] ?? t.gold }]}>
                      {item?.equipped ? 'Featured' : item ? badge.rarity : 'Locked'}
                    </Text>
                  </Pressable>
                </View>;
              })}</View>
            </View>;
          })}
        </> : !error ? <Text style={[s.empty, s.body]}>No badges are available yet.</Text> : null}
      </>}
    </ScrollView>
    {detail ? <ProfileSheet title={detail.badge.name} visible onClose={() => setDetailId('')}>
      <View style={s.detail}>
        <BadgeCrest key={detail.badge.id} name={detail.badge.name} artworkKey={detail.badge.artwork_key} size={160} reveal/>
        <Text style={[s.kicker, { color: rarityColors[detail.badge.rarity] ?? t.gold }]}>{detail.badge.rarity}</Text>
        <BadgeExplanation name={detail.badge.name} artworkKey={detail.badge.artwork_key} description={detail.badge.description}/>
        {detail.owned ? <>
          <Text accessibilityLiveRegion="polite" style={s.body}>{detail.owned.equipped ? 'Featured on your profile · ' : ''}{received(detail.owned)}</Text>
          {equip(detail)}
        </> : <LockedBadge entry={detail} levels={levels}/>}
        {problem}
      </View>
    </ProfileSheet> : null}
  </View>;
}

function LockedBadge({ entry, levels }: { entry: Entry; levels: Levels | null }) {
  const current = trackLevel(entry.track, levels);
  if (!entry.goal || current === null) return <Text style={s.body}>Not received yet</Text>;
  return <View style={s.progressBox}>
    <Text style={s.body}>{collection[entry.track].title} level {current} · Goal {entry.goal}</Text>
    <View style={s.progress} accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, now: Math.min(current, entry.goal), max: entry.goal }}>
      <View style={{ width: `${100 * Math.min(current / entry.goal, 1)}%`, height: 6, backgroundColor: collection[entry.track].accent }}/>
    </View>
    {current >= entry.goal ? <Text style={s.body}>Level reached. This badge hasn’t been awarded to your account.</Text> : null}
  </View>;
}

const t = { ink: '#131324', text: '#FAF6F1', muted: '#B9BCD0', gold: '#FFE09C', border: '#36364A' };
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#11111D' },
  header: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 716, alignSelf: 'center', gap: 8, paddingRight: 18, paddingLeft: 5, minHeight: 55 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: t.text, fontSize: 22, fontWeight: '800', letterSpacing: -.55 },
  ownedCount: { color: t.gold, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  content: { width: '100%', maxWidth: 716, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 28 },
  loader: { marginVertical: 56 },
  hero: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', gap: 12, paddingVertical: 15, paddingHorizontal: 12,
    borderRadius: 22, borderWidth: 1, borderColor: '#A37E5A' },
  stack: { flexDirection: 'column', gap: 18, paddingTop: 24 },
  art: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute' },
  heroCopy: { flex: 1, minWidth: 0, gap: 6 },
  centered: { flex: 0, alignItems: 'center', width: '100%' },
  kicker: { color: t.gold, fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1.2 },
  heroName: { color: t.text, fontWeight: '800', fontSize: 21, letterSpacing: -.45 },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, marginTop: 4 },
  equip: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, backgroundColor: t.gold, borderRadius: 24, borderWidth: 1, borderColor: t.gold },
  remove: { backgroundColor: '#211B28' },
  equipText: { color: t.ink, fontSize: 13, fontWeight: '800' },
  details: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  tabs: { flexDirection: 'row', marginTop: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  tab: { flex: 1, minHeight: 48, paddingVertical: 10, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: t.gold },
  tabText: { color: t.muted, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  tabActive: { color: t.gold, fontWeight: '800' },
  section: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, paddingHorizontal: 4, paddingTop: 20, paddingBottom: 8 },
  sectionTitle: { color: t.text, fontWeight: '700', fontSize: 17 },
  level: { fontWeight: '700', fontSize: 12 },
  rule: { flex: 1, height: 1, backgroundColor: t.border },
  count: { color: t.muted, fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  tile: { flexGrow: 1, borderRadius: 16, alignItems: 'center', paddingTop: 7, paddingHorizontal: 2, paddingBottom: 10, borderWidth: 1, borderColor: '#313145', overflow: 'hidden' },
  tileOn: { borderColor: t.gold },
  corner: { position: 'absolute', top: 4, right: 4, width: 21, height: 21, borderRadius: 11, backgroundColor: '#0A0D1F', alignItems: 'center', justifyContent: 'center' },
  check: { backgroundColor: t.gold },
  caption: { textAlign: 'center', color: t.text, fontSize: 12, fontWeight: '700', marginTop: 4 },
  rarity: { textTransform: 'uppercase', color: t.gold, fontSize: 9, fontWeight: '700', letterSpacing: .7, marginTop: 3, textAlign: 'center' },
  dim: { opacity: .6 },
  locked: { opacity: .48 },
  detail: { alignItems: 'center', gap: 12, paddingBottom: 14 },
  progressBox: { width: '100%', gap: 10, marginTop: 6 },
  progress: { backgroundColor: '#394253', height: 6, borderRadius: 3, overflow: 'hidden' },
  body: { color: t.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  link: { fontSize: 13, color: t.gold, fontWeight: '700' },
  error: { alignItems: 'center', gap: 8, paddingVertical: 18 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 24 },
});
