import type { MyAppearance } from "./RoomPrivileges";
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  AudioLines,
  Send,
  Crown,
  Hand,
  Mic,
  MicOff,
  Shield,
  Hourglass,
} from "../components/VoiceIcons";
import Svg, { Path } from "react-native-svg";
import { Avatar } from "../components/Avatar";
import { AnimatedSeatFrame, resolveFrameVariant } from "../components/AvatarFrame";
import { supabase } from "../services/supabase";
import { RoomPerson, RoomSnapshot } from "./api";
import type { RoomStyle } from "./roomThemes";
import { useRoomVoice } from "./LiveRoomProvider";
import { microphoneLabel } from "./microphoneLabels";
import { useRoomTone } from "./RoomTone";
import { SeatReaction } from "./RoomReactions";
import { RoomSeat, roomSeatKind, type RoomSeatKind } from "./RoomSeat";

export function SpeakingIndicator({ volume, size }: { volume: number; size: number }) {
  const tone = useRoomTone();
  const progress = useRef(new Animated.Value(0)).current;
  const [reduce, setReduce] = useState(true);
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    let active = true;
    let changed = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active && !changed) setReduce(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      if (active) setReduce(value);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (volume > 0) setSettling(true);
    // Keep only the rim visible through a short natural pause. Muting or
    // changing speaker seats removes it immediately, along with the live glyph.
    const transition = Animated.timing(progress, {
      toValue: Math.min(1, volume / 150),
      duration: volume ? 105 : 230,
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished && volume === 0) setSettling(false);
    });
    return () => transition.stop();
  }, [volume, progress]);
  if (!volume && !settling) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 2,
        borderColor: tone.talk,
        opacity: progress.interpolate({
          inputRange: [0, 0.08, 1],
          outputRange: [0, 0.72, 1],
        }),
        transform: [
          {
            scale: reduce
              ? 1
              : progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.06],
                }),
          },
        ],
      }}
    />
  );
}
// The two quills follow the portrait circle. Keep the central opening clear
// for photos and leave members’ equipped frames unaltered.
const HostCrest = memo(function HostCrest({
  diameter,
  collection,
}: {
  diameter: number;
  collection: RoomStyle;
}) {
  const width = diameter * 1.65;
  const tone = useRoomTone();
  const { accent } = tone;
  if (tone.key === "pavilion" || tone.key === "peachfm" || tone.key === "slipstream") {
    return (
      <View
        testID={"room-host-crest-" + tone.key}
        pointerEvents="none"
        accessible={false}
        style={{ position: "absolute", width, height: diameter }}
      >
        <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
          {tone.key === "peachfm" ? (
            <>
              {/* Studio headphones. Leave the entire portrait opening clear. */}
              <Path d="M37 54C36 -11 129 -11 128 54" stroke="#57291D" strokeWidth="9" />
              <Path d="M37 52C36 -11 129 -11 128 52" stroke="#F98249" strokeWidth="5.5" />
              <Path d="M41 31C55 -4 107 -4 123 31" stroke="#FFE1A8" strokeWidth="2.5" />
              <Path d="M37 42Q28 44 31 60L34 68Q39 75 49 69L42 42ZM128 42Q137 44 134 60L131 68Q126 75 116 69L123 42Z" fill="#E95D31" stroke="#75311E" strokeWidth="3" />
              <Path d="M41 42L47 68M124 42L118 68" stroke="#075856" strokeWidth="9" strokeLinecap="round" />
              <Path d="M39 42L45 68M126 42L120 68" stroke="#54CDB4" strokeWidth="3" strokeLinecap="round" />
              <Path d="M34 49L36 58M131 49L129 58" stroke="#FFDEA7" strokeWidth="3" strokeLinecap="round" />
              <Path d="M46 74Q83 115 119 74" stroke="#A54126" strokeWidth="4" />
            </>
          ) : tone.key === "pavilion" ? (
            <>
              {/* Gilded temple roof, jade leaves and a suspended pearl. */}
              <Path d="M82.5 6a44 44 0 1 1-.1 0" stroke="#C37B37" strokeWidth="6" />
              <Path d="M82.5 6a44 44 0 1 1-.1 0" stroke="#FFEAB3" strokeWidth="2.8" />
              <Path d="M31 36C25 55 38 78 57 87Q36 82 24 68L32 69Q18 59 20 44L28 50ZM134 36C140 55 127 78 108 87Q129 82 141 68L133 69Q147 59 145 44L137 50Z" fill="#208E7C" stroke="#F7CF7F" strokeWidth="1.8" />
              <Path d="M26 51Q32 78 62 87M139 51Q133 78 103 87" stroke="#B4F5D6" strokeWidth="3" />
              <Path d="M53 7Q65 15 74 9L82.5 1L91 9Q100 15 112 7Q106 16 93 17H72Q59 16 53 7" fill="#F8CA74" stroke="#915324" strokeWidth="1.2" />
              <Path d="M82.5 3 88 9 82.5 15 77 9Z" fill="#4DE4AF" stroke="#FFF1C2" strokeWidth="2" />
              <Path d="M47 22 49 28 55 30 49 32 47 38 45 32 39 30 45 28ZM126 20 128 26 134 28 128 30 126 36 124 30 118 28 124 26Z" fill="#FFF2C4" />
              <Path d="M83 89a5 5 0 1 0 .1 0" fill="#75E1B7" stroke="#FFECAA" strokeWidth="1.8" />
            </>
          ) : (
            <>
              {/* The racing flag and beveled splitters follow the portrait rim. */}
              <Path d="M82.5 6a44 44 0 1 1-.1 0" stroke="#102356" strokeWidth="8" />
              <Path d="M38 52Q38 16 74 6M127 52Q127 16 91 6" stroke="#72B8FF" strokeWidth="4" />
              <Path d="M40 43 46 27 61 14 42 17 51 9 28 17 38 20 32 24 43 23ZM125 43 119 27 104 14 123 17 114 9 137 17 127 20 133 24 122 23Z" fill="#C5FF42" />
              <Path d="M15 52 46 73 40 56 52 73 76 90 51 86 31 72 43 77ZM150 52 119 73 125 56 113 73 89 90 114 86 134 72 122 77Z" fill="#A2CAFF" stroke="#153778" strokeWidth="1.6" />
              <Path d="M15 52 54 79 42 67M150 52 111 79 123 67" stroke="#F3F8FF" strokeWidth="2.2" />
              <Path d="M59 12 70 1H108L97 12Z" fill="#081631" />
              <Path d="M71 1H77L72 6H78L73 11H67L72 6H66ZM83 1H89L84 6H90L85 11H79L84 6H78ZM95 1H101L96 6H102L97 11H91L96 6H90Z" fill="#F2F9FF" />
              <Path d="M82.5 84 92 90 82.5 100 73 90Z" fill="#C5FC4B" stroke="#11245D" strokeWidth="1.5" />
              <Path d="M82.5 87 88 90 82.5 97 77 90Z" fill="#46B9F6" />
            </>
          )}
        </Svg>
      </View>
    );
  }
  if (collection !== "Palace")
    return (
      <View
        pointerEvents="none"
        accessible={false}
        style={{ position: "absolute", width, height: diameter }}
        testID={"room-host-crest-" + collection}
      >
        <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
          <Path d="M82.5 4 A46 46 0 1 1 82.49 4" stroke={accent} strokeWidth="1.5" />
          {collection === "Minimal" && (
            <>
              <Path d="M5 51H30M135 51H160" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
              <Path
                d="M21 39L24 48 30 51 24 54 21 63 18 54 12 51 18 48ZM144 39L147 48 153 51 147 54 144 63 141 54 135 51 141 48Z"
                fill={tone.light}
              />
              <Path d="M44 21Q82.5 -8 121 21M53 88Q82.5 104 112 88" stroke={tone.light} strokeWidth="1.5" />
            </>
          )}
          {collection === "Music" && (
            <>
              <Path
                d="M7 47v6 m6-13v20 m6-32v44 m6-33v22 m6-17v12 M134 44v12 m6-19v26 m6-41v56 m6-43v30 m6-19v8"
                stroke={tone.light}
                strokeLinecap="round"
                strokeWidth="3"
              />
              <Path
                d="M19 48v24 M25 50v11 M13 46v14 M146 46v32 M152 53v12 M140 44v19"
                stroke={accent}
                strokeLinecap="round"
                strokeWidth="3"
              />
            </>
          )}
          {collection === "Nature" && (
            <>
              <Path
                d="M3 47 Q12 34 22 47 Q27 54 34 50 M6 56 Q12 49 19 56 Q26 63 35 58 M132 48 Q140 37 148 47 Q154 54 162 47 M131 58 Q140 50 147 57 Q152 62 159 56"
                stroke={accent}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <Path
                d="M11 65Q23 73 36 65 M129 65Q144 73 154 65"
                stroke={tone.light}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </>
          )}
          {collection === "Storybook" && (
            <>
              <Path
                d="M13 44 Q22 48 32 40 L32 60 Q22 67 13 61Z M152 44 Q143 48 133 40 L133 60 Q143 67 152 61Z"
                fill={tone.lift}
                stroke={accent}
                strokeWidth="1.3"
              />
              <Path
                d="M15 39 Q28 40 31 52 Q23 46 15 46 Z M150 39 Q137 40 134 52 Q142 46 150 46 Z M22 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 Z M143 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 Z"
                fill={accent}
              />
              <Path
                d="M9 49 v15 Q23 71 33 63 M156 49 v15 Q142 71 132 63"
                stroke={accent}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </>
          )}
          {collection === "Dreams" && (
            <>
              <Path
                d="M31 30 a17 17 0 1 0 3 33 Q12 51 31 30 M142 27 l4 17 12 4 -12 4 -4 17 -4 -17 -7 -4 7 -4 Z M156 19 l1 6 5 1 -5 1 -1 6 -1 -6 -5 -1 5 -1 Z"
                fill={accent}
              />
              <Path d="M22 46l3-9 3 9 5 2-5 2-3 9-3-9-5-2z" fill={tone.light} />
            </>
          )}
        </Svg>
      </View>
    );
  return (
    <View pointerEvents="none" accessible={false} style={{ position: "absolute", width, height: diameter }}>
      <Svg width={width} height={diameter} viewBox="0 0 165 100" fill="none">
        <Path d="M82.5 4 A46 46 0 1 1 82.49 4" stroke={accent} strokeWidth="1.25" />
        <Path d="M82.5 8 A42 42 0 1 1 82.49 8" stroke={tone.light} strokeWidth="3" />
        <Path
          d="M39 62 Q38 83 63 94 Q44 90 29 76 L37 79 Q21 71 16 58 L27 64 Q11 47 5 26 Q21 43 34 44 Z M126 62 Q127 83 102 94 Q121 90 136 76 L128 79 Q144 71 149 58 L138 64 Q154 47 160 26 Q144 43 131 44 Z"
          fill={tone.lift}
          stroke={accent}
          strokeWidth=".8"
        />
        <Path
          d="M5 26 Q19 39 34 44 L35 53 Q17 45 5 26 M15 49 Q26 57 36 58 L39 67 Q23 60 15 49 M23 67 Q34 72 41 73 L48 82 Q32 77 23 67 M160 26 Q146 39 131 44 L130 53 Q148 45 160 26 M150 49 Q139 57 129 58 L126 67 Q142 60 150 49 M142 67 Q131 72 124 73 L117 82 Q133 77 142 67"
          fill={accent}
        />
        <Path
          d="M5 26 Q17 39 34 44 M160 26 Q148 39 131 44 M52 16 Q82 -7 113 16"
          stroke={tone.light}
          strokeWidth="1.5"
        />
        <Path
          d="M28 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M137 20 l2 6 5 2 -5 2 -2 6 -2 -6 -5 -2 5 -2 Z M82.5 89 L88 95 82.5 100 77 95 Z"
          fill={tone.light}
        />
      </Svg>
    </View>
  );
});
// Use a solid disc and a different silhouette for each state. Photos, busy
// artwork and dark earned frames should never be the icon's background.
const MicrophoneStatus = memo(function MicrophoneStatus({
  royal,
  number,
  host,
  size,
  state,
}: {
  number: number;
  host: boolean;
  size: number;
  royal?: boolean;
  state: "muted" | "restricted" | "on" | "speaking";
}) {
  const tone = useRoomTone();
  const diameter = host ? (size >= 60 ? 28 : 25) : size >= 44 ? 23 : 21;
  const muted = state === "muted" || state === "restricted";
  const Icon = muted ? MicOff : state === "speaking" ? AudioLines : Mic;
  const signature = tone.key === "peachfm" || tone.key === "pavilion" || tone.key === "slipstream";
  const backgroundColor =
    state === "speaking" ? tone.talk : state === "restricted" ? "#9A2143" : muted ? (signature ? tone.panel : "#FFE2E5") : tone.accent;
  const ink = state === "restricted" ? "#FFFFFF" : muted ? (signature ? tone.light : "#861638") : tone.onAccent;
  return (
    <View
      testID={`room-seat-mic-${number}-${state}`}
      pointerEvents="none"
      accessible={false}
      style={[
        s.micState,
        {
          width: diameter,
          height: diameter,
          borderRadius: tone.key === "slipstream" ? 5 : diameter / 2,
          backgroundColor,
          borderColor: royal ? "#FFDA73" : tone.base,
          borderWidth: royal ? 2 : 1,
        },
      ]}
    >
      {royal && <View testID="equipped-royal-mic" pointerEvents="none" style={{position:"absolute",top:-10,right:-2}}>
        <Crown size={13} color="#FFDF80" />
      </View>}
      <Icon color={ink} accent={ink} size={diameter - 6} strokeWidth={muted ? 2.85 : 2.5} />
    </View>
  );
});

const MicSeat = memo(function MicSeat({
  person,
  number,
  host,
  locked,
  invited,
  requested,
  frame,
  royalMic,
  volume,
  muted,
  restricted,
  quiet,
  motionEnabled,
  animateIdleFrames,
  seatKind,
  onPerson,
  onSeat,
  columns,
  size,
  featured = false,
  studioHost = false,
  collection,
}: {
  collection: RoomStyle;
  columns: number;
  size: number;
  featured?: boolean;
  studioHost?: boolean;
  person?: RoomPerson;
  number: number;
  host?: boolean;
  locked: boolean;
  invited?: boolean;
  requested?: boolean;
  frame?: string;
  royalMic?: boolean;
  volume: number;
  muted: boolean;
  restricted: boolean;
  quiet: boolean;
  motionEnabled: boolean;
  animateIdleFrames: boolean;
  seatKind: RoomSeatKind;
  onPerson: (person: RoomPerson) => void;
  onSeat: (seat: number) => void;
}) {
  const tone = useRoomTone();
  const { accent } = tone;
  const [pressed, setPressed] = useState(false);
  const name = person?.profiles.display_name,
    admin = person && ["cohost", "moderator"].includes(person.room_role);
  // The shared frame adds 24dp to its size prop. Reserve a square +20dp
  // viewport here and let its existing portrait context resolve the opening.
  const frameSize = size - 4;
  const diameter = size + 20;
  const guestNumber = number - 1;
  const reconnecting = !!(person?.last_seen_at && Date.now() - Date.parse(person.last_seen_at) > 25000);
  const speaking = !!person && !muted && !restricted && !reconnecting && volume > 0;
  const vipTier = frame && /^membership_vip_([1-8])_frame$/.exec(frame)?.[1];
  const status = restricted ? "restricted" : muted ? "muted" : speaking ? "speaking" : "on";
  const studio = !quiet && tone.key === "peachfm";
  const racing = !quiet && tone.key === "slipstream";
  const jade = !quiet && tone.key === "pavilion";
  const signature = studio || racing || jade;
  const nameInk = studio
    ? studioHost || !speaking ? "#361F13" : "#FFFBE9"
    : racing && speaking ? tone.base : speaking ? tone.talk : person ? tone.text : tone.light;
  const nameBacking = studio
    ? speaking && !studioHost ? "#075453F8" : "#FFF1D6F8"
    : racing ? speaking ? tone.accent + "FF" : "#06163ADE"
    : tone.base + (speaking ? "E8" : jade ? "B3" : "C9");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        person
          ? `${name}, ${host ? "Host microphone" : admin ? "admin" : microphoneLabel(number)}, ${restricted ? "muted by moderation" : muted ? "muted" : "microphone on"}${person.profiles.level ? `, level ${person.profiles.level}` : ""}${reconnecting ? ", reconnecting" : speaking ? ", speaking" : ""}${vipTier ? ", VIP " + vipTier + " frame" : ""}`
          : `${microphoneLabel(number)}, ${locked ? "locked" : invited ? "invited" : requested ? "requested" : "empty"}`
      }
      accessibilityHint={
        person
          ? "Open member profile and microphone controls"
          : locked
            ? "Open seat controls"
            : "Ask to join the conversation on this microphone"
      }
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => (person ? onPerson(person) : onSeat(number))}
      onLongPress={() => onSeat(number)}
      testID={`room-mic-seat-${number}`}
      style={[
        s.seat,
        { width: `${100 / columns}%`, minHeight: size + (featured ? 20 : 37) },
        featured && s.featuredSeat,
        studioHost && s.studioHost,
        pressed && { opacity: 0.75 },
      ]}
    >
      <View
        testID={`room-seat-art-${number}`}
        style={{
          height: diameter,
          width: diameter,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {featured && person && !frame && !quiet ? (
          <HostCrest diameter={diameter} collection={collection} />
        ) : null}
        {person && motionEnabled && !frame && !restricted && !muted && !reconnecting ? (
          <SpeakingIndicator key={person.user_id} size={size + 12} volume={volume} />
        ) : null}
        {person ? (
          <>
            {frame ? (
              <AnimatedSeatFrame motionEnabled={motionEnabled && (animateIdleFrames || speaking)} variant={resolveFrameVariant(frame)} size={frameSize} speaking={speaking}>
                <Avatar
                  name={name!}
                  uri={person.profiles.avatar_url}
                  size={size}
                  role={person.profiles.role}
                />
              </AnimatedSeatFrame>
            ) : (
              <View
                testID={`room-seat-portrait-rim-${number}`}
                style={[
                  s.portraitRim,
                  {
                    width: size + 6,
                    height: size + 6,
                    borderRadius: (size + 6) / 2,
                    borderColor: speaking ? tone.talk : host ? accent : studio ? "#006964" : racing ? "#71BFFF" : tone.light + "CB",
                    backgroundColor: tone.base + "C9",
                    borderWidth: signature ? 2 : 1,
                  },
                ]}
              >
                <Avatar
                  name={name!}
                  uri={person.profiles.avatar_url}
                  size={size}
                  role={person.profiles.role}
                />
              </View>
            )}
            <MicrophoneStatus royal={royalMic} number={number} size={size} host={!!host} state={status} />
            {!quiet && <SeatReaction user={person.user_id} diameter={diameter} host={!!host} />}
          </>
        ) : (
          <>
            <RoomSeat
              kind={seatKind}
              size={signature ? size + 10 : size + 4}
              locked={locked}
              waiting={!!(invited || requested)}
              quiet={quiet}
            />
            {!locked && (invited || requested) ? (
              <View
                pointerEvents="none"
                accessible={false}
                style={[s.pendingMarker, { backgroundColor: accent, borderColor: tone.base }]}
              >
                {invited ? (
                  <Hourglass color={tone.onAccent} size={12} />
                ) : (
                  <Hand color={tone.onAccent} size={12} />
                )}
              </View>
            ) : null}
          </>
        )}
      </View>
      <View
        testID={`room-seat-identity-${number}`}
        style={[
          s.identity,
          featured && s.featuredIdentity,
          {
            backgroundColor: nameBacking,
            paddingHorizontal: featured ? 8 : signature ? 7 : 5,
          },
          studio && s.studioLabel,
          studioHost && s.studioByline,
          racing && s.raceLabel,
        ]}
      >
        {featured && host ? (
          <View style={s.hostByline}>
            <Crown size={13} color={studio ? "#A13719" : racing && speaking ? tone.base : accent} />
            <Text style={[s.roleText, { color: accent }, signature && s.signatureRole,
              studio && { color: "#A13719" }, racing && speaking && { color: tone.base }]} numberOfLines={1}>
              Host
            </Text>
            {reconnecting ? <Hourglass size={12} color={nameInk} /> : null}
          </View>
        ) : admin ? (
          <Shield size={12} color={nameInk} />
        ) : null}
        <Text
          numberOfLines={1}
          ellipsizeMode={person ? "tail" : "middle"}
          style={[
            s.name,
            !person && s.emptyName,
            featured && s.featuredName,
            { color: nameInk, textShadowColor: tone.base },
            studio && s.studioName,
            studioHost && s.studioHostName,
            racing && s.raceName,
            jade && s.jadeName,
          ]}
        >
          {name ??
            (locked
              ? `Locked · ${guestNumber}`
              : invited
                ? `Invited · ${guestNumber}`
                : requested
                  ? `Requested · ${guestNumber}`
                  : guestNumber)}
        </Text>
        {!featured && reconnecting ? <Hourglass size={11} color={nameInk} /> : null}
      </View>
    </Pressable>
  );
});
type SeatFrame = { sku: string; until: number };
type SeatFrames = Record<string, SeatFrame>;

// Share one subscription, one fallback poll and one expiry deadline across
// the whole stage. Never infer a frame from a person's title or level.
function useEquippedFrames(room: string, ids: string) {
  const [inventory, setInventory] = useState<{ room: string; frames: SeatFrames }>();
  const channelNumber = useRef(0);
  useEffect(() => {
    if (!ids) {
      setInventory(undefined);
      return;
    }
    const users = ids.split(",");
    let active = true;
    let pending: AbortController | undefined;
    let dirty = false;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    function publish(frames: SeatFrames) {
      if (!active) return;
      clearTimeout(expiry);
      const now = Date.now();
      const next: SeatFrames = {};
      let nearest = Infinity;
      for (const [user, frame] of Object.entries(frames)) {
        if (frame.until <= now) continue;
        next[user] = frame;
        nearest = Math.min(nearest, frame.until);
      }
      // A scheduled expiry also runs if the network is down or the next
      // request is slow. Clamp the delay to the native timer range.
      if (Number.isFinite(nearest))
        expiry = setTimeout(() => publish(next), Math.min(nearest - now, 2147483647));
      setInventory((old) =>
        old?.room === room &&
        Object.keys(old.frames).length === Object.keys(next).length &&
        Object.entries(next).every(
          ([user, frame]) => old.frames[user]?.sku === frame.sku && old.frames[user]?.until === frame.until,
        )
          ? old
          : { room, frames: next },
      );
    }
    async function load() {
      if (!active) return;
      if (pending) {
        dirty = true;
        return;
      }
      const request = new AbortController();
      pending = request;
      deadline = setTimeout(() => request.abort(), 15000);
      try {
        const { data, error } = await supabase
          .rpc("room_member_art", { p_room_id: room, p_members: users })
          .abortSignal(request.signal);
        if (!active || dirty) return;
        const next: SeatFrames = {};
        if (!error && !request.signal.aborted)
          for (const row of data ?? []) {
            const item = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
            if (
              !users.includes(row.user_id) || row.equipped !== true ||
              item?.type !== "frame" ||
              item.active !== true ||
              typeof item.sku !== "string" ||
              !item.sku.trim()
            )
              continue;
            const until = row.expires_at === null ? Infinity : Date.parse(row.expires_at);
            if (until > Date.now()) next[row.user_id] = { sku: item.sku, until };
          }
        publish(next);
      } catch {
        // Decoration reads never interfere with speaking or moderation.
        if (active && !dirty) publish({});
      } finally {
        clearTimeout(deadline);
        pending = undefined;
        if (active && dirty) {
          dirty = false;
          void load();
        }
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!pending) void load();
    }, 30000);
    const channel = supabase
      .channel("room-seat-cosmetics:" + room + ":" + ++channelNumber.current)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_cosmetics", filter: "user_id=in.(" + ids + ")" },
        () => void load(),
      )
      .subscribe();
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(deadline);
      clearTimeout(expiry);
      pending?.abort();
      void supabase.removeChannel(channel);
    };
  }, [room, ids]);

  return ids && inventory?.room === room ? inventory.frames : undefined;
}

export const MicSeatGrid = memo(function MicSeatGrid({
  snapshot,
  viewerId,
  appearance,
  onPerson,
  onSeat,
  onInvite,
  collection = "Palace",
  quiet = false,
  motionEnabled = true,
  animateIdleFrames = true,
  visible = true,
}: {
  visible?: boolean;
  collection?: RoomStyle;
  quiet?: boolean;
  motionEnabled?: boolean;
  animateIdleFrames?: boolean;
  onInvite?: () => void;
  snapshot: RoomSnapshot;
  viewerId?: string;
  appearance?: MyAppearance;
  onPerson: (p: RoomPerson) => void;
  onSeat: (n: number) => void;
}) {
  const { width, height = 800, fontScale = 1 } = useWindowDimensions();
  const tone = useRoomTone();
  const { accent } = tone;
  const minimal = quiet || tone.key === "quiet";
  const seatKind = minimal ? "normal" : roomSeatKind(snapshot.room.seat_style);
  const requestedCount = Number(snapshot.room.seat_count ?? 9);
  const count = Number.isInteger(requestedCount) ? Math.max(1, Math.min(16, requestedCount)) : 9;
  // Five or ten guests fit in complete rows on regular phones. At large
  // font sizes preserve the targets, even if the stage needs to scroll.
  const fiveAcross = (count === 6 || count === 11 || count >= 14) && width >= 360 && fontScale < 1.25;
  const columns = width < 300 || fontScale >= 1.7 ? 3 : fiveAcross ? 5 : 4;
  const compact = height < 720 && fontScale < 1.4;
  const manySeats = count > 9;
  const portraitLimit = manySeats ? (compact ? 32 : 40) : compact ? 38 : 49;
  // Reserve 20dp for the frame and 6dp of padding inside each guest target.
  const avatarSize = Math.max(24, Math.min(portraitLimit, (width - 24) / columns - 26));
  const hostSize = compact ? 50 : manySeats ? 58 : 64;
  // Server seat 1 remains reserved for the host even while the host is away.
  // Keep actual server IDs for every control and move operation.
  const hostSeat = snapshot.members.find(
    (m) =>
      m.user_id === snapshot.room.created_by &&
      Number.isInteger(m.seat_number) &&
      m.seat_number! >= 1 &&
      m.seat_number! <= count,
  )?.seat_number;
  const guestSeats = Array.from({ length: count - 1 }, (_, i) => i + 2).filter((n) => n !== hostSeat);
  // A seven-seat room has exactly six guest positions around the host.
  // Keep the standard flow layout when text might outgrow the fixed arcs.
  const circle = count === 7 && hostSeat === 1 && !minimal && width >= 360 && fontScale <= 1;
  const guestHeight = avatarSize + 38;
  const orbitHeight = 2 * guestHeight + hostSize + 45;
  const studio = !minimal && tone.key === "peachfm";
  const studioHost = studio && !circle && width >= 360 && fontScale <= 1.1;
  const racing = !minimal && tone.key === "slipstream";
  const jade = !minimal && tone.key === "pavilion";
  // Voice level changes rerender this grid frequently. Only reindex the
  // audience when membership actually changes, preserving server seat IDs.
  const seated = useMemo(() => {
    const result = new Map<number, RoomPerson>();
    for (const person of snapshot.members) {
      const n = person.seat_number;
      if (n != null && !result.has(n)) result.set(n, person);
    }
    return result;
  }, [snapshot.members]);
  const showOccupancy = !!onInvite && !minimal && width >= 360 && fontScale < 1.25;
  const onMic = showOccupancy
    ? guestSeats.filter((n) => seated.has(n)).length + (hostSeat == null ? 0 : 1)
    : 0;
  const voice = useRoomVoice();
  const ids = useMemo(
    () =>
      minimal
        ? ""
        : snapshot.members
            .filter((m) => m.seat_number !== null)
            .map((m) => m.user_id)
            .sort()
            .join(","),
    [minimal, snapshot.members],
  );
  // Re-read equipped items on return from the bag, even when live equipment updates are off.
  const frames = useEquippedFrames(snapshot.room.id, visible ? ids : "");
  const seat = (n: number, featured = false) => {
    const person = seated.get(n),
      host = person?.user_id === snapshot.room.created_by,
      state = snapshot.seats.find((s) => s.seat_number === n);
    // Both voice engines report active IDs. A cached level alone can outlast a speaker.
    const frame = person && !minimal ? frames?.[person.user_id] : undefined;
    const publicId = Number(person?.profiles.public_id);
    const connected = voice.joined && voice.network !== "connecting" && voice.network !== "offline";
    const active = connected && voice.activeSpeakerUids.includes(publicId);
    const ownSeat = !!viewerId && person?.user_id === viewerId;
    // The local microphone may already be silenced while a snapshot is
    // pending. An active speaker sample must never override a server mute.
    const ownStyle = ownSeat && !minimal && appearance?.viewer === viewerId ? appearance : undefined;
    const muted = !!(
      person?.mic_muted ||
      (ownSeat && (!connected || voice.muted || voice.isPublisher === false || snapshot.me?.micMuted))
    );
    const restricted = !!(
      person?.moderation_muted ||
      state?.muted_by_host ||
      (!host && snapshot.settings?.mute_all) ||
      (ownSeat && (snapshot.me?.moderationMuted || snapshot.me?.micRestricted))
    );
    return (
      <MicSeat
        key={n}
        collection={collection}
        columns={featured || circle ? 1 : columns}
        studioHost={featured && studioHost}
        size={featured ? Math.max(avatarSize, Math.min(hostSize, width - 80)) : avatarSize}
        featured={featured}
        person={person}
        number={n}
        host={host}
        locked={!!state?.locked}
        invited={snapshot.invites.some((i) => i.seat_number === n)}
        requested={snapshot.requests.some((r) => r.preferred_seat === n)}
        quiet={minimal}
        motionEnabled={visible && !minimal && motionEnabled}
        animateIdleFrames={animateIdleFrames}
        seatKind={seatKind}
        royalMic={ownStyle?.royalMic}
        frame={frame && frame.until > Date.now() ? frame.sku : ownStyle?.frame}
        volume={active ? Math.max(12, voice.speakerVolumes[publicId] ?? 0) : 0}
        muted={muted}
        restricted={restricted}
        onPerson={onPerson}
        onSeat={onSeat}
      />
    );
  };
  return (
    <View testID="room-mic-stage" style={s.stage}>
      {hostSeat != null ? (
        <View
          testID="room-host-position"
          pointerEvents="box-none"
          style={[
            s.hostPosition,
            circle && [s.circleHost, { height: orbitHeight }],
            studioHost && s.studioPanel,
          ]}
        >
          {circle ? (
            <View
              testID="room-orbit"
              accessible={false}
              pointerEvents="none"
              style={[s.orbit, { borderColor: tone.accent + "75", backgroundColor: tone.base + "47" }]}
            />
          ) : studioHost ? (
            <View testID="room-studio-dial" accessible={false} pointerEvents="none" style={s.dial}>
              <Svg width="100%" height={29} viewBox="0 0 100 29">
                <Path d="M7 17H93" stroke="#E4A579" strokeWidth="1.5" />
                <Path d="M8 16V7M13 16V12M18 16V12M23 16V12M28 16V7M33 16V12M38 16V12M43 16V12M48 16V7M53 16V12M58 16V12M63 16V12M68 16V7M73 16V12M78 16V12M83 16V12M88 16V7" stroke="#FFE7BC" strokeWidth="1.7" />
                <Path d="M10 22H37M65 22H90" stroke="#56C6B4" strokeWidth="2" strokeLinecap="round" />
                <Path d="M58 5V24" stroke="#FF8557" strokeWidth="3" />
              </Svg>
            </View>
          ) : showOccupancy && (jade || racing) ? (
            <View accessible={false} pointerEvents="none" style={s.sideLines}>
              <Svg width="100%" height={30} viewBox="0 0 360 30" fill="none">
                {jade ? (
                  <Path d="M8 6H84Q105 6 107 17Q109 28 99 24Q91 18 105 13Q117 9 127 14M352 6H276Q255 6 253 17Q251 28 261 24Q269 18 255 13Q243 9 233 14" stroke={accent} strokeWidth="1.1" />
                ) : (
                  <>
                    <Path d="M2 5H90L105 20H141M358 5H270L255 20H219" stroke="#73A0EB" strokeWidth="1.6" />
                    <Path d="M39 14H71M75 14H82M86 14H89M321 14H289M285 14H278M274 14H271" stroke={accent} strokeWidth="3.5" />
                  </>
                )}
              </Svg>
            </View>
          ) : null}
          <View style={{ width: studioHost ? "65%" : width >= 336 && fontScale < 1.4 ? "40%" : "100%" }}>
            {seat(hostSeat, true)}
          </View>
          {showOccupancy ? (
            <View
              testID="room-occupied-mics"
              accessible
              accessibilityLabel={onMic + (onMic === 1 ? " occupied microphone" : " occupied microphones")}
              pointerEvents="none"
              style={[
                s.occupancy,
                { backgroundColor: tone.base + "C9" },
                (racing || jade) && s.accentCounter,
                studioHost && s.studioCounter,
                circle && s.arcCounter,
              ]}
            >
              <Mic size={14} color={studioHost ? "#00615D" : tone.light} />
              <Text style={[s.occupancyText, { color: studioHost ? "#482C21" : tone.text }, racing && s.raceName]} numberOfLines={1}>
                {onMic + " on mic"}
              </Text>
            </View>
          ) : null}
          {onInvite ? (
            <Pressable
              testID="room-invite"
              accessibilityRole="button"
              accessibilityLabel="Invite friends to this room"
              style={({ pressed }) => [
                s.invite,
                (jade || racing) && s.accentInvite,
                studioHost && s.studioInvite,
                circle && s.arcInvite,
                { opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={onInvite}
            >
              <View
                style={[
                  s.invitePill,
                  { backgroundColor: tone.panel + "EB", borderColor: accent + "87" },
                  (jade || racing) && s.accentInvitePill,
                  studioHost && s.studioInvitePill,
                  circle && { paddingHorizontal: 5, gap: 3 },
                ]}
              >
                <Send size={15} color={accent} />
                <Text style={[s.inviteText, { color: studioHost ? "#FFFAF1" : accent }, racing && s.raceName]} numberOfLines={1}>
                  Invite
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View testID="room-guest-seats" pointerEvents="box-none" style={[s.grid, circle && { height: orbitHeight }]}>
        {guestSeats.map((n, i) => {
          if (!circle) return seat(n);
          const top = i < 2 ? 0 : i < 4 ? (orbitHeight - guestHeight) / 2 : orbitHeight - guestHeight;
          const left = [23, 52, 0, 75, 23, 52][i];
          return (
            <View key={n} testID={"room-orbit-seat-" + n}
              style={{ position: "absolute", width: "25%", top, left: `${left}%` }}>
              {seat(n)}
            </View>
          );
        })}
      </View>
    </View>
  );
});
const s = StyleSheet.create({
  stage: { paddingTop: 6, paddingHorizontal: 12, paddingBottom: 5 },
  hostPosition: {
    width: "100%",
    alignItems: "center",
    marginBottom: 4,
    justifyContent: "center",
  },
  circleHost: {
    position: "absolute",
    left: 12,
    right: 12,
    top: 6,
    width: "auto",
    marginBottom: 0,
  },
  orbit: {
    position: "absolute",
    width: "75%",
    height: "70%",
    borderRadius: 999,
    borderWidth: 1.5,
  },
  arcCounter: { top: 18, maxWidth: "23%", paddingHorizontal: 3, gap: 3 },
  arcInvite: { top: 10, width: "23%" },
  sideLines: { position: "absolute", top: "49%", width: "100%" },
  accentCounter: { marginBottom: 18, paddingHorizontal: 7, borderRadius: 4 },
  accentInvite: { marginBottom: 18 },
  accentInvitePill: { borderWidth: 0, borderRadius: 4, paddingHorizontal: 8 },
  studioPanel: {
    backgroundColor: "#FFF0D7F8",
    borderColor: "#9B4429",
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderRadius: 22,
    borderTopLeftRadius: 46,
    borderBottomLeftRadius: 46,
    alignItems: "flex-start",
  },
  studioHost: {
    flexDirection: "row",
    minHeight: 86,
    paddingLeft: 12,
    gap: 4,
  },
  studioByline: {
    backgroundColor: "#FFF0D7F8",
    gap: 0,
    paddingHorizontal: 0,
    flexDirection: "column-reverse",
    alignItems: "flex-start",
    borderBottomWidth: 0,
    marginBottom: 25,
    flex: 1,
  },
  studioCounter: { bottom: 5, left: 100, paddingHorizontal: 0, backgroundColor: "transparent" },
  dial: {
    position: "absolute",
    top: 8,
    right: 12,
    width: "28%",
    borderRadius: 8,
    backgroundColor: "#392022",
  },
  studioInvite: { bottom: 1, right: 12, width: "28%" },
  studioInvitePill: {
    width: "100%",
    justifyContent: "center",
    backgroundColor: "#05635F",
    borderColor: "#04433B",
    borderBottomWidth: 2,
    borderRadius: 10,
  },
  occupancy: {
    position: "absolute",
    left: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 16,
    minHeight: 29,
    maxWidth: "29%",
    paddingHorizontal: 9,
  },
  occupancyText: { fontSize: 12, fontWeight: "600", flexShrink: 1 },
  invite: {
    position: "absolute",
    right: 0,
    width: "29%",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  invitePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    minHeight: 31,
  },
  inviteText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  grid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  seat: {
    width: "25%",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 3,
    paddingBottom: 0,
  },
  featuredSeat: { flexDirection: "column", alignItems: "center", paddingHorizontal: 0 },
  hostByline: { flexDirection: "row", alignItems: "center", gap: 4 },
  portraitRim: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  identity: {
    maxWidth: "100%",
    minHeight: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 1,
    paddingVertical: 1,
    borderRadius: 12,
    marginTop: 0,
  },
  featuredIdentity: { maxWidth: "100%", minHeight: 21, flexDirection: "row", alignItems: "center", gap: 5 },
  name: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: "600",
    maxWidth: "100%",
    flexShrink: 1,
    minWidth: 0,
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
  emptyName: { fontSize: 12, fontWeight: "600" },
  featuredName: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
  jadeName: { fontWeight: "700", letterSpacing: 0.3 },
  studioLabel: { borderBottomWidth: 1, paddingVertical: 0, borderBottomColor: "#9D4C28", borderRadius: 5 },
  studioName: { fontWeight: "700", textShadowRadius: 0, textShadowColor: "transparent" },
  studioHostName: { fontSize: 18, lineHeight: 23, fontWeight: "800" },
  raceLabel: {
    transform: [{ skewX: "-10deg" }],
    borderRadius: 1,
    paddingVertical: 0,
    borderBottomWidth: 1,
    borderBottomColor: "#68ADFF",
  },
  raceName: {
    textTransform: "uppercase",
    fontWeight: "900",
    textShadowRadius: 0,
    textShadowColor: "transparent",
  },
  signatureRole: {
    textTransform: "uppercase",
    fontSize: 10,
    letterSpacing: 0.8,
    textShadowRadius: 0,
    textShadowColor: "transparent",
  },
  pendingMarker: {
    position: "absolute",
    left: 1,
    top: 2,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  micState: {
    position: "absolute",
    zIndex: 4,
    bottom: 3,
    right: 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
  },
  roleText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
    flexShrink: 0,
    textShadowColor: "#0B0C1F",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 1 },
  },
});
