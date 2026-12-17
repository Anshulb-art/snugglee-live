import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { safeRNChild } from '../components/SafeRNChild';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowDownLeft, ArrowUpRight, Coins, Gem, Sparkles } from 'lucide-react-native';
import { PremiumHeader } from '../components/PremiumHeader';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
type Currency = 'coins' | 'diamonds' | 'crystals';
type LedgerRow = {
    id: string;
    currency: Currency;
    amount: number;
    balance_after: number | null;
    reason: string;
    reference_type: string | null;
    created_at: string;
};
const filters: {
    label: string;
    value: 'all' | Currency;
}[] = [{ label: 'All', value: 'all' }, { label: 'Coins', value: 'coins' }, { label: 'Diamonds', value: 'diamonds' }, { label: 'Crystals', value: 'crystals' }];
export function TransactionsScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Transactions'>) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

    const { profile } = useAuth();
    const [rows, setRows] = useState<LedgerRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState<'all' | Currency>(route.params?.currency ?? 'all');
    const load = useCallback(async () => { if (!profile)
        return; try {
        setError('');
        const { data, error: e } = await supabase.from('wallet_ledger').select('id,currency,amount,balance_after,reason,reference_type,created_at').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(250);
        if (e)
            throw e;
        setRows((data ?? []) as LedgerRow[]);
    }
    catch (e: any) {
        setError(e?.message ?? 'Could not load transactions.');
    }
    finally {
        setLoading(false);
    } }, [profile?.id]);
    useFocusEffect(useCallback(() => { void load(); }, [load]));
    const visible = useMemo(() => filter === 'all' ? rows : rows.filter(r => r.currency === filter), [rows, filter]);
    return <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 48 }} showsVerticalScrollIndicator={false}><PremiumHeader title="Transactions" subtitle="Real wallet ledger activity" onBack={() => navigation.goBack()}/><View style={s.content}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{safeRNChild(filters.map(f => <Pressable key={f.value} onPress={() => setFilter(f.value)} style={[s.filter, filter === f.value && s.filterOn]}><Text style={[s.filterText, filter === f.value && s.filterTextOn]}>{f.label}</Text></Pressable>))}</ScrollView>{safeRNChild(loading ? <View style={s.center}><ActivityIndicator color={clean.purple}/></View> : error ? <View style={s.center}><Text style={s.emptyTitle}>Ledger unavailable</Text><Text style={s.emptyText}>{error}</Text><Pressable onPress={() => { setLoading(true); void load(); }} style={s.retry}><Text style={s.retryText}>Try again</Text></Pressable></View> : visible.length === 0 ? <View style={s.center}><Text style={s.emptyTitle}>No {filter === 'all' ? 'transactions' : filter} yet</Text><Text style={s.emptyText}>Real wallet changes will appear here as they happen.</Text></View> : visible.map(r => <View key={r.id} style={s.row}><View style={[s.icon, { backgroundColor: tone(r.currency) }]}>{safeRNChild(icon(r.currency))}</View><View style={{ flex: 1 }}><Text style={s.reason}>{human(r.reason)}</Text><Text style={s.meta}>{r.reference_type ? `${human(r.reference_type)} · ` : ''}{new Date(r.created_at).toLocaleString()}</Text>{safeRNChild(r.balance_after != null ? <Text style={s.balance}>Balance after: {Number(r.balance_after).toLocaleString()}</Text> : null)}</View><View style={s.amountWrap}>{safeRNChild(Number(r.amount) >= 0 ? <ArrowDownLeft size={14} color={clean.green}/> : <ArrowUpRight size={14} color="#D95D68"/>)}<Text style={[s.amount, Number(r.amount) < 0 && { color: '#D95D68' }]}>{Number(r.amount) > 0 ? '+' : ''}{Number(r.amount).toLocaleString()}</Text><Text style={s.currency}>{r.currency.toUpperCase()}</Text></View></View>))}</View></ScrollView>;
}
function icon(c: Currency) { if (c === 'coins')
    return <Coins size={18} color="#B47700"/>; if (c === 'diamonds')
    return <Gem size={18} color="#1596BB"/>; return <Sparkles size={18} color="#9850BB"/>; }
function tone(c: Currency) { return c === 'coins' ? '#FFF3DA' : c === 'diamonds' ? '#E6F7FC' : '#F7E9FF'; }
function human(v: string) { return String(v || 'Wallet activity').replaceAll('_', ' ').replace(/\b\w/g, m => m.toUpperCase()); }
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: clean.bg }, content: { paddingHorizontal: 18 }, filters: { gap: 7, paddingVertical: 12 }, filter: { height: 35, borderRadius: 18, paddingHorizontal: 14, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, alignItems: 'center', justifyContent: 'center' }, filterOn: { backgroundColor: clean.purple, borderColor: clean.purple }, filterText: { color: clean.text2, fontSize: 10, fontWeight: '900' }, filterTextOn: { color: '#fff' }, row: { minHeight: 82, borderRadius: 18, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, padding: 12, marginBottom: 9, flexDirection: 'row', alignItems: 'center', gap: 10 }, icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, reason: { color: clean.text, fontSize: 11.5, fontWeight: '900' }, meta: { color: clean.text3, fontSize: 8.3, marginTop: 4 }, balance: { color: clean.text2, fontSize: 8.5, marginTop: 4 }, amountWrap: { minWidth: 82, alignItems: 'flex-end' }, amount: { color: clean.green, fontSize: 13, fontWeight: '900' }, currency: { color: clean.text3, fontSize: 6.8, fontWeight: '900', letterSpacing: .8, marginTop: 2 }, center: { minHeight: 220, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 25 }, emptyTitle: { color: clean.text, fontSize: 15, fontWeight: '900' }, emptyText: { color: clean.text3, fontSize: 10.5, lineHeight: 16, textAlign: 'center', marginTop: 6 }, retry: { height: 38, borderRadius: 19, backgroundColor: clean.purple, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, retryText: { color: '#fff', fontSize: 10, fontWeight: '900' } });
