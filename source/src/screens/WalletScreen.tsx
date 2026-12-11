import { safeRNChild } from '../components/SafeRNChild';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, ChevronRight, Gem, History, ShieldCheck, Sparkles, TrendingUp, WalletCards } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { clean } from '../theme/clean';
type Props = NativeStackScreenProps<RootStackParamList, 'Wallet'>;
export function WalletScreen({ navigation }: Props) {
    const { wallet, profile } = useAuth();
    return <ScrollView style={s.root} contentContainerStyle={s.content}><StatusBar style="dark"/>
 <View style={s.head}><Pressable onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={24} color={clean.text}/></Pressable><Text style={s.title}>My Wallet</Text><View style={{ width: 42 }}/></View>
 <Text style={s.sub}>Tap a balance to open its real action.</Text>
 <CurrencyCard title="Coins" value={profile?.unlimited_system_spend ? '∞' : String(wallet?.coins ?? 0)} colors={['#FF9C18', '#FFC64A']} icon="C" action="Recharge" onPress={() => navigation.navigate('Recharge')}/>
 <CurrencyCard title="Diamonds" value={String(wallet?.diamonds ?? 0)} colors={['#1AB7EB', '#65BEFF']} icon="◆" action="Creator earnings" onPress={() => navigation.navigate('Payout')}/>
 <CurrencyCard title="Crystals" value={String(wallet?.crystals ?? 0)} colors={['#C060E9', '#DE84F6']} icon="✦" action="Crystal Center" onPress={() => navigation.navigate('CrystalCenter')}/>
 <View style={s.note}><ShieldCheck size={18} color={clean.green}/><Text style={s.noteText}>Coins, creator diamonds and crystals are separate. Owner system gifts are non-withdrawable and do not create creator earnings.</Text></View>
 <Text style={s.section}>Quick actions</Text>
 <Action icon={<WalletCards size={19} color={clean.purple}/>} title="Recharge coins" sub="Coin packages and recharge bonuses" onPress={() => navigation.navigate('Recharge')}/>
 <Action icon={<TrendingUp size={19} color="#D39A3A"/>} title="Levels & points" sub="Exact User, Host, Gifter, VIP and Aristocracy rules" onPress={() => navigation.navigate('Progression')}/>
 <Action icon={<Gem size={19} color={clean.cyan}/>} title="Creator earnings" sub="Diamond earnings and eligible withdrawal status" onPress={() => navigation.navigate('Payout')}/>
 <Action icon={<Sparkles size={19} color={clean.pink}/>} title="Crystal Center" sub="Free rewards, tickets, trials and cosmetics" onPress={() => navigation.navigate('CrystalCenter')}/>
 <Action icon={<History size={19} color={clean.text2}/>} title="Transactions" sub="Coins, diamonds and crystals ledger" onPress={() => navigation.navigate('Transactions')}/>
 <View style={{ height: 50 }}/>
 </ScrollView>;
}
function CurrencyCard({ title, value, colors, icon, action, onPress }: {
    title: string;
    value: string;
    colors: [
        string,
        string
    ];
    icon: string;
    action: string;
    onPress: () => void;
}) { return <Pressable onPress={onPress}><LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.currencyCard}><View><Text style={s.currencyTitle}>{title}</Text><Text style={s.currencyValue}>{value}</Text><Text style={s.currencyAction}>{action} ›</Text></View><Text style={s.bigIcon}>{icon}</Text></LinearGradient></Pressable>; }
function Action({ icon, title, sub, onPress }: {
    icon: React.ReactNode;
    title: string;
    sub: string;
    onPress: () => void;
}) { return <Pressable onPress={onPress} style={s.action}><View style={s.actionIcon}>{safeRNChild(icon)}</View><View style={{ flex: 1 }}><Text style={s.actionTitle}>{title}</Text><Text style={s.actionSub}>{sub}</Text></View><ChevronRight size={18} color={clean.text3}/></Pressable>; }
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: clean.bg }, content: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 40 }, head: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, back: { width: 42, height: 42, borderRadius: 21, backgroundColor: clean.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: clean.line }, title: { fontSize: 24, fontWeight: '900', color: clean.text, letterSpacing: -.6 }, sub: { color: clean.text3, fontSize: 11.5, marginTop: 7, marginBottom: 15, textAlign: 'center' }, currencyCard: { height: 166, borderRadius: 24, padding: 21, marginBottom: 14, overflow: 'hidden', justifyContent: 'center' }, currencyTitle: { color: 'rgba(255,255,255,.92)', fontSize: 17, fontWeight: '700' }, currencyValue: { color: '#fff', fontSize: 46, fontWeight: '500', letterSpacing: -1.5, marginTop: 6 }, currencyAction: { color: 'rgba(255,255,255,.88)', fontSize: 10.5, fontWeight: '900', marginTop: 10 }, bigIcon: { position: 'absolute', right: 20, bottom: -10, color: 'rgba(255,255,255,.25)', fontSize: 98, fontWeight: '900' }, note: { minHeight: 65, borderRadius: 18, backgroundColor: clean.card, padding: 14, borderWidth: 1, borderColor: clean.line, flexDirection: 'row', gap: 10, alignItems: 'center' }, noteText: { flex: 1, color: clean.text2, fontSize: 10.5, lineHeight: 15 }, section: { fontSize: 17, fontWeight: '900', color: clean.text, marginTop: 24, marginBottom: 9 }, action: { height: 70, borderRadius: 17, backgroundColor: clean.card, borderWidth: 1, borderColor: clean.line, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, marginBottom: 9 }, actionIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: clean.cardSoft, alignItems: 'center', justifyContent: 'center' }, actionTitle: { color: clean.text, fontSize: 12.5, fontWeight: '900' }, actionSub: { color: clean.text3, fontSize: 9.5, marginTop: 3 } });
