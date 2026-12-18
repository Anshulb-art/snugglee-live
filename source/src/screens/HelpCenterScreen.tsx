import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, BookOpen, ChevronDown, ChevronRight, Flag, Headphones, HeartHandshake, LifeBuoy, LockKeyhole, MessageCircleQuestion, Search, ShieldCheck, WalletCards } from 'lucide-react-native';
import { RootStackParamList } from '../navigation/RootNavigator';
import { supabase } from '../services/supabase';
import {useAuth} from '../context/AuthContext';
import { safeRNChild } from '../components/SafeRNChild';
const walletHelp = [
    { id: 'wallet', category: 'Wallet & gifts', title: 'What can I do with Coins and Crystals?', body: 'Buy Coins for premium gifts and cosmetics. Earn free Crystals by checking in and spending time in live rooms. Both currencies stay in the app. You cannot exchange them for each other or for cash.' },
    { id: 'gift-xp', category: 'Wallet & gifts', title: 'How do gifts earn XP?', body: 'Each Coin spent on a gift adds 10 Gifter XP for the sender and 10 Host XP for the recipient. Each 10 Crystals adds 1 XP to each side. Smaller gifts add up across rooms and Moments. Only Coin gifts count toward supporter rankings. Staff and system gifts earn no XP or ranking points.' },
    { id: 'diamond-history', category: 'Wallet & gifts', title: 'Where are my earlier Diamonds?', body: 'If you had Diamonds, open My wallet and choose Diamond history to review earlier activity and reserved amounts. New gifts earn XP. Withdrawals are disabled.' },
];
const fallback = [
    { category: 'Getting started', title: 'How do I join or create a live room?', body: 'Open Discover and tap a room to join. To host, use Create Room, choose the room language, mic-seat count and background theme, then go live. Hosts can manage mic seats, room chat, reactions, gifts, games and music from Host Controls.' },
    { category: 'Voice rooms', title: 'How do mic seats and call-ins work?', body: 'Listeners can raise a hand when the host allows requests. Open mic seats can be assigned to speakers, while hosts and room moderators can mute or remove users according to their permissions. Real audio requires the native RTC build.' },
    ...walletHelp,
    { category: 'VIP & prestige', title: 'What is the difference between VIP and Aristocracy?', body: 'VIP provides premium perks and cosmetics. Aristocracy is a separate prestige system with stronger identity effects, entrances and status recognition. Both are shown independently on profiles and in live rooms.' },
    { category: 'Safety', title: 'How do I report or block someone?', body: 'Open a user profile or room member card and use the report or block controls. For room issues, hosts and moderators can mute, kick or temporarily restrict users. Platform reports can be reviewed by the moderation team.' },
    { category: 'Messaging', title: 'Can I send photos, videos and audio?', body: 'Snugglee messaging supports text plus media attachments. Translation preferences can be enabled for supported languages. Never share passwords, identity documents or sensitive payment information in messages.' },
];
type Article = {
    id?: string;
    category: string;
    title: string;
    body: string;
};
export function HelpCenterScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'HelpCenter'>) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);
  // Devices with a tall status area (camera island, punch hole) need more room than the fixed top gap.
  const topInset = useSafeAreaInsets().top;

    const {session}=useAuth();
    const [query, setQuery] = useState('');
    const [articles, setArticles] = useState<Article[]>(fallback);
    const [open, setOpen] = useState<string | null>(null);
    useEffect(() => { (async () => { const { data } = await supabase.from('help_articles').select('id,category,title,body').eq('active', true).order('sort_order', { ascending: true }); if (data?.length)
        setArticles([...walletHelp, ...(data as Article[]).filter(article =>
            article.title !== 'What are Coins, Diamonds and Crystals?' &&
            !walletHelp.some(current => current.title === article.title)
        )]); })(); }, []);
    const filtered = useMemo(() => { const q = query.trim().toLowerCase(); return q ? articles.filter(a => (a.title + ' ' + a.body + ' ' + a.category).toLowerCase().includes(q)) : articles; }, [articles, query]);
    return <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: Math.max(52, topInset + 12) }]} keyboardShouldPersistTaps="handled">
    <View style={s.top}><Pressable onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={21} color={clean.text}/></Pressable><View style={{ flex: 1 }}><Text style={s.title}>Help & Support</Text><Text style={s.sub}>Answers, safety tools and legal information</Text></View></View>
    <View style={s.hero}><View style={s.heroIcon}><LifeBuoy size={28} color={clean.purple}/></View><View style={{ flex: 1 }}><Text style={s.heroTitle}>How can we help?</Text><Text style={s.heroText}>Search Snugglee help or open one of the support sections below.</Text></View></View>
    <View style={s.search}><Search size={19} color={clean.text3}/><TextInput value={query} onChangeText={setQuery} placeholder="Search help" placeholderTextColor={clean.text3} style={s.input}/></View>
    <Text style={s.heading}>Support center</Text>
    <View style={s.grid}><Quick icon={<ShieldCheck size={22} color={clean.green}/>} title="Community Guidelines" sub="Rules for rooms, messages & profiles" onPress={() => navigation.navigate('CommunityGuidelines')}/><Quick icon={<LockKeyhole size={22} color={clean.purple}/>} title="Privacy Policy" sub="Data and privacy controls" onPress={() => navigation.navigate('Privacy')}/><Quick icon={<BookOpen size={22} color={clean.cyan}/>} title="Terms of Service" sub="Platform terms and digital items" onPress={() => navigation.navigate('Terms')}/><Quick icon={<Flag size={22} color={clean.red}/>} title="Safety & reporting" sub="Reports, blocks and moderation" onPress={() => setOpen('safety')}/></View>
    <Text style={s.heading}>Frequently asked questions</Text>
    <View style={s.faq}>{safeRNChild(filtered.map((a, i) => { const key = a.id ?? `${a.category}-${i}`; const expanded = open === key; return <Pressable key={key} onPress={() => setOpen(expanded ? null : key)} style={s.article}><View style={s.articleTop}><View style={{ flex: 1 }}><Text style={s.category}>{a.category.toUpperCase()}</Text><Text style={s.articleTitle}>{a.title}</Text></View><ChevronDown size={19} color={clean.text3} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}/></View>{safeRNChild(expanded ? <Text style={s.articleBody}>{a.body}</Text> : null)}</Pressable>; }))}</View>
    {safeRNChild(open === 'safety' ? <View style={s.safety}><View style={s.safetyHead}><ShieldCheck size={21} color={clean.green}/><Text style={s.safetyTitle}>Safety & reporting</Text></View><Text style={s.safetyText}>Use in-app report and block tools for harassment, impersonation, privacy violations, scams or unsafe content. Hosts can use room moderation tools, while platform-level reports should be reviewed separately. For immediate physical danger, contact the appropriate local emergency service.</Text><Pressable onPress={() => navigation.navigate('CommunityGuidelines')} style={s.safetyBtn}><Text style={s.safetyBtnText}>Read Community Guidelines</Text><ChevronRight size={17} color="#fff"/></Pressable></View> : null)}
    <View style={s.contact}><Headphones size={23} color={clean.purple}/><View style={{ flex: 1 }}><Text style={s.contactTitle}>Need more help?</Text><Text style={s.contactSub}>Contact Snugglee support. Do not send passwords, OTP codes or payment credentials.</Text></View><Pressable onPress={() => session?navigation.navigate('Support'):navigation.navigate('PhoneLogin')} style={s.contactBtn}><HeartHandshake size={18} color="#fff"/></Pressable></View>
    <View style={s.note}><MessageCircleQuestion size={18} color={clean.text3}/><Text style={s.noteText}>Help content can be updated from the backend without requiring a new app release.</Text></View>
  </ScrollView>;
}
function Quick({ icon, title, sub, onPress }: {
    icon: React.ReactNode;
    title: string;
    sub: string;
    onPress: () => void;
}) {
  const s = useThemeStyles(buildStyles);
 return <Pressable onPress={onPress} style={s.quick}><View style={s.quickIcon}>{safeRNChild(icon)}</View><Text style={s.quickTitle}>{title}</Text><Text style={s.quickSub}>{sub}</Text></Pressable>; }
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: clean.bg }, content: { padding: 18, paddingTop: 52, paddingBottom: 60 }, top: { flexDirection: 'row', alignItems: 'center', gap: 12 }, back: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 24, fontWeight: '900', color: clean.text }, sub: { fontSize: 10.5, color: clean.text3, marginTop: 2 }, hero: { marginTop: 22, borderRadius: 24, padding: 18, backgroundColor: '#F0ECFF', flexDirection: 'row', alignItems: 'center', gap: 13 }, heroIcon: { width: 55, height: 55, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, heroTitle: { fontSize: 18, fontWeight: '900', color: clean.text }, heroText: { fontSize: 11, color: clean.text2, lineHeight: 16, marginTop: 4 }, search: { height: 52, borderRadius: 17, backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, marginTop: 15, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }, input: { flex: 1, color: clean.text, fontSize: 13 }, heading: { fontSize: 16, fontWeight: '900', color: clean.text, marginTop: 24, marginBottom: 10 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, quick: { width: '48.5%', minHeight: 138, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, padding: 14 }, quickIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: clean.cardSoft, alignItems: 'center', justifyContent: 'center' }, quickTitle: { fontSize: 12, fontWeight: '900', color: clean.text, marginTop: 12 }, quickSub: { fontSize: 9.5, lineHeight: 14, color: clean.text3, marginTop: 4 }, faq: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: clean.line }, article: { backgroundColor: '#fff', padding: 15, borderBottomWidth: 1, borderBottomColor: clean.line }, articleTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, category: { fontSize: 7.5, fontWeight: '900', color: clean.purple, letterSpacing: 1 }, articleTitle: { fontSize: 12.5, fontWeight: '900', color: clean.text, marginTop: 4 }, articleBody: { fontSize: 11, color: clean.text2, lineHeight: 18, marginTop: 10 }, safety: { marginTop: 14, borderRadius: 20, padding: 16, backgroundColor: clean.greenSoft, borderWidth: 1, borderColor: '#CDEEE0' }, safetyHead: { flexDirection: 'row', alignItems: 'center', gap: 8 }, safetyTitle: { fontSize: 14, fontWeight: '900', color: clean.text }, safetyText: { fontSize: 10.5, color: clean.text2, lineHeight: 17, marginTop: 9 }, safetyBtn: { height: 42, borderRadius: 14, backgroundColor: clean.green, marginTop: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, safetyBtnText: { color: '#fff', fontSize: 10.5, fontWeight: '900' }, contact: { marginTop: 20, borderRadius: 20, padding: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, flexDirection: 'row', alignItems: 'center', gap: 12 }, contactTitle: { fontSize: 13, fontWeight: '900', color: clean.text }, contactSub: { fontSize: 9.5, color: clean.text3, lineHeight: 14, marginTop: 3 }, contactBtn: { width: 42, height: 42, borderRadius: 14, backgroundColor: clean.purple, alignItems: 'center', justifyContent: 'center' }, note: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 5 }, noteText: { flex: 1, fontSize: 9, color: clean.text3, lineHeight: 14 } });
