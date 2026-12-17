import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/tokens';

const digits = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max);

/** Returns YYYY-MM-DD for a real calendar date, otherwise null. */
export function toIsoBirthDate(day: string, month: string, year: string): string | null {
  const d = Number(day), m = Number(month), y = Number(year);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y) || year.length !== 4) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  if (date.getTime() > Date.now() || y < new Date().getUTCFullYear() - 120) return null;
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function AgeGateScreen() {
  const { tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);

  const { refreshAccount, signOut } = useAuth();
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refused, setRefused] = useState(false);

  const submit = async () => {
    const iso = toIsoBirthDate(day, month, year);
    if (!iso) { setError('Enter your real date of birth.'); return; }
    setLoading(true); setError('');
    const { data, error: e } = await supabase.rpc('confirm_adult_age', { p_birth_date: iso });
    setLoading(false);
    if (e) { setError('We could not confirm your age. Please try again.'); return; }
    if (data?.ok) { await refreshAccount(); return; }
    if (data?.reason === 'underage') { setRefused(true); return; }
    setError('Enter your real date of birth.');
  };

  if (refused) {
    return <View style={styles.root}><View style={styles.content}>
      <Text style={styles.title}>Snugglee is for adults</Text>
      <Text style={styles.sub}>You must be 18 or older to use Snugglee. This account cannot continue.</Text>
      <Pressable onPress={signOut} style={styles.btn}><Text style={styles.btnText}>Sign out</Text></Pressable>
    </View></View>;
  }

  return <View style={styles.root}><View style={styles.content}>
    <Text style={styles.eyebrow}>AGE CONFIRMATION</Text>
    <Text style={styles.title}>When were you born?</Text>
    <Text style={styles.sub}>Snugglee is only for people aged 18 or older. Your date of birth stays private and is never shown on your profile.</Text>
    <View style={styles.row}>
      <TextInput value={day} onChangeText={v => setDay(digits(v, 2))} placeholder="DD" placeholderTextColor={colors.text3} keyboardType="number-pad" maxLength={2} style={[styles.input, styles.small]} accessibilityLabel="Day of birth"/>
      <TextInput value={month} onChangeText={v => setMonth(digits(v, 2))} placeholder="MM" placeholderTextColor={colors.text3} keyboardType="number-pad" maxLength={2} style={[styles.input, styles.small]} accessibilityLabel="Month of birth"/>
      <TextInput value={year} onChangeText={v => setYear(digits(v, 4))} placeholder="YYYY" placeholderTextColor={colors.text3} keyboardType="number-pad" maxLength={4} style={[styles.input, styles.large]} accessibilityLabel="Year of birth"/>
    </View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <Pressable disabled={loading} onPress={submit} style={styles.btn}>
      {loading ? <ActivityIndicator color="#fff"/> : <Text style={styles.btnText}>Continue</Text>}
    </Pressable>
    <Pressable onPress={signOut}><Text style={styles.logout}>Use a different account</Text></Pressable>
  </View></View>;
}

const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, padding: spacing.lg, paddingTop: 88 },
  eyebrow: { color: colors.primary2, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.text, fontSize: 31, fontWeight: '900', marginTop: 8 },
  sub: { color: colors.text2, lineHeight: 20, marginTop: 8, marginBottom: 24 },
  row: { flexDirection: 'row', gap: 10 },
  input: { height: 56, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: 16, fontSize: 17, textAlign: 'center', marginBottom: 12 },
  small: { flex: 1 },
  large: { flex: 1.4 },
  error: { color: colors.red, fontSize: 12, marginBottom: 6 },
  btn: { marginTop: 8, height: 56, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  logout: { color: colors.text3, textAlign: 'center', marginTop: 18, fontSize: 11, fontWeight: '700' },
});
