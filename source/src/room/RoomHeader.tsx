import { useRoomTone } from "./RoomTone";
import React, { memo } from "react";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  Bell, ChevronDown, ChevronRight, Crown, Headphones, Heart, Home, Lock, Mic, MoreHorizontal, Share2, Shield, Users,
} from "../components/VoiceIcons";
import { Avatar } from "../components/Avatar";
import { RoomPhoto } from "../components/RoomPhoto";
import type { RoomPerson, RoomSnapshot } from "./api";
import { IconButton } from "./RoomSurface";

// Small native marks for rooms without a cover. A member's own room image always comes first.
function StationMark({ scene }: { scene: "pavilion" | "peachfm" | "slipstream" }) {
  if (scene === "peachfm") {
    return (
      <View testID="room-mark-peachfm" style={h.station}>
        <Text allowFontScaling={false} style={h.fm}>FM</Text>
      </View>
    );
  }
  if (scene === "slipstream") {
    return (
      <View testID="room-mark-slipstream" style={h.track}>
        <Text allowFontScaling={false} style={h.initial}>S</Text>
        <View style={h.flag}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
            <View key={i} style={{ width: 4, height: 8, backgroundColor: i % 2 ? "#152958" : "#E8F4FF" }}>
              <View style={{ height: 4, backgroundColor: i % 2 ? "#E8F4FF" : "#152958" }} />
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <View testID="room-mark-pavilion" style={h.lantern}>
      <View style={h.cap} />
      <LinearGradient
        colors={["#B6452E", "#FF9753", "#FFDE88", "#FF9753", "#B6452E"]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={h.glass}
      >
        <View style={h.rib} />
      </LinearGradient>
      <View style={h.cap} />
      <View style={h.tassel} />
    </View>
  );
}

function RoomBadge({ room, large = false }: { room: RoomSnapshot["room"]; large?: boolean }) {
  const tone = useRoomTone();
  const scene = tone.key;
  const Badge = room.is_private ? Lock : Home;
  const size = large ? 60 : 34;
  const radius = scene === "slipstream" ? 4 :
    scene === "pavilion" || scene === "peachfm" ? size / 2 : large ? 17 : 10;
  const badge = large ? 24 : 16;
  const customMark = !room.cover_url?.trim() &&
    (scene === "pavilion" || scene === "peachfm" || scene === "slipstream");
  return (
    <View pointerEvents="none" accessible={false} style={{ marginRight: large ? 5 : 2, width: size + 2, flexShrink: 0 }}>
      <LinearGradient
        colors={[tone.light, tone.accent, tone.lift]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ padding: 1, borderRadius: radius + 1 }}
      >
        {customMark ? (
          <View style={[h.center, { width: size, height: size }]}>
            <View style={large ? { transform: [{ scale: size / 34 }] } : undefined}>
              <StationMark scene={scene} />
            </View>
          </View>
        ) : <RoomPhoto uri={room.cover_url} category={room.category} size={size} borderRadius={radius} />}
      </LinearGradient>
      {(room.is_private || scene === "pavilion" || large) && (
        <View style={[h.badge, h.center, {
          width: badge, height: badge, borderRadius: badge / 2,
          borderColor: tone.base, backgroundColor: tone.accent,
        }]}>
          <Badge size={large ? 15 : 10} color={tone.onAccent} strokeWidth={2.6} />
        </View>
      )}
    </View>
  );
}

type HeaderProps = {
  snapshot: RoomSnapshot;
  onBack: () => void;
  onShare?: () => void;
  onMore: () => void;
  onAudience: () => void;
  onHost: () => void;
  onProfile?: () => void;
  onSupporters?: () => void;
  hearts?: number | null;
  giftCoins?: number | null;
  compact?: boolean;
  width?: number;
  fontScale?: number;
};

function shortCount(value: number) {
  if (value < 1000) return String(value);
  // Never inflate a count at a unit boundary. The full value is read aloud.
  const [unit, scale] = value >= 1e9 ? ["B", 1e9] as const :
    value >= 1e6 ? ["M", 1e6] as const : ["K", 1e3] as const;
  return String(Math.floor(value / (scale / 10)) / 10) + unit;
}

export const RoomHeader = memo(function RoomHeader({
  snapshot, onBack, onShare, onMore, onAudience, onHost, onProfile, onSupporters,
  hearts, giftCoins, compact = false, width = 390, fontScale = 1,
}: HeaderProps) {
  const tone = useRoomTone();
  const { room, members, settings } = snapshot;
  const host = members.find((member) => member.user_id === room.created_by);
  const jade = tone.key === "pavilion";
  const peach = tone.key === "peachfm";
  const race = tone.key === "slipstream";
  const controls = peach ? "#472915" : tone.light;
  const ink = peach ? "#402411" : tone.text;
  const narrow = width < 345 || fontScale > 1.3;
  const showPhotos = !narrow && members.length < 100 && (!onShare || width >= 404);
  const listeners = showPhotos
    ? members.filter(member => member.seat_number == null && member.profiles?.avatar_url?.trim()).slice(0, 2)
    : [];
  const metadata = [
    room.room_id != null ? `ID ${room.room_id}` : "Voice room",
    room.language_code ? String(room.language_code).toUpperCase() : null,
  ].filter(Boolean).join(" · ");
  const announcement = String(settings?.announcement ?? "").trim();
  const hasCoins = giftCoins != null && Number.isFinite(giftCoins) && giftCoins > 0;
  const hasHearts = settings?.allow_reactions !== false && hearts != null && Number.isFinite(hearts) && hearts > 0;
  // Hearts are already visible on the dock. A first tap alone must not make
  // the header taller or push the speakers out from under a listener's finger.
  const showScore = !!onSupporters && tone.key !== "quiet" && (hasCoins || !!announcement);
  const strip = !compact && (!!announcement || showScore);
  const stripSkin = {
    backgroundColor: peach ? "#FFF1D8F5" : tone.base + "D9",
    borderColor: peach ? "#A35C3D80" : tone.edge,
    borderRadius: race ? 4 : peach ? 10 : 20,
  };
  return (
    <View testID="room-header" style={[h.root, narrow && { paddingHorizontal: 6 }]}>
      <View style={[h.primary, peach ? h.radio : undefined]}>
        <View style={[h.center, !peach && !race && { backgroundColor: tone.base + "9E", borderRadius: 22 }]}>
          {race && <View pointerEvents="none" style={h.raceBack} />}
          <IconButton
            icon={ChevronDown} color={race ? "#102147" : controls}
            label="Minimize room and keep listening" onPress={onBack}
          />
        </View>
        <Pressable
          testID="room-identity"
          accessibilityLabel={`${room.name}${room.is_private ? ", private room" : ""}${host?.profiles?.display_name ? ", hosted by " + host.profiles.display_name : ""}. ${onProfile ? "Open room profile" : "View host"}. ${metadata}`}
          accessibilityHint={onProfile ? "Long press to view the host." : undefined}
          accessibilityRole="button"
          onPress={onProfile ?? onHost}
          onLongPress={onProfile ? onHost : undefined}
          style={({ pressed }) => [
            h.identity, { backgroundColor: tone.base + "CE", borderColor: tone.edge, opacity: pressed ? 0.72 : 1 },
            peach ? h.radioIdentity : race ? h.raceIdentity : jade ? h.jadeIdentity : undefined,
            narrow && { gap: 4, paddingLeft: 2, paddingRight: race ? 10 : 2 },
          ]}
        >
          <RoomBadge room={room} />
          <View style={h.copy}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[
              h.title, { color: ink }, race ? h.visor : peach ? h.dial : jade ? h.inscription : undefined,
            ]}>
              {room.name}
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[h.metadataText, { color: peach ? "#754124" : tone.muted }, race && h.serial]}>
              {metadata}
            </Text>
          </View>
          {race && <View pointerEvents="none" style={h.racingStripe} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${members.length} ${members.length === 1 ? "person" : "people"}, open audience`}
          onPress={onAudience}
          style={({ pressed }) => [h.center, h.hit, pressed && h.pressed]}
        >
          <View style={[
            h.audience, !peach && { backgroundColor: tone.base + "BF" }, race && { borderRadius: 5 },
            narrow && { flexDirection: "column", gap: 0, paddingVertical: 2, maxWidth: 55 },
          ]}>
            {listeners.length > 0 ? (
              <View accessible={false} pointerEvents="none" style={h.faces}>
                {listeners.map((member, index) => (
                  <View key={member.user_id} style={[
                    h.listener, { marginLeft: index ? -10 : 0, borderColor: peach ? "#FFF1D4" : tone.base },
                  ]}>
                    <Avatar name={member.profiles.display_name || "Listener"} uri={member.profiles.avatar_url} size={22} />
                  </View>
                ))}
              </View>
            ) : <Users size={19} color={controls} accent={peach ? "#AB350F" : tone.accent} />}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[h.count, { color: ink }]}>{shortCount(members.length)}</Text>
          </View>
        </Pressable>
        <View style={[h.actions, !peach && { backgroundColor: tone.base + "9E", borderRadius: race ? 6 : 22 }]}>
          {onShare && <IconButton icon={Share2} color={controls} label="Share room" onPress={onShare} />}
          <IconButton icon={MoreHorizontal} color={controls} label="More room controls" onPress={onMore} />
        </View>
      </View>
      {strip && (
        <View style={h.strip}>
          {showScore && (
            <Pressable
              testID="room-score"
              accessibilityRole="button"
              accessibilityLabel={hasCoins ? `Top supporters. Room gifts worth ${giftCoins.toLocaleString()} coins` : "Top supporters"}
              onPress={onSupporters}
              style={({ pressed }) => [h.hit, h.center, h.supporters, pressed && h.pressed]}
            >
              <View style={[h.tag, stripSkin]}>
                <Crown size={18} color={peach ? "#9C4317" : tone.accent} />
                <Text numberOfLines={1} style={[h.count, { color: ink }]}>
                  {hasCoins ? shortCount(giftCoins) : narrow ? "Ranks" : "Supporters"}
                </Text>
                <ChevronRight size={13} color={controls} />
              </View>
            </Pressable>
          )}
          {announcement ? (
            <Pressable
              testID="room-welcome" accessibilityRole="button"
              accessibilityLabel={`From the host. ${announcement}`}
              accessibilityHint={onProfile ? "Open room profile" : "View host"}
              onPress={onProfile ?? onHost}
              style={({ pressed }) => [h.hit, h.copy, h.welcome, pressed && h.pressed]}
            >
              <View style={[h.tag, stripSkin]}>
                <Bell size={16} color={peach ? "#963D17" : tone.accent} />
                <Text numberOfLines={1} style={[h.welcomeText, { color: ink }]}>{announcement}</Text>
                <ChevronRight size={14} color={controls} />
              </View>
            </Pressable>
          ) : hasHearts && (
            <View accessible accessibilityLabel={`${hearts.toLocaleString()} hearts for this room`} style={[h.tag, stripSkin]}>
              <Heart color={peach ? "#B23422" : "#FFB9C9"} size={16} />
              <Text numberOfLines={1} style={[h.count, { color: ink }]}>{shortCount(hearts)}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
});

const h = StyleSheet.create({
  root: { paddingHorizontal: 9, paddingTop: 2, paddingBottom: 2 },
  primary: { flexDirection: "row", alignItems: "center", gap: 3, minHeight: 44 },
  center: { alignItems: "center", justifyContent: "center" },
  hit: { minHeight: 44, minWidth: 44 },
  pressed: { opacity: 0.68 },
  jadeIdentity: { backgroundColor: "#032434DA", borderColor: "#E8C387B8", borderRadius: 32 },
  inscription: { fontFamily: Platform?.OS === "ios" ? "Georgia" : "serif", color: "#FFEEC3", fontSize: 16 },
  lantern: { backgroundColor: "#06424B", width: 34, height: 34, borderRadius: 17, alignItems: "center", paddingTop: 5 },
  cap: { width: 10, height: 2, borderRadius: 1, backgroundColor: "#F5C771" },
  glass: { height: 17, width: 19, borderRadius: 7, alignItems: "center", borderWidth: 1, borderColor: "#F4AB59" },
  rib: { height: 15, width: 9, borderWidth: 1, borderColor: "#99412873", borderRadius: 4 },
  tassel: { width: 2, height: 5, backgroundColor: "#FF7D4F" },
  radio: {
    backgroundColor: "#FFF1D4", borderRadius: 16, borderBottomWidth: 2, borderBottomColor: "#A25C35",
  },
  radioIdentity: { backgroundColor: "transparent", borderColor: "transparent", paddingHorizontal: 1 },
  station: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: "#CD491F", borderWidth: 2, borderColor: "#FFF7DC",
    alignItems: "center", justifyContent: "center", transform: [{ rotate: "-10deg" }],
  },
  fm: { color: "#FFF4D5", fontSize: 15, fontWeight: "900", letterSpacing: -1, includeFontPadding: false },
  dial: { fontWeight: "800", letterSpacing: -0.5 },
  raceBack: {
    position: "absolute", backgroundColor: "#DFECFF", top: 0, left: 0, right: -5, bottom: 0,
    transform: [{ skewX: "-12deg" }], borderLeftWidth: 3, borderColor: "#BCD6FF",
  },
  raceIdentity: { backgroundColor: "#162651", borderRadius: 2, borderColor: "#314D82", paddingRight: 13 },
  racingStripe: {
    position: "absolute", right: 0, top: -1, bottom: -1, width: 7, borderLeftWidth: 1, borderLeftColor: "#A4D7FF",
    backgroundColor: "#4285FA", transform: [{ skewX: "-12deg" }],
  },
  visor: {
    fontFamily: Platform?.OS === "ios" ? "AvenirNextCondensed-BoldItalic" : "sans-serif-condensed",
    fontStyle: "italic", fontWeight: "900", letterSpacing: 0.15, textTransform: "uppercase",
  },
  serial: { letterSpacing: 0.65 },
  track: { width: 34, height: 34, borderRadius: 3, overflow: "hidden", backgroundColor: "#C7FC47", alignItems: "center" },
  initial: { fontSize: 22, lineHeight: 26, fontWeight: "900", fontStyle: "italic", color: "#102147", includeFontPadding: false },
  flag: { flexDirection: "row" },
  identity: {
    flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7,
    paddingHorizontal: 4, paddingVertical: 3, borderRadius: 16, borderWidth: 1,
  },
  badge: { position: "absolute", bottom: -3, right: -3, borderWidth: 1 },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 17, fontWeight: "700", letterSpacing: -0.15, includeFontPadding: false },
  metadataText: { fontSize: 11, marginTop: 1, fontWeight: "500", includeFontPadding: false },
  actions: { flexDirection: "row", alignItems: "center" },
  audience: {
    maxWidth: 86, minHeight: 34, borderRadius: 20, paddingHorizontal: 5,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
  },
  count: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"], flexShrink: 1, includeFontPadding: false },
  faces: { flexDirection: "row", alignItems: "center" },
  listener: { borderWidth: 1, borderRadius: 16 },
  strip: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, paddingHorizontal: 2 },
  tag: {
    flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 5, paddingHorizontal: 9,
    minHeight: 28, borderWidth: 1, maxWidth: "100%",
  },
  supporters: { maxWidth: "45%" },
  welcome: { alignItems: "flex-start", justifyContent: "center" },
  welcomeText: { flexShrink: 1, fontSize: 13, fontWeight: "500", includeFontPadding: false },
});

type RoomProfileProps = {
  snapshot: RoomSnapshot;
  viewerId: string;
  hearts: number | null;
  onHost: () => void;
  onPerson: (person: RoomPerson) => void;
  onAudience: () => void;
  onSpeakers: () => void;
  onAdmins?: () => void;
  onSupporters: () => void;
  onShare?: () => void;
  onEdit?: () => void;
};

// Read only the admitted room snapshot. In particular, admin assignments do
// not establish presence, and a muted seat still belongs to the stage.
export function RoomProfile({
  snapshot, viewerId, hearts, onHost, onPerson, onAudience, onSpeakers, onAdmins, onSupporters, onShare, onEdit,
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
        colors={quiet ? [tone.panel, tone.panel] : [tone.panel, tone.lift, tone.base]}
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
        {onAdmins && (
          <Pressable accessibilityRole="button" accessibilityLabel="Room admins" onPress={onAdmins}
            style={({ pressed }) => [p.link, pressed && p.pressed]}>
            <Shield color={tone.light} accent={tone.accent} size={17} />
            <Text style={[p.label, { color: tone.text }]}>Admins</Text>
            <ChevronRight color={tone.muted} size={15} />
          </Pressable>
        )}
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
