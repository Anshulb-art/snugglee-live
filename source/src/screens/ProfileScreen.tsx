import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import * as Application from "expo-application";
import { LinearGradient } from "expo-linear-gradient";
import {
  useMemberDecorations,
  decorationImage,
} from "../services/memberDecorations";
import {
  ProfileDecoration,
  IdentityRibbon,
} from "../components/MemberDecorationArt";
import { useFocusEffect, useIsFocused, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import {
  BadgeCheck,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Edit3,
  Gamepad2,
  Languages,
  LifeBuoy,
  LogOut,
  Medal,
  PackageOpen,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  UserRoundPlus,
} from "lucide-react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "../components/Avatar";
import { OfficialTag, isOfficialIdentity } from "../components/OfficialTag";
import { LevelBadge } from "../components/LevelBadge";
import { PhotoLightbox } from "../components/PhotoLightbox";
import { BadgeCrest } from "../components/BadgeCrest";
import { ProfileBadgeShelf, type OwnedCrest } from "../components/ProfileBadgeShelf";
import {
  AnimatedSeatFrame,
  resolveFrameVariant,
} from "../components/PremiumMotion";
import { ProfileCover } from "../components/ProfileCover";
import { MembershipBadge, membershipTitle, TierEmblem } from "../components/TierEmblem";
import { useAuth } from "../context/AuthContext";
import { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { captureProfileRequest } from "../services/profileRequests";
import { ProfileTheme, ProfileSection, ProfileStats } from "../components/ProfilePresentation";
import { ProfileHighlights, SectionLink } from "../components/ProfileHighlights";
import { CosmeticPreview } from "../components/CosmeticPreview";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { Gem, Diamond, Eye, ArrowUpRight } from "lucide-react-native";
import { useUnreadSummary } from "../hooks/useUnreadSummary";
type EquippedStyle = {
  id: string;
  type: string;
  sku: string;
  name: string;
};
export function ProfileScreen() {
  const { colors: palette, dark, profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [refreshing, setRefreshing] = useState(false);
  const unread = useUnreadSummary();
  const {
    profile,
    wallet,
    levels,
    socialStats,
    vip,
    aristocracy,
    signOut,
    refreshAccount,
  } = useAuth();
  const decorations = useMemberDecorations([profile?.id]);
  const identityRequest = useRef(0);
  const [styles, setStyles] = useState<EquippedStyle[]>([]);
  const [identityError, setIdentityError] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<{ owner: string; kind: "avatar" | "cover" } | null>(null);
  const photo = selectedPhoto?.owner === profile?.id ? selectedPhoto?.kind : null;
  const setPhoto = (kind: "avatar" | "cover" | null) => setSelectedPhoto(kind && profile ? { owner: profile.id, kind } : null);
  useEffect(() => { setSelectedPhoto(null); }, [profile?.id, focused]);
  const [badgeState, setBadgeState] = useState<{ owner: string; badges: OwnedCrest[] } | null>(null);
  const ownedBadges = badgeState && badgeState.owner === profile?.id ? badgeState.badges : [];
  const featuredBadge = ownedBadges.find(b => b.equipped);
  const loadIdentity = useCallback(async () => {
    const ticket = ++identityRequest.current;
    if (!profile) {
      setStyles([]);
      setBadgeState(null);
      setIdentityError(false);
      return;
    }
    try {
      const [
        { data: cosmetics, error: cosmeticError },
        { data: badges, error: badgeError },
      ] = await Promise.all([
        supabase
          .from("user_cosmetics")
          .select("cosmetic_id,equipped,expires_at,cosmetics(id,type,sku,name)")
          .eq("user_id", profile.id)
          .eq("equipped", true),
        supabase
          .from("user_badges")
          .select("badge_id,equipped,badge_catalog!inner(name,artwork_key,description,active)")
          .eq("user_id", profile.id)
          .eq("badge_catalog.active", true)
          .order("acquired_at", { ascending: false }),
      ].map((request) => captureProfileRequest<any>(request)));
      if (ticket !== identityRequest.current) return;
      setIdentityError(Boolean(cosmeticError || badgeError));
      const equipped: EquippedStyle[] = [];
      for (const row of (cosmetics || []) as any[]) {
        const c = Array.isArray(row.cosmetics)
          ? row.cosmetics[0]
          : row.cosmetics;
        if (
          c &&
          (!row.expires_at || new Date(row.expires_at).getTime() > Date.now())
        )
          equipped.push(c as EquippedStyle);
      }
      setStyles(equipped);
      const eligible: OwnedCrest[] = [];
      for (const row of badgeError ? [] : badges ?? []) {
        const b = Array.isArray(row.badge_catalog) ? row.badge_catalog[0] : row.badge_catalog;
        if (!b?.active || !b.artwork_key || !row.badge_id) continue;
        if (b.artwork_key === "verified" && b.name === "Verified" && !profile.verified) continue;
        eligible.push({ id:row.badge_id, name:b.name, description:b.description, artwork_key:b.artwork_key, equipped:row.equipped === true });
      }
      setBadgeState({owner:profile.id, badges:eligible});
    } catch {
      if (ticket === identityRequest.current) {
        setIdentityError(true);
        setStyles([]);
        setBadgeState(null);
      }
    }
  }, [profile?.id, profile?.verified]);
  // Refetch every time Profile becomes visible so Equip/Unequip changes appear immediately.
  useFocusEffect(
    useCallback(() => {
      void loadIdentity();
      void refreshAccount().catch((e) =>
        console.warn("Profile refresh failed:", e?.message),
      );
      return () => {
        identityRequest.current++;
      };
    }, [loadIdentity, refreshAccount]),
  );
  if (!profile) return null;
  const decor = decorations.forUser(profile.id);
  const visibleCover = decorationImage(decor.find(r => r.membership_decorations.category === "custom_theme")) || profile.cover_url;
  const alias = decor.find(r => r.membership_decorations.category === "custom_id")?.settings.alias;
  const banner = decor.find(r => r.membership_decorations.category === "exclusive_banner");
  const owner = profile.role === "owner";
  const privileged = ["owner", "super_admin", "admin", "moderator"].includes(profile.role);
  const frame = styles.find(item => item.type === "frame");
  const entrance = styles.find(item => item.type === "entrance");
  const micSkin = styles.find(item => item.type === "mic_skin");
  const bubble = styles.find(item => item.type === "chat_bubble");
  const visibleGender = profile.show_gender && profile.gender && !["prefer_not_to_say", "hidden"].includes(profile.gender) ? profile.gender.replace(/_/g, " ") : null;
  const avatar = <Avatar name={profile.display_name} uri={profile.avatar_url} size={88} verified={profile.verified} role={profile.role} />;
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await Promise.all([loadIdentity(), refreshAccount()]); }
    catch { setIdentityError(true); }
    finally { setRefreshing(false); }
  };
  const utilityItems = [
    { icon: <BarChart3 size={19} color={p.gold} />, title: "Levels & points", route: "Progression" },
    { icon: <Gamepad2 size={19} color={p.accent} />, title: "Games", route: "Games" },
    { icon: <Bell size={19} color={p.muted} />, title: "Notifications", route: "Notifications" },
    { icon: <CalendarDays size={19} color={p.muted} />, title: "Live events", route: "Events" },
    { icon: <UserRoundPlus size={19} color={p.muted} />, title: "Invite friends", route: "Referral" },
    { icon: <BadgeCheck size={19} color={p.accent} />, title: "Verification", route: "Verification" },
    { icon: <Languages size={19} color={p.muted} />, title: "Language, translation & privacy", route: "Settings" },
    { icon: <LifeBuoy size={19} color={p.muted} />, title: "Help & support", route: "HelpCenter" },
    { icon: <BookOpen size={19} color={p.muted} />, title: "Community guidelines", route: "CommunityGuidelines" },
  ] as const;
  return <ProfileTheme.Provider value={p}>
    <View style={[s.root, { paddingTop: insets.top }]}>
      {focused ? <StatusBar style={dark ? "light":"dark"} /> : null}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh().catch(() => setIdentityError(true))} tintColor={p.accent} />}>
        <View style={s.cover}>
          {profile.cover_url ? <ProfileCover uri={profile.cover_url} /> : (
            <Image
              accessible={false}
              source={require("../../assets/room-scenes/moon-garden.png")}
              style={s.garden}
              resizeMode="cover"
            />
          )}
          <ProfileDecoration rows={decor} name={profile.display_name} />
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(20,14,47,.80)", "rgba(20,14,47,.45)", "rgba(20,14,47,0)"]}
            style={StyleSheet.absoluteFill}
          />
          {visibleCover ? <Pressable accessibilityRole="button" accessibilityLabel="View cover photo" onPress={() => setPhoto("cover")} style={StyleSheet.absoluteFill} /> : null}
          <View style={s.toolbar} pointerEvents="box-none">
            <Text accessibilityRole="header" style={s.toolbarTitle}>Profile</Text>
            <View style={s.toolbarActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="View your public profile" onPress={() => nav.navigate("MemberProfile", { userId: profile.id })} style={s.iconButton}><Eye size={19} color={p.surface} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Profile settings" onPress={() => nav.navigate("Settings")} style={s.iconButton}><Settings size={19} color={p.surface} /></Pressable>
            </View>
          </View>
        </View>
        <View style={s.identity} pointerEvents="box-none">
          <View pointerEvents="none" style={s.portraitBackdrop} />
          <View style={s.identityHeader} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={profile.avatar_url ? "View profile photo" : "Add profile photo"}
              onPress={() => profile.avatar_url ? setPhoto("avatar") : nav.navigate("EditProfile")}
              style={s.avatarWrap}
            >
              {frame ? <AnimatedSeatFrame variant={resolveFrameVariant(frame.sku, frame.name)} size={88} speaking={false}>{avatar}</AnimatedSeatFrame> : avatar}
            </Pressable>
            <View style={s.actions} pointerEvents="box-none">
              <Pressable accessibilityRole="button" onPress={() => nav.navigate("EditProfile")} style={s.edit}>
                <Edit3 size={16} color={p.surface} />
                <Text style={s.editText}>Edit profile</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={unread.bagUnread > 0 ? `My Bag, ${unread.bagUnread} new items` : "My Bag"}
                onPress={() => nav.navigate("Cosmetics")}
                style={s.secondary}
              >
                <PackageOpen size={17} color={p.accent} />
                <Text style={s.secondaryText}>My Bag</Text>
                {unread.bagUnread > 0 ? <View style={s.unreadDot} /> : null}
              </Pressable>
            </View>
          </View>
          <View style={s.details}>
            <View style={s.nameRow}>
              <Text accessibilityRole="header" style={s.name}>{profile.display_name}</Text>
              {isOfficialIdentity(profile) ? <OfficialTag /> : null}
            </View>
            <View style={s.metaRow}>
              <Text style={s.handle}>@{profile.username}</Text>
              <Text selectable style={s.handle}>ID {profile.public_id}</Text>
              {alias ? <Text style={s.alias}>#{alias}</Text> : null}
              {profile.country_code ? <Text style={s.demographic}>{profile.country_code}</Text> : null}
              {visibleGender ? <Text style={s.demographic}>{visibleGender}</Text> : null}
            </View>
            {profile.bio ? <Text style={s.bio}>{profile.bio}</Text> : null}
          </View>
          <ProfileStats items={[
            { label: "Following", value: socialStats?.following_count ?? 0, onPress: () => nav.navigate("SocialList", { kind: "following" }) },
            { label: "Fans", value: socialStats?.followers_count ?? 0, onPress: () => nav.navigate("SocialList", { kind: "followers" }) },
            { label: "Friends", value: socialStats?.friends_count ?? 0, onPress: () => nav.navigate("SocialList", { kind: "friends" }) },
            { label: "Visitors", value: socialStats?.visitors_count ?? 0, onPress: () => nav.navigate("SocialList", { kind: "visitors" }) },
          ]} />
          <View style={s.rewards}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Levels and points, user level ${levels?.user_level ?? 1}, host level ${levels?.host_level ?? 1}, gifter level ${levels?.gifter_level ?? 1}`}
              onPress={() => nav.navigate("Progression")}
              style={s.levels}
            >
              <Text style={s.levelsTitle}>Levels</Text>
              <LevelBadge track="USER" level={levels?.user_level ?? 1} />
              <LevelBadge track="HOST" level={levels?.host_level ?? 1} />
              <LevelBadge track="GIFTER" level={levels?.gifter_level ?? 1} />
              <ChevronRight size={17} color={p.subtle} />
            </Pressable>
            {(owner || vip?.tier || aristocracy?.tier || featuredBadge) ? <View style={s.memberships}>
              {owner || vip?.tier ? <MembershipBadge appearance={dark?"dark":"light"} kind="vip" tier={owner ? 8 : Number(vip?.tier)} name={owner ? "VIP VIII" : vip?.name ?? undefined} /> : null}
              {owner || aristocracy?.tier ? <MembershipBadge appearance={dark?"dark":"light"} kind="aristocracy" tier={owner ? 8 : Number(aristocracy?.tier)} name={owner ? "Sovereign" : aristocracy?.name ?? undefined} /> : null}
              {featuredBadge ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${featuredBadge.name} badge`} onPress={() => nav.navigate("Badges")} style={s.featuredBadge}>
                <BadgeCrest name={featuredBadge.name} artworkKey={featuredBadge.artwork_key} size={26} /><Text style={s.featuredBadgeText}>{featuredBadge.name}</Text>
              </Pressable> : null}
            </View> : null}
          </View>
        </View>
        {identityError ? <Pressable accessibilityRole="button" accessibilityLabel="Retry collection" onPress={() => void loadIdentity()} style={s.retry}><Text style={s.muted}>Your collection couldn’t refresh. Tap to retry.</Text></Pressable> : null}
        {banner ? <View style={s.banner}><IdentityRibbon item={banner.membership_decorations} name={profile.display_name} /></View> : null}
        <ProfileSection title="Wallet" accessory={<SectionLink label="Manage" onPress={() => nav.navigate("Wallet")} />}>
          <View style={s.wallet}>
            <WalletUnit tint={dark?"#3B3022":"#FFF4DF"} title="Coins" value={profile.unlimited_system_spend ? "∞" : Number(wallet?.coins ?? 0).toLocaleString()} icon={<SnuggleeCoin size={25} />} onPress={() => nav.navigate("Wallet")} />
            {Number(wallet?.diamonds ?? 0) > 0 ? (
              <WalletUnit tint={dark?"#1D3149":"#EDF4FF"} title="Diamonds" value={Number(wallet?.diamonds ?? 0).toLocaleString()} icon={<Diamond size={23} color={dark?"#AAD3FF":"#3064A5"} />} onPress={() => nav.navigate("Payout")} />
            ) : null}
            <WalletUnit tint={palette.lilac} title="Crystals" value={Number(wallet?.crystals ?? 0).toLocaleString()} icon={<Gem size={24} color={p.accent} />} onPress={() => nav.navigate("CrystalCenter")} />
          </View>
        </ProfileSection>
        <ProfileSection title="Room style" accessory={<SectionLink label="Collection" onPress={() => nav.navigate("Cosmetics")} />}>
          <View style={s.signature}>
            <Signature item={frame} name={profile.display_name} uri={profile.avatar_url} type="frame" fallback="Classic frame" onPress={() => nav.navigate("Cosmetics")} />
            <Signature item={entrance} name={profile.display_name} uri={profile.avatar_url} type="entrance" fallback="Choose an entrance" onPress={() => nav.navigate("Cosmetics")} />
          </View>
          <View style={s.equippedFooter}><Text style={s.equippedMeta}>Mic · {micSkin?.name || "Classic"}</Text><Text style={s.equippedMeta}>Chat · {bubble?.name || "Classic"}</Text></View>
        </ProfileSection>
        <ProfileBadgeShelf userId={profile.id} badges={ownedBadges} />
        <ProfileHighlights key={profile.id} userId={profile.id} onGifts={() => nav.navigate("GiftsReceived")} onSupporters={() => nav.navigate("TopGifters")} onPerson={userId => nav.navigate("MemberProfile", { userId })} />
        <ProfileSection title="Memberships">
          <View style={s.membershipCards}>
            <MembershipTile title="VIP" subtitle={owner ? "VIP VIII" : vip?.name || "Discover the benefits"} icon={<TierEmblem kind="vip" tier={owner ? 8 : Number(vip?.tier) || 1} size={42} />} onPress={() => nav.navigate("VIP")} />
            <MembershipTile title="Nobility" subtitle={owner ? "Sovereign" : aristocracy?.tier ? membershipTitle("aristocracy", Number(aristocracy.tier), aristocracy.name) : "Explore Aristocracy"} icon={<TierEmblem kind="aristocracy" tier={owner ? 8 : Number(aristocracy?.tier) || 1} size={42} />} onPress={() => nav.navigate("Aristocracy")} />
          </View>
        </ProfileSection>
        <ProfileSection title="Your space">
          <View style={s.spaces}>
            <Space icon={<Sparkles size={22} color={p.accent} />} title="Moments" detail="Photos & videos" onPress={() => nav.navigate("Moments")} />
            <Space icon={<Medal size={22} color={p.gold} />} title="Badges" detail="Your collection" onPress={() => nav.navigate("Badges")} />
            <Space icon={<AwardIcon />} title="Achievements" detail="Milestones & titles" onPress={() => nav.navigate("Achievements")} />
            <Space icon={<Trophy size={22} color={p.gold} />} title="Rankings" detail="User · Host · Gifter" onPress={() => nav.navigate("Rankings")} />
          </View>
        </ProfileSection>
        <ProfileSection title="Account">
          {utilityItems.map(item => <Menu key={item.route + item.title} icon={item.icon} title={item.title} onPress={() => nav.navigate(item.route)} />)}
          {["owner", "super_admin"].includes(profile.role) ? <Menu icon={<BarChart3 size={19} color={p.gold} />} title={owner ? "Owner analytics" : "Super-admin analytics"} onPress={() => nav.navigate("Analytics")} /> : null}
          {privileged ? <Menu icon={<Shield size={19} color={p.gold} />} title="Admin control center" onPress={() => nav.navigate("Admin")} /> : null}
          <Menu icon={<LogOut size={19} color={p.muted} />} title="Sign out" onPress={() => Alert.alert("Sign out of Snugglee?", "You can sign back in whenever you’re ready.", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", onPress: () => void signOut() }])} />
        </ProfileSection>
        <Text style={s.footer}>SNUGGLEE · {Application.nativeApplicationVersion || "3.9.5"}</Text>
      </ScrollView>
      <PhotoLightbox uri={photo === "avatar" ? profile.avatar_url : photo === "cover" ? visibleCover : null} title={photo === "cover" ? "Cover photo" : "Profile photo"} protectCapture identityKey={`${profile.id}:${photo ?? "closed"}`} onClose={() => setPhoto(null)} />
    </View>
  </ProfileTheme.Provider>;
}
function AwardIcon() {
  const { profile: p } = useAppTheme();
 return <Medal size={22} color={p.accent} />; }
function WalletUnit({ title, value, icon, onPress, tint }: { tint: string; title: string; value: string; icon: React.ReactNode; onPress: () => void }) {
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${value}`} onPress={onPress} style={[s.walletUnit, { backgroundColor: tint }]}>{icon}<Text numberOfLines={1} adjustsFontSizeToFit style={s.walletValue}>{value}</Text><Text style={s.walletLabel}>{title}</Text></Pressable>;
}
function Signature({ item, name, uri, type, fallback, onPress }: { item?: EquippedStyle; name: string; uri: string | null; type: "frame" | "entrance"; fallback: string; onPress: () => void }) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" onPress={onPress} style={s.signatureItem}><View pointerEvents="none" style={s.signatureArt}>{item ? <CosmeticPreview item={item} name={name} uri={uri} artworkOnly thumbnail /> : type === "frame" ? <View style={s.classicFrame}><UserRoundPlus size={26} color={p.muted} /></View> : <Sparkles size={30} color={p.gold} />}</View><Text style={s.signatureType}>{type === "frame" ? "AVATAR FRAME" : "ENTRANCE"}</Text><Text numberOfLines={2} style={s.signatureName}>{item?.name || fallback}</Text><Text style={s.signatureState}>{item ? "Equipped" : "Personalise"}</Text></Pressable>;
}
function MembershipTile({ title, subtitle, icon, onPress }: { title: string; subtitle: string; icon: React.ReactNode; onPress: () => void }) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" onPress={onPress} style={s.membershipTile}>{icon}<Text style={s.membershipTitle}>{title}</Text><Text numberOfLines={2} style={s.membershipSubtitle}>{subtitle}</Text><ArrowUpRight size={15} color={p.subtle} style={s.corner} /></Pressable>;
}
function Space({ icon, title, detail, onPress }: { icon: React.ReactNode; title: string; detail: string; onPress: () => void }) {
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" onPress={onPress} style={s.space}>{icon}<Text style={s.spaceTitle}>{title}</Text><Text style={s.spaceDetail}>{detail}</Text></Pressable>;
}
function Menu({ icon, title, onPress }: { icon: React.ReactNode; title: string; onPress: () => void }) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" onPress={onPress} style={s.menu}>{icon}<Text style={s.menuText}>{title}</Text><ChevronRight size={17} color={p.subtle} /></Pressable>;
}
const buildStyles = ({ colors: palette, profile: p }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: p.bg },
  content: { paddingBottom: 24, width: "100%", maxWidth: 760, alignSelf: "center" },
  cover: { minHeight: 160, paddingBottom: 60, overflow: "hidden", backgroundColor: p.text },
  // Center the lake in the cropped, landscape cover at any screen width.
  garden: {
    position: "absolute", top: "50%", width: "100%", height: undefined,
    aspectRatio: 864 / 1824, transform: [{ translateY: "-68%" }],
  },
  toolbar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingLeft: 20, paddingRight: 14, minHeight: 68, gap: 8,
  },
  toolbarTitle: { color: p.surface, fontSize: 22, fontWeight: "700", letterSpacing: -.55, flexShrink: 1 },
  toolbarActions: { flexDirection: "row", gap: 8 },
  iconButton: {
    width: 44, height: 44, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(26,18,57,.66)", borderRadius: 22,
    borderWidth: 1, borderColor: "rgba(255,255,255,.25)",
  },
  identity: { marginTop: -54, paddingBottom: 10 },
  portraitBackdrop: {
    position: "absolute", left: 0, right: 0, bottom: 0, top: 54, backgroundColor: p.surface,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  identityHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 16 },
  avatarWrap: {
    width: 108, height: 108, alignItems: "center", justifyContent: "center",
    backgroundColor: p.surface, borderRadius: 54,
  },
  actions: {
    flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end",
    alignItems: "center", gap: 8, marginTop: 66,
  },
  edit: {
    backgroundColor: p.accent, minHeight: 44, paddingHorizontal: 12, borderRadius: 22,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%",
  },
  editText: { fontSize: 13, color: p.surface, fontWeight: "700", flexShrink: 1 },
  secondary: {
    minHeight: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: palette.lilac,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%",
  },
  secondaryText: { fontSize: 13, color: p.accent, fontWeight: "700", flexShrink: 1 },
  unreadDot: { position: "absolute", top: 2, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#DA3860" },
  details: { marginHorizontal: 20, marginTop: 10 },
  nameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  name: { color: p.text, fontSize: 27, fontWeight: "800", letterSpacing: -.65, flexShrink: 1 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4, marginTop: 4 },
  handle: { fontSize: 13, color: p.muted, maxWidth: "100%" },
  alias: { color: p.gold, fontSize: 13, maxWidth: "100%" },
  demographic: { color: p.muted, fontSize: 13, textTransform: "capitalize" },
  bio: { fontSize: 15, lineHeight: 22, color: p.text, marginTop: 12 },
  rewards: { paddingHorizontal: 16, marginTop: 6, gap: 8 },
  levels: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minHeight: 44 },
  levelsTitle: { flexGrow: 1, fontSize: 14, fontWeight: "600", color: p.text },
  memberships: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8 },
  featuredBadge: {
    minHeight: 44, paddingHorizontal: 8, gap: 5, borderRadius: 22, backgroundColor: p.soft,
    flexDirection: "row", alignItems: "center", maxWidth: "100%",
  },
  featuredBadgeText: { color: p.text, fontSize: 12, fontWeight: "600", flexShrink: 1 },
  retry: { margin: 16, minHeight: 48, padding: 14, backgroundColor: p.surface, borderRadius: 14 },
  muted: { color: p.muted, fontSize: 13 },
  banner: { marginHorizontal: 16, marginTop: 16 },
  wallet: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  walletUnit: {
    flexGrow: 1, flexBasis: 80, minHeight: 100, borderRadius: 16, paddingHorizontal: 7,
    paddingVertical: 12, justifyContent: "center", alignItems: "center",
  },
  walletValue: {
    fontSize: 20, fontWeight: "700", color: p.text, marginTop: 7,
    fontVariant: ["tabular-nums"], maxWidth: "100%",
  },
  walletLabel: { color: p.muted, fontSize: 12, marginTop: 3, textAlign: "center" },
  signature: { flexDirection: "row", gap: 10 },
  signatureItem: { flex: 1, minWidth: 0, padding: 12, alignItems: "center", borderRadius: 16, backgroundColor: p.soft },
  signatureArt: { height: 108, alignItems: "center", justifyContent: "center", width: "100%", overflow: "hidden" },
  classicFrame: { width: 65, height: 65, borderRadius: 33, borderWidth: 2, borderColor: p.gold, alignItems: "center", justifyContent: "center" },
  signatureType: { fontSize: 10, letterSpacing: 1, color: p.subtle, fontWeight: "600", marginTop: 8 },
  signatureName: { fontSize: 14, lineHeight: 19, fontWeight: "600", textAlign: "center", marginTop: 5, color: p.text },
  signatureState: { color: p.accent, fontSize: 12, marginTop: 5 },
  equippedFooter: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 12 },
  equippedMeta: { flex: 1, fontSize: 12, lineHeight: 17, color: p.muted },
  membershipCards: { flexDirection: "row", gap: 10 },
  membershipTile: { flex: 1, minWidth: 0, borderRadius: 16, backgroundColor: p.soft, padding: 14 },
  membershipTitle: { color: p.text, fontSize: 15, fontWeight: "600", marginTop: 9 },
  membershipSubtitle: { fontSize: 12, lineHeight: 18, color: p.gold, marginTop: 4 },
  corner: { position: "absolute", right: 13, top: 14 },
  spaces: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  space: { flexBasis: "46%", flexGrow: 1, padding: 14, minHeight: 112, borderRadius: 16, backgroundColor: p.soft },
  spaceTitle: { color: p.text, fontSize: 14, fontWeight: "600", marginTop: 12 },
  spaceDetail: { color: p.muted, fontSize: 12, marginTop: 4 },
  menu: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
  menuText: { flex: 1, color: p.text, fontSize: 14, lineHeight: 20 },
  footer: { color: p.subtle, fontSize: 10, letterSpacing: 1.5, textAlign: "center", marginTop: 30, marginBottom: 18 },
});
