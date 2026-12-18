import { useAuth } from "../context/AuthContext";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { captureProfileRequest } from "../services/profileRequests";
import { GiftArtwork, resolveGiftArt } from "../components/GiftArtwork";
import { CosmeticPreview } from "../components/CosmeticPreview";
import { BadgeCrest, BadgeExplanation } from "../components/BadgeCrest";
import { Avatar } from "../components/Avatar";
import { OfficialTag, isOfficialIdentity } from "../components/OfficialTag";
import { LevelBadge } from "../components/LevelBadge";
import { OnlineDot } from "../components/OnlineDot";
import { ProfileCover } from "../components/ProfileCover";
import { PhotoLightbox } from "../components/PhotoLightbox";
import { VerificationBadge } from "../components/VerificationBadge";
import { SectionLink } from "../components/ProfileHighlights";
import { useFriendship } from "../hooks/useFriendship";
import { useOnlineUsers } from "../hooks/useOnlineUsers";
import {
  profilePalette as p,
  ProfileSection,
  ProfileStats,
  ProfileCollection,
  ProfileSheet,
  ProfileGiftWall,
  ProfileSupporters,
} from "../components/ProfilePresentation";
import { MembershipBadge } from "../components/TierEmblem";
import { MediaPlayer, PhotoViewer } from "../components/MediaPlayer";
import {
  ArrowLeft,
  Award,
  Check,
  Eye,
  Shield,
  UserMinus,
  ChevronRight,
  MessageCircle,
  MoreHorizontal,
  UserPlus,
  WandSparkles,
} from "lucide-react-native";
import {
  AnimatedSeatFrame,
  resolveFrameVariant,
} from "../components/AvatarFrame";
type Member = {
  id: string;
  display_name: string;
  username: string;
  public_id: number;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  verified: boolean;
  role: string;
  country_code: string | null;
  languages: string[] | null;
  gender: string | null;
  show_gender: boolean;
};
export function MemberProfileScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, "MemberProfile">) {
  const { profile } = useAuth(),
    userId = route.params?.userId ?? "",
    uid = profile?.id ?? "",
    insets = useSafeAreaInsets();
  const [memberState, setMember] = useState<Member | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [stats, setStats] = useState<Record<string, number> | null>(null),
    [levels, setLevels] = useState<Record<string, number> | null>(null),
    [following, setFollowing] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false);
  const [gifts, setGifts] = useState<
    {
      id: string;
      quantity: number;
      gift_catalog: { id?: string; name: string; artwork_key: string };
    }[]
  >([]);
  const [memberships, setMemberships] = useState<{
    vip: number;
    aristocracy: number;
  }>({ vip: 0, aristocracy: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [photo, setPhoto] = useState<{ identity: string; kind: "avatar" | "cover" } | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [visitError, setVisitError] = useState(false);
  const [visitAttempt, setVisitAttempt] = useState(0);
  const loadedKey = useRef("");
  // A new viewer or target must not inherit content authorized for the old
  // identity while its effects and replacement queries are still starting.
  const member = loadedKey.current === `${uid}:${userId}` ? memberState : null;
  const recordedVisit = useRef("");
  const pendingVisit = useRef<{ key: string; request: ReturnType<typeof captureProfileRequest<any>> } | null>(null);
  const visitStats = useRef<{ key: string; data: Record<string, number> } | null>(null);
  const [detail, setDetail] = useState<{
    title: string;
    body: React.ReactNode;
  } | null>(null);
  const [moments, setMoments] = useState<
    {
      id: string;
      body: string | null;
      media_type: string | null;
      media_url: string | null;
      created_at: string;
      url?: string;
    }[]
  >([]);
  const [momentsError, setMomentsError] = useState(false);
  const [frameSku, setFrameSku] = useState<string | null>(null);
  const [topGifters, setTopGifters] = useState<
    {
      sender_id: string;
      gifts_count: number;
      total_coin_value: number;
      profile?: any;
    }[]
  >([]);
  const [showcase, setShowcase] = useState<{
    badges: {
      id: string;
      name: string;
      rarity: string;
      artwork_key: string;
      equipped: boolean;
    }[];
    cosmetics: {
      id: string;
      sku: string;
      name: string;
      type: string;
      rarity: string;
      equipped: boolean;
    }[];
  }>({ badges: [], cosmetics: [] });
  const friendship = useFriendship(uid, userId);
  const onlineUsers = useOnlineUsers([userId]);
  const isOnline = onlineUsers.has(userId);
  useEffect(() => {
    let active = true;
    if (!userId) {
      setLoading(false);
      setError("Choose a member to open their profile.");
      return;
    }
    setLoading(true);
    setError("");
    const key = `${uid}:${userId}`;
    visitStats.current = null;
    if (loadedKey.current !== key) {
      loadedKey.current = key;
      setMember(null);
      recordedVisit.current = "";
      setVisitError(false);
      setStats(null);
      setLevels(null);
      setFollowing(null);
      setGifts([]);
      setTopGifters([]);
      setShowcase({ badges: [], cosmetics: [] });
      setFrameSku(null);
      setMemberships({ vip: 0, aristocracy: 0 });
      setSectionErrors({});
    }
    setMember((current) => (current?.id === userId ? current : null));
    setMenuOpen(false);
    setPhoto(null);
    setDetail(null);
    void (async () => {
      const coreProfile = captureProfileRequest<any>(supabase
        .from("profiles")
        .select("id,display_name,username,public_id,avatar_url,cover_url,bio,verified,role,country_code,languages")
        .eq("id", userId)
        .maybeSingle());
      // Render the identity as soon as it arrives. Optional collections should
      // not hold the whole screen behind a slow or failed request.
      void coreProfile.then((result) => {
        if (!active) return;
        setMember(result.data ? { ...result.data, gender: null, show_gender: false } as Member : null);
        setError(result.error ? "Could not load this profile." : !result.data ? "This profile is unavailable." : "");
        setLoading(false);
      });
      const [
        p,
        x,
        s,
        l,
        f,
        g,
        c,
        supporters,
        publicShowcase,
        vip,
        aristocracy,
      ] = await Promise.all([
        coreProfile,
        supabase
          .from("profiles")
          .select("gender,show_gender")
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("profile_social_stats")
          .select(
            "following_count,followers_count,friends_count,visitors_count,gifts_received_count",
          )
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("profile_levels")
          .select("user_level,host_level,gifter_level")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", uid)
          .eq("following_id", userId)
          .maybeSingle(),
        supabase
          .from("gift_receipts")
          .select("id,quantity,gift_catalog(id,name,artwork_key)")
          .eq("recipient_id", userId)
          .order("created_at", { ascending: false })
          .limit(12),
        supabase
          .from("user_cosmetics")
          .select("expires_at,cosmetics(type,sku)")
          .eq("user_id", userId)
          .eq("equipped", true),
        supabase
          .from("gift_supporter_totals")
          .select("sender_id,gifts_count,total_coin_value")
          .eq("recipient_id", userId)
          .order("total_coin_value", { ascending: false })
          .limit(3),
        supabase.rpc("public_profile_showcase", { p_user: userId }),
        supabase
          .from("vip_memberships")
          .select("tier,expires_at")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("aristocracy_status")
          .select("tier")
          .eq("user_id", userId)
          .maybeSingle(),
      ].map((request) => captureProfileRequest<any>(request)));
      if (!active) return;
      const loadedMember = p.data
        ? ({
            ...p.data,
            gender: x.data?.gender ?? null,
            show_gender: x.data?.show_gender ?? false,
          } as Member)
        : null;
      // These are recent receipt quantities, not invented lifetime totals.
      // Repeated receipts for one catalog gift share one artwork tile.
      const recentGifts = new Map<string, { id: string; quantity: number; gift_catalog: { id?: string; name: string; artwork_key: string } }>();
      for (const receipt of g.error ? [] : (g.data ?? [])) {
        const gift = Array.isArray(receipt.gift_catalog) ? receipt.gift_catalog[0] : receipt.gift_catalog;
        if (!gift) continue;
        const id = gift.id ?? receipt.id;
        const previous = recentGifts.get(id);
        recentGifts.set(id, { id, gift_catalog: gift, quantity: (previous?.quantity ?? 0) + Number(receipt.quantity) });
      }
      setGifts([...recentGifts.values()]);
      const equipped = (c.data ?? [])
        .map((row: any) => ({
          ...row,
          cosmetics: Array.isArray(row.cosmetics)
            ? row.cosmetics[0]
            : row.cosmetics,
        }))
        .find(
          (row: any) =>
            row.cosmetics?.type === "frame" &&
            (!row.expires_at || new Date(row.expires_at) > new Date()),
        );
      setFrameSku(equipped?.cosmetics?.sku ?? null);
      setMemberships({
        vip:
          !vip.error &&
          vip.data &&
          (!vip.data.expires_at || Date.parse(vip.data.expires_at) > Date.now())
            ? Number(vip.data.tier) || 0
            : 0,
        aristocracy: !aristocracy.error
          ? Number(aristocracy.data?.tier) || 0
          : 0,
      });
      const supporterRows = supporters.error ? [] : (supporters.data ?? []);
      const supporterIds = supporterRows.map((row: any) => row.sender_id);
      let supporterProfileError: unknown = null;
      if (supporterIds.length) {
        const { data: supporterProfiles, error: profileError } = await captureProfileRequest(supabase
          .from("profiles")
          .select("id,display_name,username,avatar_url,verified,role")
          .in("id", supporterIds));
        supporterProfileError = profileError;
        const supporterMap = new Map(
          (supporterProfiles ?? []).map((row: any) => [row.id, row]),
        );
        if (!active) return;
        setTopGifters(
          supporterRows.filter((row: any) => supporterMap.has(row.sender_id)).map((row: any) => ({
            ...row,
            profile: supporterMap.get(row.sender_id),
          })),
        );
      } else setTopGifters([]);
      const showcaseData = publicShowcase.error ? null : publicShowcase.data;
      setShowcase({
        badges: Array.isArray(showcaseData?.badges) ? showcaseData.badges : [],
        cosmetics: Array.isArray(showcaseData?.cosmetics)
          ? showcaseData.cosmetics
          : [],
      });
      setSectionErrors({
        ...(g.error ? { gifts: "Gifts could not load. Pull down to retry." } : {}),
        ...(supporters.error || supporterProfileError ? { supporters: "Top gifters could not load. Pull down to retry." } : {}),
        ...(publicShowcase.error ? { showcase: "Badges and style could not load. Pull down to retry." } : {}),
        ...(s.error ? { stats: "Profile counts could not load. Pull down to retry." } : {}),
      });
      setMember(loadedMember);
      setStats(visitStats.current?.key === key ? visitStats.current.data : s.error ? null : s.data);
      setLevels(l.error ? null : l.data);
      setFollowing(f.error ? null : !!f.data);
      setError(
        p.error
          ? "Could not load this profile."
          : !loadedMember
            ? "This profile is unavailable."
            : "",
      );
      setLoading(false);
    })().catch(() => {
      if (active) {
        setError("Could not load this profile.");
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [uid, userId, attempt]);
  useEffect(() => {
    const key = `${uid}:${userId}`;
    if (!uid || !userId || uid === userId || member?.id !== userId || recordedVisit.current === key) return;
    let active = true;
    setVisitError(false);
    void (async () => {
      const request = pendingVisit.current?.key === key
        ? pendingVisit.current.request
        : captureProfileRequest<any>(supabase.rpc("profile_visitors", {
            p_action: "record", p_target: userId, p_page: 0,
          }));
      pendingVisit.current = { key, request };
      const result = await request;
      if (pendingVisit.current?.request === request) pendingVisit.current = null;
      if (!active) return;
      if (result.error || !(result.data as any)?.ok) {
        setVisitError(true);
        return;
      }
      recordedVisit.current = key;
      // The count was read before this visit. Read it again after the server
      // records the visit rather than guessing or incrementing it on-device.
      const refreshed = await captureProfileRequest(supabase.from("profile_social_stats")
        .select("following_count,followers_count,friends_count,visitors_count,gifts_received_count")
        .eq("user_id", userId).maybeSingle());
      if (active && !refreshed.error && refreshed.data) {
        visitStats.current = { key, data: refreshed.data };
        setStats(refreshed.data);
      }
    })();
    return () => { active = false; };
  }, [uid, userId, member?.id, visitAttempt]);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    setMoments([]);
    setMomentsError(false);
    void (async () => {
      const { data, error } = await supabase
        .from("moments")
        .select("id,body,media_type,media_url,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(3);
      if (error) throw error;
      const rows = await Promise.all(
        (data ?? []).map(async (row) => {
          if (!row.media_url) return row;
          const { data: media } = await captureProfileRequest(supabase.storage
            .from("moment-media")
            .createSignedUrl(row.media_url, 3600));
          return { ...row, url: media?.signedUrl };
        }),
      );
      if (active) setMoments(rows);
    })().catch(() => {
      if (active) setMomentsError(true);
    });
    return () => {
      active = false;
    };
  }, [uid, userId, attempt]);
  const connect = () =>
    Alert.alert(
      friendship.label,
      "Connect with this member to chat. Privacy and block settings still apply.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text:
            friendship.row?.status === "pending" ? "Accept" : "Send request",
          onPress: () =>
            void friendship
              .act()
              .catch(() =>
                Alert.alert("Could not connect", "Please try again."),
              ),
        },
      ],
    );
  const removeFriend = () =>
    Alert.alert(
      "Remove friend?",
      `Remove ${member?.display_name ?? "this member"} from your friends?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            void friendship
              .remove()
              .catch(() =>
                Alert.alert("Could not remove friend", "Please try again."),
              ),
        },
      ],
    );
  const message = async () => {
    if (!member || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc(
        "get_or_create_direct_conversation",
        { p_peer_id: userId },
      );
      if (error) throw error;
      navigation.navigate("Conversation", {
        conversationId: data,
        title: member.display_name,
        peerId: userId,
      });
    } catch {
      Alert.alert(
        "Chat unavailable",
        "Please check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const follow = async () => {
    if (following === null || busy) return;
    setBusy(true);
    try {
      const { error } = await (following
        ? supabase
            .from("follows")
            .delete()
            .eq("follower_id", uid)
            .eq("following_id", userId)
        : supabase
            .from("follows")
            .insert({ follower_id: uid, following_id: userId }));
      if (error) throw error;
      setAttempt((v) => v + 1);
    } catch {
      Alert.alert("Could not update follow", "Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const openCosmetic = (item: {
    name: string;
    sku: string;
    type: string;
    rarity: string;
    equipped: boolean;
  }) =>
    setDetail({
      title: item.name,
      body: (
        <View style={s.detailArt}>
          <CosmeticPreview
            item={item}
            artworkOnly
          />
          <Text style={s.meta}>
            {item.rarity}
            {item.equipped ? " · Equipped" : ""}
          </Text>
        </View>
      ),
    });
  const openGift = (id: string) => {
    const gift = gifts.find((row) => row.id === id);
    if (gift)
      setDetail({
        title: gift.gift_catalog.name,
        body: (
          <View style={s.detailArt}>
            <GiftArtwork
              kind={resolveGiftArt(gift.gift_catalog.artwork_key)}
              size={180}
            />
            <Text style={s.detailTitle}>
              ×{gift.quantity.toLocaleString()} received
            </Text>
          </View>
        ),
      });
  };
  const role =
    member?.role === "owner"
      ? "Platform owner"
      : member?.role === "super_admin"
        ? "Super admin"
        : member?.role === "admin"
          ? "Admin"
          : null;
  const gender =
    member?.show_gender &&
    member.gender &&
    !["prefer_not_to_say", "hidden"].includes(member.gender)
      ? member.gender.replace(/_/g, " ")
      : null;
  const photoIdentity = `${uid}:${userId}`;
  const visiblePhoto = photo?.identity === photoIdentity && member?.id === userId
    ? photo.kind === "avatar" ? member.avatar_url : member.cover_url
    : null;
  const publicBadges = showcase.badges.filter(b => member?.verified || b.artwork_key !== "verified" || b.name !== "Verified");
  return (
    <View style={s.page}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!member}
            tintColor={p.teal}
            onRefresh={() => { setAttempt((v) => v + 1); setVisitAttempt((v) => v + 1); }}
          />
        }
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        <View style={[s.cover, { height: 216 + insets.top }]}>
          <ProfileCover uri={member?.cover_url} variant="premium" />
          {member?.id === userId && member.cover_url ? <Pressable
            accessibilityRole="button"
            accessibilityLabel="View cover photo"
            style={StyleSheet.absoluteFill}
            onPress={() => setPhoto({ identity: photoIdentity, kind: "cover" })}
          /> : null}
          <View style={[s.topBar, { paddingTop: insets.top + 8 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
              style={s.iconButton}
            >
              <ArrowLeft size={22} color={p.text} />
            </Pressable>
            <Text style={s.topLabel}>MEMBER PROFILE</Text>
            {member && uid !== userId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Profile actions"
                onPress={() => setMenuOpen(true)}
                style={s.iconButton}
              >
                <MoreHorizontal size={23} color={p.text} />
              </Pressable>
            ) : (
              <View style={s.iconButton} />
            )}
          </View>
        </View>
        {loading && !member ? (
          <View style={s.loading}>
            <ActivityIndicator color={p.teal} />
            <Text style={s.meta}>Loading profile</Text>
          </View>
        ) : error ? (
          <View style={s.loading}>
            <Text style={s.error}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setAttempt((v) => v + 1)}
              style={s.retry}
            >
              <Text style={s.link}>Try again</Text>
            </Pressable>
          </View>
        ) : member ? (
          <>
            <View style={s.identity}>
              <View style={s.portraitLine}>
                <Pressable
                  accessibilityRole={member.avatar_url ? "button" : undefined}
                  accessibilityLabel={member.avatar_url ? "View profile photo" : undefined}
                  disabled={!member.avatar_url}
                  onPress={() => setPhoto({ identity: photoIdentity, kind: "avatar" })}
                  style={s.avatarWrap}
                >
                  {frameSku ? (
                    <AnimatedSeatFrame
                      variant={resolveFrameVariant(frameSku)}
                      size={104}
                    >
                      <Avatar
                        name={member.display_name}
                        uri={member.avatar_url}
                        verified={member.verified}
                        role={member.role as any}
                        size={82}
                      />
                    </AnimatedSeatFrame>
                  ) : (
                    <Avatar
                      name={member.display_name}
                      uri={member.avatar_url}
                      verified={member.verified}
                      role={member.role as any}
                      size={96}
                    />
                  )}
                  <OnlineDot online={isOnline} size={15} />
                </Pressable>
                <View style={s.identityStatus}>
                  <View style={s.presence}>
                    <View
                      style={[
                        s.presenceDot,
                        !isOnline && { backgroundColor: p.subtle },
                      ]}
                    />
                    <Text
                      style={[s.presenceText, isOnline && { color: p.teal }]}
                    >
                      {isOnline ? "Online now" : "Offline"}
                    </Text>
                  </View>
                  {friendship.accepted ? (
                    <View style={s.friendStatus}>
                      <Check size={13} color={p.teal} />
                      <Text style={s.meta}>Friends</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <View style={s.nameLine}>
                <Text style={s.name}>{member.display_name}</Text>
                {isOfficialIdentity(member) ? <OfficialTag /> : null}
              </View>
              <View style={s.idLine}>
                <Text style={s.handle}>
                  @{(member.username || "member").replace(/^@/, "")}
                </Text>
                <Text style={s.id}>ID {member.public_id}</Text>
                {member.verified ? (
                  <VerificationBadge size={16} />
                ) : null}
              </View>
              <View style={s.levels}>
                {levels ? (
                  <>
                    <LevelBadge track="USER" level={levels.user_level ?? 1} />
                    <LevelBadge track="HOST" level={levels.host_level ?? 1} />
                    <LevelBadge
                      track="GIFTER"
                      level={levels.gifter_level ?? 1}
                    />
                  </>
                ) : null}
                {role ? <Text style={s.role}>{role}</Text> : null}
              </View>
              {memberships.vip || memberships.aristocracy ? (
                <View style={s.memberships}>
                  {memberships.vip ? (
                    <MembershipBadge kind="vip" tier={memberships.vip} />
                  ) : null}
                  {memberships.aristocracy ? (
                    <MembershipBadge
                      kind="aristocracy"
                      tier={memberships.aristocracy}
                    />
                  ) : null}
                </View>
              ) : null}
              {member.bio ? <Text style={s.bio}>{member.bio}</Text> : null}
              {member.country_code || member.languages?.length || gender ? (
                <View style={s.tags}>
                  {member.country_code ? (
                    <Text style={s.tag}>{member.country_code}</Text>
                  ) : null}
                  {gender ? (
                    <Text
                      style={[
                        s.tag,
                        {
                          color:
                            member.gender === "female"
                              ? "#DCA5BB"
                              : member.gender === "male"
                                ? "#9CBDE1"
                                : "#C4B3DB",
                        },
                      ]}
                    >
                      {gender}
                    </Text>
                  ) : null}
                  {(member.languages ?? []).map((language) => (
                    <Text key={language} style={s.tag}>
                      {language}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
            {stats ? (
              <ProfileStats
                items={[
                  { label: "Following", value: stats.following_count ?? 0 },
                  { label: "Fans", value: stats.followers_count ?? 0 },
                  { label: "Friends", value: stats.friends_count ?? 0 },
                  {
                    label: "Visitors",
                    value: stats.visitors_count ?? 0,
                    onPress: () => uid === userId
                      ? navigation.navigate("SocialList", { kind: "visitors" })
                      : Alert.alert("Private visitor list", "Only this member can open their visitor list. Open Visitors on your own profile to see who visited you."),
                  },
                ]}
              />
            ) : null}
            {sectionErrors.stats ? <Text style={s.inlineError}>{sectionErrors.stats}</Text> : null}
            {visitError ? <Pressable accessibilityRole="button" accessibilityLabel="Retry recording profile visit" onPress={() => setVisitAttempt((v) => v + 1)}><Text style={s.inlineError}>Your visit could not be recorded. Tap to retry.</Text></Pressable> : null}
            <ProfileSection
              title="Top gifters"
              subtitle="The people behind the appreciation"
              accessory={<SectionLink label="See all" onPress={() => navigation.navigate("TopGifters", { userId })} />}
            >
              {sectionErrors.supporters ? <Text style={s.inlineError}>{sectionErrors.supporters}</Text> : topGifters.length ? (
                <ProfileSupporters
                  people={topGifters.slice(0, 3).map((row) => ({
                    id: row.sender_id,
                    name: row.profile?.display_name ?? "Member",
                    avatar: row.profile?.avatar_url,
                    verified: row.profile?.verified,
                    value: `${Number(row.total_coin_value).toLocaleString()} coins`,
                  }))}
                  onPerson={(id) =>
                    navigation.push("MemberProfile", { userId: id })
                  }
                />
              ) : (
                <Text style={s.empty}>
                  Their first supporter will appear here.
                </Text>
              )}
            </ProfileSection>
            <ProfileSection
              title="Gifts received"
              subtitle="Recent gifts from the community"
              accessory={
                <Text style={s.total}>
                  {Number(
                    stats?.gifts_received_count ??
                      gifts.reduce((n, g) => n + g.quantity, 0),
                  ).toLocaleString()}
                </Text>
              }
            >
              {sectionErrors.gifts ? <Text style={s.inlineError}>{sectionErrors.gifts}</Text> : gifts.length ? (
                <ProfileGiftWall
                  gifts={gifts.map((g) => ({
                    id: g.id,
                    name: g.gift_catalog.name,
                    artwork: g.gift_catalog.artwork_key,
                    quantity: g.quantity,
                  }))}
                  onGift={openGift}
                />
              ) : (
                <Text style={s.empty}>No gifts received yet.</Text>
              )}
            </ProfileSection>
            <ProfileSection
              title="Collections"
              subtitle="Collected, earned and equipped"
              accessory={
                <Text style={s.meta}>
                  {publicBadges.length + showcase.cosmetics.length}
                </Text>
              }
            >
              {sectionErrors.showcase ? <Text style={s.inlineError}>{sectionErrors.showcase}</Text> : <>
              <ProfileCollection
                title="Badges & medals"
                empty="No public badges yet."
                items={publicBadges.map((badge) => ({
                  id: badge.id,
                  name: badge.name,
                  meta: `${badge.artwork_key === "verified" && badge.name === "Verified" ? "Account verification" : badge.rarity}${badge.equipped ? " · Featured" : ""}`,
                  art: (
                    <BadgeCrest
                      name={badge.name}
                      artworkKey={badge.artwork_key}
                      size={72}
                    />
                  ),
                  onPress: () =>
                    setDetail({
                      title: badge.name,
                      body: (
                        <View style={s.detailArt}>
                          <BadgeCrest
                            name={badge.name}
                            artworkKey={badge.artwork_key}
                            size={160}
                            reveal
                          />
                          <BadgeExplanation artworkKey={badge.artwork_key} name={badge.name} />
                          <Text style={s.meta}>
                            {badge.artwork_key === "verified" && badge.name === "Verified" ? "Account verification" : badge.rarity}
                            {badge.equipped ? " · Featured" : ""}
                          </Text>
                        </View>
                      ),
                    }),
                }))}
              />
              <ProfileCollection
                title="Frames"
                empty="No public frames yet."
                items={showcase.cosmetics
                  .filter((item) => item.type === "frame")
                  .map((item) => ({
                    id: item.id,
                    name: item.name,
                    meta: `${item.rarity}${item.equipped ? " · Equipped" : ""}`,
                    art: (
                      <CosmeticPreview
                        item={item}
                        artworkOnly
                        thumbnail
                      />
                    ),
                    onPress: () => openCosmetic(item),
                  }))}
              />
              <ProfileCollection
                wide
                title="Entrances & mounts"
                empty="No public entrances yet."
                items={showcase.cosmetics
                  .filter((item) => item.type === "entrance")
                  .map((item) => ({
                    id: item.id,
                    name: item.name,
                    meta: `${item.rarity}${item.equipped ? " · Equipped" : ""}`,
                    art: <CosmeticPreview item={item} artworkOnly thumbnail />,
                    onPress: () => openCosmetic(item),
                  }))}
              />
              </>}
            </ProfileSection>
            <ProfileSection
              title="Moments"
              subtitle="A little more behind the voice"
            >
              {momentsError ? (
                <Text style={s.error}>
                  Moments could not load. Pull down to retry.
                </Text>
              ) : moments.length ? (
                moments.map((moment) => (
                  <View key={moment.id} style={s.moment}>
                    <Text style={s.momentDate}>
                      {new Date(moment.created_at).toLocaleDateString(
                        undefined,
                        { day: "numeric", month: "short", year: "numeric" },
                      )}
                    </Text>
                    {moment.body ? (
                      <Text style={s.momentBody}>{moment.body}</Text>
                    ) : null}
                    {moment.media_url ? (
                      moment.url ? (
                        moment.media_type === "video" ? (
                          <MediaPlayer uri={moment.url} />
                        ) : (
                          <PhotoViewer uri={moment.url} />
                        )
                      ) : (
                        <Text style={s.error}>
                          Media could not load. Pull down to refresh.
                        </Text>
                      )
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={s.empty}>No public moments yet.</Text>
              )}
            </ProfileSection>
            {uid !== userId && !friendship.accepted ? (
              <View style={s.connect}>
                {friendship.loading ? (
                  <ActivityIndicator color={p.teal} />
                ) : friendship.error ? (
                  <ControlRow
                    icon={<UserPlus size={19} color={p.teal} />}
                    title="Retry friendship check"
                    onPress={() => void friendship.reload()}
                  />
                ) : (
                  <ControlRow
                    icon={<UserPlus size={19} color={p.teal} />}
                    title={friendship.label}
                    disabled={
                      friendship.row?.status === "pending" &&
                      friendship.row.requested_by === uid
                    }
                    onPress={connect}
                  />
                )}
              </View>
            ) : null}
            {["owner", "super_admin"].includes(profile?.role ?? "") &&
            uid !== userId ? (
              <ProfileSection title="Member management" subtitle="Staff access">
                <ControlRow
                  icon={<Award size={19} color={p.gold} />}
                  title="Award member"
                  subtitle="Badges and temporary cosmetics"
                  onPress={() => navigation.navigate("StaffAward", { userId })}
                />
                <ControlRow
                  icon={<WandSparkles size={19} color={p.teal} />}
                  title="Support tools"
                  subtitle="Account and member assistance"
                  onPress={() => navigation.navigate("StaffHelp", { userId })}
                />
              </ProfileSection>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      {member && uid !== userId ? (
        <View
          style={[s.actions, { paddingBottom: Math.max(insets.bottom, 10) }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Message ${member.display_name}`}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => void message()}
            style={[s.primaryAction, busy && s.disabled]}
          >
            {busy ? (
              <ActivityIndicator color="#19221E" />
            ) : (
              <MessageCircle size={19} color="#19221E" />
            )}
            <Text style={s.primaryText}>Message</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={following ? "Unfollow member" : "Follow member"}
            accessibilityState={{
              disabled: following === null || busy,
              selected: !!following,
            }}
            disabled={following === null || busy}
            onPress={() => void follow()}
            style={[
              s.secondaryAction,
              (following === null || busy) && s.disabled,
            ]}
          >
            {following ? (
              <Check size={17} color={p.teal} />
            ) : (
              <UserPlus size={17} color={p.text} />
            )}
            <Text style={s.secondaryText}>
              {following ? "Following" : "Follow"}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <ProfileSheet
        visible={menuOpen && !!member}
        title="Profile actions"
        onClose={() => setMenuOpen(false)}
      >
        {friendship.accepted ? (
          <ControlRow
            icon={<UserMinus size={20} color={p.danger} />}
            title="Remove friend"
            onPress={() => {
              setMenuOpen(false);
              removeFriend();
            }}
          />
        ) : null}
        <ControlRow
          icon={<Shield size={20} color={p.danger} />}
          title="Block or report"
          subtitle="Manage your safety and privacy"
          onPress={() => {
            setMenuOpen(false);
            navigation.navigate("Safety", { userId });
          }}
        />
        <View style={s.privacyNote}>
          <Eye size={16} color={p.subtle} />
          <Text style={s.privacyText}>
            Profile visits may appear in this member’s visitor list.
          </Text>
        </View>
      </ProfileSheet>
      <ProfileSheet
        visible={!!detail && !!member}
        title={detail?.title ?? "Collection"}
        onClose={() => setDetail(null)}
      >
        {detail?.body}
      </ProfileSheet>
      <PhotoLightbox
        uri={visiblePhoto}
        title={photo?.kind === "cover" ? "Cover photo" : "Profile photo"}
        protectCapture
        identityKey={`${photoIdentity}:${photo?.kind ?? "closed"}`}
        onClose={() => setPhoto(null)}
      />
    </View>
  );
}
function ControlRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled = false,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[s.controlRow, disabled && s.disabled]}
    >
      <View style={s.controlIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={s.controlTitle}>{title}</Text>
        {subtitle ? <Text style={s.controlSub}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={18} color={p.subtle} />
    </Pressable>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: p.bg },
  cover: { overflow: "hidden" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  topLabel: {
    color: "#CBD8D5",
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.7,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(14,23,28,.4)",
  },
  loading: { padding: 30, minHeight: 220, alignItems: "center", gap: 16 },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 20 },
  link: { color: p.teal, fontSize: 14, fontWeight: "600" },
  error: { color: p.danger, fontSize: 13, lineHeight: 20 },
  inlineError: {
    color: p.danger,
    fontSize: 12,
    lineHeight: 18,
    marginHorizontal: 22,
    marginTop: 14,
  },
  identity: { marginTop: -84, paddingHorizontal: 24 },
  portraitLine: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  avatarWrap: { position: "relative", alignSelf: "flex-start" },
  identityStatus: { gap: 8, paddingBottom: 8, alignItems: "flex-end" },
  presence: { flexDirection: "row", alignItems: "center", gap: 6 },
  presenceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: p.teal,
  },
  presenceText: { color: p.subtle, fontSize: 12 },
  friendStatus: { flexDirection: "row", alignItems: "center", gap: 4 },
  nameLine: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: 9,
    rowGap: 7,
  },
  name: {
    color: p.text,
    fontSize: 27,
    lineHeight: 34,
    letterSpacing: -0.6,
    fontWeight: "700",
    flexShrink: 1,
  },
  idLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  handle: { color: p.muted, fontSize: 12, lineHeight: 18 },
  id: { color: p.subtle, fontSize: 12 },
  levels: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 7,
    marginTop: 14,
  },
  role: {
    color: p.gold,
    fontSize: 11,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  bio: { color: p.secondary, fontSize: 14, lineHeight: 22, marginTop: 14 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  tag: {
    color: p.muted,
    fontSize: 11,
    textTransform: "capitalize",
    backgroundColor: "#202B31",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  memberships: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  meta: {
    color: p.subtle,
    fontSize: 12,
    lineHeight: 18,
    textTransform: "capitalize",
  },
  empty: { color: p.subtle, fontSize: 13, lineHeight: 20, paddingVertical: 6 },
  total: { color: p.gold, fontSize: 20, fontWeight: "600" },
  detailArt: { alignItems: "center", paddingVertical: 16, gap: 20 },
  detailTitle: { color: p.text, fontSize: 20, fontWeight: "600" },
  moment: { gap: 9, paddingBottom: 8 },
  momentDate: { color: p.subtle, fontSize: 11 },
  momentBody: { color: p.text, fontSize: 14, lineHeight: 22 },
  connect: { marginHorizontal: 18, marginTop: 16 },
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
  },
  controlIcon: {
    width: 34,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
  },
  controlTitle: { color: p.text, fontSize: 14, fontWeight: "600" },
  controlSub: { color: p.subtle, fontSize: 12, lineHeight: 18, marginTop: 3 },
  privacyNote: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderColor: p.line,
    marginTop: 12,
  },
  privacyText: { flex: 1, color: p.subtle, fontSize: 12, lineHeight: 18 },
  actions: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 10,
    backgroundColor: p.bg,
    borderTopWidth: 1,
    borderColor: p.line,
  },
  primaryAction: {
    flex: 1.1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: p.teal,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryText: { color: "#19221E", fontSize: 14, fontWeight: "700" },
  secondaryAction: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  secondaryText: { color: p.text, fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.55 },
});
