import { MembershipDecorations } from '../components/MembershipDecorations';
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import {
ArrowLeft,
ArrowRight,
Check,
LockKeyhole,
Play,
Shield,
Sparkles,
X
} from "lucide-react-native";
import { useCallback,useEffect,useRef,useState } from "react";
import {
ActivityIndicator,
Alert,
Modal,
Pressable,
RefreshControl,
ScrollView,
StyleSheet,
Text,
View,
useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CosmeticPreview } from "../components/CosmeticPreview";
import { MembershipBenefits } from "../components/MembershipBenefits";
import {
MembershipKind,
membershipTitle,
membershipTone,
ROMAN,
TierEmblem
} from "../components/TierEmblem";
import { nobilityRank } from "../components/nobilityRanks";
import { useAuth } from "../context/AuthContext";
import { setEquippedStyle } from "../services/customization";
import { supabase } from "../services/supabase";

type Tier = { tier: number; name: string; required_points: number };
type Cosmetic = {
  id: string;
  sku: string;
  name: string;
  type: string;
  description: string;
  duration_days: number | null;
  active: boolean;
};
type Reward = { tier: number; cosmetic_id: string; cosmetics: Cosmetic };
type Owned = {
  cosmetic_id: string;
  equipped: boolean;
  expires_at: string | null;
};
type Navigation = {
  goBack: () => void;
  navigate: (screen: any, params?: any) => void;
};


export function MembershipScreen({
  kind,
  navigation,
}: {
  kind: MembershipKind;
  navigation: Navigation;
}) {
  const { profile, vip, aristocracy } = useAuth(),
    insets = useSafeAreaInsets();
  const [tiers, setTiers] = useState<Tier[]>([]),
    [rewards, setRewards] = useState<Reward[]>([]),
    [owned, setOwned] = useState<Owned[]>([]),
    [selected, setSelected] = useState(1),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [rewardError, setRewardError] = useState(""),
    [busy, setBusy] = useState<string | null>(null),
    [preview, setPreview] = useState<Cosmetic | null>(null);
  const [collectionType,setCollectionType]=useState('all'),[earlier,setEarlier]=useState(false);
  const tierRail = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (!loading) tierRail.current?.scrollTo({ x: Math.max(0, (selected - 1) * 96 - (width - 88) / 2 + 20), animated: false });
  }, [selected, loading, width]);
  const request = useRef(0),
    selectedOnce = useRef(false),
    pending = useRef(false);
  const owner = profile?.role === "owner",
    status = kind === "vip" ? vip : aristocracy;
  const current = owner ? 8 : Math.min(8, Number(status?.tier) || 0),
    points = Number(status?.lifetime_points) || 0;
  const load = useCallback(async () => {
    const ticket = ++request.current;
    setLoading(true);
    setError("");
    setRewardError("");
    try {
      const [ts, rs, os] = await Promise.all([
        supabase
          .from(kind === "vip" ? "vip_tiers" : "aristocracy_tiers")
          .select("tier,name,required_points")
          .order("tier"),
        supabase
          .from("membership_cosmetics")
          .select(
            "tier,cosmetic_id,cosmetics(id,sku,name,type,description,duration_days,active)",
          )
          .eq("kind", kind)
          .order("tier"),
        supabase
          .from("user_cosmetics")
          .select("cosmetic_id,equipped,expires_at")
          .eq("user_id", profile?.id ?? ""),
      ]);
      if (ticket !== request.current) return;
      if (ts.error) throw ts.error;
      setTiers(ts.data ?? []);
      if (!selectedOnce.current) {
        setSelected(current || 1);
        selectedOnce.current = true;
      }
      if (rs.error) {
        setRewards([]);
        setRewardError(
          "Your reward collection could not load. Pull down to retry.",
        );
      } else
        setRewards(
          (rs.data ?? [])
            .map((r: any) => ({
              ...r,
              cosmetics: Array.isArray(r.cosmetics)
                ? r.cosmetics[0]
                : r.cosmetics,
            }))
            .filter((r) => r.cosmetics?.active),
        );
      if (os.error) {
        setRewardError(
          "Your owned rewards could not load. Pull down to retry.",
        );
      } else setOwned(os.data ?? []);
    } catch (e: any) {
      if (ticket === request.current)
        setError(e.message || "Membership details could not load.");
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }, [kind, profile?.id, current]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load]),
  );
  const tier = tiers.find((t) => t.tier === selected),
    tone = membershipTone(kind, selected),
    eligible = owner || current >= selected,
    visible = rewards.filter((r) => (earlier?r.tier<=selected:r.tier===selected)&&(collectionType==='all'||r.cosmetics.type===collectionType)).sort((a, b) => b.tier - a.tier);
  const next = tiers.find((t) => t.tier > current),
    previous =
      Number(tiers.find((t) => t.tier === current)?.required_points) || 0;
  const progress = next
    ? Math.max(
        0,
        Math.min(
          1,
          (points - previous) / (Number(next.required_points) - previous),
        ),
      )
    : 1;
  async function claim(reward: Reward) {
    if (pending.current || rewardError) return;
    pending.current = true;
    setBusy(reward.cosmetic_id);
    try {
      const own = owned.find(
        (o) =>
          o.cosmetic_id === reward.cosmetic_id &&
          (!o.expires_at || new Date(o.expires_at).getTime() > Date.now()),
      );
      if (own)
        await setEquippedStyle(
          "cosmetic",
          reward.cosmetic_id,
          own.equipped ? "unequip" : "equip",
        );
      else {
        const { error: failure } = await supabase.rpc(
          "claim_membership_cosmetic",
          { p_kind: kind, p_item: reward.cosmetic_id },
        );
        if (failure) throw failure;
      }
      await load();
    } catch (e: any) {
      Alert.alert("Reward unavailable", e.message || "Please try again.");
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }
  return (
    <View style={s.root}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={loading && tiers.length > 0}
            onRefresh={() => void load()}
            tintColor={tone}
          />
        }
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 24,
        }}
      >
        <View style={[s.header, { paddingTop: insets.top + 10 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => navigation.goBack()}
            style={s.back}
          >
            <ArrowLeft size={22} color="#F5EDFA" />
          </Pressable>
          <Text style={s.headerTitle}>
            {kind === "vip" ? "Snugglee VIP" : "Nobility & Aristocracy"}
          </Text>
          <Pressable
            onPress={() => navigation.navigate("Progression")}
            style={s.back}
          >
            <Text style={s.rules}>Rules</Text>
          </Pressable>
        </View>
        <View style={s.intro}>
          <Text style={s.kicker}>
            {kind === "vip" ? "THE INNER CIRCLE" : "SNUGGLEE NOBILITY"}
          </Text>
          <Text style={s.title}>
            {kind === "vip" ? "Your signature collection." : "Earn your title."}
          </Text>
          <Text style={s.introText}>
            {kind === "vip"
              ? "Your signature look, in every room."
              : "Start at Knight and rise through Aristocracy by sending gifts."}
          </Text>
        </View>
        {loading && !tiers.length ? (
          <View style={s.empty}>
            <ActivityIndicator color={tone} />
            <Text style={s.muted}>Loading your membership…</Text>
          </View>
        ) : error ? (
          <View style={s.empty}>
            <Text style={s.error}>{error}</Text>
            <Pressable onPress={() => void load()} style={s.back}>
              <Text style={s.link}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <ScrollView
              ref={tierRail}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.tierRail}
            >
              {tiers.map((t) => (
                <Pressable
                  key={t.tier}
                  accessibilityRole="tab"
                  accessibilityLabel={`${membershipTitle(kind, t.tier, t.name)}. ${Number(t.required_points).toLocaleString()} points.`}
                  accessibilityState={{ selected: selected === t.tier }}
                  onPress={() => setSelected(t.tier)}
                  style={[
                    s.tierTab,
                    selected === t.tier && {
                      backgroundColor: membershipTone(kind, t.tier) + "15",
                      borderColor: membershipTone(kind, t.tier) + "88",
                    },
                  ]}
                >
                  <TierEmblem kind={kind} tier={t.tier} size={64} />
                  <Text
                    style={[
                      s.tierLabel,
                      selected === t.tier && { color: membershipTone(kind, t.tier) },
                    ]}
                  >
                    {membershipTitle(kind, t.tier, t.name)}
                  </Text>
                  {current === t.tier ? <View style={s.currentDot} /> : null}
                </Pressable>
              ))}
            </ScrollView>
            {tier ? (
              <LinearGradient
                colors={kind === "vip" ? ["#43305C", "#231B35", "#171321"] : [nobilityRank(selected)?.dark ?? "#4D382C", "#231A2B", "#18131F"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[s.hero, { borderColor: tone + "66" }]}
              >
                <View style={s.between}>
                  <Text style={[s.collection, { color: tone }]}>
                    {kind === "vip" ? "VIP COLLECTION" : selected <= 5 ? "NOBILITY COLLECTION" : "ARISTOCRACY COLLECTION"}{" "}
                    / {String(selected).padStart(2, "0")}
                  </Text>
                  <View style={[s.status, { borderColor: tone + "50" }]}>
                    {eligible ? (
                      <Check size={11} color={tone} />
                    ) : (
                      <LockKeyhole size={11} color={tone} />
                    )}
                    <Text style={[s.statusText, { color: tone }]}>
                      {eligible ? "Unlocked" : "Discover"}
                    </Text>
                  </View>
                </View>
                <View style={s.heroBody}>
                  <TierEmblem kind={kind} tier={selected} size={112} />
                  <View style={{ flex: 1 }}>
                    <Text style={[s.heroName, { color: tone }]}>
                      {membershipTitle(kind, selected, tier.name)}
                    </Text>
                    <Text style={s.heroCaption}>
                      {kind === "vip"
                        ? selected === 8 ? "Champagne gold. An amethyst heart." : "A signature worth showing."
                        : selected === 8 ? "The Sovereign signature. Made to be seen." : "Your support, beautifully recognised."}
                    </Text>
                    <Text style={s.threshold}>
                      {Number(tier.required_points).toLocaleString()} coins {kind === "vip" ? "purchased" : "gifted"}
                    </Text>
                  </View>
                </View>
                <View style={s.heroBottom}>
                  <Text style={s.heroFoot}>
                    Cumulative unlock requirement · No extra unlock fee
                  </Text>
                  <Text style={{ color: tone, fontSize: 20 }}>✦</Text>
                </View>
              </LinearGradient>
            ) : null}
            <View style={s.progressCard}>
              <View style={s.between}>
                <Text style={s.progressTitle}>
                  {owner
                    ? "Founder access"
                    : current
                      ? membershipTitle(kind, current, status?.name)
                      : "Your journey starts here"}
                </Text>
                <Text style={s.points}>
                  {owner ? "All tiers" : points.toLocaleString() + " pts"}
                </Text>
              </View>
              <View style={s.track}>
                <View
                  style={[
                    s.fill,
                    {
                      width: `${owner ? 100 : progress * 100}%`,
                      backgroundColor: tone,
                    },
                  ]}
                />
              </View>
              <Text style={s.muted}>
                {owner
                  ? "All collections are available to your owner account."
                  : next
                    ? `${Math.max(0, Number(next.required_points) - points).toLocaleString()} points to ${next.name}`
                    : "You have reached the highest tier."}
              </Text>
            </View>

            <View style={s.section}>
              <Text style={s.sectionTitle}>The {tier?.name || "tier"} collection</Text>
              <Text style={s.sectionSub}>
                Explore rewards introduced at this tier. Include earlier tiers to browse everything you can unlock.
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal:20,gap:8,paddingBottom:12}}>
              {[['all','All styles'],['frame','Frames'],['entrance','Entrances & vehicles'],['chat_bubble','Chat'],['mic_skin','Mic'],['profile_theme','Themes']].map(([value,label])=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:collectionType===value}} onPress={()=>setCollectionType(value)} style={{minHeight:48,borderRadius:18,paddingHorizontal:16,justifyContent:'center',borderWidth:1,borderColor:collectionType===value?tone:'#493851',backgroundColor:collectionType===value?'#45314F':'#201829'}}><Text style={{color:'#E8D6F5',fontSize:13}}>{label}</Text></Pressable>)}
            </ScrollView>
            <Pressable accessibilityRole="checkbox" accessibilityState={{checked:earlier}} onPress={()=>setEarlier(v=>!v)} style={{minHeight:48,paddingHorizontal:22,flexDirection:'row',alignItems:'center',gap:10}}>{earlier?<Check size={18} color={tone}/>:<View style={{width:18,height:18,borderWidth:1,borderColor:'#AA8DBC',borderRadius:5}}/>}<Text style={{color:'#D8C4E4',fontSize:13}}>Include earlier tiers</Text></Pressable>
            {rewardError ? (
              <Text style={[s.error, { paddingHorizontal: 20 }]}>
                {rewardError}
              </Text>
            ) : visible.length ? (
              visible.map((reward) => {
                const c = reward.cosmetics;
                const o = owned.find(
                  (x) =>
                    x.cosmetic_id === c.id &&
                    (!x.expires_at ||
                      new Date(x.expires_at).getTime() > Date.now()),
                );
                const unlocked = owner || current >= reward.tier;
                return (
                  <View key={c.id} style={s.reward}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Preview ${c.name}`}
                      onPress={() => setPreview(c)}
                      style={[
                        s.rewardIcon,
                        {
                          backgroundColor: membershipTone(kind, reward.tier) + "15",
                        },
                      ]}
                    >
                      <CosmeticPreview item={c} name={profile?.display_name || "You"} uri={profile?.avatar_url} thumbnail/>
                      <Play
                        size={10}
                        color="#D1C2E0"
                        style={{ position: "absolute", bottom: 7, right: 7 }}
                      />
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={s.rewardName}>{c.name}</Text>
                      <Text style={s.rewardMeta}>
                        {c.type.replaceAll("_", " ")} · Tier{" "}
                        {ROMAN[reward.tier - 1]}
                      </Text>
                      <Text style={s.duration}>
                        {o?.expires_at
                          ? `Until ${new Date(o.expires_at).toLocaleDateString()}`
                          : c.duration_days
                            ? `${c.duration_days}-day access per claim`
                            : "No fixed expiry"}
                        {kind === "vip" && !o?.expires_at ? " · Limited by VIP expiry" : ""}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${o?.equipped ? "Unequip" : o ? "Equip" : unlocked ? "Claim" : "Locked"} ${c.name}`}
                      disabled={
                        !unlocked || Boolean(busy) || Boolean(rewardError)
                      }
                      onPress={() => void claim(reward)}
                      style={[
                        s.claim,
                        (!unlocked || busy) && { opacity: 0.45 },
                        o?.equipped && { backgroundColor: "#32443A" },
                      ]}
                    >
                      {busy === c.id ? (
                        <ActivityIndicator size="small" color="#E5CFB2" />
                      ) : (
                        <Text style={s.claimText}>
                          {o?.equipped
                            ? "Equipped ✓"
                            : o
                              ? "Equip"
                              : unlocked
                                ? "Claim"
                                : "Locked"}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              })
            ) : (
              <View style={s.emptyReward}>
                <Sparkles size={22} color={tone} />
                <Text style={s.featureText}>
                  No new styles in this category at this tier. Try another category or include earlier tiers.
                </Text>
              </View>
            )}
            <MembershipDecorations kind={kind} selected={selected} current={current} owner={owner}/>
            <MembershipBenefits kind={kind} tiers={tiers} rewards={rewards} selected={selected} current={current} onSelect={setSelected}/>
            <View style={s.note}>
              <Shield size={18} color="#A995C3" />
              <Text style={s.noteText}>
                {kind === "vip"
                  ? "VIP grows through eligible paid recharge points or an active store subscription. Subscription rewards end no later than the membership expiry."
                  : "Each eligible non-system coin spent on gifts earns one prestige point. Hearts are free reactions and do not add prestige points."}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate(kind === "vip" ? "Recharge" : "Main")
              }
              style={s.primary}
            >
              <Text style={s.primaryText}>
                {kind === "vip" ? "Explore coins & VIP" : "Find a live room"}
              </Text>
              <ArrowRight size={18} color="#352536" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate("Cosmetics")}
              style={s.bagLink}
            >
              <Text style={s.link}>Open My Bag →</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      <Modal
        visible={Boolean(preview)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={s.previewBackdrop}>
          <ScrollView style={s.previewCard} contentContainerStyle={{ padding: 18 }}>
            <View style={s.between}>
              <Text style={s.sectionTitle}>{preview?.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close preview"
                onPress={() => setPreview(null)}
                style={s.back}
              >
                <X size={22} color="#FFF4E5" />
              </Pressable>
            </View>
            <View style={s.previewStage}>
              {preview ? <CosmeticPreview key={preview.id} item={preview} name={profile?.display_name || "You"} uri={profile?.avatar_url}/> : null}
            </View>
            <Text style={s.featureText}>{preview?.description}</Text>
            <Text style={s.previewHint}>
              Preview only · Your equipped style stays as it is
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#11101C" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  back: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { color: "#ECE4F1", fontSize: 15, fontWeight: "700" },
  rules: { color: "#C7B3DC", fontSize: 12 },
  intro: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 2 },
  kicker: {
    color: "#B4A0CB",
    fontSize: 10,
    letterSpacing: 2.4,
    fontWeight: "800",
  },
  title: {
    color: "#FFF4E7",
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -1.2,
    marginTop: 10,
  },
  introText: {
    color: "#CFC0DD",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    maxWidth: 340,
  },
  tierRail: { gap: 8, paddingHorizontal: 20, paddingVertical: 16 },
  tierTab: {
    width: 88,
    padding: 5,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
  },
  tierLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#AA9DB8",
    marginTop: 1,
  },
  currentDot: {
    width: 4,
    height: 4,
    borderRadius: 3,
    backgroundColor: "#E6D2B8",
    marginTop: 5,
  },
  hero: {
    marginHorizontal: 20,
    borderWidth: 1,
    borderRadius: 26,
    padding: 16,
    overflow: "hidden",
  },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  collection: { fontSize: 10, letterSpacing: 1, fontWeight: "800" },
  status: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
  },
  statusText: { fontSize: 11, fontWeight: "700" },
  heroBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
    marginLeft: -10,
  },
  heroName: { fontSize: 28, fontWeight: "800", letterSpacing: -0.6 },
  heroCaption: { color: "#C4B9D1", fontSize: 12, lineHeight: 18, marginTop: 7 },
  threshold: { color: "#F0E0C5", fontSize: 13, fontWeight: "700", lineHeight: 19, marginTop: 10 },
  heroBottom: {
    borderTopWidth: 1,
    borderTopColor: "#C7B19620",
    marginTop: 9,
    paddingTop: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroFoot: { fontSize: 12, lineHeight: 18, color: "#BBAAC9", flex: 1 },
  progressCard: {
    margin: 20,
    padding: 16,
    borderRadius: 19,
    backgroundColor: "#201B2B",
    borderWidth: 1,
    borderColor: "#332B42",
  },
  progressTitle: {
    color: "#E9DEEF",
    fontSize: 13,
    fontWeight: "700",
    flexShrink: 1,
  },
  points: { color: "#DBC2A5", fontSize: 11, fontWeight: "700" },
  track: {
    height: 5,
    borderRadius: 5,
    backgroundColor: "#3D3047",
    marginVertical: 12,
    overflow: "hidden",
  },
  fill: { height: 5, borderRadius: 5 },
  muted: { color: "#AC9DBB", fontSize: 11, lineHeight: 17 },
  section: { paddingHorizontal: 22, marginTop: 10, marginBottom: 14 },
  sectionTitle: {
    color: "#F5EAF9",
    fontSize: 19,
    fontWeight: "800",
    flexShrink: 1,
  },
  sectionSub: { fontSize: 12, lineHeight: 18, color: "#AD9CBC", marginTop: 5 },
  identityGrid: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    marginBottom: 18,
  },
  identityCard: {
    flex: 1,
    padding: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#382C45",
    backgroundColor: "#1C1728",
  },
  namePreview: { fontSize: 15, fontWeight: "800", minHeight: 32 },
  featureTitle: {
    color: "#EFDFEF",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 13,
  },
  featureText: { color: "#B5A4C6", fontSize: 12, lineHeight: 19 },
  reward: {
    marginHorizontal: 20,
    marginBottom: 9,
    borderRadius: 19,
    backgroundColor: "#1E192A",
    flexWrap: "wrap",
    borderWidth: 1,
    borderColor: "#33283F",
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: 12,
  },
  rewardIcon: {
    width: 72,
    height: 78,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  rewardName: { color: "#F4E7F2", fontSize: 16, fontWeight: "700" },
  rewardMeta: {
    color: "#BCACC9",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
    textTransform: "capitalize",
  },
  duration: { color: "#C0ABCF", fontSize: 12, lineHeight: 18 },
  claim: {
    paddingHorizontal: 11,
    minHeight: 48,
    width: "100%",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#866785",
    backgroundColor: "#463146",
    alignItems: "center",
    justifyContent: "center",
  },
  claimText: { color: "#FBE5EE", fontSize: 13, fontWeight: "800" },
  note: { margin: 20, flexDirection: "row", gap: 10 },
  noteText: { flex: 1, color: "#AD9DBD", fontSize: 12, lineHeight: 20 },
  primary: {
    marginHorizontal: 20,
    backgroundColor: "#F1D1A0",
    padding: 17,
    borderRadius: 18,
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryText: { color: "#38273A", fontWeight: "800", fontSize: 14 },
  bagLink: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  link: { color: "#C4A6E3", fontSize: 13, fontWeight: "700" },
  empty: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  emptyReward: {
    padding: 22,
    marginHorizontal: 20,
    borderRadius: 19,
    backgroundColor: "#211A2C",
    gap: 10,
  },
  error: { color: "#FFB9CA", fontSize: 13, lineHeight: 19 },
  previewBackdrop: {
    flex: 1,
    backgroundColor: "#080511DD",
    justifyContent: "center",
    padding: 20,
  },
  previewCard: {
    flexGrow: 0,
    maxHeight: "88%",
    borderRadius: 26,
    backgroundColor: "#20172C",
    borderWidth: 1,
    borderColor: "#513C65",
  },
  previewStage: {
    height: 225,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginVertical: 12,
  },
  chatPreview: {
    backgroundColor: "#553951",
    borderColor: "#D5A7C2",
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
  },
  previewHint: { fontSize: 12, color: "#C0A8D4", marginTop: 16 },
});
