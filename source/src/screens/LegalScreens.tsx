import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { BrandLogo } from '../components/BrandLogo';
import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, FileText, LockKeyhole, ShieldCheck } from 'lucide-react-native';
import policies from '../content/legalPolicies.json';

type Section = readonly string[];
type Kind = 'terms' | 'privacy' | 'community';
const guidelines: Section[] = policies.community.sections;

function LegalPage({ title, subtitle, sections, kind }: {
  title: string; subtitle: string; sections: readonly Section[]; kind: Kind;
}) {
  const { clean } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const Icon = kind === 'privacy' ? LockKeyhole : kind === 'community' ? ShieldCheck : FileText;
  async function openPublishedCopy() {
    try { await Linking.openURL(kind === 'privacy' ? policies.privacy.publishedUrl : `${policies.domain}/${kind}`); }
    catch { Alert.alert('Could not open website', 'The complete policy is available on this screen. Try the website again later.'); }
  }
  return <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={s.back}><ArrowLeft size={22} color={clean.text}/></Pressable>
    <View style={s.hero}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><BrandLogo height={88}/><Icon size={28} color={clean.purple}/></View>
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
      <Text style={s.subtitle}>{subtitle}</Text>
      <Text style={s.version}>Updated {policies.date}</Text>
    </View>
    {sections.map(([heading, body]) => <View key={heading} style={s.section}>
      <Text accessibilityRole="header" style={s.heading}>{heading}</Text>
      <Text selectable style={s.body}>{body}</Text>
    </View>)}
    {<Pressable accessibilityRole="link" onPress={() => void openPublishedCopy()} style={s.webLink}><Text style={s.linkText}>Open published {kind}</Text></Pressable>}
    <Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(`${policies.domain}/child-safety`).catch(()=>Alert.alert("Child safety", "Visit snuggleeliveapp.com/child-safety or email support@snuggleeliveapp.com."))} style={s.webLink}><Text style={s.linkText}>Child Safety Standards</Text></Pressable>
    <Text selectable style={s.contact}>Questions or appeals: {policies.email}</Text>
  </ScrollView>;
}
export function TermsScreen() { return <LegalPage title={policies.terms.title} subtitle={policies.terms.intro} sections={policies.terms.sections} kind="terms"/>; }
export function PrivacyScreen() { return <LegalPage title={policies.privacy.title} subtitle={policies.privacy.intro} sections={policies.privacy.sections} kind="privacy"/>; }
export function CommunityGuidelinesScreen() { return <LegalPage title="Community Guidelines" subtitle="Standards for rooms, messages, Moments, games and profiles." sections={guidelines} kind="community"/>; }
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: clean.bg }, content: { paddingHorizontal: 20 },
  back: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, alignItems: 'center', justifyContent: 'center' },
  hero: { marginTop: 28, marginBottom: 14 }, title: { color: clean.text, fontSize: 30, fontWeight: '800', marginTop: 16 },
  subtitle: { color: clean.text2, fontSize: 16, lineHeight: 25, marginTop: 10 }, version: { fontSize: 13, color: clean.text3, marginTop: 14 },
  section: { backgroundColor: '#fff', borderWidth: 1, borderColor: clean.line, borderRadius: 18, padding: 18, marginTop: 14 },
  heading: { color: clean.text, fontWeight: '700', fontSize: 19, lineHeight: 27 }, body: { color: clean.text2, fontSize: 16, lineHeight: 26, marginTop: 10 },
  webLink: { minHeight: 52, justifyContent: 'center', marginTop: 18 }, linkText: { color: clean.purple, fontSize: 16, textDecorationLine: 'underline' },
  contact: { color: clean.text2, fontSize: 14, lineHeight: 22, marginVertical: 18 }
});
