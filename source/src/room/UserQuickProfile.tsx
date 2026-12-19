import { readEntranceStyle, type EntranceStyle } from "./entranceStyle";
import { RoomStyleCard, useEquippedStyle, type RoomCosmetic } from "./RoomStyleCard";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { MembershipBadge } from "../components/TierEmblem";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { gifterAward, gifterTitles } from "../components/GifterMedal";
import { BadgeCrest } from "../components/BadgeCrest";
import { LevelBadge } from "../components/LevelBadge";
import { ChevronRight, Gift } from "../components/VoiceIcons";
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
  const permissions = memberPermissions(
    { id: uid, platformRole: profile?.role, roomRole: own.room_role },
    { id, platformRole: target.profiles.role, roomRole: target.room_role },
    snap.room.created_by,
  );
  const [scope, setScope] = useState<string | null>(null),
    [following, setFollowing] = useState<boolean | null>(null),
    [levels, setLevels] = useState<Tracks | null>(null),
    [stats, setStats] = useState<Counts | null>(null),
    [refreshStats, setRefreshStats] = useState(0),
    [bio, setBio] = useState<string | null>(null),
    [moments, setMoments] = useState<number | null>(null),
    [showcase, setShowcase] = useState<Showcase | null>(null),
    [error, setError] = useState(""),
    [move, setMove] = useState(false);
  const block = usePersonalBlock(uid, id);
  const readable = uid === id || (block.blocked === false && !block.loading);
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
    setFollowing(null);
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
        if (error) setError("Some details couldn’t load. Open the full profile to retry.");
        else save(data);
      });
    }
    if (uid !== id) {
      load(
        supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", uid)
          .eq("following_id", id)
          .maybeSingle(),
        (row) => setFollowing(!!row),
      );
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
    setStats(null);
    if (!readable) return;
    let active = true;
    void captureProfileRequest<Counts>(
      supabase
        .from("profile_social_stats")
        .select("followers_count,following_count")
        .eq("user_id", id)
        .maybeSingle(),
    ).then(({ data, error }) => {
      if (active && !error) setStats(data);
    });
    return () => {
      active = false;
    };
  }, [id, readable, refreshStats]);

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

  const gifter = featured.length === 1 ? gifterAward(featured[0].artwork_key) : null;
  const portrait = (
    <Avatar
      size={64}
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
  return (
    <Sheet title={scope && canModerate ? "Moderation" : roomRole} visible onClose={onClose}>
      {scope && canModerate ? (
        <>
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
            style={({ pressed }) => [s.row, { opacity: pressed ? 0.75 : 1 }]}
          >
            {frame && tone.key !== "quiet" ? (
              <AnimatedSeatFrame variant={resolveFrameVariant(frame.sku, frame.name)} size={80}>
                {portrait}
              </AnimatedSeatFrame>
            ) : (
              portrait
            )}
            <View style={styles.identity}>
              <Text style={[s.title, { color: tone.text }]} numberOfLines={2}>
                {name}
              </Text>
              {!!target.profiles.username && (
                <Text style={{ color: tone.muted, fontSize: 13 }} numberOfLines={1}>
                  @{target.profiles.username}
                </Text>
              )}
              {(target.profiles.public_id != null || target.profiles.country_code || gender) && (
                <Text style={[styles.caption, { color: tone.muted }]}>
                  {[
                    target.profiles.public_id != null && `ID ${target.profiles.public_id}`,
                    target.profiles.country_code,
                    gender,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              )}
              <View style={[s.row, { gap: 2 }]}>
                <Text style={[styles.link, { color: tone.accent, flexShrink: 1 }]}>Full profile</Text>
                <ChevronRight size={15} color={tone.accent} />
              </View>
            </View>
          </Pressable>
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
            <Text numberOfLines={2} style={[s.text, { color: tone.light, marginBottom: 8 }]}>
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
                {gifter && <Text style={[styles.caption, { color: tone.accent, fontWeight:"700" }]}>GIFTING</Text>}
                <Text style={[styles.link, { color: tone.text }, gifter && {fontSize:19, marginVertical:2}]}>
                  {gifter ? gifterTitles[gifter] : "Achievements"}
                </Text>
                <Text numberOfLines={2} style={[styles.caption, { color: tone.muted }]}>
                  {featured.map((award) => award.name).join(" · ")}
                </Text>
              </View>
              <View style={styles.crests}>
                {featured.map((award) => (
                  <BadgeCrest key={award.id} artworkKey={award.artwork_key} name={award.name}
                    size={gifter ? 108 : 36}
                    reveal={!!gifterAward(award.artwork_key) && tone.key !== "quiet"} />
                ))}
                <ChevronRight color={tone.muted} size={16} />
              </View>
            </Pressable>
          )}
          {canContact && (
            <View style={styles.contact}>
              <View style={styles.slot}>
                <Action
                  label={following ? "Following" : "Follow"}
                  disabled={following === null}
                  onPress={async () => {
                    const current = contactVersion.current;
                    const result = following
                      ? await supabase.from("follows").delete().eq("follower_id", uid).eq("following_id", id)
                      : await supabase.from("follows").insert({ follower_id: uid, following_id: id });
                    if (result.error) throw result.error;
                    if (current !== contactVersion.current) return;
                    setFollowing(!following);
                    setRefreshStats((version) => version + 1);
                  }}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send gift"
                accessibilityState={{ disabled: snap.room.gifts_enabled === false }}
                disabled={snap.room.gifts_enabled === false}
                style={({ pressed }) => [
                  styles.slot,
                  styles.gift,
                  {
                    backgroundColor: tone.accent,
                    opacity: snap.room.gifts_enabled === false ? 0.5 : pressed ? 0.8 : 1,
                  },
                ]}
                onPress={() => {
                  onClose();
                  onGift(id);
                }}
              >
                <Gift size={20} color={tone.onAccent} accent={tone.onAccent} />
                <Text style={[s.buttonText, { flexShrink: 1, color: tone.onAccent }]}>Send gift</Text>
              </Pressable>
              <View style={styles.slot}>
                <Action
                  label={friendship.accepted ? "Remove friend" : friendship.label}
                  disabled={friendship.loading || friendship.busy}
                  onPress={() =>
                    friendship.accepted
                      ? confirm("Remove friend?", `Remove ${name} from your friends?`, friendship.remove)
                      : friendship.error
                        ? friendship.reload()
                        : friendship.act()
                  }
                />
              </View>
              <View style={styles.slot}>
                <Action
                  label="Message"
                  onPress={async () => {
                    const current = contactVersion.current;
                    const conversationId = await checkedRpc("get_or_create_direct_conversation", {
                      p_peer_id: id,
                    });
                    if (current !== contactVersion.current) return;
                    if (typeof conversationId !== "string" || !conversationId.trim())
                      throw new Error("Couldn’t open this conversation. Please try again.");
                    onClose();
                    nav.navigate("Conversation", { conversationId, title: name, peerId: id });
                  }}
                />
              </View>
            </View>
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
          {readable && error ? <Text style={s.muted}>{error}</Text> : null}
          {id !== uid &&
          (target.profiles.verified || (readable && (identity?.vip || identity?.aristocracy))) ? (
            <Text style={[s.muted, { marginBottom: 12 }]}>
              Badges and levels don’t guarantee trust. Never share login codes or pay someone to verify your
              account.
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
                    ["Mute room chat", "Restrict microphone", "Restrict chat + mic", "Kick with duration"][i]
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
                        setRoomAdmin(snap.room.id, id, !["cohost", "moderator"].includes(target.room_role)),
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
    </Sheet>
  );
}

const styles = StyleSheet.create({
  identity: { flex: 1, minWidth: 0, gap: 3 },
  link: { fontSize: 14, fontWeight: "700" },
  caption: { fontSize: 12, lineHeight: 17 },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginVertical: 9 },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    borderTopWidth: 1,
    paddingVertical: 11,
  },
  count: { flexGrow: 1, flexBasis: 70, gap: 2 },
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
  contact: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, marginBottom: 8 },
  slot: { flexBasis: "45%", minWidth: 115, flexGrow: 1 },
  gift: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 8,
    gap: 6,
    marginVertical: 4,
  },
});
