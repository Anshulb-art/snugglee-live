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
import { ProfileTheme, ProfileSection, ProfileStats, ProfileGiftWall } from "../components/ProfilePresentation";
import { loadProfileHighlights, SectionLink } from "../components/ProfileHighlights";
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
type Earned = { id: string; name: string; artwork_key: string };
type Highlights = Awaited<ReturnType<typeof loadProfileHighlights>>;

async function momentPhotos(owner: string): Promise<string[]> {
  const { data, error } = await supabase.from("moments")
    .select("media_url").eq("user_id", owner).eq("media_type", "image")
    .eq("visibility", "public").order("created_at", { ascending: false }).limit(3);
  if (error) throw error;
  const paths = (data ?? []).flatMap(({ media_url: path }) =>
    typeof path === "string" && path.startsWith(owner + "/") && !path.includes("..") ? [path] : []);
  if (!paths.length) return [];
  // The bucket is private. Request one short-lived batch, never save its URLs to the profile.
  const signed = await supabase.storage.from("moment-media").createSignedUrls(paths, 600);
  if (signed.error) throw signed.error;
  return signed.data.flatMap(item =>
    item.path && paths.includes(item.path) && !item.error && item.signedUrl ? [item.signedUrl] : []);
}

async function earnedMilestones(owner: string): Promise<Earned[]> {
  const { data, error } = await supabase.from("user_achievements")
    .select("achievement_id,achievement_catalog!inner(name,artwork_key)")
    .eq("user_id", owner).eq("achievement_catalog.active", true).not("unlocked_at", "is", null)
    .order("unlocked_at", { ascending: false }).limit(3);
  if (error) throw error;
  return (data ?? []).flatMap(row => {
    const item = Array.isArray(row.achievement_catalog) ? row.achievement_catalog[0] : row.achievement_catalog;
    return item?.name && item.artwork_key
      ? [{ id: row.achievement_id, name: item.name, artwork_key: item.artwork_key }] : [];
  });
}

async function giftPreviews(owner: string): Promise<Highlights> {
  const result = await loadProfileHighlights(supabase, owner);
  if (!result.people.length) return result;
  // Do not request a fan portrait if we cannot establish the viewer's block list.
  const blocked = await captureProfileRequest(supabase.from("user_blocks").select("blocked_id")
    .eq("blocker_id", owner).in("blocked_id", result.people.map(person => person.id)));
  const hidden = new Set((blocked.data ?? []).map(row => row.blocked_id));
  return { gifts: result.gifts, people: blocked.error ? [] : result.people.filter(person => !hidden.has(person.id)) };
}

// Refresh the three previews independently. A failed thumbnail request must leave
// the account controls and other collections usable, even while switching users.
function useProfilePreview<T>(owner: string | undefined, fetch: (owner: string) => Promise<T>) {
  const request = useRef(0);
  const [snapshot, setSnapshot] = useState<{ owner: string; data?: T; failed?: boolean }>();
  const load = useCallback(async () => {
    const ticket = ++request.current;
    if (!owner) return;
    try {
      const data = await fetch(owner);
      if (ticket === request.current) setSnapshot({ owner, data });
    } catch {
      if (ticket === request.current) setSnapshot({ owner, failed: true });
    }
  }, [owner, fetch]);
  useFocusEffect(useCallback(() => {
    setSnapshot(undefined);
    void load();
    return () => { request.current++; };
  }, [load]));
  const current = snapshot?.owner === owner ? snapshot : undefined;
  return { data: current?.data, failed: current?.failed, load };
}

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
  const photos = useProfilePreview(profile?.id, momentPhotos);
  const achievements = useProfilePreview(profile?.id, earnedMilestones);
  const highlights = useProfilePreview(profile?.id, giftPreviews);
  const [styleState, setStyleState] = useState<{ owner: string; items: EquippedStyle[] } | null>(null);
  const styles = styleState && styleState.owner === profile?.id ? styleState.items : [];
  const [failedPortrait, setFailedPortrait] = useState<string | null>(null);
  const portraitKey = JSON.stringify([profile?.id, profile?.avatar_url]);
  const canViewAvatar = !!profile?.avatar_url && portraitKey !== failedPortrait;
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
      setStyleState(null);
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
      setStyleState({ owner: profile.id, items: equipped });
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
        setStyleState(null);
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
  const hasTheme = decor.some(r => ["profile_cover", "custom_theme"].includes(r.membership_decorations.category));
  const heroPortrait = !visibleCover && !hasTheme && canViewAvatar ? profile.avatar_url : null;
  const alias = decor.find(r => r.membership_decorations.category === "custom_id")?.settings.alias;
  const banner = decor.find(r => r.membership_decorations.category === "exclusive_banner");
  const owner = profile.role === "owner";
  const privileged = ["owner", "super_admin", "admin", "moderator"].includes(profile.role);
  const frame = styles.find(item => item.type === "frame");
  const entrance = styles.find(item => item.type === "entrance");
  const micSkin = styles.find(item => item.type === "mic_skin");
  const bubble = styles.find(item => item.type === "chat_bubble");
  const visibleGender = profile.show_gender && profile.gender && !["prefer_not_to_say", "hidden"].includes(profile.gender) ? profile.gender.replace(/_/g, " ") : null;
  const avatar = <Avatar key={canViewAvatar ? portraitKey : "empty"} name={profile.display_name} uri={canViewAvatar ? profile.avatar_url : null} size={80}
    verified={profile.verified} role={profile.role} onPhotoError={() => setFailedPortrait(portraitKey)} />;
  const userPoints = levels?.user_points == null ? NaN : Number(levels.user_points);
  const nextPoints = Number(levels?.user_next_points);
  const remaining = nextPoints - userPoints;
  const xp = Number.isFinite(userPoints) ? userPoints.toLocaleString() + " XP" : null;
  const progress = levels?.user_level === 100
    ? "Highest user level reached"
    : levels?.user_level && remaining > 0 && Number.isFinite(remaining)
      ? remaining.toLocaleString() + " XP to user level " + (Number(levels.user_level) + 1)
      : "Levels & points";
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setFailedPortrait(null);
    try { await Promise.all([loadIdentity(), refreshAccount(), photos.load(), achievements.load(), highlights.load()]); }
    catch { setIdentityError(true); }
    finally { setRefreshing(false); }
  };
  const utilityItems = [
    { icon: <Medal size={19} color={p.gold} />, title: "Badges", route: "Badges" },
    { icon: <Trophy size={19} color={p.gold} />, title: "Rankings", route: "Rankings" },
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
          {profile.cover_url ? <ProfileCover uri={profile.cover_url} /> : heroPortrait ? (
            <Image key={portraitKey} accessible={false} source={{ uri: heroPortrait }} resizeMode="cover"
              onError={() => setFailedPortrait(portraitKey)} style={StyleSheet.absoluteFill} />
          ) : (
            <Image
              accessible={false}
              source={require("../../assets/room-previews/moon-garden.png")}
              style={s.garden}
              resizeMode="cover"
            />
          )}
          <ProfileDecoration rows={decor} name={profile.display_name} />
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(12,9,24,.70)", "rgba(12,9,24,0)", "rgba(12,9,24,.10)"]}
            locations={[0, .35, 1]}
            style={StyleSheet.absoluteFill}
          />
          {visibleCover ? <Pressable accessibilityRole="button" accessibilityLabel="View cover photo" onPress={() => setPhoto("cover")} style={StyleSheet.absoluteFill} />
            : heroPortrait ? <Pressable accessibilityRole="button" accessibilityLabel="Enlarge profile photo" onPress={() => setPhoto("avatar")} style={StyleSheet.absoluteFill} /> : null}
          <View style={s.toolbar} pointerEvents="box-none">
            <Text accessibilityRole="header" style={s.toolbarTitle}>Profile</Text>
            <View style={s.toolbarActions}>
              <Pressable accessibilityRole="button" accessibilityLabel="View your public profile" onPress={() => nav.navigate("MemberProfile", { userId: profile.id })} style={s.iconButton}><Eye size={19} color="#FFFFFF" /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Profile settings" onPress={() => nav.navigate("Settings")} style={s.iconButton}><Settings size={19} color="#FFFFFF" /></Pressable>
            </View>
          </View>
        </View>
        <View style={s.identity} pointerEvents="box-none">
          <View pointerEvents="none" style={s.portraitBackdrop} />
          <View style={s.identityHeader} pointerEvents="box-none">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={canViewAvatar ? "View profile photo" : "Add profile photo"}
              onPress={() => canViewAvatar ? setPhoto("avatar") : nav.navigate("EditProfile")}
              style={s.avatarWrap}
            >
              {frame ? <AnimatedSeatFrame variant={resolveFrameVariant(frame.sku, frame.name)} size={80} speaking={false}>{avatar}</AnimatedSeatFrame> : avatar}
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
              <Text selectable style={s.handle}>ID {profile.public_id}</Text>
              <Text style={s.handle}>@{profile.username}</Text>
              {alias ? <Text style={s.alias}>#{alias}</Text> : null}
              {profile.country_code ? <Text style={s.demographic}>{profile.country_code}</Text> : null}
              {visibleGender ? <Text style={s.demographic}>{visibleGender}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Levels and points, user level ${levels?.user_level ?? "unavailable"}, host level ${levels?.host_level ?? "unavailable"}, gifter level ${levels?.gifter_level ?? "unavailable"}. ${xp ?? ""} ${progress}`}
              onPress={() => nav.navigate("Progression")}
              style={s.levelLink}
            >
              <View style={s.levelDetails}>
                {levels ? <View style={s.levels}>
                  {levels.user_level != null ? <LevelBadge track="USER" compact level={levels.user_level} /> : null}
                  {levels.host_level != null ? <LevelBadge track="HOST" compact level={levels.host_level} /> : null}
                  {levels.gifter_level != null ? <LevelBadge track="GIFTER" compact level={levels.gifter_level} /> : null}
                </View> : null}
                <Text style={s.progress}>{xp ? <Text style={s.xp}>{xp}  ·  </Text> : null}{progress}</Text>
              </View>
              <ChevronRight size={18} color={p.subtle} />
            </Pressable>
            {(owner || vip?.tier || aristocracy?.tier || featuredBadge) ? <View style={s.memberships}>
              {owner || vip?.tier ? <MembershipBadge appearance={dark?"dark":"light"} kind="vip" tier={owner ? 8 : Number(vip?.tier)} name={owner ? "VIP VIII" : vip?.name ?? undefined} /> : null}
              {owner || aristocracy?.tier ? <MembershipBadge appearance={dark?"dark":"light"} kind="aristocracy" tier={owner ? 8 : Number(aristocracy?.tier)} name={owner ? "Sovereign" : aristocracy?.name ?? undefined} /> : null}
              {featuredBadge ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${featuredBadge.name} badge`} onPress={() => nav.navigate("Badges")} style={s.featuredBadge}>
                <BadgeCrest name={featuredBadge.name} artworkKey={featuredBadge.artwork_key} size={26} /><Text style={s.featuredBadgeText}>{featuredBadge.name}</Text>
              </Pressable> : null}
            </View> : null}
          </View>
          <ProfileStats items={[
            { label: "Fans", value: socialStats?.followers_count ?? "—", onPress: () => nav.navigate("SocialList", { kind: "followers" }) },
            { label: "Following", value: socialStats?.following_count ?? "—", onPress: () => nav.navigate("SocialList", { kind: "following" }) },
            { label: "Friends", value: socialStats?.friends_count ?? "—", onPress: () => nav.navigate("SocialList", { kind: "friends" }) },
            { label: "Visitors", value: socialStats?.visitors_count ?? "—", onPress: () => nav.navigate("SocialList", { kind: "visitors" }) },
          ]} />
          <View style={s.socialRows}>
            <ShowcaseRow title="Moments" onPress={() => nav.navigate("Moments")}
              fallback={socialStats?.moments_count != null ? socialStats.moments_count.toLocaleString() : "Open feed"}>
              {photos.data?.map((uri, i) => <MomentPhoto uri={uri} key={i} />)}
            </ShowcaseRow>
            <ShowcaseRow title="Top fans" onPress={() => nav.navigate("TopGifters")} fallback="Gift rankings" interactive>
              {highlights.data?.people.map(person =>
                <Pressable key={person.id} style={s.person} accessibilityRole="button"
                  accessibilityLabel={`View ${person.name} profile`}
                  onPress={() => nav.navigate("MemberProfile", { userId: person.id })}>
                  <Avatar name={person.name} uri={person.avatar} verified={person.verified} size={30} />
                </Pressable>)}
            </ShowcaseRow>
            <ShowcaseRow title="Achievements" onPress={() => nav.navigate("Achievements")} fallback="Milestones">
              {achievements.data?.map(item =>
                <BadgeCrest key={item.id} name={item.name} artworkKey={item.artwork_key} size={36} />)}
            </ShowcaseRow>
            {photos.failed || achievements.failed || highlights.failed ? (
              <Pressable accessibilityRole="button" style={s.previewRetry} onPress={() => {
                if (photos.failed) void photos.load();
                if (achievements.failed) void achievements.load();
                if (highlights.failed) void highlights.load();
              }}>
                <Text style={s.muted}>Some previews couldn’t load. Tap to retry.</Text>
              </Pressable>
            ) : null}
          </View>
          {profile.bio ? <View style={s.about}>
            <Text accessibilityRole="header" style={s.rowLabel}>About me</Text>
            <Text style={s.bio}>{profile.bio}</Text>
          </View> : null}
        </View>
        {identityError ? <Pressable accessibilityRole="button" accessibilityLabel="Retry collection" onPress={() => void loadIdentity()} style={s.retry}><Text style={s.muted}>Your collection couldn’t refresh. Tap to retry.</Text></Pressable> : null}
        {banner ? <View style={s.banner}><IdentityRibbon item={banner.membership_decorations} name={profile.display_name} /></View> : null}
        <ProfileSection title="Wallet" accessory={<SectionLink label="Manage" onPress={() => nav.navigate("Wallet")} />}>
          <View style={s.wallet}>
            <WalletUnit tint={dark?"#3B3022":"#FFF4DF"} title="Coins" value={profile.unlimited_system_spend ? "∞" : wallet?.coins == null ? "—" : Number(wallet.coins).toLocaleString()} icon={<SnuggleeCoin size={25} />} onPress={() => nav.navigate("Wallet")} />
            {Number(wallet?.diamonds ?? 0) > 0 ? (
              <WalletUnit tint={dark?"#1D3149":"#EDF4FF"} title="Diamonds" value={Number(wallet?.diamonds ?? 0).toLocaleString()} icon={<Diamond size={23} color={dark?"#AAD3FF":"#3064A5"} />} onPress={() => nav.navigate("Payout")} />
            ) : null}
            <WalletUnit tint={palette.lilac} title="Crystals" value={wallet?.crystals == null ? "—" : Number(wallet.crystals).toLocaleString()} icon={<Gem size={24} color={p.accent} />} onPress={() => nav.navigate("CrystalCenter")} />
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
        <ProfileSection title="Recent gifts" accessory={<SectionLink label="Gift wall" onPress={() => nav.navigate("GiftsReceived")} />}>
          {highlights.data?.gifts.length
            ? <ProfileGiftWall gifts={highlights.data.gifts} onGift={() => nav.navigate("GiftsReceived")} />
            : <Text style={s.muted}>{highlights.failed ? "Open your gift wall to see your gifts." : highlights.data ? "Gifts sent to you will appear here." : "Loading gifts…"}</Text>}
        </ProfileSection>
        <ProfileSection title="Memberships">
          <View style={s.membershipCards}>
            <MembershipTile title="VIP" subtitle={owner ? "VIP VIII" : vip?.name || "Discover the benefits"} icon={<TierEmblem kind="vip" tier={owner ? 8 : Number(vip?.tier) || 1} size={42} />} onPress={() => nav.navigate("VIP")} />
            <MembershipTile title="Nobility" subtitle={owner ? "Sovereign" : aristocracy?.tier ? membershipTitle("aristocracy", Number(aristocracy.tier), aristocracy.name) : "Explore Aristocracy"} icon={<TierEmblem kind="aristocracy" tier={owner ? 8 : Number(aristocracy?.tier) || 1} size={42} />} onPress={() => nav.navigate("Aristocracy")} />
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
      <PhotoLightbox uri={photo === "avatar" && canViewAvatar ? profile.avatar_url : photo === "cover" ? visibleCover : null} title={photo === "cover" ? "Cover photo" : "Profile photo"} protectCapture identityKey={`${profile.id}:${photo ?? "closed"}`} onClose={() => setPhoto(null)} />
    </View>
  </ProfileTheme.Provider>;
}
function MomentPhoto({ uri }: { uri: string }) {
  const s = useThemeStyles(buildStyles);
  const [failed, setFailed] = useState<string>();
  if (uri === failed) return null;
  return <Image source={{ uri }} accessible={false} resizeMode="cover" resizeMethod="resize"
    onError={() => setFailed(uri)} style={s.moment} />;
}

function ShowcaseRow({ title, fallback, children, interactive, onPress }: {
  title: string; fallback: string; children?: React.ReactNode; interactive?: boolean; onPress: () => void;
}) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);
  const showArt = React.Children.count(children) > 0;
  // The row and the individual fan portraits are siblings for keyboard and screen-reader access.
  return <View style={s.showcase}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={StyleSheet.absoluteFill} />
    <Text accessible={false} pointerEvents="none" style={s.rowLabel}>{title}</Text>
    <View pointerEvents={interactive && showArt ? "box-none" : "none"} style={s.thumbnails}>
      {showArt ? children : <Text style={s.muted}>{fallback}</Text>}
    </View>
    <View pointerEvents="none"><ChevronRight size={17} color={p.subtle} /></View>
  </View>;
}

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
function Menu({ icon, title, onPress }: { icon: React.ReactNode; title: string; onPress: () => void }) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return <Pressable accessibilityRole="button" onPress={onPress} style={s.menu}>{icon}<Text style={s.menuText}>{title}</Text><ChevronRight size={17} color={p.subtle} /></Pressable>;
}
const buildStyles = ({ colors: palette, profile: p }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: p.bg },
  content: { paddingBottom: 24, width: "100%", maxWidth: 760, alignSelf: "center" },
  cover: { width: "100%", aspectRatio: 1.24, maxHeight: 392, minHeight: 208, overflow: "hidden", backgroundColor: p.text },
  // Center the lake in the cropped, landscape cover at any screen width.
  garden: {
    position: "absolute", top: "50%", width: "100%", height: undefined,
    aspectRatio: 864 / 1824, transform: [{ translateY: "-68%" }],
  },
  toolbar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingLeft: 20, paddingRight: 14, minHeight: 68, gap: 8,
  },
  toolbarTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "700", letterSpacing: -.55, flexShrink: 1 },
  toolbarActions: { flexDirection: "row", gap: 8 },
  iconButton: {
    width: 44, height: 44, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(26,18,57,.66)", borderRadius: 22,
    borderWidth: 1, borderColor: "rgba(255,255,255,.25)",
  },
  identity: { marginTop: -48, paddingBottom: 16 },
  portraitBackdrop: {
    position: "absolute", left: 0, right: 0, bottom: 0, top: 48, backgroundColor: p.bg,
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  identityHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 16 },
  avatarWrap: {
    width: 96, height: 96, alignItems: "center", justifyContent: "center",
    backgroundColor: p.bg, borderRadius: 48,
  },
  actions: {
    flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end",
    alignItems: "center", gap: 6, marginTop: 56,
  },
  edit: {
    backgroundColor: p.accent, minHeight: 44, paddingHorizontal: 9, borderRadius: 22,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%",
  },
  editText: { fontSize: 13, color: p.surface, fontWeight: "700", flexShrink: 1 },
  secondary: {
    minHeight: 44, paddingHorizontal: 9, borderRadius: 22, backgroundColor: palette.lilac,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%",
  },
  secondaryText: { fontSize: 13, color: p.accent, fontWeight: "700", flexShrink: 1 },
  unreadDot: { position: "absolute", top: 2, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#DA3860" },
  details: { marginHorizontal: 18, marginTop: 8 },
  nameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  name: { color: p.text, fontSize: 28, fontWeight: "800", letterSpacing: -.65, flexShrink: 1 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 4, marginTop: 4 },
  handle: { fontSize: 13, color: p.muted, maxWidth: "100%" },
  alias: { color: p.gold, fontSize: 13, maxWidth: "100%" },
  demographic: { color: p.muted, fontSize: 13, textTransform: "capitalize" },
  about: { marginTop: 20, marginHorizontal: 18, alignItems: "flex-start" },
  bio: { fontSize: 15, lineHeight: 22, color: p.muted, marginTop: 8 },
  levelLink: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, marginTop: 10 },
  levelDetails: { flex: 1, gap: 6 },
  levels: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 },
  progress: { fontSize: 12, lineHeight: 18, color: p.muted },
  xp: { fontWeight: "700", color: p.accent, fontVariant: ["tabular-nums"] },
  memberships: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 8 },
  socialRows: { marginTop: 16, marginHorizontal: 16, gap: 10 },
  showcase: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, minHeight: 60,
    paddingLeft: 14, paddingRight: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: p.surface,
  },
  rowLabel: { fontSize: 15, fontWeight: "600", color: p.text, flexShrink: 1 },
  thumbnails: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", maxWidth: "56%" },
  moment: { height: 34, width: 34, borderRadius: 8, marginLeft: 4, backgroundColor: p.soft },
  person: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  previewRetry: { minHeight: 44, justifyContent: "center" },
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
  menu: { flexDirection: "row", alignItems: "center", minHeight: 56, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line },
  menuText: { flex: 1, color: p.text, fontSize: 14, lineHeight: 20 },
  footer: { color: p.subtle, fontSize: 10, letterSpacing: 1.5, textAlign: "center", marginTop: 30, marginBottom: 18 },
});
