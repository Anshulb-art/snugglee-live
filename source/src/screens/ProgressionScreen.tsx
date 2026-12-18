import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Check, ChevronRight, Crown, Gem, Gift, Mic2, Sparkles, UserRound } from 'lucide-react-native';
import { LevelEmblem } from '../components/LevelBadge';
import { PremiumHeader } from '../components/PremiumHeader';
import { RootStackParamList } from '../navigation/RootNavigator';
import { supabase } from '../services/supabase';
import { useAuth } from '../context/AuthContext';
import { spacing } from '../theme/tokens';

type Rule = {
  code: string;
  track: string;
  source: string;
  points_per_unit: number;
  unit_name: string;
  daily_cap: number | null;
  description: string;
};
const tracks = ['user', 'host', 'gifter'] as const;
type Track = typeof tracks[number];
type Threshold = { track: Track; level: number; required_points: number };
const badgeTrack = { user: 'USER', host: 'HOST', gifter: 'GIFTER' } as const;
const labels = { user: 'Listener', host: 'Host', gifter: 'Gifter' };

// The catalogue can still contain the former gift and check-in rates. Keep
// unrelated server guidance, including paid prestige, VIP and hosting rules.
function isSupplementary(rule: Rule) {
  const title = [rule.code, rule.source, rule.unit_name].join(' ').toLowerCase().replace(/[_-]/g, ' ');
  const detail = title + ' ' + rule.description.toLowerCase();
  if (/\b(diamonds?|withdrawals?|payouts?|cash out)\b/.test(detail)) return false;
  if (['vip', 'aristocracy'].includes(rule.track)) return true;
  if (/\b(check ?in|daily (login|reward|bonus|claim)|login streak|welcome rewards?)\b/.test(title)) return false;
  if (/\b(gifts?|gifting|gifted)\b/.test(title)) return false;
  if (['gifter', 'host'].includes(rule.track) && /\b(coins?|crystals?|gifts?|gifting)\b/.test(detail)) return false;
  if (/\b(crystals?|coins?)\b/.test(detail) &&
      /\b(referrals?|invitations?|invites?|room (time|stay|minutes)|arcade|check[ -]?in|daily login)\b/.test(detail)) return false;
  return true;
}

function trackIcon(colors: AppPalette["tokens"], track: string) {
  switch (track) {
    case 'gifter': return <Gift size={20} color={colors.goldSoft} />;
    case 'host': return <Mic2 size={20} color="#86DED1" />;
    case 'vip': return <Crown size={20} color={colors.goldSoft} />;
    case 'aristocracy': return <Sparkles size={20} color={colors.accentSoft} />;
    case 'crystal': return <Gem size={20} color="#9FD8E5" />;
    default: return <UserRound size={20} color={colors.primary2} />;
  }
}

export function ProgressionScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Progression'>) {
  const { tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const { levels } = useAuth();
  const [rules, setRules] = useState<Rule[]>([]);
  const [thresholds, setThresholds] = useState<Threshold[]>([]);
  const [track, setTrack] = useState<Track>('user');
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void (async () => {
      try {
        const [guidance, points] = await Promise.all([
          supabase.from('progression_rules').select('code,track,source,points_per_unit,unit_name,daily_cap,description')
            .eq('active', true).order('sort_order'),
          supabase.from('level_thresholds').select('track,level,required_points').order('level'),
        ]);
        if (!active) return;
        if (!guidance.error) setRules((guidance.data ?? []).filter(isSupplementary));
        if (!points.error) setThresholds(points.data ?? []);
        setFailed(Boolean(guidance.error || points.error));
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [retry]);

  const list = thresholds.filter(row => row.track === track);
  const points = Number(levels?.[`${track}_points`] ?? 0);
  const level = levels?.[`${track}_level`];
  const milestones = list.filter(row => row.level === 1 || row.level % 10 === 0);
  const next = list.find(row => Number(row.required_points) > points);
  const floor = Number(list.find(row => row.level === level)?.required_points ?? 0);
  const remaining = next ? Number(next.required_points) - points : 0;
  const fraction = next ? Math.max(0, Math.min(1, (points - floor) / Math.max(1, Number(next.required_points) - floor))) : 1;

  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 46 }}>
      <PremiumHeader title="Levels & points" onBack={() => navigation.goBack()} />
      <View style={s.content}>
        <View style={s.tabs}>
          {tracks.map(option => (
            <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: track === option }}
              onPress={() => setTrack(option)} style={[s.tab, track === option && s.tabOn]}>
              <Text style={[s.tabText, track === option && s.tabTextOn]}>{labels[option]}</Text>
            </Pressable>
          ))}
        </View>

        <View style={s.current} accessible accessibilityLiveRegion="polite">
          <View style={s.row}>
            {level != null && <LevelEmblem track={badgeTrack[track]} level={level} size={66} />}
            <View style={{ flex: 1 }}>
              <Text style={s.trackTitle}>{labels[track]}{level != null ? ' · Level ' + level : ''}</Text>
              <Text style={s.total}>{levels ? points.toLocaleString() + ' XP' : 'XP unavailable'}</Text>
            </View>
          </View>
          {levels && list.length > 0 ? (
            <>
              <View style={s.bar}><View style={[s.fill, { width: `${fraction * 100}%` }]} /></View>
              <Text style={s.body}>{next
                ? remaining.toLocaleString() + ' XP to reach level ' + next.level
                : 'Highest level reached'}</Text>
            </>
          ) : null}
        </View>

        {milestones.length > 0 && (
          <>
            <Text accessibilityRole="header" style={s.heading}>{labels[track]} badges</Text>
            <View style={s.milestones}>
              {milestones.map(row => {
                const reached = levels != null && points >= Number(row.required_points);
                return (
                  <View key={row.level} style={s.milestone} accessible
                    accessibilityLabel={`${labels[track]} level ${row.level}, ${Number(row.required_points).toLocaleString()} XP${reached ? ', reached' : ''}`}>
                    <LevelEmblem track={badgeTrack[track]} level={row.level} size={44} />
                    <View style={s.caption}>
                      {reached && <Check size={14} color={colors.primary2} />}
                      <Text style={s.body}>Lv. {row.level}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        <Text accessibilityRole="header" style={s.heading}>How to earn XP</Text>
        <View style={s.card}>
          <View style={s.row}>
            {trackIcon(colors, 'gifter')}
            <Text style={s.title}>Gifts in rooms and Moments</Text>
          </View>
          <Text style={s.body}>Sending gifts builds Gifter XP. Receiving gifts builds Host XP.</Text>
          <Text style={s.gold}>1 Coin spent on a gift · 10 XP each</Text>
          <Text style={s.aqua}>10 Crystals spent on gifts · 1 XP each</Text>
          <Text style={s.body}>Smaller gifts add up. Each person’s sent and received totals are tracked separately.</Text>
          <Text style={s.body}>Only member gifts paid with Coins count toward supporter rankings. Staff and system gifts earn no XP.</Text>
        </View>
        <View style={s.card}>
          <View style={s.row}>
            {trackIcon(colors, 'crystal')}
            <Text style={s.title}>Daily check-in</Text>
          </View>
          <Text style={s.aqua}>50 Listener XP and 50 free Crystals</Text>
          <Text style={s.body}>Check in once a day. Then collect 50 Crystals for every 15 active room minutes and 50 for each qualified invitation.</Text>
          <Text style={s.body}>These rewards share a daily limit of 500 Crystals. It resets at midnight UTC.</Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('CrystalCenter')} style={s.link}>
            <Text style={s.linkText}>Check eligibility in Crystal Center</Text>
            <ChevronRight size={19} color={colors.primary2} />
          </Pressable>
        </View>

        {rules.map(rule => (
          <View key={rule.code} style={s.card}>
            <View style={s.row}>
              {trackIcon(colors, rule.track)}
              <Text style={s.title}>{rule.source}</Text>
            </View>
            <Text style={s.body}>{rule.description}</Text>
            <Text style={s.gold}>
              {rule.track.toUpperCase()} · {Number(rule.points_per_unit).toLocaleString()} points per {rule.unit_name}
              {rule.daily_cap != null ? ' · Daily limit ' + Number(rule.daily_cap).toLocaleString() : ''}
            </Text>
          </View>
        ))}

        <Text accessibilityRole="header" style={s.heading}>{labels[track]} level thresholds</Text>
        {loading ? <ActivityIndicator accessibilityLabel="Loading levels" color={colors.primary2} /> : null}
        {failed ? (
          <View style={s.card}>
            <Text accessibilityRole="alert" style={s.body}>Some level details couldn’t load.</Text>
            <Pressable accessibilityRole="button" style={s.link} onPress={() => setRetry(n => n + 1)}>
              <Text style={s.linkText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && !failed && list.length === 0 ? <Text style={s.body}>No thresholds to show yet.</Text> : null}
        {list.map(row => {
          const required = Number(row.required_points);
          const reached = levels != null && points >= required;
          return (
            <View key={row.level} style={s.level} accessible
              accessibilityLabel={['Level ' + row.level, required.toLocaleString() + ' XP', reached ? 'Reached' : ''].join(' ')}>
              <Text style={s.levelNo}>Level {row.level}</Text>
              {reached ? <Check size={17} color="#93DBB5" /> : null}
              <Text style={s.requirement}>{required.toLocaleString()} XP</Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.md },
  tabs: { flexDirection: 'row', gap: 7 },
  tab: { flex: 1, minHeight: 46, paddingVertical: 8, paddingHorizontal: 3, borderRadius: 13, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primary2 },
  tabText: { fontSize: 15, fontWeight: '700', color: colors.text2, textAlign: 'center' },
  tabTextOn: { color: colors.bg },
  current: { marginTop: 12, borderRadius: 19, padding: 18, backgroundColor: colors.surface2 },
  trackTitle: { fontSize: 15, color: colors.text2, fontWeight: '600' },
  total: { fontSize: 30, color: colors.text, fontWeight: '800', marginTop: 5, fontVariant: ['tabular-nums'] },
  milestones: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  milestone: { width: '25%', minWidth: 75, alignItems: 'center', gap: 4 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { height: 7, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden', marginVertical: 12 },
  fill: { height: '100%', backgroundColor: colors.primary2 },
  heading: { fontSize: 19, fontWeight: '800', color: colors.text, marginTop: 21, marginBottom: 12 },
  card: { borderRadius: 18, padding: 16, marginBottom: 10, gap: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, lineHeight: 21, color: colors.text2 },
  gold: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.goldSoft },
  aqua: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.primary2 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkText: { flex: 1, color: colors.primary2, fontSize: 15, fontWeight: '700' },
  level: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 11, alignItems: 'center', gap: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  levelNo: { flexGrow: 1, fontSize: 15, color: colors.text, fontWeight: '600' },
  requirement: { fontSize: 15, color: colors.text2, fontVariant: ['tabular-nums'] },
});
