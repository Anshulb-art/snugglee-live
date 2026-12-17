import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight, Diamond, Gem, History, ShieldCheck, TrendingUp } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { SnuggleeCoin } from '../components/SnuggleeCoin';
import { supabase } from '../services/supabase';

type Props = NativeStackScreenProps<RootStackParamList, 'Wallet'>;
export function WalletScreen({ navigation }: Props) {
  const { clean, dark } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const { wallet, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const userId = profile?.id;
  const diamonds = Number(wallet?.diamonds ?? 0);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  // A fully reserved or spent balance can still have a Diamond history.
  useEffect(() => {
    if (!userId || diamonds > 0) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from('wallet_ledger').select('id')
          .eq('user_id', userId).eq('currency', 'diamonds').limit(1);
        if (active && (error || data?.length)) setHistoryFor(userId);
      } catch {
        // Keep the history link available when this lightweight check fails.
        if (active) setHistoryFor(userId);
      }
    })();
    return () => { active = false; };
  }, [userId, diamonds]);

  return (
    <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 28 }]}>
      <StatusBar style={dark ? "light":"dark"} />
      <View style={s.head}>
        <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back" style={s.back}>
          <ArrowLeft size={23} color={clean.text} />
        </Pressable>
        <Text style={s.title}>My wallet</Text>
        <View style={{ width: 44 }} />
      </View>
      <CurrencyCard title="Coins" value={profile?.unlimited_system_spend ? '∞' : Number(wallet?.coins ?? 0).toLocaleString()}
        colors={['#302429', '#74461C']} tint="#FFDA8F" icon={<SnuggleeCoin size={38} />}
        action={profile?.unlimited_system_spend ? 'System access' : 'View Coin packs'} onPress={() => navigation.navigate('Recharge')} />
      <CurrencyCard title="Crystals" value={Number(wallet?.crystals ?? 0).toLocaleString()}
        colors={['#172637', '#154F57']} tint="#96F2EA" icon={<Gem size={35} color="#96F2EA" />}
        action="Earn free Crystals" onPress={() => navigation.navigate('CrystalCenter')} />
      <View style={s.note}>
        <ShieldCheck size={19} color="#197554" />
        <Text style={s.noteText}>Use Coins for premium gifts and Crystals for everyday gifts. Both stay in the app and can’t be exchanged for cash.</Text>
      </View>
      <Text style={s.section}>Activity</Text>
      <Action icon={<History size={21} color={clean.purple} />} title="Transactions"
        sub="See what you’ve earned and spent" onPress={() => navigation.navigate('Transactions')} />
      <Action icon={<TrendingUp size={21} color="#8F621B" />} title="Levels & points"
        sub="See your progress as a host and gifter" onPress={() => navigation.navigate('Progression')} />
      {diamonds > 0 || (userId && historyFor === userId) ? (
        <Action icon={<Diamond size={21} color="#23778B" />} title="Diamond history"
          sub={diamonds.toLocaleString() + ' Diamonds · Earlier activity'} onPress={() => navigation.navigate('Payout')} />
      ) : null}
    </ScrollView>
  );
}

function CurrencyCard({ title, value, colors, tint, icon, action, onPress }: {
  title: string; value: string; colors: [string, string]; tint: string;
  icon: React.ReactNode; action: string; onPress: () => void;
}) {
  const s = useThemeStyles(buildStyles);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[value, title, action].join(', ')} onPress={onPress}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.currencyCard}>
        <View style={s.body}>
          <Text style={[s.currencyTitle, { color: tint }]}>{title}</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={s.currencyValue}>{value}</Text>
          <View style={s.link}>
            <Text style={s.currencyAction}>{action}</Text>
            <ChevronRight size={16} color="#FFFFFF" />
          </View>
        </View>
        <View style={s.emblem}>{icon}</View>
      </LinearGradient>
    </Pressable>
  );
}

function Action({ icon, title, sub, onPress }: { icon: React.ReactNode; title: string; sub: string; onPress: () => void }) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.action}>
      <View style={s.actionIcon}>{icon}</View>
      <View style={s.body}>
        <Text style={s.actionTitle}>{title}</Text>
        <Text style={s.actionSub}>{sub}</Text>
      </View>
      <ChevronRight size={18} color={clean.text3} />
    </Pressable>
  );
}

const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: clean.bg },
  content: { paddingHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: clean.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 23, fontWeight: '800', color: clean.text, letterSpacing: -0.5 },
  currencyCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 22, padding: 21, gap: 8, marginBottom: 12 },
  body: { flex: 1, minWidth: 0 },
  currencyTitle: { fontSize: 16, fontWeight: '700' },
  currencyValue: { color: '#FFFFFF', fontSize: 39, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: 4 },
  currencyAction: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 12 },
  emblem: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 9, alignItems: 'flex-start', paddingHorizontal: 4, paddingVertical: 5 },
  noteText: { flex: 1, color: clean.text2, fontSize: 13, lineHeight: 19 },
  section: { fontSize: 18, fontWeight: '800', color: clean.text, marginTop: 21, marginBottom: 10 },
  action: { minHeight: 74, borderRadius: 17, backgroundColor: clean.card, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, marginBottom: 9 },
  actionIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: clean.bg, alignItems: 'center', justifyContent: 'center' },
  actionTitle: { color: clean.text, fontSize: 15, fontWeight: '700' },
  actionSub: { color: clean.text2, fontSize: 13, marginTop: 3 },
});
