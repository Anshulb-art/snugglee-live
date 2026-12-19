import { readEntranceStyle, type EntranceStyle } from "./entranceStyle";
import { RoomStyleCard, useEquippedStyle, type RoomCosmetic } from "./RoomStyleCard";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, UserRoundCheck, UserRoundPlus } from "lucide-react-native";
import { useEntranceMotionPreference } from "./RoomEntranceBanner";
import { useNavigation } from "@react-navigation/native";
import { MembershipBadge } from "../components/TierEmblem";
import { useMemberDecorations } from "../services/memberDecorations";
import { ProfileCardTrim } from "./RoomPrivileges";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { BadgeCrest } from "../components/BadgeCrest";
import { LevelBadge } from "../components/LevelBadge";
import { ChevronRight, Gift, MessageCircle, Plus, RefreshCw, X } from "../components/VoiceIcons";
import { captureProfileRequest } from "../services/profileRequests";
import { useAuth, type Levels, type Profile, type SocialStats } from "../context/AuthContext";
import { useFriendship } from "../hooks/useFriendship";
import { memberPermissions } from "../services/roomModeration";
import { microphoneLabel } from "./microphoneLabels";
import { controlRoomMic, setRoomAdmin } from "../services/mic";
import { supabase } from "../services/supabase";
import { usePersonalBlock } from "../hooks/usePersonalBlock";
import { MemberSafety } from "./MemberSafety";
import { type RoomPerson, type RoomSnapshot, checkedRpc, liveAction, moderationAction } from "./api";
import { useLiveRoom } from "./LiveRoomProvider";
import { Action, roomStyles as s, Sheet } from "./RoomSurface";
import { GuestMicControls, ModerationDurationSheet } from "./ModerationSheet";
import { useRoomTone } from "./RoomTone";
type ProfileProps = {
  identity?: { vip: number; aristocracy: number; aristocracyName?: string };
  person: RoomPerson;
  onClose: () => void;
  onGift: (id: string) => void;
};
type Tracks = Pick<Levels, "user_level" | "host_level" | "gifter_level">;
type Counts = Pick<SocialStats, "followers_count" | "following_count">;
type Award = { id: string; artwork_key: string; name: string; equipped: boolean };
type Showcase = { badges?: Award[]; cosmetics?: RoomCosmetic[] };

function hasLevel(level?: number): level is number {
  return typeof level === "number" && Number.isInteger(level) && level > 0 && level <= 100;
}

function Count({ label, value }: { label: string; value?: number | null }) {
  const tone = useRoomTone();
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return null;
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={styles.count}>
      <Text style={[styles.number, { color: tone.text }]}>{value.toLocaleString()}</Text>
      <Text style={[styles.caption, { color: tone.muted }]}>{label}</Text>
    </View>
  );
}

async function readCounts(id: string) {
  const { data, error } = await captureProfileRequest<Counts>(
    supabase
      .from("profile_social_stats")
      .select("followers_count,following_count")
      .eq("user_id", id)
      .maybeSingle(),
  );
  return error ? null : data;
}

type ContactActionProps = {
  label: string;
  caption?: string;
  hint?: string;
  icon: React.ReactNode;
  filled?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void | Promise<unknown>;
  onError: (message: string) => void;
  failure: string;
};

// The native press event may repeat before React paints a busy state. Lock each
// action separately, while leaving dismissal and personal safety available.
function ContactAction({
  label,
  caption,
  hint,
  icon,
  filled,
  loading,
  disabled,
  onPress,
  onError,
  failure,
}: ContactActionProps) {
  const tone = useRoomTone();
  const pending = useRef(false);
  const active = useRef(true);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const waiting = !!loading || busy;
  const unavailable = !!disabled || waiting;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ busy: waiting, disabled: unavailable }}
      disabled={unavailable}
      style={({ pressed }) => [
        styles.contactButton,
        { opacity: disabled && !waiting ? 0.55 : pressed ? 0.72 : 1 },
      ]}
      onPress={async () => {
        if (unavailable || pending.current || !active.current) return;
        pending.current = true;
        setBusy(true);
        onError("");
        try {
          await onPress();
        } catch {
          if (active.current) onError(failure);
        } finally {
          pending.current = false;
          if (active.current) setBusy(false);
        }
      }}
    >
      <View style={[styles.glyph, { backgroundColor: filled ? tone.accent : tone.panel }]}>
        {waiting ? <ActivityIndicator size="small" color={filled ? tone.onAccent : tone.accent} /> : icon}
      </View>
      <Text style={[styles.actionText, { color: tone.text }]}>{caption ?? label}</Text>
    </Pressable>
  );
}

export function UserQuickProfile(props: ProfileProps) {
  const { session, profile } = useAuth();
  const live = useLiveRoom();
  const nav = useNavigation<any>();
  const uid = session?.user.id;
  const snap = live.snapshot;
  const id = props.person.user_id;
  if (!snap || !uid || (profile?.id && profile.id !== uid)) return null;

  // A chat message can outlive its sender's visit. Never keep an old seat, gift
  // target, open confirmation or animation alive from the original tap.
  const target = snap.members.find((member) => member.user_id === id);
  const own = snap.members.find((member) => member.user_id === uid);
  if (!target || !own) {
    return (
      <Sheet title={own ? "Left this room" : "Room unavailable"} visible onClose={props.onClose}>
        {own && (
          <>
            <Action
              label="View full profile"
              onPress={() => {
                props.onClose();
                nav.navigate("MemberProfile", { userId: id });
              }}
            />
            <Action
              label="Report"
              onPress={() => {
                props.onClose();
                nav.navigate("Safety", { userId: id, roomId: snap.room.id });
              }}
            />
          </>
        )}
      </Sheet>
    );
  }
  return (
    <PresentMember
      key={[snap.room.id, uid, id].join(":")}
      {...props}
      person={target}
      own={own}
      profile={profile}
      snap={snap}
      refresh={live.refresh}
    />
  );
}

function PresentMember({
  person: target,
  own,
  profile,
  snap,
  refresh,
  onClose,
  onGift,
  identity,
}: ProfileProps & {
  own: RoomPerson;
  profile: Profile | null;
  snap: RoomSnapshot;
  refresh: () => Promise<void>;
}) {
  const nav = useNavigation<any>(),
    tone = useRoomTone(),
    uid = own.user_id,
    id = target.user_id,
    name = target.profiles.display_name;
  const insets = useSafeAreaInsets();
  const reduced = useEntranceMotionPreference(tone.key !== "quiet");
  const permissions = memberPermissions(
    { id: uid, platformRole: profile?.role, roomRole: own.room_role },
    { id, platformRole: target.profiles.role, roomRole: target.room_role },
    snap.room.created_by,
  );
  const [scope, setScope] = useState<string | null>(null),
    [following, setFollowing] = useState<boolean | null>(null),
    [levels, setLevels] = useState<Tracks | null>(null),
    [stats, setStats] = useState<Counts | null>(null),
    [followFailed, setFollowFailed] = useState(false),
    [followAttempt, setFollowAttempt] = useState(0),
    [bio, setBio] = useState<string | null>(null),
    [moments, setMoments] = useState<number | null>(null),
    [showcase, setShowcase] = useState<Showcase | null>(null),
    [error, setError] = useState(""),
    [move, setMove] = useState(false);
  const countVersion = useRef(0);
  const block = usePersonalBlock(uid, id);
  const readable = uid === id || (block.blocked === false && !block.loading);
  const decorated = readable && tone.key !== "quiet" && !scope;
  const decorationState = useMemberDecorations(decorated ? [id] : [], uid + ":" + snap.room.id);
  const decor = decorated ? decorationState.forUser(id) : [];
  const alias = decor.find(row => row.membership_decorations.category === "custom_id")?.settings?.alias;
  const canContact = readable && uid !== id && !block.saving;
  const friendship = useFriendship(uid, canContact ? id : undefined);
  const { frame, entrance } = useEquippedStyle(readable ? showcase?.cosmetics : null);
  // A native confirmation or conversation request can resolve after the
  // room changed underneath the sheet. Invalidate those handlers on cleanup.
  const contactVersion = useRef(0);
  const permissionVersion = useRef(0);
  useLayoutEffect(
    () => () => {
      contactVersion.current++;
    },
    [canContact],
  );
  useLayoutEffect(
    () => () => {
      permissionVersion.current++;
    },
    [
      canContact,
      own.room_role,
      profile?.role,
      target.room_role,
      target.profiles.role,
      target.seat_number,
      snap.room.created_by,
    ],
  );
  const [replayStyle, setReplayStyle] = useState<{ id: string; mode: EntranceStyle } | null>(null);
  useEffect(() => {
    if (!entrance) return;
    let mounted = true;
    void readEntranceStyle(id).then((mode) => {
      if (mounted) setReplayStyle({ id, mode: mode ?? "ride" });
    });
    return () => {
      mounted = false;
    };
  }, [id, entrance?.sku]);
  const canModerate = permissions.moderate;
  const permanent = snap.room.created_by === uid || ["owner", "super_admin"].includes(profile?.role ?? "");
  const seat = snap.seats.find((row) => row.seat_number === target.seat_number);
  const roomMuted = !!snap.settings?.mute_all && id !== snap.room.created_by;
  useEffect(() => {
    if (!canModerate) {
      setScope(null);
      setMove(false);
    }
  }, [canModerate]);
  // Render the live identity immediately. Each optional section resolves on its
  // own so a slow showcase never delays a follow button or the safety tools.
  useEffect(() => {
    setLevels(null);
    setShowcase(null);
    setBio(null);
    setMoments(null);
    setError("");
    if (!readable) return;
    let active = true;
    function load<T>(
      request: PromiseLike<{ data: T | null; error: unknown }>,
      save: (value: T | null) => void,
    ) {
      void captureProfileRequest(request).then(({ data, error }) => {
        if (!active) return;
        // Older rooms may lack the optional public level endpoint. Omitted
        // details never imply a profile failure or a right to read private data.
        if (!error) save(data);
      });
    }
    load<Tracks & { user_id: string }>(
      uid === id
        ? supabase
            .from("profile_levels")
            .select("user_id,user_level,host_level,gifter_level")
            .eq("user_id", id)
            .maybeSingle()
        : supabase.rpc("member_badge_levels", { p_user: id }).maybeSingle(),
      (row) => {
        if (row?.user_id === id) setLevels(row);
      },
    );
    load<Showcase>(supabase.rpc("public_profile_showcase", { p_user: id }), setShowcase);
    load<{ bio: string | null }>(supabase.from("profiles").select("bio").eq("id", id).maybeSingle(), (row) =>
      setBio(typeof row?.bio === "string" ? row.bio.trim() : null),
    );
    // The aggregate moments_count includes private posts. Count public rows
    // through RLS without downloading any text or media into the room.
    void Promise.resolve(
      supabase
        .from("moments")
        .select("id", { count: "exact", head: true })
        .eq("user_id", id)
        .eq("visibility", "public"),
    )
      .then(({ count, error }) => {
        if (active && !error) setMoments(count);
      })
      .catch(() => {
        /* This optional counter stays hidden when unavailable. */
      });
    return () => {
      active = false;
    };
  }, [uid, id, readable]);
  useEffect(() => {
    setFollowing(null);
    setFollowFailed(false);
    if (!readable || uid === id) return;
    let active = true;
    void captureProfileRequest(
      supabase
        .from("follows")
        .select("follower_id")
        .eq("follower_id", uid)
        .eq("following_id", id)
        .maybeSingle(),
    ).then(({ data, error }) => {
      if (!active) return;
      if (error) setFollowFailed(true);
      else setFollowing(!!data);
    });
    return () => {
      active = false;
    };
  }, [uid, id, readable, followAttempt]);

  useEffect(() => {
    setStats(null);
    if (!readable) return;
    const version = ++countVersion.current;
    void readCounts(id).then((counts) => {
      if (version === countVersion.current) setStats(counts);
    });
    return () => {
      countVersion.current++;
    };
  }, [id, readable]);

  async function changeFollow() {
    if (followFailed) {
      setFollowAttempt((n) => n + 1);
      return;
    }
    if (!canContact || following === null) return;
    const current = contactVersion.current;
    const result = following
      ? await supabase.from("follows").delete().eq("follower_id", uid).eq("following_id", id)
      : await supabase.from("follows").insert({ follower_id: uid, following_id: id });
    if (result.error) throw result.error;
    if (current !== contactVersion.current) return;
    // Keep confirmed values on screen while the refreshed count is loading.
    // Never manufacture a +1 or let an earlier read overwrite this result.
    const version = ++countVersion.current;
    const counts = await readCounts(id);
    if (current !== contactVersion.current || version !== countVersion.current) return;
    setFollowing(!following);
    setStats(counts);
  }

  const featured =
    readable && Array.isArray(showcase?.badges)
      ? showcase.badges
          .filter(
            (badge) =>
              badge?.equipped === true &&
              badge.id &&
              typeof badge.name === "string" &&
              badge.name.trim() &&
              typeof badge.artwork_key === "string" &&
              badge.artwork_key.trim() &&
              (badge.artwork_key !== "verified" ||
                badge.name !== "Verified" ||
                target.profiles.verified === true),
          )
          .slice(0, 3)
      : [];

  const portrait = (
    <Avatar
      size={78}
      name={name}
      uri={target.profiles.avatar_url}
      role={target.profiles.role}
      verified={target.profiles.verified === true}
    />
  );
  const roomRole =
    id === snap.room.created_by
      ? "Room host"
      : ["cohost", "moderator"].includes(target.room_role)
        ? "Room admin"
        : target.seat_number
          ? microphoneLabel(target.seat_number)
          : "Listening";
  const genderLabels: Record<string, string> = {
    woman: "Woman",
    man: "Man",
    non_binary: "Non-binary",
    self_described: "Other",
  };
  const gender = genderLabels[target.profiles.gender ?? ""];
  const openProfile = () => {
    onClose();
    nav.navigate("MemberProfile", { userId: id });
  };
  const after = async (work: Promise<unknown>) => {
    await work;
    await refresh();
  };
  const confirm = (title: string, body: string, act: () => Promise<void>) =>
    new Promise<void>((resolve) => {
      const current = permissionVersion.current;
      Alert.alert(
        title,
        body,
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve() },
          {
            text: "Confirm",
            style: "destructive",
            onPress: () => {
              if (current !== permissionVersion.current) return resolve();
              void act()
                .catch((e) => {
                  if (current === permissionVersion.current) Alert.alert("Action failed", e.message);
                })
                .finally(resolve);
            },
          },
        ],
        { cancelable: true, onDismiss: resolve },
      );
    });
  const moderation = scope && canModerate;
  const outgoing = friendship.row?.status === "pending" && friendship.row.requested_by === uid;
  const incoming = friendship.row?.status === "pending" && !outgoing;
  const relationship = friendship.error
    ? "Retry"
    : friendship.accepted
      ? "Friends"
      : outgoing
        ? "Requested"
        : incoming
          ? "Accept"
          : "Add friend";
  const followLabel = followFailed ? "Retry follow status" : following ? "Following" : "Follow";
  const publicInfo = [
    alias && "#" + alias,
    target.profiles.username && target.profiles.username !== name && `@${target.profiles.username}`,
    target.profiles.public_id != null && `ID ${target.profiles.public_id}`,
    target.profiles.country_code,
    gender,
  ]
    .filter(Boolean)
    .join(" · ");
  const closePanel = () => (moderation ? setScope(null) : onClose());
  return (
    <Modal
      visible
      transparent
      animationType={tone.key === "quiet" || reduced ? "none" : "slide"}
      onRequestClose={closePanel}
    >
      <View
        style={[
          styles.screen,
          { paddingTop: insets.top, paddingHorizontal: Math.max(insets.left || 0, insets.right || 0) },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss member card"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: "#04081270" }]}
        />
        <View
          accessibilityViewIsModal
          style={[styles.container, uid !== id && !moderation && styles.peerCard]}
        >
          <View
            pointerEvents="none"
            style={[styles.surface, { backgroundColor: tone.base, borderColor: tone.edge }]}
          />
          {!!decor.length && <ProfileCardTrim rows={decor} />}
          <View style={styles.top}>
            <View style={styles.side}>
              <Text numberOfLines={2} style={[styles.role, { color: tone.accent }]}>
                {moderation ? "Moderation" : roomRole}
              </Text>
            </View>
            <Pressable
              accessible={false}
              disabled={!!moderation}
              onPress={openProfile}
              style={({ pressed }) => [
                styles.portrait,
                { opacity: pressed ? 0.76 : 1, backgroundColor: tone.base, borderColor: tone.edge },
              ]}
            >
              {frame && tone.key !== "quiet" ? (
                <AnimatedSeatFrame
                  variant={resolveFrameVariant(frame.sku, frame.name)}
                  size={84}
                  motionEnabled={reduced === false}
                >
                  {portrait}
                </AnimatedSeatFrame>
              ) : (
                portrait
              )}
            </Pressable>
            <View style={[styles.side, { alignItems: "flex-end" }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close panel"
                onPress={onClose}
                style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }]}
              >
                <X size={21} color={tone.muted} />
              </Pressable>
            </View>
          </View>
          <ScrollView
            key={moderation ? scope : "member"}
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 18) }]}
          >
            {scope && canModerate ? (
              <>
                <Text accessibilityRole="header" style={[styles.name, { color: tone.text }]}>
                  {name}
                </Text>
                <ModerationDurationSheet
                  roomId={snap.room.id}
                  userId={id}
                  name={name}
                  scope={scope}
                  permanent={permanent}
                  onSaved={() => {
                    setScope(null);
                    void refresh();
                  }}
                />
                <Action label="Back to member" onPress={() => setScope(null)} />
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View full profile"
                  accessibilityHint={`Open ${name}’s profile${target.profiles.public_id != null ? ", ID " + target.profiles.public_id : ""}`}
                  onPress={openProfile}
                  style={({ pressed }) => [styles.nameBlock, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text style={[styles.name, { color: tone.text }]} numberOfLines={2}>
                    {name}
                  </Text>
                  <View style={styles.metadata}>
                    {!!publicInfo && (
                      <Text style={[styles.caption, { color: tone.muted }]} numberOfLines={2}>
                        {publicInfo}
                      </Text>
                    )}
                    <View style={[s.row, { gap: 2 }]}>
                      <Text style={[styles.link, { color: tone.accent }]}>Full profile</Text>
                      <ChevronRight size={14} color={tone.accent} />
                    </View>
                  </View>
                </Pressable>
                {canContact && (
                  <View style={styles.contact}>
                    <ContactAction
                      label={followLabel}
                      caption={followFailed ? "Retry" : followLabel}
                      hint={following ? "Unfollow this person" : undefined}
                      icon={
                        followFailed ? (
                          <RefreshCw color={tone.accent} size={20} />
                        ) : following ? (
                          <Check color={tone.accent} size={21} />
                        ) : (
                          <Plus color={tone.onAccent} size={21} />
                        )
                      }
                      filled={!following && !followFailed}
                      loading={following === null && !followFailed}
                      onPress={changeFollow}
                      onError={setError}
                      failure="Couldn’t update who you follow. Try again."
                    />
                    <ContactAction
                      label="Message"
                      caption="Whisper"
                      hint="Open your private chat"
                      icon={<MessageCircle size={21} color={tone.light} accent={tone.accent} />}
                      onError={setError}
                      failure="Couldn’t open this conversation. Please try again."
                      onPress={async () => {
                        const current = contactVersion.current;
                        const conversationId = await checkedRpc("get_or_create_direct_conversation", {
                          p_peer_id: id,
                        });
                        if (current !== contactVersion.current) return;
                        if (typeof conversationId !== "string" || !conversationId.trim()) throw new Error();
                        onClose();
                        nav.navigate("Conversation", { conversationId, title: name, peerId: id });
                      }}
                    />
                    <ContactAction
                      label="Send gift"
                      caption={snap.room.gifts_enabled === false ? "Gifts off" : "Gift"}
                      icon={<Gift size={23} color={tone.accent} accent={tone.light} />}
                      disabled={snap.room.gifts_enabled === false}
                      hint={snap.room.gifts_enabled === false ? "Gifts are off in this room" : undefined}
                      onPress={() => {
                        onClose();
                        onGift(id);
                      }}
                      onError={setError}
                      failure="Couldn’t open gifts. Try again."
                    />
                    <ContactAction
                      label={
                        friendship.error
                          ? "Retry friendship check"
                          : incoming
                            ? "Accept friend request"
                            : relationship
                      }
                      caption={relationship}
                      hint={friendship.accepted ? "Review removal from your friends" : undefined}
                      icon={
                        friendship.error ? (
                          <RefreshCw size={21} color={tone.accent} />
                        ) : friendship.accepted || outgoing ? (
                          <UserRoundCheck size={21} color={tone.accent} />
                        ) : (
                          <UserRoundPlus size={21} color={tone.light} />
                        )
                      }
                      loading={friendship.loading || friendship.busy}
                      disabled={!friendship.error && outgoing}
                      onError={setError}
                      failure="Couldn’t update your friendship. Try again."
                      onPress={() =>
                        friendship.error
                          ? friendship.reload()
                          : friendship.accepted
                            ? confirm(
                                "Remove friend?",
                                `Remove ${name} from your friends?`,
                                friendship.remove,
                              )
                            : friendship.act()
                      }
                    />
                  </View>
                )}
                {canContact && !!error && (
                  <Text accessibilityRole="alert" style={s.error}>
                    {error}
                  </Text>
                )}
                {block.loading && <ActivityIndicator size="small" color={tone.accent} />}
                <View style={styles.badges}>
                  {readable && hasLevel(levels?.user_level) && (
                    <LevelBadge compact track="USER" level={levels.user_level} />
                  )}
                  {readable && hasLevel(levels?.host_level) && (
                    <LevelBadge compact track="HOST" level={levels.host_level} />
                  )}
                  {readable && hasLevel(levels?.gifter_level) && (
                    <LevelBadge compact track="GIFTER" level={levels.gifter_level} />
                  )}
                  {target.profiles.verified === true && (
                    <Text style={[styles.caption, { color: tone.light }]}>
                      {["official", "owner", "super_admin"].includes(target.profiles.role)
                        ? "Official account"
                        : "Verified profile"}
                    </Text>
                  )}
                  {readable && !!identity?.vip && <MembershipBadge kind="vip" tier={identity.vip} />}
                  {readable && !!identity?.aristocracy && (
                    <MembershipBadge
                      kind="aristocracy"
                      tier={identity.aristocracy}
                      name={identity.aristocracyName}
                    />
                  )}
                </View>
                {readable && !!bio && (
                  <Text
                    numberOfLines={2}
                    style={[s.text, { color: tone.light, marginBottom: 10, textAlign: "center" }]}
                  >
                    {bio}
                  </Text>
                )}
                {readable && (stats || moments != null) && (
                  <View style={[styles.stats, { borderColor: tone.edge }]}>
                    <Count value={stats?.followers_count} label="Fans" />
                    <Count value={stats?.following_count} label="Following" />
                    <Count value={moments} label="Public moments" />
                  </View>
                )}
                {featured.length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Featured achievements, ${featured.map((item) => item.name).join(", ")}`}
                    accessibilityHint="Open the full profile"
                    style={({ pressed }) => [
                      styles.awards,
                      { backgroundColor: tone.panel, opacity: pressed ? 0.7 : 1 },
                    ]}
                    onPress={openProfile}
                  >
                    <View style={[styles.identity, { flexBasis: 105 }]}>
                      <Text style={[styles.link, { color: tone.text }]}>Achievements</Text>
                      <Text numberOfLines={2} style={[styles.caption, { color: tone.muted }]}>
                        {featured.map((award) => award.name).join(" · ")}
                      </Text>
                    </View>
                    <View style={styles.crests}>
                      {featured.map((award) => (
                        <BadgeCrest
                          key={award.id}
                          artworkKey={award.artwork_key}
                          name={award.name}
                          size={36}
                        />
                      ))}
                      <ChevronRight color={tone.muted} size={16} />
                    </View>
                  </Pressable>
                )}
                {canModerate && target.seat_number ? (
                  <GuestMicControls
                    key={[
                      snap.room.id,
                      uid,
                      id,
                      target.seat_number,
                      !!target.moderation_muted,
                      !!seat?.locked,
                      !!seat?.muted_by_host,
                      roomMuted,
                      permanent,
                    ].join(":")}
                    roomId={snap.room.id}
                    userId={id}
                    name={name}
                    muted={target.mic_muted}
                    restricted={!!target.moderation_muted}
                    seatLocked={!!seat?.locked}
                    seatMuted={!!seat?.muted_by_host}
                    roomMuted={roomMuted}
                    permanent={permanent}
                    refresh={refresh}
                  />
                ) : null}
                {block.available && (
                  <MemberSafety
                    name={name}
                    userId={id}
                    publicId={target.profiles.public_id}
                    block={block}
                    onReport={() => {
                      onClose();
                      nav.navigate("Safety", { userId: id, roomId: snap.room.id });
                    }}
                  />
                )}
                {id !== uid &&
                (target.profiles.verified || (readable && (identity?.vip || identity?.aristocracy))) ? (
                  <Text style={[s.muted, { marginBottom: 12 }]}>
                    Badges and levels don’t guarantee trust. Never share login codes or pay someone to verify
                    your account.
                  </Text>
                ) : null}
                <RoomStyleCard
                  mode={replayStyle?.id === id ? replayStyle.mode : "ride"}
                  uri={target.profiles.avatar_url}
                  name={name}
                  frame={frame}
                  entrance={entrance}
                />
                {canModerate ? (
                  <>
                    <Text style={s.section}>ROOM MODERATION</Text>
                    <Text style={s.muted}>These controls affect the room for everyone.</Text>
                    {target.seat_number ? (
                      <>
                        <Action label="Move microphone" onPress={() => setMove(!move)} />
                        {move ? (
                          <View style={[s.row, { flexWrap: "wrap" }]}>
                            {Array.from({ length: snap.room.seat_count - 1 }, (_, i) => i + 2)
                              .filter(
                                (n) =>
                                  !snap.members.some((m) => m.seat_number === n) &&
                                  !snap.seats.some((s) => s.seat_number === n && s.locked),
                              )
                              .map((n) => (
                                <Action
                                  key={n}
                                  label={microphoneLabel(n)}
                                  onPress={async () => {
                                    await after(
                                      liveAction(snap.room.id, "move_mic", {
                                        userId: id,
                                        seat: n,
                                      }),
                                    );
                                    setMove(false);
                                  }}
                                />
                              ))}
                          </View>
                        ) : null}
                        <Action
                          label="Remove from microphone"
                          onPress={() =>
                            confirm("Remove from microphone?", name, async () => {
                              await after(
                                controlRoomMic({
                                  roomId: snap.room.id,
                                  action: "remove_mic",
                                  targetUserId: id,
                                }),
                              );
                            })
                          }
                        />
                      </>
                    ) : canContact ? (
                      <Action
                        label="Invite to microphone"
                        onPress={() => after(liveAction(snap.room.id, "invite_mic", { userId: id }))}
                      />
                    ) : null}
                    {["ROOM_CHAT", "ROOM_MIC", "ROOM_CHAT_MIC", "ROOM_ACCESS"].map((scope, i) => (
                      <Action
                        key={scope}
                        label={
                          [
                            "Mute room chat",
                            "Restrict microphone",
                            "Restrict chat + mic",
                            "Kick with duration",
                          ][i]
                        }
                        onPress={() => setScope(scope)}
                      />
                    ))}
                    {permissions.blockRoom ? (
                      <Action
                        label="Block from room"
                        danger
                        onPress={() =>
                          confirm(
                            "Block from room?",
                            `${name} cannot return until the host removes this block.`,
                            async () => {
                              await after(
                                moderationAction(snap.room.id, "restrict", {
                                  userId: id,
                                  scope: "ROOM_ACCESS",
                                  minutes: null,
                                  reason: "Blocked from room by host",
                                }),
                              );
                              onClose();
                            },
                          )
                        }
                      />
                    ) : null}
                    {permissions.manageAdmin ? (
                      <Action
                        label={
                          ["cohost", "moderator"].includes(target.room_role)
                            ? "Remove room admin"
                            : "Add room admin"
                        }
                        onPress={() =>
                          confirm("Change room admin?", name, async () => {
                            await after(
                              setRoomAdmin(
                                snap.room.id,
                                id,
                                !["cohost", "moderator"].includes(target.room_role),
                              ),
                            );
                            onClose();
                          })
                        }
                      />
                    ) : null}
                  </>
                ) : null}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  container: { width: "100%", maxWidth: 530, maxHeight: "76%", flexShrink: 1 },
  peerCard: { minHeight: "54%" },
  surface: {
    position: "absolute",
    top: 52,
    right: 0,
    left: 0,
    bottom: -2,
    borderWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  top: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 16 },
  side: { flex: 1, minWidth: 0, minHeight: 54, justifyContent: "center", paddingHorizontal: 2 },
  role: { fontSize: 13, fontWeight: "700" },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  portrait: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  scroll: { flexShrink: 1, flexGrow: 0 },
  body: { paddingHorizontal: 18, paddingTop: 4 },
  nameBlock: { alignItems: "center", gap: 3, minHeight: 46, marginBottom: 8 },
  name: { fontSize: 22, fontWeight: "800", textAlign: "center" },
  metadata: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 9,
    rowGap: 3,
  },
  identity: { flex: 1, minWidth: 0, gap: 3 },
  link: { fontSize: 13, fontWeight: "700" },
  caption: { fontSize: 12, lineHeight: 17, flexShrink: 1 },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginVertical: 6,
  },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    borderTopWidth: 1,
    paddingVertical: 11,
  },
  count: { flexGrow: 1, minWidth: 0, flexBasis: 70, gap: 2, alignItems: "center" },
  number: { fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  awards: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 6,
  },
  crests: { flexDirection: "row", alignItems: "center", gap: 2 },
  contact: { flexDirection: "row", justifyContent: "space-evenly", marginVertical: 6 },
  contactButton: { flex: 1, minWidth: 0, minHeight: 60, alignItems: "center", gap: 5, paddingHorizontal: 1 },
  glyph: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20 },
  actionText: { fontSize: 13, lineHeight: 17, fontWeight: "600", textAlign: "center" },
});
