import { readEntranceStyle, type EntranceStyle } from "./entranceStyle";
import { RoomStyleCard, useEquippedStyle } from "./RoomStyleCard";
import React, { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { MembershipBadge } from "../components/TierEmblem";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { useAuth } from "../context/AuthContext";
import { useFriendship } from "../hooks/useFriendship";
import { memberPermissions } from "../services/roomModeration";
import { microphoneLabel } from "./microphoneLabels";
import { controlRoomMic, setRoomAdmin } from "../services/mic";
import { supabase } from "../services/supabase";
import { usePersonalBlock } from "../hooks/usePersonalBlock";
import { MemberSafety } from "./MemberSafety";
import { RoomPerson, checkedRpc, liveAction, moderationAction } from "./api";
import { useLiveRoom } from "./LiveRoomProvider";
import { Action, roomStyles as s, Sheet } from "./RoomSurface";
import { GuestMicControls, ModerationDurationSheet } from "./ModerationSheet";
import { useRoomTone } from "./RoomTone";
export function UserQuickProfile({
  person,
  onClose,
  onGift,
  identity,
}: {
  identity?: { vip: number; aristocracy: number; aristocracyName?: string };
  person: RoomPerson;
  onClose: () => void;
  onGift: (id: string) => void;
}) {
  const { session, profile } = useAuth(),
    uid = session?.user.id ?? "",
    nav = useNavigation<any>(),
    tone = useRoomTone(),
    live = useLiveRoom(),
    snap = live.snapshot!;
  const target = snap.members.find((p) => p.user_id === person.user_id) ?? person,
    own = snap.members.find((p) => p.user_id === uid),
    id = target.user_id,
    name = target.profiles.display_name;
  const permissions = memberPermissions(
    { id: uid, platformRole: profile?.role, roomRole: own?.room_role },
    { id, platformRole: target.profiles.role, roomRole: target.room_role },
    snap.room.created_by,
  );
  const [scope, setScope] = useState<string | null>(null),
    [following, setFollowing] = useState<boolean | null>(null),
    [levels, setLevels] = useState<any>(null),
    [showcase, setShowcase] = useState<any>(null),
    [error, setError] = useState(""),
    [move, setMove] = useState(false);
  const friendship = useFriendship(uid, id);
  const block = usePersonalBlock(uid, id);
  const { frame, entrance } = useEquippedStyle(
    uid === id || (block.blocked === false && !block.loading) ? showcase?.cosmetics : null,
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
  const present = snap.members.some((m) => m.user_id === id);
  const canModerate = permissions.moderate && present && !!own;
  const permanent = snap.room.created_by === uid || ["owner", "super_admin"].includes(profile?.role ?? "");
  const seat = snap.seats.find((row) => row.seat_number === target.seat_number);
  const roomMuted = !!snap.settings?.mute_all && id !== snap.room.created_by;
  useEffect(() => {
    if (!canModerate) {
      setScope(null);
      setMove(false);
    }
  }, [canModerate]);
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase
        .from("follows")
        .select("follower_id")
        .eq("follower_id", uid)
        .eq("following_id", id)
        .maybeSingle(),
      supabase
        .from("profile_levels")
        .select("user_level,host_level,gifter_level")
        .eq("user_id", id)
        .maybeSingle(),
      supabase.rpc("public_profile_showcase", { p_user: id }),
    ])
      .then(([f, l, a]) => {
        if (!active) return;
        if (!f.error) setFollowing(!!f.data);
        if (!l.error) setLevels(l.data);
        if (!a.error) {
          setShowcase(a.data);
        }
        if (f.error || l.error || a.error)
          setError("Some profile details could not load. Open the full profile to retry.");
      })
      .catch(() => {
        if (active) setError("Some profile details could not load. Open the full profile to retry.");
      });
    return () => {
      active = false;
    };
  }, [uid, id]);
  const after = async (work: Promise<unknown>) => {
    await work;
    await live.refresh();
  };
  const confirm = (title: string, body: string, act: () => Promise<void>) =>
    new Promise<void>((resolve) =>
      Alert.alert(
        title,
        body,
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve() },
          {
            text: "Confirm",
            style: "destructive",
            onPress: () => {
              void act()
                .catch((e) => Alert.alert("Action failed", e.message))
                .finally(resolve);
            },
          },
        ],
        { cancelable: true, onDismiss: resolve },
      ),
    );
  return (
    <Sheet title={scope && canModerate ? "Moderation" : "Member"} visible onClose={onClose}>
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
              void live.refresh();
            }}
          />
          <Action label="Back to member" onPress={() => setScope(null)} />
        </>
      ) : (
        <>
          <View style={[s.row, { paddingVertical: 12 }]}>
            {frame && tone.key !== "quiet" ? (
              <AnimatedSeatFrame variant={resolveFrameVariant(frame.sku, frame.name)} size={80}>
                <Avatar
                  size={64}
                  name={name}
                  uri={target.profiles.avatar_url}
                  role={target.profiles.role}
                  verified={target.profiles.verified === true}
                />
              </AnimatedSeatFrame>
            ) : (
              <Avatar
                size={64}
                name={name}
                uri={target.profiles.avatar_url}
                role={target.profiles.role}
                verified={target.profiles.verified === true}
              />
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={2}>
                {name}
              </Text>
              {!!target.profiles.username && (
                <Text style={s.muted} numberOfLines={1}>
                  @{target.profiles.username}
                </Text>
              )}
              <Text style={s.muted}>
                ID {target.profiles.public_id ?? "—"}
                {target.profiles.country_code ? " · " + target.profiles.country_code : ""}
              </Text>
              <Text style={{ color: tone.accent, fontSize: 12, marginTop: 5 }}>
                {present ? "In this room" : "Left this room"}
                {present && target.seat_number
                  ? ` · ${microphoneLabel(target.seat_number, target.user_id === snap.room.created_by)}`
                  : ""}
                {target.profiles.gender
                  ? " · " +
                    (
                      {
                        woman: "Woman",
                        man: "Man",
                        non_binary: "Non-binary",
                        self_described: "Other",
                      } as Record<string, string>
                    )[target.profiles.gender]
                  : ""}
              </Text>
            </View>
          </View>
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
              refresh={live.refresh}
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
          <View style={[s.row, { flexWrap: "wrap", gap: 6, marginBottom: 10 }]}>
            {levels ? (
              <>
                <Text style={s.chip}>Member {levels.user_level}</Text>
                <Text style={s.chip}>Host level {levels.host_level}</Text>
                <Text style={s.chip}>Gift level {levels.gifter_level}</Text>
              </>
            ) : null}
            {target.profiles.verified === true &&
            ["official", "owner", "super_admin"].includes(target.profiles.role) ? (
              <Text style={[s.chip, { color: "#B7D9FF" }]}>Official account</Text>
            ) : target.profiles.verified === true ? (
              <Text style={[s.chip, { color: "#B7D9FF" }]}>Verified profile</Text>
            ) : null}
            {identity?.vip ? <Text style={s.chip}>VIP {identity.vip}</Text> : null}
            {identity?.aristocracy ? (
              <MembershipBadge
                kind="aristocracy"
                tier={identity.aristocracy}
                name={identity.aristocracyName}
              />
            ) : null}
            {showcase?.badges
              ?.filter((b: any) => b.equipped)
              .map((b: any) => (
                <Text key={b.id} style={s.chip}>
                  {b.name}
                </Text>
              ))}
          </View>
          {id !== uid && (target.profiles.verified || identity?.vip || identity?.aristocracy) ? (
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
          {error ? <Text style={s.muted}>{error}</Text> : null}
          {id !== uid && !block.blocked && !block.loading ? (
            <>
              <View style={[s.row, { gap: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Action
                    label={following ? "Following" : "Follow"}
                    disabled={following === null}
                    onPress={async () => {
                      const result = following
                        ? await supabase
                            .from("follows")
                            .delete()
                            .eq("follower_id", uid)
                            .eq("following_id", id)
                        : await supabase.from("follows").insert({ follower_id: uid, following_id: id });
                      if (result.error) throw result.error;
                      setFollowing(!following);
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Action
                    label="Send gift"
                    disabled={snap.room.gifts_enabled === false}
                    onPress={() => {
                      onClose();
                      onGift(id);
                    }}
                  />
                </View>
              </View>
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
              <Action
                label="Message"
                onPress={async () => {
                  const conversationId = await checkedRpc("get_or_create_direct_conversation", {
                    p_peer_id: id,
                  });
                  onClose();
                  nav.navigate("Conversation", {
                    conversationId,
                    title: name,
                    peerId: id,
                  });
                }}
              />
            </>
          ) : null}
          <Action
            label="View full profile"
            onPress={() => {
              onClose();
              nav.navigate("MemberProfile", { userId: id });
            }}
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
              ) : (
                <Action
                  label="Invite to microphone"
                  onPress={() => after(liveAction(snap.room.id, "invite_mic", { userId: id }))}
                />
              )}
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
