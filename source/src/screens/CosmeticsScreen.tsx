import { isRetiredEntrance } from '../components/entranceCatalog';
import { EntranceStylePicker, usePresentation } from "../room/EntranceStylePicker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronRight, Coins, Gem, Play, ShieldCheck, X } from 'lucide-react-native';
import { MembershipDecorations } from '../components/MembershipDecorations';
import { RoomStyleCard, useEquippedStyle } from '../room/RoomStyleCard';
import { CosmeticPreview } from '../components/CosmeticPreview';
import { FrameStudio } from '../components/FrameStudio';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/RootNavigator';
import { acquireCosmetic, setEquippedStyle } from '../services/customization';
import { supabase } from '../services/supabase';

type Props = NativeStackScreenProps<RootStackParamList, 'Cosmetics'>;
type CosmeticType = 'frame' | 'entrance' | 'mic_skin' | 'chat_bubble' | 'profile_theme';
type CatalogItem = { id: string; sku: string; type: CosmeticType; name: string; description: string | null; rarity: string; coin_price: number | null; crystal_price: number | null; duration_days: number | null; vip_required: number | null; active: boolean };
type Ownership = { cosmetic_id: string; equipped: boolean; expires_at: string | null; source: string };
const tabs: { key: CosmeticType; label: string }[] = [
  { key: 'frame', label: 'Frames' }, { key: 'entrance', label: 'Entrances' },
  { key: 'mic_skin', label: 'Mic' }, { key: 'chat_bubble', label: 'Bubbles' }, { key: 'profile_theme', label: 'Themes' },
];

// Lead with visibly different silhouettes on the first two rows.
const featured = [
  'entrance_blazing_motorcycle', 'entrance_classic_rosso_wings', 'entrance_phoenix_rebirth',
  'entrance_classic_flight_supercar', 'entrance_heavenly_pegasus', 'entrance_classic_gilded_hypercar',
  'entrance_dragon_crown', 'entrance_sovereign_gate', 'entrance_phoenix_pursuit', 'entrance_eclipse_run',
];
function listingName(item: CatalogItem) {
  return item.sku === 'level_50_signature_entrance' ? item.name + ' · Level 50'
    : item.sku === 'level_100_signature_entrance' ? item.name + ' · Level 100' : item.name;
}
const pairedFrame = /^frame_(luna_moth|pearl_tide|solar_regalia|ember_plume|victory_laurel|frost_regalia|sakura_blush|jade_guardian|amethyst_orbit|ruby_phoenix)_(motion|still)$/;
function frameVersions(catalog:CatalogItem[],preview:CatalogItem|null) {
  if(preview?.type!=="frame")return [];
  const design=pairedFrame.exec(preview.sku)?.[1];
  if(!design)return [];
  return ["still","motion"].flatMap(kind=>catalog.filter(item=>item.active!==false &&
    item.type==="frame" && item.sku==="frame_"+design+"_"+kind));
}
function entranceOrder(item: CatalogItem) {
  const pos = featured.indexOf(item.sku);
  return pos < 0 ? featured.length : pos;
}

export function CosmeticsScreen({ navigation, route }: Props) {
  const showEntrances = route?.params?.showEntrances;
  const { profile, wallet, vip, aristocracy, refreshAccount } = useAuth();
  const insets = useSafeAreaInsets();
  const columns = useWindowDimensions().width >= 700 ? 3 : 2;
  const pending = useRef(false), request = useRef(0);
  const [collection, setCollection] = useState<'owned' | 'shop'>(showEntrances ? 'shop' : 'owned');
  const [currency, setCurrency] = useState<'all' | 'coins' | 'crystals'>('all');
  const [tab, setTab] = useState<CosmeticType>(showEntrances ? 'entrance' : 'frame');
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [owned, setOwned] = useState<Record<string, Ownership>>({});
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const focused = useIsFocused();
  const presentation = usePresentation(tab==='entrance' ? profile?.id : undefined);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [selection, selectPreview] = useState<{ item: CatalogItem; owner: string; run: number } | null>(null);
  const nextRun = useRef(0);
  const inFront = focused && foreground;
  const preview = inFront && selection && selection.owner === profile?.id ? selection.item : null;
  function openPreview(item: CatalogItem) {
    if (inFront && profile?.id) selectPreview({ item, owner: profile.id, run: ++nextRun.current });
  }
  const closePreview = () => selectPreview(current => current === selection ? null : current);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') selectPreview(null);
      setForeground(state === 'active');
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!focused || selection && selection.owner !== profile?.id) selectPreview(null);
  }, [focused, profile?.id, selection]);
  const versions=frameVersions(catalog,preview);
  const [now, setNow] = useState(Date.now());
  const officialAccess = Boolean(profile?.unlimited_system_spend || ['owner', 'super_admin'].includes(String(profile?.role ?? '')));
  const freeAccess = (item: CatalogItem) => officialAccess || (item.type === 'frame' && ['admin', 'official'].includes(String(profile?.role ?? '')));
  const vipTier = Number(vip?.tier ?? 0);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  const expired = (row?: Ownership) => row?.expires_at != null && !(Date.parse(row.expires_at) > now);
  const load = useCallback(async (showLoading = true) => {
    if (!profile) { setLoading(false); return; }
    const ticket = ++request.current;
    if (showLoading) setLoading(true);
    try {
      const [a, b] = await Promise.all([
        supabase.from('cosmetics').select('id,sku,type,name,description,rarity,coin_price,crystal_price,duration_days,vip_required,active').eq('active', true).in('type', tabs.map(x => x.key)).order('rarity'),
        supabase.from('user_cosmetics').select('cosmetic_id,equipped,expires_at,source').eq('user_id', profile.id),
      ]);
      if (ticket !== request.current) return;
      if (a.error || b.error) throw a.error || b.error;
      setCatalog(((a.data || []) as CatalogItem[]).filter(item =>
        !(item.type === 'entrance' && isRetiredEntrance(item.sku, item.name))));
      setOwned(Object.fromEntries(((b.data || []) as Ownership[]).map(row => [row.cosmetic_id, row])));
      setNow(Date.now()); setError('');
    } catch (e: any) {
      if (ticket === request.current) setError(e?.message || 'Your collection could not load. Please try again.');
    } finally { if (ticket === request.current) setLoading(false); }
  }, [profile?.id]);
  useFocusEffect(useCallback(() => {
    if (collection === 'owned') void supabase.rpc('mark_bag_seen');
  }, [collection]));
  useFocusEffect(useCallback(() => { void load(); return () => { request.current++; }; }, [load]));
  const visible = useMemo(() => catalog.filter(item => item.type === tab &&
    (collection === 'owned' ? Boolean(owned[item.id]) : currency === 'all' || Number(currency === 'crystals' ? item.crystal_price : item.coin_price) > 0))
    .sort((a, b) => Number(Boolean(owned[b.id]?.equipped) && !expired(owned[b.id])) - Number(Boolean(owned[a.id]?.equipped) && !expired(owned[a.id])) || (tab === 'entrance' && collection === 'shop' ? entranceOrder(a) - entranceOrder(b) : 0) || a.name.localeCompare(b.name)), [catalog, tab, owned, collection, currency, now]);
  const equipped = catalog.find(item => item.type === tab && owned[item.id]?.equipped && !expired(owned[item.id]));
  const style = useEquippedStyle(useMemo(() => catalog
    .filter(item => owned[item.id]?.equipped && (item.type === 'frame' || item.type === 'entrance'))
    .map(item => ({ ...item, ...owned[item.id] })), [catalog, owned]));
  const ownedCount = catalog.filter(item => owned[item.id] && !expired(owned[item.id])).length;

  async function toggle(item: CatalogItem) {
    if (!profile || pending.current) return;
    const mine = owned[item.id];
    if (!mine || expired(mine)) { Alert.alert('Item unavailable', 'Acquire this item before equipping it.'); return; }
    pending.current = true; setBusyId(item.id);
    try { await setEquippedStyle('cosmetic', item.id, mine.equipped ? 'unequip' : 'equip'); await load(false); }
    catch (e: any) { Alert.alert('Could not update style', e?.message || 'Please try again.'); }
    finally { pending.current = false; setBusyId(null); }
  }
  async function acquireAndEquip(item: CatalogItem) {
    if (!profile || pending.current) return;
    pending.current = true; setBusyId(item.id);
    let acquired = false;
    try {
      await acquireCosmetic(item.id); acquired = true;
      await setEquippedStyle('cosmetic', item.id, 'equip');
    } catch (e: any) {
      Alert.alert(acquired ? 'Item added to your bag' : 'Could not acquire item', acquired ? `The item is yours, but could not be equipped. Try Equip again. ${e?.message || ''}` : e?.message || 'Please try again.');
    } finally {
      await Promise.all([load(false), refreshAccount().catch(() => {})]);
      pending.current = false; setBusyId(null);
    }
  }
  function confirmPurchase(item: CatalogItem) {
    if (pending.current) return;
    if (freeAccess(item) || (item.vip_required && vipTier >= item.vip_required)) { void acquireAndEquip(item); return; }
    const crystal = Number(item.crystal_price) > 0;
    const cost = Number(crystal ? item.crystal_price : item.coin_price);
    const available = Number(crystal ? wallet?.crystals ?? 0 : wallet?.coins ?? 0), unit = crystal ? 'crystals' : 'coins';
    if (cost <= 0) {
      if(item.vip_required) Alert.alert(`VIP ${item.vip_required} reward`, `${item.name} is included with VIP ${item.vip_required} or above.`, [{text:'Cancel',style:'cancel'},{text:'View VIP',onPress:()=>navigation.navigate('VIP')}]);
      else Alert.alert('Earned reward', item.description || 'This item is received through its Snugglee achievement or award.');
      return;
    }
    if (available < cost) { Alert.alert(`Not enough ${unit}`, `You need ${(cost - available).toLocaleString()} more ${unit}.`); return; }
    Alert.alert(`Get ${item.name}?`, `${cost.toLocaleString()} ${unit} · ${item.duration_days ? `${item.duration_days} days` : 'Permanent ownership'}\nBalance after purchase: ${(available - cost).toLocaleString()} ${unit}.`, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Buy & equip', onPress: () => void acquireAndEquip(item) },
    ]);
  }
  function itemAction(item: CatalogItem) {
    const mine = owned[item.id], active = Boolean(mine && !expired(mine));
    return active ? mine.equipped ? 'Unequip' : 'Equip' : freeAccess(item) ? 'Claim & equip' : item.vip_required && vipTier >= item.vip_required ? 'Unlock & equip' : Number(item.crystal_price) > 0 || Number(item.coin_price) > 0 ? expired(mine) ? 'Renew' : 'Get item' : 'View eligibility';
  }
  return <View style={s.root}>
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 28, width:'100%',maxWidth:760,alignSelf:'center' }} showsVerticalScrollIndicator={false}>
      <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.iconButton}><ArrowLeft size={22} color={t.text} /></Pressable><View style={{ flex: 1 }}><Text style={s.kicker}>YOUR SNUGGLEE IDENTITY</Text><Text style={s.title}>My Bag</Text></View><View style={s.count}><Text style={s.countText}>{ownedCount} owned</Text></View></View>
      <View style={s.wallet}><View style={s.balance}><Coins size={17} color={t.gold} /><Text style={s.balanceValue}>{Number(wallet?.coins ?? 0).toLocaleString()}</Text><Text style={s.balanceUnit}>Coins</Text></View><View style={s.walletDivider} /><View style={s.balance}><Gem size={17} color={t.teal} /><Text style={s.balanceValue}>{Number(wallet?.crystals ?? 0).toLocaleString()}</Text><Text style={s.balanceUnit}>Crystals</Text></View></View>
      <View style={s.segments}>{(['owned', 'shop'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: collection === value }} onPress={() => setCollection(value)} style={[s.segment, collection === value && s.segmentOn]}><Text style={[s.segmentText, collection === value && s.segmentTextOn]}>{value === 'owned' ? 'My collection' : 'Style shop'}</Text></Pressable>)}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{tabs.map(value => <Pressable key={value.key} accessibilityRole="tab" accessibilityState={{ selected: tab === value.key }} onPress={() => setTab(value.key)} style={[s.tab, tab === value.key && s.tabOn]}><Text style={[s.tabText, tab === value.key && s.tabTextOn]}>{value.label}</Text></Pressable>)}</ScrollView>
      {collection === 'owned' ? <View style={s.equippedSummary}><View style={s.equippedDot} /><Text style={s.equippedCopy}>{equipped ? `${equipped.name} equipped` : `No ${friendlyType(tab).toLowerCase()} equipped`}</Text></View> : <View style={s.filters}>{(['all', 'coins', 'crystals'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: currency === value }} onPress={() => setCurrency(value)} style={[s.filter, currency === value && s.filterOn]}><Text style={[s.filterText, currency === value && { color: t.text }]}>{value === 'all' ? 'All items' : value === 'coins' ? 'Coins' : 'Crystals'}</Text></Pressable>)}</View>}
      {tab === 'frame' && profile?.id && inFront && !preview
        ? <FrameStudio key={profile.id} name={profile.display_name || 'You'} uri={profile.avatar_url} disabled={busyId !== null} /> : null}
      {tab === 'entrance' ? <EntranceStylePicker choice={presentation} /> : null}
      {collection === 'shop' && tab === 'entrance' && !loading && !error && visible.length > 0
        ? <Text style={{ color: t.muted, fontSize: 13, marginTop: 16 }}>
            {visible.length === 1 ? '1 entrance' : visible.length + ' entrances'} · Tap artwork to preview
          </Text> : null}
      {collection === 'owned' && tab === 'entrance' && !loading && !error && style.entrance
        ? <RoomStyleCard key={profile?.id} uri={profile?.avatar_url} mode={presentation.selected} paused={!inFront || !!preview} name={profile?.display_name || 'You'} {...style} /> : null}
      {error ? <View style={s.error}><Text style={s.body}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={s.retry}><Text style={s.link}>Retry collection</Text></Pressable></View> : null}
      {loading ? <ActivityIndicator accessibilityLabel="Loading collection" color={t.teal} style={{ marginVertical: 38 }} /> : error && !catalog.length ? null : !visible.length ? <View style={s.empty}><ShieldCheck size={32} color={t.muted} /><Text style={s.emptyTitle}>{collection === 'owned' ? 'Your collection starts here' : 'No matching styles'}</Text><Text style={s.body}>{collection === 'owned' ? 'Frames and effects you receive or purchase will appear here.' : 'Choose another category or currency.'}</Text>{collection === 'owned' ? <Pressable accessibilityRole="button" onPress={() => setCollection('shop')} style={s.emptyAction}><Text style={s.link}>Explore the style shop</Text><ChevronRight size={16} color={t.teal} /></Pressable> : null}</View> : <View style={s.grid}>{visible.map(item => {
        const mine = owned[item.id], isExpired = expired(mine), active = Boolean(mine && !isExpired), isEquipped = active && mine.equipped;
        return <View key={item.id} style={[s.card, {flexBasis:`${100/columns-3}%`,maxWidth:`${100/columns-1}%`},isEquipped && s.cardEquipped]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Preview ${listingName(item)}`} onPress={() => openPreview(item)} style={s.art}><CosmeticPreview item={item} name={profile?.display_name || 'You'} uri={profile?.avatar_url} thumbnail /><View style={s.previewIcon}><Play size={12} color={t.text} /></View>{isEquipped ? <View style={s.equippedLabel}><Check size={11} color={t.ink} /><Text style={s.equippedLabelText}>Equipped</Text></View> : null}</Pressable>
          <View style={s.cardCopy}><Text style={s.rarity}>{item.rarity}</Text><Text numberOfLines={2} style={s.itemName}>{listingName(item)}</Text><Text numberOfLines={2} style={[s.itemMeta, isExpired && { color: '#DFA8A7' }]}>{isExpired ? 'Expired' : active ? mine.expires_at ? `Until ${new Date(mine.expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Permanent · owned' : freeAccess(item) ? 'Included with your access' : item.vip_required && vipTier >= item.vip_required ? `VIP ${item.vip_required}+ included` : priceLabel(item)}</Text><Pressable accessibilityRole="button" accessibilityLabel={`${itemAction(item)} ${listingName(item)}`} disabled={busyId !== null} onPress={() => void (active ? toggle(item) : confirmPurchase(item))} style={[s.action, isEquipped && s.actionOff, busyId !== null && { opacity: .55 }]}>{busyId === item.id ? <ActivityIndicator color={t.teal} size="small" /> : <Text style={[s.actionText, isEquipped && { color: t.text }]}>{itemAction(item)}</Text>}</Pressable></View>
        </View>;
      })}</View>}
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Badges')} style={s.badgesLink}><ShieldCheck size={23} color={t.gold} /><View style={{ flex: 1 }}><Text style={s.sectionTitle}>Badges & achievements</Text><Text style={s.body}>Choose the badge featured on your profile.</Text></View><ChevronRight size={19} color={t.muted} /></Pressable>
      <MembershipDecorations kind="vip" selected={8} current={vipTier} owner={officialAccess} bag />
      <MembershipDecorations kind="aristocracy" selected={8} current={Number(aristocracy?.tier || 0)} owner={officialAccess} bag />
    </ScrollView>
    <Modal visible={Boolean(preview)} transparent animationType="fade" onRequestClose={closePreview}>
      <View style={s.modalBackdrop}><View style={[s.modalCard, { maxHeight: '90%', paddingBottom: Math.max(20, insets.bottom) }]}><View style={s.modalTop}><View style={{ flex: 1 }}><Text style={s.kicker}>{preview ? friendlyType(preview.type).toUpperCase() : ''}</Text><Text style={s.modalTitle}>{preview ? listingName(preview) : ''}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close preview" onPress={closePreview} style={s.iconButton}><X size={22} color={t.text} /></Pressable></View><ScrollView contentContainerStyle={{ paddingHorizontal: 20 }}>{preview?.type==='entrance' && <EntranceStylePicker choice={presentation} preview/>}
      {versions.length===2 && <View style={{gap:8,marginTop:8}}>
        <View style={s.segments}>
          {versions.map(version=>{
            const selected=version.id===preview?.id;
            const kind=version.sku.endsWith("_motion")?"Motion":"Static";
            return <Pressable key={version.id} accessibilityRole="radio" accessibilityLabel={kind+" frame"} accessibilityState={{checked:selected}}
              disabled={busyId!==null} onPress={()=>{if(!selected)openPreview(version)}}
              style={[s.segment,selected&&s.segmentOn]}>
              <Text style={[s.segmentText,selected&&s.segmentTextOn]}>{kind}</Text>
            </Pressable>;
          })}
        </View>
        <Text style={s.previewNote}>Static and Motion are separate items. Switching previews is free.</Text>
      </View>}<View style={s.largePreview}>{preview ? <CosmeticPreview key={selection?.run} mode={presentation.selected} frameSku={style.frame?.sku} item={preview} name={profile?.display_name || 'You'} uri={profile?.avatar_url} /> : null}</View><Text style={s.body}>{preview?.description || (preview ? `Your ${friendlyType(preview.type).toLowerCase()}, shown as it appears in Snugglee.` : '')}</Text><Text style={s.previewNote}>Previewing does not change your equipped style.</Text>{preview ? <Pressable accessibilityRole="button" disabled={busyId !== null} onPress={() => void (owned[preview.id] && !expired(owned[preview.id]) ? toggle(preview) : confirmPurchase(preview))} style={[s.action, { marginTop: 20 }]}>{busyId === preview.id ? <ActivityIndicator color={t.ink} /> : <Text style={s.actionText}>{itemAction(preview)}{(!owned[preview.id] || expired(owned[preview.id])) && !freeAccess(preview) && !(preview.vip_required && vipTier >= preview.vip_required) ? ` · ${priceLabel(preview)}` : ''}</Text>}</Pressable> : null}</ScrollView></View></View>
    </Modal>
  </View>;
}
function friendlyType(type: CosmeticType) { return type === 'frame' ? 'Avatar frame' : type === 'entrance' ? 'Entrance effect' : type === 'mic_skin' ? 'Mic skin' : type === 'chat_bubble' ? 'Chat bubble' : 'Profile theme'; }
function priceLabel(item: CatalogItem) { return Number(item.crystal_price) > 0 ? `${Number(item.crystal_price).toLocaleString()} crystals` : Number(item.coin_price) > 0 ? `${Number(item.coin_price).toLocaleString()} coins` : 'Membership reward'; }
const t = { ink: '#121B20', surface: '#1B282F', text: '#F0EEE9', muted: '#A8B6BC', teal: '#A5D0C2', gold: '#DCC48F', border: '#30424C' };
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: t.ink }, header: { flexDirection: 'row', alignItems: 'center', gap: 10 }, iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, kicker: { color: t.gold, fontSize: 9, fontWeight: '700', letterSpacing: 1.4 }, title: { color: t.text, fontSize: 26, fontWeight: '700', marginTop: 4 }, count: { padding: 8, borderRadius: 8, backgroundColor: t.surface }, countText: { color: t.muted, fontSize: 11 },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 14, marginTop: 18 }, balance: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }, balanceValue: { color: t.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }, balanceUnit: { color: t.muted, fontSize: 11 }, walletDivider: { width: 1, height: 22, backgroundColor: t.border },
  segments: { flexDirection: 'row', backgroundColor: '#0D151A', padding: 4, borderRadius: 12, marginTop: 18 }, segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 }, segmentOn: { backgroundColor: '#2A3B44' }, segmentText: { color: t.muted, fontSize: 13, fontWeight: '600' }, segmentTextOn: { color: t.text }, tabs: { gap: 20, paddingTop: 10 }, tab: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' }, tabOn: { borderBottomColor: t.teal }, tabText: { color: t.muted, fontSize: 13, fontWeight: '600' }, tabTextOn: { color: t.text },
  equippedSummary: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48 }, equippedDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.teal }, equippedCopy: { color: t.muted, fontSize: 12, flex: 1 }, filters: { flexDirection: 'row', gap: 8, paddingVertical: 10 }, filter: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 9 }, filterOn: { backgroundColor: '#2A3B44' }, filterText: { color: t.muted, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, card: { flexBasis: '47%', flexGrow: 1, maxWidth: '49%', backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: 16, overflow: 'hidden' }, cardEquipped: { borderColor: '#91B9AB' }, art: { height: 150, alignItems: 'center', justifyContent: 'center', backgroundColor: '#142128', overflow: 'hidden' }, previewIcon: { position: 'absolute', right: 8, top: 8, width: 25, height: 25, borderRadius: 13, backgroundColor: '#2B3D45', alignItems: 'center', justifyContent: 'center' }, equippedLabel: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.teal, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 }, equippedLabelText: { color: t.ink, fontSize: 10, fontWeight: '700' }, cardCopy: { padding: 11 }, rarity: { color: t.gold, fontSize: 9, letterSpacing: .8, textTransform: 'uppercase', fontWeight: '700' }, itemName: { color: t.text, fontSize: 14, lineHeight: 19, fontWeight: '600', marginTop: 5, minHeight: 38 }, itemMeta: { color: t.muted, fontSize: 11, lineHeight: 16, minHeight: 32, marginTop: 5 }, action: { minHeight: 44, paddingHorizontal: 8, paddingVertical: 10, marginTop: 10, backgroundColor: t.teal, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, actionOff: { backgroundColor: '#2B3D45', borderWidth: 1, borderColor: '#455D68' }, actionText: { color: t.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  badgesLink: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: t.border, marginTop: 12 }, sectionTitle: { color: t.text, fontSize: 14, fontWeight: '600', marginBottom: 4 }, body: { color: t.muted, fontSize: 12, lineHeight: 18 }, empty: { padding: 24, alignItems: 'center', gap: 10, backgroundColor: t.surface, borderRadius: 16 }, emptyTitle: { color: t.text, fontSize: 17, fontWeight: '600' }, emptyAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }, link: { color: t.teal, fontWeight: '600', fontSize: 13 }, error: { padding: 16, marginBottom: 12, backgroundColor: '#382A2D', borderRadius: 12 }, retry: { minHeight: 44, justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(3,8,12,.78)', justifyContent: 'flex-end' }, modalCard: { backgroundColor: t.surface, width:'100%',maxWidth:600,alignSelf:'center',borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16 }, modalTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 }, modalTitle: { color: t.text, fontSize: 20, lineHeight: 25, fontWeight: '700', marginTop: 5 }, largePreview: { minHeight: 230, alignItems: 'center', justifyContent: 'center', marginVertical: 12, backgroundColor: '#142128', borderRadius: 18, overflow: 'hidden' }, previewNote: { color: t.muted, fontSize: 11, lineHeight: 16, marginTop: 12 },
});
