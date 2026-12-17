import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import { safeRNChild } from '../components/SafeRNChild';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Search, ShieldCheck } from 'lucide-react-native';
import { RootStackParamList } from '../navigation/RootNavigator';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { getOrCreateDirectConversation } from '../services/messaging';
import { spacing } from '../theme/tokens';
type Person = {
    id: string;
    public_id: number;
    display_name: string;
    username: string;
    avatar_url: string | null;
    verified: boolean;
};
export function NewMessageScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'NewMessage'>) {
  const { tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);

    const { session } = useAuth();
    const insets=useSafeAreaInsets();
    const [query, setQuery] = useState('');
    const [people, setPeople] = useState<Person[]>([]);
    const [loading, setLoading] = useState(true);
    const [opening, setOpening] = useState('');
    useEffect(() => { let active=true; (async()=>{try {if(!session?.user)return;
      const uid=session.user.id;
      const {data:friends,error}=await supabase.from('friendships').select('user_a,user_b').eq('status','accepted').or(`user_a.eq.${uid},user_b.eq.${uid}`);
      if(error)throw error;
      const ids=(friends??[]).map(f=>f.user_a===uid?f.user_b:f.user_a);
      if(!ids.length){if(active)setPeople([]);return;}
      const result=await supabase.from('profiles').select('id,public_id,display_name,username,avatar_url,verified').in('id',ids);
      if(result.error)throw result.error;if(active)setPeople(result.data??[]);
    }catch{if(active)Alert.alert('Friends unavailable','Please reopen this page to try again.');}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[session?.user?.id]);
    const filtered = useMemo(() => { const q = query.trim().toLowerCase(); if (!q)
        return people; return people.filter(p => p.display_name.toLowerCase().includes(q) || p.username.toLowerCase().includes(q) || String(p.public_id).includes(q)); }, [people, query]);
    const open = async (p: Person) => { try {
        setOpening(p.id);
        const id = await getOrCreateDirectConversation(p.id);
        navigation.replace('Conversation', { conversationId: id, title: p.display_name, peerId: p.id });
    }
    catch { Alert.alert('Could not open chat','Please try again.'); }
    finally {
        setOpening('');
    } };
    return <ScrollView style={s.root} contentContainerStyle={[s.content,{paddingTop:insets.top+16,paddingBottom:insets.bottom+24}]}><View style={s.top}><Pressable onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={21} color={colors.text}/></Pressable><View><Text style={s.title}>New message</Text><Text style={s.sub}>Choose an accepted friend to start a chat.</Text></View></View><View style={s.search}><Search size={18} color={colors.text3}/><TextInput value={query} onChangeText={setQuery} placeholder="Search friends" placeholderTextColor={colors.text3} style={s.input}/></View>{safeRNChild(loading ? <ActivityIndicator color={colors.primary2} style={{ marginTop: 40 }}/> : filtered.length === 0 ? <View style={s.empty}><Text style={s.emptyTitle}>No friends found</Text><Text style={s.emptyText}>Accept a friend request first. Your friends will appear here.</Text></View> : filtered.map(p => <Pressable key={p.id} onPress={() => open(p)} style={s.row}><Avatar uri={p.avatar_url} name={p.display_name} size={50} verified={p.verified}/><View style={{ flex: 1 }}><View style={s.nameRow}><Text style={s.name}>{p.display_name}</Text>{safeRNChild(p.verified ? <ShieldCheck size={14} color={colors.cyan}/> : null)}</View><Text style={s.handle}>@{p.username} · ID {p.public_id}</Text></View>{safeRNChild(opening === p.id ? <ActivityIndicator color={colors.primary2}/> : <Text style={s.chat}>CHAT</Text>)}</Pressable>))}</ScrollView>;
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg }, content: { padding: spacing.md, paddingTop: 54, paddingBottom: 40 }, top: { flexDirection: 'row', alignItems: 'center', gap: 12 }, back: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontSize: 23, fontWeight: '900' }, sub: { color: colors.text3, fontSize: 10.5, marginTop: 3 }, search: { height: 52, borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, marginTop: 20 }, input: { flex: 1, color: colors.text, fontSize: 14 }, row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSoft }, nameRow: { flexDirection: 'row', gap: 6, alignItems: 'center' }, name: { color: colors.text, fontWeight: '900', fontSize: 14 }, handle: { color: colors.text3, fontSize: 10, marginTop: 4 }, chat: { color: colors.primary2, fontSize: 8.5, fontWeight: '900', letterSpacing: .8 }, empty: { marginTop: 28, padding: 22, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, emptyTitle: { color: colors.text, fontWeight: '900', textAlign: 'center' }, emptyText: { color: colors.text3, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 7 } });
