import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { ChevronRight } from 'lucide-react-native';
import { supabase } from '../services/supabase';
import { ProfileGiftWall, ProfileSection, ProfileSupporters, ProfileTheme } from './ProfilePresentation';

type Gift = { id: string; name: string; artwork: string; quantity: number };
type Supporter = { id: string; name: string; avatar?: string; verified?: boolean; value: number };
type Highlights = { gifts: Gift[]; people: Supporter[] };

export async function loadProfileHighlights(client: typeof supabase, userId: string): Promise<Highlights> {
  const [receipts, supporters] = await Promise.all([
    client.from('gift_receipts').select('id,quantity,gift_catalog(id,name,artwork_key)').eq('recipient_id', userId).order('created_at', { ascending: false }).limit(12),
    client.from('gift_supporter_totals').select('sender_id,total_coin_value').eq('recipient_id', userId).order('total_coin_value', { ascending: false }).limit(3),
  ]);
  if (receipts.error || supporters.error) throw receipts.error || supporters.error;
  const gifts = new Map<string, Gift>();
  for (const receipt of receipts.data ?? []) {
    const gift = Array.isArray(receipt.gift_catalog) ? receipt.gift_catalog[0] : receipt.gift_catalog;
    if (!gift) continue;
    const prior = gifts.get(gift.id);
    gifts.set(gift.id, { id: gift.id, name: gift.name, artwork: gift.artwork_key, quantity: (prior?.quantity ?? 0) + Number(receipt.quantity) });
  }
  const ids = (supporters.data ?? []).map(row => row.sender_id);
  let people: Supporter[] = [];
  if (ids.length) {
    const profiles = await client.from('profiles').select('id,display_name,avatar_url,verified').in('id', ids);
    if (profiles.error) throw profiles.error;
    const index = new Map((profiles.data ?? []).map(row => [row.id, row]));
    people = (supporters.data ?? []).flatMap(row => {
      const profile = index.get(row.sender_id);
      return profile ? [{ id: profile.id, name: profile.display_name, avatar: profile.avatar_url ?? undefined, verified: profile.verified, value: Number(row.total_coin_value) }] : [];
    });
  }
  return { gifts: [...gifts.values()].slice(0, 8), people };
}

export function ProfileHighlights({ userId, onGifts, onSupporters, onPerson }: {
  userId: string; onGifts: () => void; onSupporters: () => void; onPerson: (id: string) => void;
}) {
  const p = React.useContext(ProfileTheme);
  const [data, setData] = useState<Highlights>({ gifts: [], people: [] });
  const [error, setError] = useState(false), [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true); setError(false);
    try {
      const result = await loadProfileHighlights(supabase, userId);
      if (generation.current === request) setData(result);
    } catch {
      if (generation.current === request) setError(true);
    } finally { if (generation.current === request) setLoading(false); }
  }, [userId]);
  useFocusEffect(useCallback(() => {
    setData({ gifts: [], people: [] });
    void load();
    return () => { generation.current++; };
  }, [load]));
  if (error) return <Pressable accessibilityRole="button" onPress={() => void load()} style={[s.retry, { backgroundColor: p.surface }]}><Text style={[s.copy, { color: p.muted }]}>Your gifts couldn’t load. Tap to retry.</Text></Pressable>;
  if (loading) return <View style={s.loading}><ActivityIndicator accessibilityLabel="Loading your gifts and supporters" color={p.accent} /></View>;
  return <>
    <ProfileSection title="Recent gifts" subtitle="From your latest gift moments" accessory={<SectionLink label="Gift wall" onPress={onGifts} />}>
      {data.gifts.length ? <ProfileGiftWall gifts={data.gifts} onGift={onGifts} /> : <Text style={[s.copy, { color: p.muted }]}>Gifts sent to you will appear here.</Text>}
    </ProfileSection>
    <ProfileSection title="Top gifters" subtitle="The people who celebrate you" accessory={<SectionLink label="See all" onPress={onSupporters} />}>
      {data.people.length ? <ProfileSupporters people={data.people} onPerson={onPerson} /> : <Text style={[s.copy, { color: p.muted }]}>As people send you gifts, their support will be celebrated here.</Text>}
    </ProfileSection>
  </>;
}

export function SectionLink({ label, onPress }: { label: string; onPress: () => void }) {
  const p = React.useContext(ProfileTheme);
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.link}><Text style={[s.linkText, { color: p.accent }]}>{label}</Text><ChevronRight size={15} color={p.accent} /></Pressable>;
}
const s = StyleSheet.create({
  loading: { minHeight: 96, justifyContent: 'center' }, retry: { margin: 18, padding: 16, borderRadius: 16, minHeight: 48 },
  copy: { fontSize: 13, lineHeight: 20 }, link: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, paddingLeft: 8 }, linkText: { fontSize: 12, fontWeight: '600' },
});
