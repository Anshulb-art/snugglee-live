import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { Button, Notice, Page, useScreenStyles } from '../components/ScreenKit';
import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';

type Entry = {
  id: string;
  amount: number;
  balance_after: number | null;
  reason: string;
  created_at: string;
};

type Reservation = { id: string; diamonds: number; created_at: string };
const pageSize = 20;
const reasons: Record<string, string> = {
  room_gift_received: 'Gift received',
  payout_reserved: 'Diamonds reserved',
  payout_released: 'Reservation returned',
};

// Keep the old navigation route so saved links still open a read-only history.
export function PayoutScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Payout'>) {
  const ui = useScreenStyles();

  const { session, wallet } = useAuth();
  const userId = session?.user.id;
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [rows, setRows] = useState<Entry[]>([]);
  const [reserved, setReserved] = useState<Reservation[]>([]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    if (!userId) return;
    void (async () => {
      try {
        const [history, requests] = await Promise.all([
          supabase.from('wallet_ledger').select('id, amount, balance_after, reason, created_at')
            .eq('user_id', userId).eq('currency', 'diamonds')
            .order('created_at', { ascending: false }).order('id', { ascending: false })
            .range(page * pageSize, (page + 1) * pageSize),
          supabase.from('payout_requests').select('id, diamonds, created_at')
            .eq('user_id', userId).in('status', ['pending', 'approved'])
            .order('created_at', { ascending: false }),
        ]);
        if (history.error || requests.error) throw history.error || requests.error;
        if (current) {
          setRows(history.data ?? []);
          setReserved(requests.data ?? []);
        }
      } catch {
        if (current) setError(true);
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => { current = false; };
  }, [userId, page, retry]);

  return (
    <Page title="Diamond history" onBack={() => navigation.goBack()}>
      <Text style={ui.heading}>{Number(wallet?.diamonds ?? 0).toLocaleString()} Diamonds</Text>
      <Notice text="Your previous Diamond balance and activity are saved here. New gifts earn XP. Withdrawals are disabled." />
      {!userId ? <Notice error text="Sign in to see your history." /> : loading ? (
        <ActivityIndicator accessibilityLabel="Loading Diamond history" />
      ) : error ? (
        <>
          <Notice error text="We couldn’t load your history. Please check your connection." />
          <Button title="Try again" onPress={() => setRetry(n => n + 1)} />
        </>
      ) : (
        <>
          {page === 0 && reserved.length > 0 ? (
            <View style={ui.card}>
              <Text style={ui.label}>Reserved separately</Text>
              {reserved.map(item => (
                <Text key={item.id} style={ui.text}>
                  {Number(item.diamonds).toLocaleString()} Diamonds · {new Date(item.created_at).toLocaleDateString()}
                </Text>
              ))}
              <Text style={ui.text}>These amounts are held for earlier requests. Contact support with any questions.</Text>
            </View>
          ) : null}
          {rows.length === 0 ? <Text style={ui.text}>No Diamond activity to show.</Text> : null}
          {rows.slice(0, pageSize).map(entry => (
            <View key={entry.id} style={ui.card}>
              <Text style={ui.label}>
                {Number(entry.amount) > 0 ? '+' : ''}{Number(entry.amount).toLocaleString()} · {reasons[entry.reason] ?? entry.reason.replaceAll('_', ' ')}
              </Text>
              <Text style={ui.text}>{new Date(entry.created_at).toLocaleString()}</Text>
              {entry.balance_after != null ? <Text style={ui.text}>Balance after this entry · {Number(entry.balance_after).toLocaleString()}</Text> : null}
            </View>
          ))}
          {page > 0 ? <Button title="Newer activity" onPress={() => setPage(n => n - 1)} /> : null}
          {rows.length > pageSize ? <Button title="Older activity" onPress={() => setPage(n => n + 1)} /> : null}
        </>
      )}
      <Button title="Help & support" onPress={() => navigation.navigate('HelpCenter')} />
    </Page>
  );
}
