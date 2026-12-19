import { useAuth } from "../context/AuthContext";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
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
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { PhotoLightbox } from "../components/PhotoLightbox";
import { VerificationBadge } from "../components/VerificationBadge";
import { useFriendship } from "../hooks/useFriendship";
import { useOnlineUsers } from "../hooks/useOnlineUsers";
import {
  profilePalette as sheet,
  ProfileTheme,
  ProfileSection,
  ProfileStats,
  ProfileCollection,
  ProfileSheet,
  ProfileGiftWall,
} from "../components/ProfilePresentation";
import { MembershipBadge } from "../components/TierEmblem";
import { decorationImage, useMemberDecorations } from "../services/memberDecorations";
import { IdentityRibbon, ProfileDecoration } from "../components/MemberDecorationArt";
import { MediaPlayer, PhotoViewer } from "../components/MediaPlayer";
import {
  ArrowLeft,
  Award,
  Check,
  Eye,
  ImageOff,
  Play,
  Quote,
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
type Moment = {
  id: string;
  body: string | null;
  media_type: string | null;
  media_url: string | null;
  created_at: string;
  url?: string;
};
const tracks = [
  { key: "user_level", track: "USER" },
  { key: "host_level", track: "HOST" },
  { key: "gifter_level", track: "GIFTER" },
] as const;
type PublicLevels = Partial<Record<(typeof tracks)[number]["key"], number>>;
type LevelResponse = PublicLevels & { user_id: string };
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
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(styles);
  const { profile } = useAuth(),
    userId = route.params?.userId ?? "",
    uid = profile?.id ?? "",
    insets = useSafeAreaInsets();
  const [memberState, setMember] = useState<Member | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [stats, setStats] = useState<Record<string, number> | null>(null),
    [levels, setLevels] = useState<PublicLevels | null | undefined>(undefined),
    [levelError, setLevelError] = useState(false),
    [detailsLoading, setDetailsLoading] = useState(true),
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
  const [moments, setMoments] = useState<Moment[]>([]);
  const [momentsLoading, setMomentsLoading] = useState(true);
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
  const knownPresence = isOnline || onlineUsers.offline?.has(userId);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [failedCover, setFailedCover] = useState<string | null>(null);
  const visibleId = uid && member?.id === userId && !error ? userId : null;
  const decorated = useMemberDecorations([visibleId], uid + ":" + userId + ":" + attempt);
  const decor = visibleId ? decorated.forUser(visibleId) : [];
  const alias = decor.find(row => row.membership_decorations.category === "custom_id")?.settings?.alias;
  const banner = decor.find(row => row.membership_decorations.category === "exclusive_banner");
  const theme = decor.find(row => row.membership_decorations.category === "custom_theme");
  const masksCover = !!theme || decor.some(row => row.membership_decorations.category === "profile_cover");
  const visibleCover = masksCover ? decorationImage(theme) : member?.cover_url;
  const coverKey = JSON.stringify([uid, userId, visibleCover, attempt]);
  const canOpenCover = !!visibleCover && failedCover !== coverKey;
  const photoKey = JSON.stringify([uid, userId, member?.avatar_url, attempt]);
  const canOpenAvatar = !!member?.avatar_url && failedPhoto !== photoKey;
  useEffect(() => {
    let active = true;
    if (!userId) {
      setLoading(false);
      setError("Choose a member to open their profile.");
      return;
    }
    setLoading(true);
    setDetailsLoading(true);
    setError("");
    const key = `${uid}:${userId}`;
    visitStats.current = null;
    if (loadedKey.current !== key) {
      loadedKey.current = key;
      setMember(null);
      recordedVisit.current = "";
      setVisitError(false);
      setStats(null);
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
        ...(f.error ? { follows: "Follow status could not load. Pull down to retry." } : {}),
        ...(s.error ? { stats: "Profile counts could not load. Pull down to retry." } : {}),
      });
      setMember(loadedMember);
      setStats(visitStats.current?.key === key ? visitStats.current.data : s.error ? null : s.data);
      setDetailsLoading(false);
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
    // The points view is private. Peers expose only their approved level chips.
    let active = true;
    setLevels(undefined);
    setLevelError(false);
    if (!uid || !userId || member?.id !== userId) return;
    const source = uid === userId
      ? supabase.from("profile_levels")
          .select("user_id,user_level,host_level,gifter_level")
          .eq("user_id", uid)
          .maybeSingle<LevelResponse>()
      : supabase.rpc("member_badge_levels", { p_user: userId }).maybeSingle<LevelResponse>();
    void captureProfileRequest<LevelResponse>(source).then(({ data, error }) => {
      if (!active) return;
      setLevelError(!!error);
      setLevels(!error && data?.user_id === userId ? data : null);
    });
    return () => { active = false; };
  }, [uid, userId, member?.id, attempt]);
  useEffect(() => {
    let active = true;
    setMoments([]);
    setMomentsLoading(true);
    if (!uid || !userId || member?.id !== userId) return;
    setMomentsError(false);
    void (async () => {
      const { data, error } = await supabase
        .from("moments")
        .select("id,body,media_type,media_url,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(3);
      if (error) throw error;
      if (!active) return;
      const rows = await Promise.all(
        (data ?? []).map(async (row) => {
          if (!row.media_url) return row;
          const { data: media, error: signingError } = await captureProfileRequest(supabase.storage
            .from("moment-media")
            .createSignedUrl(row.media_url, 3600));
          return { ...row, url: signingError ? undefined : media?.signedUrl };
        }),
      );
      if (active) setMoments(rows);
    })().catch(() => {
      if (active) setMomentsError(true);
    }).finally(() => {
      if (active) setMomentsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [uid, userId, member?.id, attempt]);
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
          <Text style={s.sheetMeta}>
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
    ? photo.kind === "avatar" ? (canOpenAvatar ? member.avatar_url : null) : (canOpenCover ? visibleCover : null)
    : null;
  const visibleTracks = tracks.flatMap(({ key, track }) => {
    const level = levels?.[key];
    return typeof level === "number" && Number.isInteger(level) && level >= 1 && level <= 100
      ? [{ track, level }] : [];
  });
  const publicBadges = showcase.badges
    .filter(b => member?.verified || b.artwork_key !== "verified" || b.name !== "Verified")
    .sort((a, b) => Number(b.equipped) - Number(a.equipped));
  type PublicBadge = (typeof publicBadges)[number];
  const badgeLabel = (badge: PublicBadge) => {
    const base = badge.artwork_key === "verified" && badge.name === "Verified" ? "Account verification" : badge.rarity;
    return base + (badge.equipped ? " · Featured" : "");
  };
  const showBadge = (badge: PublicBadge) =>
    setDetail({
      title: badge.name,
      body: (
        <View style={s.detailArt}>
          <BadgeCrest name={badge.name} artworkKey={badge.artwork_key} size={160} reveal />
          <BadgeExplanation artworkKey={badge.artwork_key} name={badge.name} />
          <Text style={s.sheetMeta}>{badgeLabel(badge)}</Text>
        </View>
      ),
    });
  const showBadges = () => setDetail({
    title: "Achievements",
    body: (
      <ProfileCollection
        title="Badges & medals"
        empty="No public badges yet."
        items={publicBadges.map((badge) => ({
          id: badge.id,
          name: badge.name,
          meta: badgeLabel(badge),
          art: <BadgeCrest name={badge.name} artworkKey={badge.artwork_key} size={72} />,
          onPress: () => showBadge(badge),
        }))}
      />
    ),
  });
  const retryMoments = () => {
    setDetail(null);
    setAttempt(value => value + 1);
  };
  const showMoments = (posts: Moment[]) => setDetail({
    title: posts.length === 1 ? "Moment" : "Recent moments",
    body: (
      <>
        {posts.map((moment) => (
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
                  <MediaPlayer uri={moment.url} onRetry={retryMoments} />
                ) : (
                  <PhotoViewer uri={moment.url} onRetry={retryMoments} />
                )
              ) : (
                <Pressable accessibilityRole="button" onPress={retryMoments} style={s.retry}>
                  <Text style={s.sheetError}>Media unavailable. Tap to retry.</Text>
                </Pressable>
              )
            ) : null}
          </View>
        ))}
      </>
    ),
  });
  return <ProfileTheme.Provider value={p}>
    <View style={s.page}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!member}
            tintColor={p.accent}
            onRefresh={() => { setAttempt((v) => v + 1); setVisitAttempt((v) => v + 1); }}
          />
        }
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        <View style={[s.cover, { height: 236 + insets.top }]}>
          <Image
            key={coverKey}
            source={!masksCover && canOpenCover && member?.cover_url
              ? { uri: member.cover_url }
              : require("../../assets/room-previews/moon-garden.png")}
            accessible={false}
            resizeMode="cover"
            style={s.coverImage}
            onError={!masksCover && canOpenCover ? () => setFailedCover(coverKey) : undefined}
          />
          {member && !!decor.length && <ProfileDecoration rows={decor} name={member.display_name} />}
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(17,11,35,.54)", "transparent", "rgba(17,11,35,.16)"]}
            locations={[0, 0.48, 1]}
            style={StyleSheet.absoluteFill}
          />
          {canOpenCover ? <Pressable
            accessibilityRole="button"
            accessibilityLabel="View cover photo"
            style={StyleSheet.absoluteFill}
            onPress={() => setPhoto({ identity: photoIdentity, kind: "cover" })}
          /> : null}
          <View pointerEvents="box-none" style={[s.topBar, { paddingTop: insets.top + 8 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.goBack()}
              style={s.iconButton}
            >
              <ArrowLeft size={22} color="white" />
            </Pressable>
            {member && uid !== userId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Profile actions"
                onPress={() => setMenuOpen(true)}
                style={s.iconButton}
              >
                <MoreHorizontal size={23} color="white" />
              </Pressable>
            ) : null}
          </View>
        </View>
        {loading && !member ? (
          <View style={s.loading}>
            <ActivityIndicator color={p.accent} />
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
            <View pointerEvents="box-none" style={s.identity}>
              <View pointerEvents="box-none" style={s.portraitLine}>
                <Pressable
                  accessibilityRole={canOpenAvatar ? "button" : undefined}
                  accessibilityLabel={canOpenAvatar ? "View profile photo" : undefined}
                  disabled={!canOpenAvatar}
                  onPress={() => setPhoto({ identity: photoIdentity, kind: "avatar" })}
                  style={s.avatarWrap}
                >
                  {frameSku ? (
                    <AnimatedSeatFrame
                      variant={resolveFrameVariant(frameSku)}
                      size={118}
                    >
                      <Avatar
                        name={member.display_name}
                        key={photoKey} onPhotoError={() => setFailedPhoto(photoKey)} uri={member.avatar_url}
                        verified={member.verified}
                        role={member.role as any}
                        size={91}
                      />
                    </AnimatedSeatFrame>
                  ) : (
                    <Avatar
                      name={member.display_name}
                      key={photoKey} onPhotoError={() => setFailedPhoto(photoKey)} uri={member.avatar_url}
                      verified={member.verified}
                      role={member.role as any}
                      size={96}
                    />
                  )}
                  {knownPresence && <OnlineDot online={isOnline} size={15} />}
                </Pressable>
                {knownPresence || friendship.accepted ? (
                  <View style={s.identityStatus}>
                    {knownPresence && <View style={s.presence}>
                      <View
                        style={[
                          s.presenceDot,
                          !isOnline && { backgroundColor: p.subtle },
                        ]}
                      />
                      <Text
                        style={[s.presenceText, isOnline && { color: p.accent }]}
                      >
                        {isOnline ? "Online now" : "Offline"}
                      </Text>
                    </View>}
                    {friendship.accepted ? (
                      <View style={s.friendStatus}>
                        <Check size={13} color={p.accent} />
                        <Text style={s.meta}>Friends</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
              <View style={s.nameLine}>
                <Text accessibilityRole="header" style={s.name}>{member.display_name}</Text>
                {isOfficialIdentity(member) ? <OfficialTag /> : null}
              </View>
              <View style={s.idLine}>
                <Text style={s.handle}>
                  @{(member.username || "member").replace(/^@/, "")}
                </Text>
                <Text style={s.id}>ID {member.public_id}</Text>
                {!!alias && <Text style={s.handle}>#{alias}</Text>}
                {member.verified ? (
                  <VerificationBadge size={16} />
                ) : null}
              </View>
              {levels === undefined || visibleTracks.length || role ? (
                <View style={s.levels}>
                  {levels === undefined ? (
                    <ActivityIndicator size="small" accessibilityLabel="Loading member levels" color={p.accent} />
                  ) : null}
                  {visibleTracks.map(({ track, level }) => (
                    <LevelBadge key={track} track={track} level={level} />
                  ))}
                  {role ? <Text style={s.role}>{role}</Text> : null}
                </View>
              ) : null}
              {levelError ? <Text style={s.fieldError}>Levels could not load. Pull down to retry.</Text> : null}
              {(member.avatar_url && !canOpenAvatar) || (visibleCover && !canOpenCover) ? (
                <Text style={s.fieldError}>Photo unavailable. Pull down to retry.</Text>
              ) : null}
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
            </View>
            {banner && <View style={{ marginHorizontal:16, marginVertical:6 }}>
              <IdentityRibbon item={banner.membership_decorations} name={member.display_name} />
            </View>}
            {stats ? (
              <ProfileStats
                items={[
                  { label: "Fans", value: stats.followers_count ?? "—" },
                  { label: "Following", value: stats.following_count ?? "—" },
                  { label: "Friends", value: stats.friends_count ?? "—" },
                  {
                    label: "Visitors",
                    value: stats.visitors_count ?? "—",
                    onPress: () => uid === userId
                      ? navigation.navigate("SocialList", { kind: "visitors" })
                      : Alert.alert("Private visitor list", "Only this member can open their visitor list. Open Visitors on your own profile to see who visited you."),
                  },
                ]}
              />
            ) : null}
            {sectionErrors.stats ? <Text style={s.inlineError}>{sectionErrors.stats}</Text> : null}
            {visitError ? <Pressable accessibilityRole="button" accessibilityLabel="Retry recording profile visit" onPress={() => setVisitAttempt((v) => v + 1)}><Text style={s.inlineError}>Your visit could not be recorded. Tap to retry.</Text></Pressable> : null}
            {sectionErrors.follows ? <Text style={s.inlineError}>{sectionErrors.follows}</Text> : null}
            <View style={s.highlights}>
              <Highlight
                title="Moments"
                label="View recent moments"
                action={moments.length ? () => showMoments(moments) : undefined}
                loading={momentsLoading}
                error={momentsError ? "Moments could not load. Pull down to retry." : undefined}
                empty="No public moments yet."
              >
                {moments.map((moment, index) => (
                  <Pressable
                    key={moment.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open moment ${index + 1}${moment.body ? ", " + moment.body.slice(0, 70) : ""}`}
                    onPress={() => showMoments([moment])}
                    style={s.previewTarget}
                  >
                    <MomentPreview moment={moment} />
                  </Pressable>
                ))}
              </Highlight>
              <Highlight
                title="Top fans"
                label="See all top fans"
                action={() => navigation.navigate("TopGifters", { userId })}
                loading={detailsLoading}
                error={sectionErrors.supporters}
                empty="No public supporters yet."
              >
                {topGifters.map(({ sender_id, profile: fan, total_coin_value }, index) => (
                  <Pressable
                    key={sender_id}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${fan.display_name || "Member"}'s profile`}
                    accessibilityHint={`Rank ${index + 1}, ${Number(total_coin_value).toLocaleString()} coins`}
                    onPress={() => navigation.push("MemberProfile", { userId: sender_id })}
                    style={s.previewTarget}
                  >
                    <Avatar name={fan.display_name || "Member"} uri={fan.avatar_url} size={30} verified={fan.verified} role={fan.role} />
                    <View style={[s.rank, { backgroundColor: ["#FFD66D", "#D0D9E7", "#F5B189"][index] }]}>
                      <Text style={s.rankNumber}>{index + 1}</Text>
                    </View>
                  </Pressable>
                ))}
              </Highlight>
              <Highlight
                title="Achievements"
                label="View all achievements"
                action={publicBadges.length ? showBadges : undefined}
                loading={detailsLoading}
                error={sectionErrors.showcase}
                empty="No public badges yet."
              >
                {publicBadges.slice(0, 3).map((badge) => (
                  <Pressable key={badge.id} accessibilityRole="button" accessibilityLabel={`View ${badge.name}`}
                    onPress={() => showBadge(badge)} style={s.previewTarget}>
                    <BadgeCrest name={badge.name} artworkKey={badge.artwork_key} size={38} />
                  </Pressable>
                ))}
              </Highlight>
            </View>
            {member.bio || member.country_code || member.languages?.length || gender ? (
              <View style={s.about}>
                <Text accessibilityRole="header" style={s.aboutTitle}>About me</Text>
                {member.bio ? <Text style={s.bio}>{member.bio}</Text> : null}
                {member.country_code || member.languages?.length || gender ? (
                  <View style={s.tags}>
                    {member.country_code ? (
                      <Text style={s.tag}>{member.country_code}</Text>
                    ) : null}
                    {gender ? <Text style={s.tag}>{gender}</Text> : null}
                    {(member.languages ?? []).map((language) => (
                      <Text key={language} style={s.tag}>
                        {language}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
            <ProfileSection
              title="Gifts received"
              subtitle="Recent gifts from the community"
              accessory={
                stats?.gifts_received_count != null ? (
                  <Text style={s.total}>{Number(stats.gifts_received_count).toLocaleString()}</Text>
                ) : null
              }
            >
              {detailsLoading ? <ActivityIndicator accessibilityLabel="Loading gifts" color={p.accent} /> : sectionErrors.gifts ? <Text style={s.inlineError}>{sectionErrors.gifts}</Text> : gifts.length ? (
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
            {showcase.cosmetics.length ? (
              <ProfileSection title="Collections" accessory={<Text style={s.meta}>{showcase.cosmetics.length}</Text>}>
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
              </ProfileSection>
            ) : null}
            {uid !== userId && !friendship.accepted ? (
              <View style={s.connect}>
                {friendship.loading ? (
                  <ActivityIndicator color={p.accent} />
                ) : friendship.error ? (
                  <ControlRow
                    icon={<UserPlus size={19} color={p.accent} />}
                    title="Retry friendship check"
                    onPress={() => void friendship.reload()}
                  />
                ) : (
                  <ControlRow
                    icon={<UserPlus size={19} color={p.accent} />}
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
                  icon={<WandSparkles size={19} color={p.accent} />}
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
              <ActivityIndicator color="#fff" />
            ) : (
              <MessageCircle size={19} color="#fff" />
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
              <Check size={17} color={p.accent} />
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
            inSheet
            icon={<UserMinus size={20} color={sheet.danger} />}
            title="Remove friend"
            onPress={() => {
              setMenuOpen(false);
              removeFriend();
            }}
          />
        ) : null}
        <ControlRow
          inSheet
          icon={<Shield size={20} color={sheet.danger} />}
          title="Block or report"
          subtitle="Manage your safety and privacy"
          onPress={() => {
            setMenuOpen(false);
            navigation.navigate("Safety", { userId });
          }}
        />
        <View style={s.privacyNote}>
          <Eye size={16} color={sheet.subtle} />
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
        {member ? detail?.body : null}
      </ProfileSheet>
      <PhotoLightbox
        uri={visiblePhoto}
        title={photo?.kind === "cover" ? "Cover photo" : "Profile photo"}
        protectCapture
        identityKey={`${photoIdentity}:${photo?.kind ?? "closed"}`}
        onClose={() => setPhoto(null)}
      />
    </View>
  </ProfileTheme.Provider>;
}
function Highlight({
  title,
  label,
  children,
  action,
  loading,
  empty,
  error,
}: {
  title: string;
  label: string;
  children: React.ReactNode;
  action?: () => void;
  loading: boolean;
  empty: string;
  error?: string;
}) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(styles);
  const hasContent = React.Children.count(children) > 0;
  return (
    <View style={s.highlight}>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={action}
          style={({ pressed }) => [StyleSheet.absoluteFill, pressed && s.highlightPressed]}
        />
      ) : null}
      <View pointerEvents="none" style={s.highlightHeading}>
        <Text accessible={!action} style={s.highlightTitle}>{title}</Text>
        {!loading && (error || !hasContent) ? (
          <Text style={error ? s.fieldError : s.highlightEmpty}>{error || empty}</Text>
        ) : null}
      </View>
      {loading ? (
        <ActivityIndicator size="small" accessibilityLabel={`Loading ${title}`} color={p.accent} />
      ) : !error && hasContent ? (
        <View pointerEvents="box-none" style={s.previews}>{children}</View>
      ) : null}
      {action ? (
        <View pointerEvents="none"><ChevronRight size={17} color={p.muted} /></View>
      ) : null}
    </View>
  );
}

function MomentPreview({ moment }: { moment: Moment }) {
  const { profile: p } = useAppTheme();
  const s = useThemeStyles(styles);
  const [failed, setFailed] = useState(false);
  return (
    <View style={s.momentTile}>
      {!moment.media_url ? (
        moment.body?.trim() ? (
          <Text style={s.momentExcerpt} numberOfLines={2}>{moment.body.trim()}</Text>
        ) : <Quote size={18} color={p.accent} />
      ) : !moment.url || failed ? (
        <ImageOff size={17} color={p.muted} />
      ) : moment.media_type === "video" ? (
        <Play size={16} color={p.accent} fill={p.accent} />
      ) : (
        <Image
          source={{ uri: moment.url }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessible={false}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

function ControlRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled = false,
  inSheet = false,
}: {
  inSheet?: boolean;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const s = useThemeStyles(styles);
  const { profile } = useAppTheme();
  const p = inSheet ? sheet : profile;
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
        <Text style={[s.controlTitle, { color: p.text }]}>{title}</Text>
        {subtitle ? <Text style={[s.controlSub, { color: p.subtle }]}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={18} color={p.subtle} />
    </Pressable>
  );
}
const styles = ({ dark, profile: p, tokens }: AppPalette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: p.bg },
  cover: { overflow: "hidden", backgroundColor: "#25213B" },
  coverImage: { position: "absolute", width: "100%", height: "100%" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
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
  link: { color: p.accent, fontSize: 14, fontWeight: "600" },
  error: { color: tokens.red, fontSize: 13, lineHeight: 20 },
  inlineError: {
    color: tokens.red,
    fontSize: 12,
    lineHeight: 18,
    marginHorizontal: 22,
    marginTop: 14,
  },
  identity: { marginTop: -68, paddingHorizontal: 18 },
  portraitLine: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 9,
  },
  avatarWrap: { position: "relative", alignSelf: "flex-start" },
  identityStatus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    flexShrink: 1,
    gap: 9,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: p.bg,
  },
  presence: { minHeight: 21, flexDirection: "row", alignItems: "center", gap: 6 },
  presenceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: p.accent,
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
    marginTop: 4,
  },
  handle: { color: p.muted, fontSize: 12, lineHeight: 18 },
  id: { color: p.subtle, fontSize: 12 },
  levels: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 7,
    marginTop: 9,
  },
  role: {
    color: p.gold,
    fontSize: 11,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  highlights: { gap: 9, marginTop: 16, marginHorizontal: 16 },
  highlight: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: p.surface,
    overflow: "hidden",
  },
  highlightPressed: { backgroundColor: p.soft },
  highlightHeading: { flex: 1, paddingVertical: 5 },
  highlightTitle: { fontSize: 15, fontWeight: "600", color: p.text },
  highlightEmpty: { color: p.muted, fontSize: 12, marginTop: 3 },
  fieldError: { color: tokens.red, fontSize: 12, lineHeight: 18, marginTop: 4 },
  previews: { flexDirection: "row", alignItems: "center" },
  previewTarget: { width: 44, height: 46, justifyContent: "center", alignItems: "center" },
  momentExcerpt: { fontSize: 10, lineHeight: 12, paddingHorizontal: 3, fontWeight: "600", color: p.accent },
  momentTile: {
    height: 38, width: 38, borderRadius: 11,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
    backgroundColor: dark ? "#32294C" : "#EDE7FF",
  },
  rank: {
    position: "absolute", bottom: 1, right: 0,
    width: 18, height: 18, borderRadius: 9,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1.5, borderColor: p.surface,
  },
  rankNumber: { color: "#3D2519", fontSize: 10, fontWeight: "800" },
  about: { marginHorizontal: 20, marginTop: 24, marginBottom: 6 },
  aboutTitle: { color: p.text, fontSize: 18, fontWeight: "700" },
  bio: { color: p.muted, fontSize: 15, lineHeight: 23, marginTop: 8 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 },
  tag: {
    color: p.muted,
    fontSize: 11,
    textTransform: "capitalize",
    backgroundColor: p.surface,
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
  sheetMeta: { color: sheet.secondary, fontSize: 13, lineHeight: 19 },
  sheetError: { color: sheet.danger, fontSize: 13, lineHeight: 19 },
  detailTitle: { color: sheet.text, fontSize: 20, fontWeight: "600" },
  moment: { gap: 9, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: sheet.line },
  momentDate: { color: sheet.muted, fontSize: 11 },
  momentBody: { color: sheet.text, fontSize: 14, lineHeight: 22 },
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
    borderColor: sheet.line,
    marginTop: 12,
  },
  privacyText: { flex: 1, color: sheet.subtle, fontSize: 12, lineHeight: 18 },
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
    borderRadius: 26,
    backgroundColor: "#6A44C7",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  secondaryAction: {
    flex: 1,
    minHeight: 48,
    borderRadius: 26,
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
