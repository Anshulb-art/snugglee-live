import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { Button, Field, Notice, Page, useScreenStyles } from '../components/ScreenKit';
import { CosmeticPreview } from '../components/CosmeticPreview';
import { BadgeArtwork } from '../components/PremiumArt';

const kinds = ['badge', 'cosmetic', 'vip', 'aristocracy'] as const;
type Kind = typeof kinds[number];
type Item = { id: string; name: string; sku: string; kind: 'badge' | 'cosmetic'; type: string };
type Grant = {
  request_id: string;
  label: string;
  reason: string;
  created_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
};

export function OwnerAwardScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'OwnerAward'>) {
  const ui = useScreenStyles();

  const { profile } = useAuth();
  const { userId } = route.params;
  const [name, setName] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [history, setHistory] = useState<Grant[]>([]);
  const [kind, setKind] = useState<Kind>('badge');
  const [selected, setSelected] = useState<Item | null>(null);
  const [tier, setTier] = useState('');
  const [reason, setReason] = useState('');
  const [revokeReason, setRevokeReason] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const request = useRef<{ payload: string; id: string } | null>(null);

  useEffect(() => {
    if (profile?.role !== 'owner') return;
    let active = true;
    setError('');
    void (async () => {
      try {
        const [catalog, member, rewards] = await Promise.all([
          supabase.rpc('owner_grant', { p_action: 'catalog' }),
          supabase.from('profiles').select('display_name,public_id').eq('id', userId).single(),
          supabase.rpc('owner_reward_history', { p_user: userId }),
        ]);
        if (catalog.error || member.error || rewards.error) throw catalog.error || member.error || rewards.error;
        if (!active) return;
        setItems(catalog.data.items ?? []);
        setHistory(rewards.data ?? []);
        setName(member.data.display_name + ' · ID ' + member.data.public_id);
      } catch {
        if (active) setError('We couldn’t load the member’s awards. Please try again.');
      }
    })();
    return () => { active = false; };
  }, [profile?.role, userId, reload]);

  const shown = useMemo(() => items.filter(item => item.kind === kind &&
    (item.name + ' ' + item.type).toLowerCase().includes(search.trim().toLowerCase())), [items, kind, search]);
  const needsTier = kind === 'vip' || kind === 'aristocracy';
  const valid = reason.trim().length >= 3 && (needsTier ? /^[1-8]$/.test(tier) : selected?.kind === kind);
  const label = needsTier ? kind.toUpperCase() + ' · Tier ' + tier : selected?.name;

  async function grant() {
    if (pending.current || !valid || !name) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const details = {
        userId, kind, reason: reason.trim(),
        ...(needsTier ? { amount: Number(tier) } : { itemId: selected?.id }),
      };
      const payload = JSON.stringify(details);
      if (request.current?.payload !== payload) request.current = { payload, id: Crypto.randomUUID() };
      const result = await supabase.rpc('owner_grant', {
        p_action: 'grant', p_payload: { ...details, requestId: request.current.id },
      });
      if (result.error) throw result.error;
      setDone(true);
    } catch (e: any) {
      setError(e.message || 'We couldn’t deliver this reward.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function revoke(g: Grant) {
    if (pending.current || revokeReason.trim().length < 3) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await supabase.rpc('owner_revoke_reward', {
        p_request: g.request_id, p_reason: revokeReason.trim(),
      });
      if (result.error) throw result.error;
      setRevokeReason('');
      setReload(n => n + 1);
      Alert.alert('Reward revoked', g.label + ' was removed from ' + name + '.');
    } catch (e: any) {
      setError(e.message || 'We couldn’t revoke this reward.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (profile?.role !== 'owner') return (
    <Page title="Owner awards" onBack={() => navigation.goBack()}>
      <Notice error text="Only the owner can manage these awards." />
    </Page>
  );
  if (done) return (
    <Page title="Owner awards" onBack={() => navigation.goBack()}>
      <View style={ui.card}>
        <Text style={ui.heading}>Reward delivered</Text>
        <Text style={ui.text}>{name} received the reward and your message.</Text>
        <Button title="Done" onPress={() => navigation.goBack()} />
      </View>
    </Page>
  );
  return (
    <Page title="Owner awards" onBack={() => navigation.goBack()}>
      <Text style={ui.heading}>{name || 'Loading recipient…'}</Text>
      <Notice text="Choose a badge, cosmetic or membership tier. We record every award and revocation and notify the member." />
      <Notice error text={error} />
      {error && !name ? <Button title="Try again" onPress={() => setReload(n => n + 1)} /> : null}
      <View style={ui.row}>
        {kinds.map(option => (
          <Pressable key={option} disabled={busy} accessibilityRole="radio" accessibilityState={{ checked: kind === option }}
            onPress={() => { setKind(option); setSelected(null); setTier(''); setSearch(''); }}
            style={[ui.card, { padding: 10, borderColor: kind === option ? '#7358F6' : '#E2DDEA' }]}>
            <Text style={ui.label}>{option.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      {needsTier ? (
        <>
          <Text style={ui.text}>This replaces the member’s current tier. Review it before confirming.</Text>
          <Field label="Tier (1–8)" value={tier} onChangeText={setTier} keyboardType="number-pad" maxLength={1} />
        </>
      ) : (
        <>
          <Field label="Find a reward" value={search} onChangeText={value => { setSearch(value); setSelected(null); }} />
          {shown.map(item => (
            <Pressable key={item.id} disabled={busy} accessibilityRole="radio" accessibilityState={{ checked: selected?.id === item.id }}
              onPress={() => setSelected(item)} style={[ui.card, { borderWidth: 2, borderColor: selected?.id === item.id ? '#7358F6' : '#E2DDEA' }]}>
              <View style={ui.row}>
                {item.kind === 'badge'
                  ? <BadgeArtwork kind={item.sku === 'snugglee_verified' ? 'verified' : 'champion'} size={48} />
                  : <CosmeticPreview item={item} thumbnail />}
                <View style={{ flex: 1 }}>
                  <Text style={ui.label}>{item.name}</Text>
                  <Text style={ui.text}>{item.type.replaceAll('_', ' ')}</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </>
      )}
      <Field label="Reason shown to the member" value={reason} onChangeText={setReason} multiline maxLength={500} />
      <Button title="Review award" busy={busy} disabled={!valid || !name} onPress={() => Alert.alert(
        'Deliver reward?', [name, label, reason.trim()].join('\n'),
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Award', onPress: () => void grant() }],
      )} />
      <Text style={ui.heading}>Owner award history</Text>
      <Text style={ui.text}>You can review and revoke earlier owner awards here. A previous currency award requires enough remaining balance.</Text>
      <Field label="Reason for revocation" value={revokeReason} onChangeText={setRevokeReason} maxLength={500} />
      {history.length ? history.map(g => (
        <View key={g.request_id} style={ui.card}>
          <Text style={ui.label}>{g.label}</Text>
          <Text style={ui.text}>{g.reason}</Text>
          <Text style={ui.text}>{new Date(g.created_at).toLocaleString()}</Text>
          {g.revoked_at ? <Notice text={['Revoked ' + new Date(g.revoked_at).toLocaleString(), g.revoke_reason].filter(Boolean).join(' · ')} /> : (
            <Button danger title="Revoke reward" disabled={busy || revokeReason.trim().length < 3} onPress={() =>
              Alert.alert('Revoke reward?', [name, g.label, revokeReason.trim()].join('\n'), [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Revoke', style: 'destructive', onPress: () => void revoke(g) },
              ])} />
          )}
        </View>
      )) : <Notice text="No owner awards for this member yet." />}
    </Page>
  );
}
