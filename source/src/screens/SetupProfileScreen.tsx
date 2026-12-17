import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { safeRNChild } from '../components/SafeRNChild';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Camera, UserRound } from 'lucide-react-native';
import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/tokens';
export function SetupProfileScreen() {
  const { tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);

    const { session, profile, refreshAccount, signOut } = useAuth();
    const [name, setName] = useState('');
    const [bio, setBio] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const save = async () => { if (!session?.user || name.trim().length < 2) {
        setError('Choose a display name with at least 2 characters.');
        return;
    } setLoading(true); setError(''); const { error: e } = await supabase.from('profiles').update({ display_name: name.trim().slice(0, 40), bio: bio.trim().slice(0, 240) || null, onboarding_completed: true, updated_at: new Date().toISOString() }).eq('id', session.user.id); setLoading(false); if (e) {
        setError(e.message);
        return;
    } await refreshAccount(); };
    return <View style={styles.root}><View style={styles.content}><Text style={styles.eyebrow}>YOUR SNUGGLEE PROFILE</Text><Text style={styles.title}>Make it yours</Text><Text style={styles.sub}>Your public Snugglee ID has already been securely assigned. You can add photos, cover art, languages and more after setup.</Text><View style={styles.avatar}><UserRound size={42} color={colors.text2}/><View style={styles.camera}><Camera size={14} color="#fff"/></View></View>{safeRNChild(profile ? <Text style={styles.id}>Your ID: {profile.public_id}</Text> : null)}<TextInput value={name} onChangeText={setName} placeholder="Display name" placeholderTextColor={colors.text3} style={styles.input}/><TextInput value={bio} onChangeText={setBio} placeholder="Write a short bio (optional)" placeholderTextColor={colors.text3} style={[styles.input, styles.bio]} multiline/>{safeRNChild(!!error && <Text style={styles.error}>{error}</Text>)}<Pressable disabled={loading} onPress={save} style={styles.btn}>{safeRNChild(loading ? <ActivityIndicator color="#fff"/> : <Text style={styles.btnText}>Enter Snugglee</Text>)}</Pressable><Pressable onPress={signOut}><Text style={styles.logout}>Use a different account</Text></Pressable></View></View>;
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg }, content: { flex: 1, padding: spacing.lg, paddingTop: 88 }, eyebrow: { color: colors.primary2, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 }, title: { color: colors.text, fontSize: 31, fontWeight: '900', marginTop: 8 }, sub: { color: colors.text2, lineHeight: 20, marginTop: 8 }, avatar: { width: 100, height: 100, borderRadius: 34, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignSelf: 'center', marginTop: 26, alignItems: 'center', justifyContent: 'center' }, camera: { position: 'absolute', right: -4, bottom: -4, width: 32, height: 32, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, id: { color: colors.goldSoft, textAlign: 'center', fontWeight: '900', marginVertical: 14 }, input: { height: 56, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: 16, fontSize: 15, marginBottom: 12 }, bio: { height: 92, paddingTop: 15, textAlignVertical: 'top' }, error: { color: colors.red, fontSize: 12, marginBottom: 6 }, btn: { marginTop: 8, height: 56, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, btnText: { color: '#fff', fontWeight: '900', fontSize: 15 }, logout: { color: colors.text3, textAlign: 'center', marginTop: 18, fontSize: 11, fontWeight: '700' } });
