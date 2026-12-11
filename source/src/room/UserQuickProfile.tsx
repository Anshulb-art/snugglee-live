import React, { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { MembershipBadge } from "../components/TierEmblem";
import { Avatar } from "../components/Avatar";
import {
  AnimatedSeatFrame,
  resolveFrameVariant,
} from "../components/AvatarFrame";
import { useAuth } from "../context/AuthContext";
import { useFriendship } from "../hooks/useFriendship";
import { memberPermissions } from "../services/roomModeration";
import { microphoneLabel } from "./microphoneLabels";
import { controlRoomMic, setRoomAdmin } from "../services/mic";
import { supabase } from "../services/supabase";
import { setPersonalBlock } from "../services/moderation";
import { RoomPerson, checkedRpc, liveAction, moderationAction } from "./api";
import { useLiveRoom } from "./LiveRoomProvider";
import { Action, ink, roomStyles as s, Sheet } from "./RoomSurface";
import { ModerationDurationSheet } from "./ModerationSheet";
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
    live = useLiveRoom(),
    snap = live.snapshot!;
  const target =
      snap.members.find((p) => p.user_id === person.user_id) ?? person,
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
    [frame, setFrame] = useState<string | null>(null),
    [move, setMove] = useState(false);
  const friendship = useFriendship(uid, id);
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
    ]).then(([f, l, a]) => {
      if (!active) return;
      if (!f.error) setFollowing(!!f.data);
      if (!l.error) setLevels(l.data);
      if (!a.error) {
        setShowcase(a.data);
        setFrame(
          a.data?.cosmetics?.find((c: any) => c.type === "frame" && c.equipped)
            ?.sku ?? null,
        );
      }
      if (f.error || l.error || a.error)
        setError(
          "Some profile details could not load. Open the full profile to retry.",
        );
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
    <Sheet title={scope ? "Moderation" : "Member"} visible onClose={onClose}>
      {scope ? (
        <>
          <ModerationDurationSheet
            roomId={snap.room.id}
            userId={id}
            name={name}
            scope={scope}
            permanent={
              snap.room.created_by === uid ||
              ["owner", "super_admin"].includes(profile?.role ?? "")
            }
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
            {frame ? (
              <AnimatedSeatFrame variant={resolveFrameVariant(frame)} size={80}>
                <Avatar
                  size={64}
                  name={name}
                  uri={target.profiles.avatar_url}
                />
              </AnimatedSeatFrame>
            ) : (
              <Avatar
                size={64}
                name={name}
                uri={target.profiles.avatar_url}
                role={target.profiles.role}
              />
            )}
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{name}</Text>
              <Text style={s.muted}>
                ID {target.profiles.public_id ?? "—"}
                {target.profiles.country_code
                  ? " · " + target.profiles.country_code
                  : ""}
              </Text>
              <Text style={{ color: ink.teal, fontSize: 12, marginTop: 5 }}>
                {snap.members.some((m) => m.user_id === id)
                  ? "In this room"
                  : "Left this room"}
                {target.seat_number ? ` · ${microphoneLabel(target.seat_number, target.user_id === snap.room.created_by)}` : ""}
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
          <View style={[s.row, { flexWrap: "wrap", gap: 6, marginBottom: 10 }]}>
            {levels ? (
              <>
                <Text style={s.chip}>lvl.{levels.user_level}</Text>
                <Text style={s.chip}>hlvl.{levels.host_level}</Text>
                <Text style={s.chip}>glvl.{levels.gifter_level}</Text>
              </>
            ) : null}
            {target.profiles.verified ||
            ["owner", "super_admin", "official"].includes(
              target.profiles.role,
            ) ? (
              <Text style={[s.chip, { color: "#82BFFF" }]}>✓ Official</Text>
            ) : null}
            {identity?.vip ? (
              <Text style={s.chip}>VIP {identity.vip}</Text>
            ) : null}
            {identity?.aristocracy ? (
              <MembershipBadge kind="aristocracy" tier={identity.aristocracy} name={identity.aristocracyName} />
            ) : null}
            {showcase?.badges
              ?.filter((b: any) => b.equipped)
              .map((b: any) => (
                <Text key={b.id} style={s.chip}>
                  {b.name}
                </Text>
              ))}
          </View>
          {error ? <Text style={s.muted}>{error}</Text> : null}
          {id !== uid ? (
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
                        : await supabase
                            .from("follows")
                            .insert({ follower_id: uid, following_id: id });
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
                    ? confirm(
                        "Remove friend?",
                        `Remove ${name} from your friends?`,
                        friendship.remove,
                      )
                    : friendship.error
                      ? friendship.reload()
                      : friendship.act()
                }
              />
              <Action
                label="Message"
                onPress={async () => {
                  const conversationId = await checkedRpc(
                    "get_or_create_direct_conversation",
                    { p_peer_id: id },
                  );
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
          {permissions.moderate ? (
            <>
              <Text style={s.section}>ROOM MODERATION</Text>
              {target.seat_number ? (
                <>
                  <Action
                    label="Move microphone"
                    onPress={() => setMove(!move)}
                  />
                  {move ? (
                    <View style={[s.row, { flexWrap: "wrap" }]}>
                      {Array.from(
                        { length: snap.room.seat_count - 1 },
                        (_, i) => i + 2,
                      )
                        .filter(
                          (n) =>
                            !snap.members.some((m) => m.seat_number === n) &&
                            !snap.seats.some(
                              (s) => s.seat_number === n && s.locked,
                            ),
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
                  <Action
                    label="Mute microphone"
                    onPress={() => setScope("ROOM_MIC_MUTE")}
                  />
                  <Action
                    label="Release microphone mute"
                    onPress={async () => {
                      await after(
                        moderationAction(snap.room.id, "release_mic", {
                          userId: id,
                        }),
                      );
                    }}
                  />
                </>
              ) : (
                <Action
                  label="Invite to microphone"
                  onPress={() =>
                    after(
                      liveAction(snap.room.id, "invite_mic", { userId: id }),
                    )
                  }
                />
              )}
              {["ROOM_CHAT", "ROOM_MIC", "ROOM_CHAT_MIC", "ROOM_ACCESS"].map(
                (scope, i) => (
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
                ),
              )}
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
          {id !== uid ? (
            <>
              <Text style={s.section}>SAFETY</Text>
              <Action
                label="Report member"
                onPress={() => {
                  onClose();
                  nav.navigate("Safety", { userId: id, roomId: snap.room.id });
                }}
              />
              <Action
                label="Block personal contact"
                danger
                onPress={() =>
                  confirm(
                    "Block personal contact?",
                    `Prevent ${name} from contacting you. This is separate from room moderation.`,
                    async () => {
                      await setPersonalBlock(id, true);
                      onClose();
                    },
                  )
                }
              />
            </>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
