import { useRoomTone } from "./RoomTone";
import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  ChevronDown, ChevronRight, Crown, Headphones, Heart, Home, Lock, Mic, MoreHorizontal, Share2, Users,
} from "../components/VoiceIcons";
import { Avatar } from "../components/Avatar";
import { RoomPhoto } from "../components/RoomPhoto";
import type { RoomPerson, RoomSnapshot } from "./api";
import { IconButton } from "./RoomSurface";

// Keep the room's own photo distinct from the round portraits on stage.
function RoomBadge({ room, large = false }: { room: RoomSnapshot["room"]; large?: boolean }) {
  const tone = useRoomTone();
  const Badge = room.is_private ? Lock : Home;
  const size = large ? 60 : 34;
  const radius = large ? 17 : tone.key === "slipstream" ? 5 :
    tone.key === "pavilion" || tone.key === "peachfm" ? 17 : 10;
  const badge = large ? 24 : 16;
  return (
    <View pointerEvents="none" accessible={false} style={{ marginRight: large ? 5 : 2, width: size + 2, flexShrink: 0 }}>
      <LinearGradient
        colors={[tone.light, tone.accent, tone.lift]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ padding: 1, borderRadius: radius + 1 }}
      >
        <RoomPhoto uri={room.cover_url} category={room.category} size={size} borderRadius={radius} />
      </LinearGradient>
      <View style={[h.badge, {
        width: badge, height: badge, borderRadius: badge / 2,
        borderColor: tone.base, backgroundColor: tone.accent,
      }]}>
        <Badge size={large ? 15 : 10} color={tone.onAccent} strokeWidth={2.6} />
      </View>
    </View>
  );
}

export const RoomHeader = memo(function RoomHeader({
  snapshot,
  onBack,
  onShare,
  onMore,
  onAudience,
  onHost,
  onProfile,
}: {
  snapshot: RoomSnapshot;
  onBack: () => void;
  onShare?: () => void;
  onMore: () => void;
  onAudience: () => void;
  onHost: () => void;
  onProfile?: () => void;
}) {
  const tone = useRoomTone();
  const host = snapshot.members.find((member) => member.user_id === snapshot.room.created_by);
  const jade = tone.key === "pavilion";
  const peach = tone.key === "peachfm";
  const race = tone.key === "slipstream";
  const controls = peach ? "#50311C" : tone.light;
  const ink = peach ? "#402411" : tone.text;
  // Show listeners only, speakers already have portraits on stage.
  const listeners = snapshot.members
    .filter((member) => member.seat_number == null && member.profiles?.avatar_url)
    .slice(0, 2);
  const metadata = [
    snapshot.room.room_id != null ? `ID ${snapshot.room.room_id}` : "Voice room",
    snapshot.room.language_code ? String(snapshot.room.language_code).toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View testID="room-header" style={h.root}>
      <View style={[h.primary, peach ? h.radio : race ? h.race : jade ? h.jade : undefined]}>
        <IconButton
          icon={ChevronDown}
          color={controls}
          label="Minimize room and keep listening"
          onPress={onBack}
        />
        <Pressable
          testID="room-identity"
          accessibilityLabel={`${snapshot.room.name}${snapshot.room.is_private ? ", private room" : ""}${host?.profiles.display_name ? ", hosted by " + host.profiles.display_name : ""}. ${onProfile ? "Open room profile" : "View host"}`}
          accessibilityHint={onProfile ? "Long press to view the host." : undefined}
          accessibilityRole="button"
          onPress={onProfile ?? onHost}
          onLongPress={onProfile ? onHost : undefined}
          style={({ pressed }) => [
            h.identity,
            { backgroundColor: tone.base + "CC", borderColor: tone.edge, opacity: pressed ? 0.72 : 1 },
            peach ? h.radioIdentity : race ? h.raceIdentity : jade ? h.jadeIdentity : undefined,
          ]}
        >
          <RoomBadge room={snapshot.room} />
          <View style={h.copy}>
            <Text numberOfLines={2} style={[
              h.title, { color: ink }, race ? h.visor : peach ? h.dial : jade ? h.inscription : undefined,
            ]}>
              {snapshot.room.name}
            </Text>
            <View style={h.frequency}>
              {peach && <View pointerEvents="none" style={h.radioDot} />}
              <Text numberOfLines={1} style={[h.metadataText, { color: peach ? "#754124" : tone.muted }]}>
                {metadata}
              </Text>
            </View>
          </View>
          {race && <View pointerEvents="none" style={h.racingStripe} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${snapshot.members.length} ${snapshot.members.length === 1 ? "person" : "people"}, open audience`}
          onPress={onAudience}
          style={({ pressed }) => [h.audience, { opacity: pressed ? 0.65 : 1 }]}
        >
          {listeners.length && !onShare && snapshot.members.length < 100 ? (
            <View accessible={false} pointerEvents="none" style={{ flexDirection: "row" }}>
              {listeners.map((member, index) => (
                <View
                  key={member.user_id}
                  style={{
                    marginLeft: index ? -8 : 0,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: tone.panel,
                    backgroundColor: tone.panel,
                  }}
                >
                  <Avatar name={member.profiles.display_name} uri={member.profiles.avatar_url} size={24} />
                </View>
              ))}
            </View>
          ) : (
            <Users size={19} color={controls} accent={peach ? "#AB350F" : tone.accent} />
          )}
          <Text numberOfLines={1} style={[h.audienceText, { color: ink }]}>
            {snapshot.members.length}
          </Text>
        </Pressable>
        {onShare ? (
          <IconButton icon={Share2} color={controls} label="Share room" onPress={onShare} />
        ) : null}
        <IconButton icon={MoreHorizontal} color={controls} label="More room controls" onPress={onMore} />
      </View>
    </View>
  );
});

const h = StyleSheet.create({
  root: { paddingHorizontal: 6, paddingTop: 2, paddingBottom: 2 },
  primary: { flexDirection: "row", alignItems: "center", gap: 1, minHeight: 46 },
  jade: { backgroundColor: "#002530BF", borderRadius: 27 },
  jadeIdentity: { backgroundColor: "#052D35DF", borderColor: "#E8C387B8", borderRadius: 24 },
  inscription: { letterSpacing: 0.15, color: "#FFEDC3" },
  radio: {
    backgroundColor: "#FFF0D0", borderRadius: 16, borderWidth: 1,
    borderColor: "#9E5731", borderBottomWidth: 3, borderTopColor: "#FFF8EE",
  },
  radioIdentity: { backgroundColor: "transparent", borderColor: "transparent" },
  radioDot: { width: 5, height: 5, borderRadius: 3, marginRight: 4, marginTop: 2, backgroundColor: "#CE4A20" },
  frequency: { flexDirection: "row", alignItems: "center" },
  dial: { fontWeight: "800", letterSpacing: -0.3 },
  race: {
    backgroundColor: "#08142BEB", borderTopLeftRadius: 12, borderBottomRightRadius: 12,
    borderTopWidth: 1, borderTopColor: "#678ACE",
  },
  raceIdentity: { backgroundColor: "#172951", borderRadius: 4, borderColor: "#425F96", paddingRight: 10 },
  racingStripe: {
    position: "absolute", right: 3, top: 2, bottom: 2, width: 4,
    backgroundColor: "#C9FB43", transform: [{ skewX: "-9deg" }],
  },
  visor: { fontStyle: "italic", fontWeight: "900", letterSpacing: 0.25 },
  identity: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  badge: {
    position: "absolute",
    bottom: -3,
    right: -3,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700", letterSpacing: -0.15 },
  metadataText: { fontSize: 11, marginTop: 2, flexShrink: 1 },
  audience: {
    minWidth: 44,
    maxWidth: 82,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  audienceText: { fontSize: 12, lineHeight: 15, fontWeight: "700", flexShrink: 1 },
});

type RoomProfileProps = {
  snapshot: RoomSnapshot;
  viewerId: string;
  hearts: number | null;
  onHost: () => void;
  onPerson: (person: RoomPerson) => void;
  onAudience: () => void;
  onSpeakers: () => void;
  onSupporters: () => void;
  onShare?: () => void;
  onEdit?: () => void;
};

// Read only the admitted room snapshot. In particular, admin assignments do
// not establish presence, and a muted seat still belongs to the stage.
export function RoomProfile({
  snapshot, viewerId, hearts, onHost, onPerson, onAudience, onSpeakers, onSupporters, onShare, onEdit,
}: RoomProfileProps) {
  const tone = useRoomTone();
  const { width, fontScale } = useWindowDimensions();
  const { room, members, settings } = snapshot;
  const host = members.find((p) => p.user_id === room.created_by)
    ?? snapshot.admins?.find((p) => p.user_id === room.created_by);
  const speakers = members.filter((p) => p.seat_number != null);
  const guests = [
    ...speakers.filter((p) => p.user_id !== room.created_by).sort((a, b) => a.seat_number! - b.seat_number!),
    ...members.filter((p) => p.user_id !== room.created_by && p.seat_number == null),
  ];
  const scaledWidth = width / Math.max(1, fontScale);
  const columns = scaledWidth < 275 ? 2 : scaledWidth < 360 ? 3 : 4;
  const narrow = scaledWidth < 330;
  const description = String(room.description ?? "").trim();
  const announcement = String(settings?.announcement ?? "").trim();
  const info = [
    room.room_id != null ? `ID ${room.room_id}` : null, room.category,
    room.language_code ? String(room.language_code).toUpperCase() : null, room.is_private ? "Private" : null,
  ].filter(Boolean).join(" · ");
  const quiet = tone.key === "quiet";
  const gold = quiet ? tone.accent : "#FFDE9F";
  const ivory = quiet ? tone.text : "#FFF7EE";
  const hostName = host?.profiles.display_name?.trim();
  return (
    <View testID="room-profile" style={p.content}>
      <LinearGradient
        colors={quiet ? [tone.panel, tone.panel] : [tone.panel, "#3A233E", "#231828"]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.9 }}
        style={[p.hero, { borderColor: tone.edge }]}
      >
        <View style={[p.line, narrow && p.stack]}>
          <RoomBadge room={room} large />
          <View style={narrow ? undefined : h.copy}>
            <Text accessibilityRole="header" style={[p.name, { color: ivory }]}>{room.name}</Text>
            {info ? <Text selectable style={[p.meta, { color: tone.muted }]}>{info}</Text> : null}
          </View>
        </View>
        {description && description !== announcement ? (
          <Text style={[p.body, { color: ivory }]}>{description}</Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hostName ? `View host, ${hostName}` : "View host"}
          onPress={onHost}
          style={({ pressed }) => [p.line, p.host, { borderColor: tone.edge }, pressed && p.pressed]}
        >
          {host && hostName ? (
            <Avatar name={hostName} uri={host.profiles.avatar_url} size={32} verified={host.profiles.verified} />
          ) : <Crown size={24} color={gold} />}
          <View style={h.copy}>
            {hostName ? <Text style={[p.eyebrow, { color: gold }]}>ROOM HOST</Text> : null}
            <Text style={[p.label, { color: ivory }]}>{hostName || "View host"}</Text>
          </View>
          <ChevronRight color={tone.muted} size={18} />
        </Pressable>
      </LinearGradient>
      {announcement ? (
        <View style={[p.note, { borderColor: gold }]}>
          <Text style={[p.eyebrow, { color: gold }]}>FROM THE HOST</Text>
          <Text style={[p.body, { color: tone.text }]}>{announcement}</Text>
        </View>
      ) : null}
      {onEdit ? (
        <Pressable
          accessibilityRole="button" onPress={onEdit}
          style={({ pressed }) => [p.link, pressed && p.pressed]}
        >
          <Text style={[p.label, { color: tone.accent }]}>{announcement ? "Edit welcome" : "Add a welcome"}</Text>
          <ChevronRight color={tone.accent} size={16} />
        </Pressable>
      ) : null}
      <View style={p.stats}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={members.length === 1 ? "View 1 person here now" : `View all ${members.length} people here now`}
          onPress={onAudience} style={({ pressed }) => [p.link, pressed && p.pressed]}
        >
          <Users color={tone.light} accent={tone.accent} size={18} />
          <Text style={[p.label, { color: tone.text }]}>Here now · {members.length}</Text>
          <ChevronRight color={tone.muted} size={15} />
        </Pressable>
        <Pressable
          accessibilityRole="button" accessibilityLabel={`View ${speakers.length} on mic`}
          onPress={onSpeakers} style={({ pressed }) => [p.link, pressed && p.pressed]}
        >
          <Mic color={tone.talk} size={16} />
          <Text style={[p.label, { color: tone.talk }]}>{speakers.length} on mic</Text>
          <ChevronRight color={tone.talk} size={15} />
        </Pressable>
      </View>
      {guests.length > 0 ? (
        <View style={p.people}>
          {guests.slice(0, columns).map(person => {
            const onMic = person.seat_number != null;
            const name = person.profiles.display_name || "Member";
            const Status = onMic ? Mic : Headphones;
            return (
              <Pressable
                key={person.user_id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${name}, ${onMic ? "on mic" : "listening"}`}
                onPress={() => onPerson(person)}
                style={({ pressed }) => [p.guest, { width: `${100 / columns}%` }, pressed && p.pressed]}
              >
                <View>
                  <Avatar name={name} uri={person.profiles.avatar_url} size={42} />
                  <View style={[p.status, { backgroundColor: tone.base }]}>
                    <Status size={13} color={onMic ? tone.talk : tone.muted} />
                  </View>
                </View>
                <Text numberOfLines={1} style={[p.guestName, { color: tone.text }]}>
                  {person.user_id === viewerId ? "You" : name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={[p.line, narrow && p.stack]}>
        <Pressable
          accessibilityRole="button" onPress={onSupporters} accessibilityLabel="Top supporters"
          style={({ pressed }) => [
            p.action, !narrow && h.copy, { borderColor: tone.edge, backgroundColor: tone.panel },
            pressed && p.pressed,
          ]}
        >
          <Crown color={gold} size={18} />
          <Text style={[p.actionText, { color: ivory }]}>Top supporters</Text>
        </Pressable>
        {onShare ? (
          <Pressable
            accessibilityRole="button" onPress={onShare} accessibilityLabel="Invite friends"
            style={({ pressed }) => [
              p.action, !narrow && h.copy, { borderColor: tone.accent, backgroundColor: tone.accent },
              pressed && p.pressed,
            ]}
          >
            <Share2 color={tone.onAccent} size={17} />
            <Text style={[p.actionText, { color: tone.onAccent }]}>Invite friends</Text>
          </Pressable>
        ) : null}
      </View>
      {settings?.allow_reactions !== false && hearts != null && Number.isFinite(hearts) && hearts > 0 ? (
        <View style={p.hearts}>
          <Heart size={14} color={quiet ? tone.muted : "#FFB9C9"} />
          <Text style={[p.meta, { color: tone.muted }]}>{hearts.toLocaleString()} {hearts === 1 ? "heart" : "hearts"} for this room</Text>
        </View>
      ) : null}
    </View>
  );
}

const p = StyleSheet.create({
  content: { gap: 12 },
  hero: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10, gap: 14 },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  stack: { flexDirection: "column", alignItems: "stretch" },
  name: { fontWeight: "800", fontSize: 22, letterSpacing: -0.5, marginBottom: 4 },
  meta: { fontSize: 12, lineHeight: 18, flexShrink: 1 },
  body: { fontSize: 15, lineHeight: 22 },
  host: { borderTopWidth: 1, paddingTop: 10, minHeight: 50 },
  eyebrow: { fontSize: 10.5, fontWeight: "700", letterSpacing: 1.3, marginBottom: 3 },
  label: { fontSize: 14, fontWeight: "700", flexShrink: 1 },
  note: { marginVertical: 6, marginHorizontal: 4, paddingLeft: 12, borderLeftWidth: 2 },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  stats: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 8 },
  people: { flexDirection: "row", marginTop: -8, marginBottom: 8 },
  guest: { paddingHorizontal: 3, alignItems: "center", gap: 6 },
  guestName: { maxWidth: "100%", fontSize: 13, fontWeight: "600" },
  status: { position: "absolute", bottom: -1, right: -2, borderRadius: 10, padding: 3 },
  hearts: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  action: {
    minHeight: 49, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 7, borderWidth: 1,
    flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", alignSelf: "stretch",
  },
  actionText: { fontSize: 13.5, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.68 },
});
