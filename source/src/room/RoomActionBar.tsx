import React, { useRef, useState } from "react";
import { Alert, Image, Pressable, Text, View } from "react-native";
import { Gamepad2, Gift, Hand, Mic, MicOff, MoreHorizontal } from "../components/VoiceIcons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../context/AuthContext";
import { controlRoomMic } from "../services/mic";
import { useLiveRoom, useRoomVoice } from "./LiveRoomProvider";
import { useRoomTone } from "./RoomTone";
import { roomStyles as s } from "./RoomSurface";

// Keep the assets local and static for Metro. Quiet view and older rooms retain
// the original line icons, including when a theme has not arrived yet.
function controllerArt(key: string) {
  switch (key) {
    case "pavilion":
      return {
        mic: require("../../assets/room-controls/pavilion-mic.png"),
        games: require("../../assets/room-controls/pavilion-games.png"),
        gift: require("../../assets/room-controls/pavilion-gift.png"),
      };
    case "peachfm":
      return {
        mic: require("../../assets/room-controls/peachfm-mic.png"),
        games: require("../../assets/room-controls/peachfm-games.png"),
        gift: require("../../assets/room-controls/peachfm-gift.png"),
      };
    case "slipstream":
      return {
        mic: require("../../assets/room-controls/slipstream-mic.png"),
        games: require("../../assets/room-controls/slipstream-games.png"),
        gift: require("../../assets/room-controls/slipstream-gift.png"),
      };
  }
}

// The meter uses levels already published by the local voice engine. It has
// no timers, microphone permission requests or simulated speaking signal.
function LocalLevel({ volume }: { volume: number }) {
  const lit = Math.min(7, Math.ceil(volume / 25));
  return (
    <View
      testID="peach-mic-meter"
      accessible={false}
      pointerEvents="none"
      style={{ position: "absolute", bottom: 3, flexDirection: "row", gap: 1.5 }}
    >
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <View
          key={i}
          style={{
            height: 3, width: 5, borderRadius: 1,
            backgroundColor: i >= lit ? "#21473733" : i < 5 ? "#135446" : "#AD390C",
          }}
        />
      ))}
    </View>
  );
}

export function RoomConnectionIndicator() {
  const tone = useRoomTone();
  const voice = useRoomVoice();
  const { session, error } = useLiveRoom();
  const detail = voice.error || error || session.error;
  const healthy = voice.joined && !["connecting", "poor", "fair"].includes(voice.network);
  if (healthy && !detail) return null;
  const text =
    voice.network === "connecting"
      ? "Reconnecting to the room…"
      : !voice.joined
        ? "Audio disconnected"
        : voice.network === "poor" || voice.network === "fair"
          ? "Connection is a little weak"
          : "Room connection needs attention";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Open connection details and retry`}
      onPress={() =>
        Alert.alert("Room connection", detail || text, [
          { text: "Retry voice", onPress: voice.reconnect },
          { text: "Close", style: "cancel" },
        ])
      }
      style={[
        s.row,
        {
          minHeight: 44,
          paddingHorizontal: 14,
          marginHorizontal: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: tone.edge,
          backgroundColor: tone.base + "EA",
          justifyContent: "space-between",
          gap: 10,
        },
      ]}
    >
      <Text accessibilityLiveRegion="polite" style={{ color: tone.light, fontSize: 13, flexShrink: 1 }}>
        {text}
      </Text>
      <Text style={{ color: tone.accent, fontSize: 13, fontWeight: "700" }}>Retry</Text>
    </Pressable>
  );
}

function RoomControl({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  featured = false,
  compact = false,
}: {
  icon: typeof Gift;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  featured?: boolean;
  compact?: boolean;
}) {
  const tone = useRoomTone();
  const art = controllerArt(tone.key);
  const source = Icon === Gift ? art?.gift : Icon === Gamepad2 ? art?.games : undefined;
  const gift = featured && tone.key !== "quiet";
  const paper = tone.key === "peachfm";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      style={({ pressed }) => ({
        minHeight: compact ? 48 : 64,
        minWidth: 44,
        flex: compact ? undefined : 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        opacity: disabled ? 0.45 : pressed ? 0.68 : 1,
        transform: pressed && !disabled ? [{ scale: 0.96 }] : undefined,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: source ? "transparent" : gift ? "#C02565" : featured ? tone.lift : "transparent",
          borderWidth: featured && !gift && !source ? 1 : 0,
          borderColor: tone.edge,
        }}
      >
        {source ? (
          <Image
            accessible={false}
            fadeDuration={0}
            source={source}
            style={{ width: featured ? 37 : 36, height: featured ? 37 : 36 }}
            resizeMode="contain"
          />
        ) : (
          <Icon
            size={featured ? 24 : 26}
            color={gift ? "#FFFFFF" : paper ? "#56311B" : tone.light}
            accent={gift ? "#FFE099" : paper ? "#A53813" : tone.accent}
            strokeWidth={2}
          />
        )}
      </View>
      {!compact && (
        <Text numberOfLines={1} style={{ color: paper ? "#56311B" : tone.light, fontSize: 12, fontWeight: "600" }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

// One control for the full room, writing a message, and the minimized player.
// The visible label is the action. Its state comes from the local audio engine.
export function RoomMicrophone({
  standalone = false,
  mini = false,
  docked = false,
}: {
  standalone?: boolean;
  mini?: boolean;
  docked?: boolean;
}) {
  const live = useLiveRoom();
  const voice = useRoomVoice();
  const { session, profile } = useAuth();
  const tone = useRoomTone();
  const pending = useRef<"open" | "close" | "request" | null>(null);
  const [busy, setBusy] = useState(false);
  const snap = live.snapshot;
  const uid = session?.user?.id ?? profile?.id;
  if (!snap || !uid) return null;
  const own = snap.members.find((m) => m.user_id === uid);
  const seated = own?.seat_number != null;
  const requested = snap.requests.some((r) => r.user_id === uid);
  if (mini && !seated) return null;
  const speaking = seated && voice.joined && voice.muted === false;
  const restricted = snap.me.moderationMuted || snap.me.micRestricted;
  const locked = !speaking && (restricted || snap.me.canPublish !== true);
  const waiting = !seated && !requested && (!own || restricted || snap.settings?.allow_raise_hand === false);
  const mustClose = speaking && pending.current !== "close";
  const disabled = (busy && !mustClose) || (seated ? !speaking && (locked || !voice.joined) : waiting);
  const action = seated ? (speaking ? "close" : "open") : "request";
  const handle = async () => {
    if (disabled || (pending.current && !mustClose)) return;
    pending.current = action;
    setBusy(true);
    try {
      if (seated) {
        // A delayed tap on Mute must never toggle a now-silent microphone back on.
        await voice.toggleMute(action === "close");
      } else {
        await controlRoomMic({ roomId: snap.room.id, action: requested ? "cancel" : "request" });
        await live.refresh();
      }
    } catch (e: any) {
      if (pending.current === action) Alert.alert("Microphone", e.message || "Try again in a moment.");
    } finally {
      if (pending.current === action) {
        pending.current = null;
        setBusy(false);
      }
    }
  };
  const status = !seated
    ? requested
      ? "Requested"
      : waiting
        ? "Requests off"
        : "Join mic"
    : !voice.joined
      ? "Audio off"
      : speaking
        ? "Mic on"
        : locked
          ? "Host muted"
          : "Muted";
  const label = !seated
    ? requested
      ? "Cancel request"
      : waiting
        ? "Mic locked"
        : "Ask to talk"
    : speaking
      ? "Mute"
      : !voice.joined
        ? "Audio off"
        : locked
          ? "Mic locked"
          : "Unmute";
  const accessibilityLabel = !seated
    ? requested
      ? "Cancel mic request"
      : "Request microphone"
    : speaking
      ? "Mute my microphone"
      : !voice.joined
        ? "Microphone disconnected"
        : locked
          ? "Microphone muted by the host"
          : "Unmute my microphone";
  const Icon = !seated && !waiting ? Hand : speaking ? Mic : MicOff;
  const inactive = waiting || (seated && !speaking && (!voice.joined || locked));
  const color = inactive ? tone.muted : tone.onAccent;
  const fill = speaking ? tone.talk : tone.accent;
  const art = mini ? undefined : controllerArt(tone.key);
  const styled = !!art;
  const peach = styled && tone.key === "peachfm";
  const race = styled && tone.key === "slipstream";
  const publicId = Number(own?.profiles?.public_id);
  const showMeter = peach && speaking && !restricted && !snap.me.micMuted && snap.me.canPublish &&
    !own?.mic_muted && !own?.moderation_muted && voice.isPublisher !== false &&
    !snap.seats?.some((seat) => seat.seat_number === own?.seat_number && seat.muted_by_host) &&
    (uid === snap.room.created_by || !snap.settings?.mute_all) &&
    voice.network !== "connecting" && voice.network !== "offline";
  const sample = showMeter && voice.activeSpeakerUids?.includes(publicId)
    ? voice.speakerVolumes?.[publicId] : undefined;
  const volume = sample != null && Number.isFinite(sample) ? sample : 0;
  return (
    <Pressable
      testID="room-microphone"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: status }}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={handle}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed && !disabled ? 0.76 : 1,
        transform: pressed && !disabled ? [{ scale: 0.96 }] : undefined,
        flexShrink: 0,
        gap: 2,
      })}
    >
      <LinearGradient
        colors={inactive ? [tone.lift, tone.panel] : [speaking ? tone.talk : tone.light, fill, fill]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={{
          minHeight: 46,
          minWidth: mini ? 88 : docked ? 99 : 102,
          maxWidth: docked ? 108 : 142,
          borderRadius: race ? 3 : styled ? 12 : 23,
          paddingHorizontal: docked ? 5 : mini || styled ? 9 : 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: docked ? 3 : 5,
          borderWidth: 1,
          borderColor: inactive ? tone.edge : peach ? (speaking ? "#1A705E" : "#9F481B") : tone.light + "80",
          borderBottomWidth: styled && !race ? 2 : 1,
          borderBottomColor: styled && !inactive && !race ? (speaking ? "#196755" : "#8B4824") : undefined,
          transform: race ? [{ skewX: "-7deg" }] : undefined,
        }}
      >
        {art && seated ? (
          <View pointerEvents="none" style={{ alignItems: "center", justifyContent: "center" }}>
            <Image
              accessible={false}
              source={art.mic}
              fadeDuration={0}
              style={{ width: docked ? 26 : 28, height: docked ? 26 : 28 }}
              resizeMode="contain"
            />
            {!speaking && (
              <View
                testID="room-microphone-slash"
                style={{
                  position: "absolute", width: 31, height: 4.5, borderRadius: 3,
                  transform: [{ rotate: "-50deg" }], borderWidth: 1,
                  borderColor: "#FFF7DF", backgroundColor: "#C92528",
                }}
              />
            )}
          </View>
        ) : (
          <Icon size={mini ? 20 : 23} color={color} accent={color} strokeWidth={2.25} />
        )}
        <Text
          testID="room-microphone-action"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.78}
          maxFontSizeMultiplier={1.35}
          style={{
            color,
            flexShrink: 1,
            fontSize: requested && !seated ? 12 : mini ? 13 : 14,
            fontWeight: "800",
            letterSpacing: race ? 0.2 : -0.22,
          }}
        >
          {busy && !speaking && !inactive ? "Wait…" : docked && requested && !seated ? "Cancel" : label}
        </Text>
        {showMeter && <LocalLevel volume={volume} />}
      </LinearGradient>
      {standalone && <Text style={{ color: peach ? "#663C24" : tone.muted, fontSize: 11 }}>{status}</Text>}
    </Pressable>
  );
}

export function RoomActionBar({
  onGift,
  onGames,
  onMore,
  composer,
  reactionControl,
  expanded = false,
  gamesAbove = false,
}: {
  onGift: () => void;
  onGames: () => void;
  onMore: () => void;
  composer?: React.ReactNode;
  reactionControl?: React.ReactNode;
  expanded?: boolean;
  gamesAbove?: boolean;
}) {
  const live = useLiveRoom();
  const tone = useRoomTone();
  const snap = live.snapshot;
  if (!snap) return null;
  const jade = tone.key === "pavilion";
  const peach = tone.key === "peachfm";
  const race = tone.key === "slipstream";
  const docked = !!composer && !expanded;
  const trim = jade ? "#EBC888" : peach ? "#873D21" : race ? "#7B9ECE" : tone.edge;
  return (
    <View
      testID="room-primary-toolbar"
      style={[
        s.row,
        {
          flexDirection: composer && expanded ? "column" : "row",
          gap: expanded ? 3 : 5,
          marginHorizontal: jade ? 10 : 8,
          marginTop: 4,
          paddingHorizontal: 5,
          paddingVertical: 5,
          borderRadius: race ? 4 : jade ? 15 : peach ? 19 : expanded ? 24 : 32,
          borderTopLeftRadius: race ? 14 : undefined,
          borderBottomRightRadius: race ? 14 : undefined,
          borderWidth: 1,
          borderBottomWidth: peach || race ? 3 : 1,
          borderBottomColor: peach ? "#BA7147" : race ? "#365684" : trim,
          borderColor: trim,
          backgroundColor: peach ? "#FFF0CE" : jade ? "#083337F5" : race ? "#0B1731F7" : tone.base + "F2",
          minHeight: 60,
          alignItems: composer && expanded ? "stretch" : "center",
        },
      ]}
    >
      {jade && (["left", "right"] as const).map((edge) => (
        <View
          key={edge}
          pointerEvents="none"
          style={{
            position: "absolute", [edge]: -5, top: "50%", marginTop: -4,
            width: 8, height: 8, borderRadius: 1, borderWidth: 1,
            borderColor: "#FFF3BA", backgroundColor: trim, transform: [{ rotate: "45deg" }],
          }}
        />
      ))}
      {peach && (
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 1, left: 16, right: 16, height: 2,
            borderRadius: 2, backgroundColor: "#FFFBED" }}
        />
      )}
      {race && <View pointerEvents="none" style={{
        position: "absolute", top: -1, right: 12, height: 2, width: 48, backgroundColor: tone.accent,
        transform: [{ skewX: "-25deg" }],
      }} />}
      {composer ? (
        <View testID="room-dock-composer" style={{ flex: expanded ? undefined : 1, minWidth: 0 }}>
          {composer}
        </View>
      ) : null}
      <View
        testID="room-dock-actions"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: expanded ? "space-around" : "flex-start",
          flex: !composer ? 1 : undefined,
        }}
      >
        <RoomMicrophone standalone={!composer} docked={docked} />
        {!composer && (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        )}
        {(!composer || (!gamesAbove && snap.room.games_enabled !== false)) && (
          <RoomControl
            icon={Gamepad2}
            label="Games"
            accessibilityLabel="Play games together"
            compact={!!composer}
            onPress={onGames}
            disabled={snap.room.games_enabled === false}
          />
        )}
        {composer ? (
          <View style={peach ? { backgroundColor: "#573129", borderRadius: 16, marginHorizontal: 2 } : undefined}>
            {reactionControl}
          </View>
        ) : (
          <RoomControl
            icon={MoreHorizontal}
            label="More"
            accessibilityLabel="More room controls"
            onPress={onMore}
          />
        )}
        {composer && (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            compact
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        )}
      </View>
    </View>
  );
}
