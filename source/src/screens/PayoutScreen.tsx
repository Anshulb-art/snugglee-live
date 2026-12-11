import React, { useEffect, useRef, useState } from 'react';
import { Linking, Switch, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { Button, Field, Notice, Page, ui } from '../components/ScreenKit';
import { releaseAction } from '../services/release';
import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
function money(minor: number, quote: any) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: quote.currency, minimumFractionDigits: quote.currency_decimals, maximumFractionDigits: quote.currency_decimals }).format(Number(minor) / 10 ** quote.currency_decimals);
}
export function PayoutScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Payout'>) {
  const { session, wallet, refreshAccount } = useAuth();
  const [amount, setAmount] = useState(''), [destination, setDestination] = useState(''), [rows, setRows] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null), [policy, setPolicy] = useState<any>(null), [quote, setQuote] = useState<any>(null);
  const [accepted, setAccepted] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const key = useRef(Crypto.randomUUID()), submitting = useRef(false);
  const [clock, setClock] = useState(Date.now());
  const load = async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('release_settings').select('*').single(),
      supabase.from('payout_requests').select('*').eq('user_id', session!.user.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('payout_policy').select('*').maybeSingle(),
    ]);
    if (a.error || b.error || c.error) throw new Error(a.error?.message || b.error?.message || c.error?.message);
    setSettings(a.data); setRows(b.data || []); setPolicy(c.data);
  };
  useEffect(() => { void load().catch(e => setError(e.message)); }, [session?.user.id]);
  useEffect(() => { if (!quote) return; const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [quote]);
  const invalidate = () => { setQuote(null); setAccepted(false); key.current = Crypto.randomUUID(); };
  const review = async () => {
    if (submitting.current) return; submitting.current = true; setBusy(true); setError('');
    try {
      const next = await releaseAction('payout_quote', { diamonds: Number(amount), destination });
      setQuote(next); setAccepted(false); setClock(Date.now()); key.current = Crypto.randomUUID();
    } catch (e: any) { setError(e.message); } finally { submitting.current = false; setBusy(false); }
  };
  const submit = async () => {
    if (submitting.current || !quote || !accepted) return; submitting.current = true; setBusy(true); setError('');
    try {
      await releaseAction('payout_request', { requestKey: key.current, quoteId: quote.id, termsVersion: quote.terms_version, accepted: true });
      invalidate(); setAmount(''); await Promise.all([load(), refreshAccount()]);
    } catch (e: any) { setError(e.message); } finally { submitting.current = false; setBusy(false); }
  };
  const open = Boolean(settings?.payouts_enabled && policy?.enabled);
  const expired = Boolean(quote && new Date(quote.expires_at).getTime() <= clock);
  return <Page title="Creator withdrawals" onBack={() => navigation.goBack()}>
    <Text style={ui.heading}>{wallet?.diamonds?.toLocaleString() || 0} diamonds available</Text>
    <Notice text={open ? 'Review the exact amount and fees before confirming. A request reserves your diamonds for review; rejection returns them. A request does not mean money has been sent.' : 'Withdrawals are not open yet. Your earnings remain in your wallet.'}/>
    <Field label={'Diamonds (minimum ' + Math.max(settings?.minimum_payout_diamonds || 0, policy?.minimum_diamonds || 0).toLocaleString() + ')'} value={amount} onChangeText={v => { if (!busy) { setAmount(v.replace(/\D/g, '')); invalidate(); } }} keyboardType="number-pad" maxLength={12}/>
    <Field label="Payout account reference" value={destination} onChangeText={v => { if (!busy) { setDestination(v); invalidate(); } }} maxLength={150}/>
    <Text style={ui.text}>Use the account reference agreed with support. Do not enter bank passwords or card credentials.</Text>
    <Button title={quote ? 'Refresh quote' : 'Review withdrawal'} busy={busy} disabled={!open || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0 || destination.trim().length < 3} onPress={() => void review()}/>
    {quote ? <View style={ui.card}><Text style={ui.heading}>You receive {money(quote.net_minor, quote)}</Text><Text style={ui.text}>{Number(quote.diamonds).toLocaleString()} diamonds → {money(quote.gross_minor, quote)}</Text><Text style={ui.text}>Fees: {money(quote.fee_minor, quote)}</Text><Text style={ui.text}>Account: {quote.destination_reference}</Text><Text style={ui.text}>Quote expires {new Date(quote.expires_at).toLocaleTimeString()}</Text><Text style={ui.text}>{quote.eligibility_text}</Text><Button title={'Read terms · ' + quote.terms_version} onPress={() => void Linking.openURL(quote.terms_url).catch(() => setError('Could not open the withdrawal terms.'))}/><View style={ui.row}><Switch value={accepted} onValueChange={setAccepted} disabled={busy || expired}/><Text style={[ui.text, { flex: 1 }]}>I accept these terms, fees and payout account details.</Text></View><Button title="Confirm withdrawal request" busy={busy} disabled={!accepted || expired || !open} onPress={() => void submit()}/>{expired ? <Notice error text="This quote expired. Refresh it before confirming."/> : null}</View> : null}
    <Notice error text={error}/><Button title="Verification" onPress={() => navigation.navigate('Verification')}/>
    {rows.map(r => <View key={r.id} style={ui.card}><Text style={ui.label}>{Number(r.diamonds).toLocaleString()} diamonds · {r.status}</Text>{r.quote_snapshot ? <Text style={ui.text}>{money(r.quote_snapshot.net_minor, r.quote_snapshot)} after fees</Text> : null}<Text style={ui.text}>{new Date(r.created_at).toLocaleString()}</Text>{r.review_note ? <Text style={ui.text}>{r.review_note}</Text> : null}</View>)}
  </Page>;
}
