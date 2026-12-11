import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BadgeCheck, Check, ChevronDown, ChevronRight, Coins, DoorOpen, Image, LockKeyhole, MessageCircle, Mic2, Palette, Sparkles, X } from 'lucide-react-native';
import { MembershipKind, membershipTitle, membershipTone, TierEmblem } from './TierEmblem';

type Tier = { tier: number; name: string; required_points: number };
type Reward = { tier: number; cosmetics: { name: string; type: string } };
const features = [
  { type: 'identity', name: 'Signature emblem', icon: BadgeCheck, description: 'Your active membership badge appears on your profile, room member card and messages. Each level has its own emblem.' },
  { type: 'accent', name: 'Colourful name', icon: Palette, description: 'Your active tier gives your name a matching accent in live-room messages and on stage. Your name and identity stay yours.' },
  { type: 'frame', name: 'Avatar frames', icon: Image, description: 'Frame your profile and room avatar with a collectible design. Claim an eligible frame below, then choose Equip. You can change it in My Bag.' },
  { type: 'entrance', name: 'Room entrances', icon: DoorOpen, description: 'Make an entrance with your equipped animation when you join a live room, including your own room. The effect plays over the room without moving the chat screen.' },
  { type: 'chat_bubble', name: 'Chat bubbles', icon: MessageCircle, description: 'Give your live-room messages their own style. Claim and equip a bubble below. One bubble style is equipped at a time.' },
  { type: 'mic_skin', name: 'Stage styling', icon: Mic2, description: 'Your equipped microphone skin decorates your seat in a live room. This is a visual reward; the host still controls microphone access.' },
  { type: 'profile_theme', name: 'Profile themes', icon: Sparkles, description: 'Change the look of your profile with an eligible theme. Claim it below and manage it in My Bag.' },
];

export function MembershipBenefits({ kind, tiers, rewards, selected, current, onSelect }: {
  kind: MembershipKind; tiers: Tier[]; rewards: Reward[]; selected: number; current: number; onSelect: (tier: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [detail, setDetail] = useState<(typeof features)[number] | null>(null), [faq, setFaq] = useState<number | null>(null), [comparison, setComparison] = useState(false);
  const tone = membershipTone(kind, selected);
  const available = features.flatMap(f => {
    const matching = rewards.filter(r => r.cosmetics.type === f.type);
    const unlock = f.type === 'identity' || f.type === 'accent' ? 1 : matching.length ? Math.min(...matching.map(r => r.tier)) : null;
    return unlock == null ? [] : [{ ...f, unlock }];
  });
  const questions = [
    { title: kind === 'vip' ? 'How many coins unlock VIP?' : 'How do I earn an aristocracy title?', body: kind === 'vip' ? 'One base coin in a verified coin purchase earns one VIP point. Bonus coins do not count. The amounts below are cumulative purchase requirements, not an extra fee taken from your wallet. Subscription offers, where available, show their own tier and duration in Recharge.' : 'Each eligible coin spent on a non-system gift earns one prestige point. The requirements below are cumulative gift spending. Receiving gifts, free hearts, crystal gifts and official system gifts do not add these points.' },
    { title: 'How do I use a reward?', body: 'Open its preview, then Claim when your active tier qualifies. Choose Equip to use it. My Bag holds your owned styles. Only one style of each type is equipped at a time; claiming another does not replace your current style.' },
    { title: 'Do rewards expire?', body: kind === 'vip' ? 'Each reward shows its duration or expiry date. A timed VIP reward cannot last beyond your membership expiry. Higher tiers include eligible rewards from earlier tiers. Claiming an active item again does not extend its duration.' : 'Each reward shows its duration or expiry date. Higher titles include eligible rewards from earlier titles. Claiming an active item again does not extend its duration. No fixed expiry means the item has no scheduled end date.' },
    { title: 'Are crystals the same as coins?', body: 'No. Coin and crystal balances are separate. Crystal gifts and crystal-priced frames use crystals and do not increase VIP or aristocracy progress. Their prices are shown in the gift tray and style store.' },
  ];
  return <>
    <View style={s.heading}><Text style={s.kicker}>MADE FOR YOUR PRESENCE</Text><Text style={s.title}>Privileges, explained.</Text><Text style={s.muted}>Tap a benefit to see where it appears and how to use it.</Text></View>
    <View style={s.grid}>{available.map(f => {
      const Icon = f.icon, included = selected >= f.unlock;
      return <Pressable key={f.type} accessibilityRole="button" accessibilityLabel={f.name + ', from ' + (tiers.find(t => t.tier === f.unlock)?.name || 'tier ' + f.unlock)} onPress={() => setDetail(f)} style={[s.tile, included && { borderColor: tone + '50' }]}>
        <View style={[s.icon, { backgroundColor: tone + '13' }]}><Icon color={included ? tone : '#857691'} size={25}/></View>
        <Text style={s.tileName}>{f.name}</Text><View style={s.meta}>{included ? <Check size={10} color={tone}/> : <LockKeyhole size={10} color="#A995BC"/>}<Text style={[s.tiny, { color: included ? tone : '#A995BC' }]}>{included ? 'Included' : 'From ' + (tiers.find(t => t.tier === f.unlock)?.name || f.unlock)}</Text></View>
      </Pressable>;
    })}</View>
    <View style={s.panel}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: comparison }} onPress={() => setComparison(v => !v)} style={s.panelHead}>
        <View style={{ flex: 1 }}><Text style={s.title}>All eight levels</Text><Text style={s.muted}>Compare coin requirements & rewards</Text></View><ChevronDown color={tone} size={22} style={{ transform: [{ rotate: comparison ? '180deg' : '0deg' }] }}/>
      </Pressable>
      {comparison ? <><Text style={s.tableNote}>{kind === 'vip' ? 'TOTAL BASE COINS PURCHASED' : 'TOTAL ELIGIBLE COINS GIFTED'}</Text>{tiers.map(t => <Pressable key={t.tier} accessibilityRole="button" accessibilityLabel={'Explore ' + t.name} onPress={() => onSelect(t.tier)} style={[s.tierRow, selected === t.tier && { backgroundColor: '#FFFFFF08' }]}>
        <TierEmblem kind={kind} tier={t.tier} size={40}/><View style={{ flex: 1 }}><Text style={s.tileName}>{membershipTitle(kind, t.tier, t.name)}{current === t.tier ? ' · You' : ''}</Text><Text style={s.tiny}>{rewards.filter(r => r.tier <= t.tier).length} cosmetics + tier identity</Text></View><View style={{ alignItems: 'flex-end', gap: 4 }}><View style={s.meta}><Coins size={12} color="#E9C58B"/><Text style={s.amount}>{Number(t.required_points).toLocaleString()}</Text></View><Text style={s.tiny}>{t.tier <= current ? 'Unlocked' : 'Cumulative'}</Text></View>
      </Pressable>)}</> : null}
    </View>
    <View style={s.heading}><Text style={s.title}>Good to know</Text></View>
    <View style={s.panel}>{questions.map((q, i) => <View key={q.title} style={s.question}><Pressable accessibilityRole="button" accessibilityState={{ expanded: faq === i }} onPress={() => setFaq(faq === i ? null : i)} style={s.panelHead}><Text style={[s.tileName, { flex: 1 }]}>{q.title}</Text><ChevronRight color="#B7A0C8" size={18} style={{ transform: [{ rotate: faq === i ? '90deg' : '0deg' }] }}/></Pressable>{faq === i ? <Text style={s.answer}>{q.body}</Text> : null}</View>)}</View>
    <Modal visible={Boolean(detail)} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
      <View style={[s.backdrop, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}><View style={s.detail}>
        <View style={s.panelHead}><Text style={s.title}>{detail?.name}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close benefit details" onPress={() => setDetail(null)} style={s.close}><X color="#F9EFFC" size={22}/></Pressable></View>
        <ScrollView><Text style={s.answer}>{detail?.description}</Text>
          {detail ? rewards.filter(r => r.cosmetics.type === detail.type).map(r => <View key={r.cosmetics.name + r.tier} style={s.detailItem}><Text style={s.tileName}>{r.cosmetics.name}</Text><Text style={s.muted}>Included from {tiers.find(t => t.tier === r.tier)?.name || r.tier}</Text></View>) : null}
        </ScrollView>
      </View></View>
    </Modal>
  </>;
}
const s = StyleSheet.create({
  heading: { paddingHorizontal: 22, marginTop: 22, marginBottom: 14 }, kicker: { color: '#B49CC7', fontSize: 9, fontWeight: '800', letterSpacing: 1.7, marginBottom: 8 },
  title: { color: '#F9EFF9', fontWeight: '800', fontSize: 19, flexShrink: 1 }, muted: { color: '#B8A7C6', fontSize: 12, lineHeight: 19, marginTop: 5 },
  grid: { paddingHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, tile: { width: '31%', flexGrow: 1, flexBasis: 90, minHeight: 132, padding: 10, borderRadius: 19, backgroundColor: '#211A2D', borderWidth: 1, borderColor: '#35273F', alignItems: 'center' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 17, marginBottom: 10 }, tileName: { color: '#F2E4F2', fontSize: 12, lineHeight: 18, fontWeight: '700' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 }, tiny: { color: '#AE99BD', fontSize: 10, lineHeight: 16 }, amount: { color: '#EFCEA0', fontSize: 12, fontWeight: '800' },
  panel: { marginHorizontal: 20, marginTop: 12, borderWidth: 1, borderColor: '#3B2E48', borderRadius: 20, backgroundColor: '#1D1728', overflow: 'hidden' },
  panelHead: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }, tableNote: { color: '#C1ABCF', fontSize: 9, letterSpacing: .8, padding: 16, paddingTop: 0 },
  tierRow: { paddingHorizontal: 10, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderColor: '#33263E' },
  question: { borderTopWidth: 1, borderColor: '#352A3F' }, answer: { color: '#CEBDD9', fontSize: 13, lineHeight: 22, paddingHorizontal: 16, paddingBottom: 18 },
  backdrop: { flex: 1, padding: 20, justifyContent: 'center', backgroundColor: '#080510CC' }, detail: { backgroundColor: '#24192F', borderRadius: 24, maxHeight: '85%', borderWidth: 1, borderColor: '#654674' },
  close: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }, detailItem: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: '#493053' },
});
