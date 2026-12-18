import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { PremiumHeader } from '../components/PremiumHeader';
import { BadgeCrest, BadgeExplanation } from '../components/BadgeCrest';
import { ProfileSheet } from '../components/ProfilePresentation';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { spacing } from '../theme/tokens';
import { useThemeStyles, type AppPalette } from '../theme/appearance';

type Achievement = {
  id: string;
  name: string;
  description: string;
  category: string;
  points: number;
  artwork_key: string;
};
type Progress = { achievement_id: string; unlocked_at: string | null };

export function AchievementsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Achievements'>) {
  const { profile } = useAuth();
  const s = useThemeStyles(buildStyles);
  return <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 40 }}>
    <PremiumHeader title="Achievements" subtitle="Hosting, social, gifting and legacy milestones" onBack={() => navigation.goBack()} />
    {profile ? <Milestones key={profile.id} userId={profile.id} /> : null}
  </ScrollView>;
}

function Milestones({ userId }: { userId: string }) {
  const s = useThemeStyles(buildStyles);
  const [catalog, setCatalog] = useState<Achievement[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [status, setStatus] = useState<'loading'|'ready'|'failed'>('loading');
  const [attempt, retry] = useState(0);
  const [selected, setSelected] = useState<Achievement | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    setStatus('loading');
    setSelected(null);
    const load = async () => {
      const [items, earned] = await Promise.all([
        supabase.from('achievement_catalog').select('id,name,description,category,points,artwork_key').eq('active',true).order('points'),
        supabase.from('user_achievements').select('achievement_id,unlocked_at').eq('user_id',userId),
      ]);
      if (!active) return;
      if (items.error || earned.error) { setStatus('failed'); return; }
      setCatalog(items.data ?? []);
      setProgress(earned.data ?? []);
      setStatus('ready');
    };
    void load().catch(() => { if (active) setStatus('failed'); });
    return () => { active = false; };
  }, [userId, attempt]));

  if (status === 'loading') return <ActivityIndicator accessibilityLabel="Loading achievements" style={s.loading}/>;
  if (status === 'failed') return <Pressable accessibilityRole="button" onPress={() => retry(n => n+1)} style={s.loading}>
    <Text style={s.name}>Couldn’t load your achievements. Tap to retry.</Text>
  </Pressable>;

  const unlocked = new Map(progress.filter(item => item.unlocked_at).map(item => [item.achievement_id, item.unlocked_at]));
  const earned = catalog.filter(item => unlocked.has(item.id));
  const score = earned.reduce((sum, item) => sum + item.points, 0);
  const date = selected ? unlocked.get(selected.id) : null;

  return <View style={s.content}>
    <LinearGradient colors={['#30254E','#1F223F','#103738']} start={{x:0,y:0}} end={{x:1,y:1}} style={s.hero}>
      <View style={{flex:1}}>
        <Text style={s.kicker}>ACHIEVEMENT SCORE</Text>
        <Text style={s.big}>{score.toLocaleString()}</Text>
        <Text style={s.sub}>{earned.length} of {catalog.length} unlocked</Text>
      </View>
      <BadgeCrest artworkKey="champion" size={97} />
    </LinearGradient>
    <Text style={s.section} accessibilityRole="header">Collection</Text>
    {!catalog.length ? <Text style={s.desc}>There are no active milestones right now.</Text> : null}
    {catalog.map(a => {
      const got = unlocked.has(a.id);
      return <Pressable key={a.id} accessibilityRole="button" onPress={() => setSelected(a)}
        accessibilityLabel={a.name + ', ' + (got ? 'unlocked' : 'locked') + ', ' + a.points + ' points'}
        style={({pressed}) => [s.row, pressed && { opacity:.78 }]}>
        <View style={!got && {opacity:.55}}><BadgeCrest artworkKey={a.artwork_key} name={a.name} size={63}/></View>
        <View style={{flex:1}}>
          <Text style={s.category}>{a.category.toUpperCase()}</Text>
          <Text style={s.name}>{a.name}</Text>
          <Text style={s.desc}>{a.description}</Text>
          <Text style={[s.state, got && s.earned]}>{got ? 'Unlocked' : 'Locked'} · {a.points} points</Text>
        </View>
      </Pressable>;
    })}
    {selected ? <ProfileSheet title={selected.name} visible onClose={() => setSelected(null)}>
      <View style={s.detail}>
        <BadgeCrest artworkKey={selected.artwork_key} name={selected.name} size={162} reveal/>
        <Text style={s.kicker}>{selected.points} POINTS</Text>
        <BadgeExplanation artworkKey={selected.artwork_key} name={selected.name} description={selected.description}/>
        <Text style={s.sub}>{date ? 'Unlocked '+new Date(date).toLocaleDateString() : 'Locked'}</Text>
      </View>
    </ProfileSheet> : null}
  </View>;
}

const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root:{ flex:1, backgroundColor:colors.bg },
  content:{ paddingHorizontal:spacing.md, width:'100%', maxWidth:760, alignSelf:'center' },
  loading:{ padding:32, alignItems:'center' },
  hero:{ minHeight:140, borderRadius:25, padding:20, flexDirection:'row', alignItems:'center', gap:10 },
  kicker:{ color:'#FFE7B7', fontSize:10, fontWeight:'700', letterSpacing:1.3 },
  big:{ color:'#FFF7E9', fontSize:38, fontWeight:'800', marginTop:5 },
  sub:{ color:'#D5E4E2', fontSize:13 },
  section:{ color:colors.text, fontSize:18, fontWeight:'700', marginTop:22, marginBottom:12 },
  row:{ borderRadius:19, padding:15, marginBottom:9, backgroundColor:colors.surface, borderWidth:1,
    borderColor:colors.border, flexDirection:'row', alignItems:'center', gap:14 },
  category:{ color:colors.gold, fontSize:10, fontWeight:'700', letterSpacing:1, marginBottom:4 },
  name:{ color:colors.text, fontSize:16, fontWeight:'700' },
  desc:{ color:colors.text3, fontSize:13, lineHeight:18, marginTop:4 },
  state:{ color:colors.text3, fontSize:12, fontWeight:'600', marginTop:7 },
  earned:{ color:colors.green },
  detail:{ alignItems:'center', gap:14, paddingBottom:20 },
});
