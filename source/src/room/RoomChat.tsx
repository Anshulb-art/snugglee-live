import { gifterTier, GifterSpotlight } from "../components/GifterMedal";
import { LevelBadge } from "../components/LevelBadge";
import { confirmedLevel, useChatLevels } from "./useChatLevels";
import { useRoomBubbles } from "./useRoomBubbles";
import { ListenerReactions, ReactionPicker, pipStickerFor } from "./RoomReactions";
import { useRoomTone } from "./RoomTone";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, FlatList, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Avatar } from "../components/Avatar";
import { Send, X } from "../components/VoiceIcons";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { useRoomTranslation } from "../hooks/useRoomTranslation";
import { useLiveRoom } from "./LiveRoomProvider";
import { IconButton, roomStyles as s } from "./RoomSurface";
import { RoomPerson } from "./api";
type Message = {
  id: string;
  user_id: string;
  body: string;
  reply_to?: string;
  created_at: string;
  profiles: {
    display_name: string;
    username?: string;
    public_id?: number;
    avatar_url?: string;
    role?: string;
    verified?: boolean;
  };
};
const messageFields =
  "id,user_id,body,created_at,reply_to,profiles!room_messages_user_id_fkey(display_name,username,public_id,avatar_url,role,verified)";
export const ChatMessage = memo(function ChatMessage({
  message,
  translation,
  onProfile,
  onInspect,
  animateGifter = true,
  onActions,
  onMention,
  reply,
  level,
  hostLevel,
  gifterLevel,
  vip,
  host = false,
  roomAdmin = false,
  glass = false,
}: {
  level?: number;
  hostLevel?: number;
  gifterLevel?: number;
  vip?: number;
  host?: boolean;
  roomAdmin?: boolean;
  glass?: boolean;
  message: Message;
  translation?: string;
  onProfile: () => void;
  onInspect?: (level: number) => void;
  animateGifter?: boolean;
  onActions: () => void;
  onMention: (name: string) => void;
  reply?: Message;
}) {
  const tone = useRoomTone();
  const sticker = pipStickerFor(message.body);
  const jade = tone.key === "pavilion";
  const peach = tone.key === "peachfm";
  const race = tone.key === "slipstream";
  const roomLabel = host ? "Host" : roomAdmin ? "Room admin" : "";
  const user = confirmedLevel(level);
  const specialty = confirmedLevel(host ? hostLevel : gifterLevel);
  const canInspect = !host && specialty && gifterTier(specialty) && onInspect;
  const mark = specialty && (host
    ? <LevelBadge track="HOST" level={specialty} compact />
    : <LevelBadge track="GIFTER" level={specialty} compact animateGifter={animateGifter && tone.key !== "quiet"} />);
  const identity = [
    roomLabel,
    vip ? `VIP ${vip}` : "",
    user ? `User level ${user}` : "",
    specialty ? `${host ? "Host" : "Gifter"} level ${specialty}` : "",
  ].filter(Boolean).join(". ");
  const ink = glass ? "#FFF8FC" : peach ? "#3A261C" : tone.text;
  const secondary = glass ? "#E3D4EF" : peach ? "#745039" : tone.muted;
  const accent = glass ? "#FFDE96" : peach ? "#A43414" : tone.accent;
  const byline = glass ? "#FFD699" : peach ? (host ? accent : "#105F55")
    : jade ? (host ? "#FFE0A2" : "#A7F9DF")
    : race ? (host ? "#CEFF52" : "#8AD9FF")
    : vip ? tone.accent : tone.light;
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      onPress={onProfile}
      onLongPress={onActions}
      accessibilityActions={[{ name: "messageOptions", label: "Message options" },
        ...(canInspect ? [{ name: "gifterBadge", label: "See Gifter badge" }] : [])]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === "messageOptions") onActions();
        if (nativeEvent.actionName === "gifterBadge" && canInspect && specialty) canInspect(specialty);
      }}
      accessibilityLabel={`${message.profiles.display_name}. ${message.body}${translation ? `. Translation. ${translation}` : ""}`}
      accessibilityHint={`${identity ? identity + ". " : ""}Open member profile. Long press for reply, translation and member options`}
      style={{
        alignSelf: "flex-start",
        maxWidth: "92%",
        minHeight: 44,
        justifyContent: "center",
        paddingVertical: 7,
        paddingLeft: 8,
        paddingRight: 12,
        marginHorizontal: 12,
        marginVertical: 2,
        borderRadius: race ? 4 : 19,
        borderTopRightRadius: jade ? 3 : race ? 4 : 19,
        borderTopLeftRadius: peach ? 3 : race ? 4 : 19,
        borderBottomRightRadius: race ? 15 : 19,
        backgroundColor: glass ? "#371F49F2" : peach ? "#FFF2D4" : race ? "#091333ED" : jade ? "#04282DEF" : tone.base + "D9",
        borderColor: glass ? "#D5A76F" : peach ? "#FFE6C0" : jade ? "#E3CC8977" : vip ? tone.edge : tone.accent + "1F",
        borderWidth: 1,
        borderLeftWidth: race ? 3 : 1,
        borderLeftColor: glass ? "#D5A76F" : race ? byline : undefined,
        borderBottomWidth: peach ? 2 : 1,
        borderBottomColor: glass ? "#A87455" : peach ? "#AA6435" : undefined,
        flexDirection: "row",
        gap: 7,
        alignItems: "center",
      }}
    >
      {glass && (
        <View pointerEvents="none" accessible={false} style={{ position: "absolute", top: -1, right: 16,
          left: 18, height: 1, backgroundColor: "#FFE5B8" }}>
          <View style={{ position: "absolute", width: 7, height: 7, right: 8, top: -3, borderRadius: 1,
            transform: [{rotate: "45deg"}], backgroundColor: "#D2A9FF", borderWidth: 1, borderColor: "#FFF0CB" }} />
        </View>
      )}
      {!glass && jade && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute", right: -2, top: -2, width: 7, height: 7,
            backgroundColor: "#FFDD96", borderTopLeftRadius: 7, borderBottomRightRadius: 7,
            transform: [{ rotate: "-12deg" }],
          }}
        />
      )}
      <View pointerEvents="none" accessible={false}>
        <Avatar name={message.profiles.display_name} uri={message.profiles.avatar_url} size={28} />
      </View>
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        {reply ? (
          <Text
            numberOfLines={1}
            style={{
              color: secondary,
              fontSize: 12,
              borderLeftWidth: 2,
              borderLeftColor: accent,
              paddingLeft: 8,
              marginBottom: 4,
            }}
          >
            ↳ {reply.profiles.display_name}: {reply.body}
          </Text>
        ) : null}
        {!!(roomLabel || vip || user || specialty) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, marginBottom: 3 }}>
            {!!roomLabel && <Text style={{ backgroundColor: host ? "#016251" : "#244A91", color: "#FFFFFF",
              borderRadius: 6, overflow: "hidden", fontSize: 11, fontWeight: "700",
              paddingHorizontal: 6, paddingVertical: 2 }}>{roomLabel}</Text>}
            {!!vip && <Text style={{ backgroundColor: "#5A2F58", color: "#FFE4A9", borderRadius: 6, overflow: "hidden",
              paddingHorizontal: 5, paddingVertical: 2, fontSize: 11, fontWeight: "700" }}>VIP {vip}</Text>}
            {user && <LevelBadge track="USER" level={user} compact />}
            {canInspect && specialty ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`See Gifter badge, level ${specialty}`}
                hitSlop={4} style={{paddingVertical:5}}
                onPress={event => {event.stopPropagation(); canInspect(specialty);}}>
                {mark}
              </Pressable>
            ) : mark}
          </View>
        )}
        <Text style={{ color: ink, fontSize: 14, lineHeight: 21 }}>
          <Text onPress={onProfile} style={{
            color: byline, fontWeight: "700", fontStyle: race ? "italic" : "normal",
          }}>
            {message.profiles.display_name}
          </Text>
          {!sticker && <Text style={{ color: secondary }}>{" · "}</Text>}
          {!sticker && message.body.split(/(@[a-zA-Z0-9_.]+)/g).map((t, i) =>
            t.startsWith("@") ? (
              <Text
                key={i}
                onPress={() => onMention(t.slice(1))}
                style={{ color: glass ? "#B1EFF9" : peach ? "#006555" : tone.talk, fontWeight: "600" }}
              >
                {t}
              </Text>
            ) : (
              t
            ),
          )}
        </Text>
        {sticker}
        {translation ? (
          <Text
            style={{
              fontSize: 13,
              color: secondary,
              lineHeight: 19,
              marginTop: 3,
            }}
          >
            {translation}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});
export function RoomChat({
  roomId,
  visitId,
  startedAt,
  visitError = "",
  onPerson,
  onReport,
  identities = {},
  trailingControl,
  renderComposer,
  visible = true,
  quiet = false,
}: {
  visible?: boolean;
  quiet?: boolean;
  trailingControl?: React.ReactNode;
  renderComposer?: (composer: React.ReactNode, hasDraft: boolean) => React.ReactNode;
  identities?: Record<string, { vip?: number }>;
  roomId: string;
  visitId?: string;
  startedAt: string | null;
  visitError?: string;
  onPerson: (p: RoomPerson) => void;
  onReport: (m: Message) => void;
}) {
  const tone = useRoomTone();
  const { session } = useAuth(),
    uid = session?.user.id ?? "",
    { snapshot } = useLiveRoom();
  const visitScope = uid && visitId && startedAt ? JSON.stringify([uid, roomId, visitId, startedAt]) : "";
  const [transcript, setTranscript] = useState<{ scope: string; messages: Message[] }>(),
    [body, setBody] = useState(""),
    [reply, setReply] = useState<Message | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  // Key the transcript before effects run. A prior visit must never supply
  // an author ID for a new account's badge or bubble request.
  const messages = transcript?.scope === visitScope ? transcript.messages : [];
  const members = useMemo(() => new Map(
    snapshot?.room?.id === roomId
      ? snapshot.members.filter(member => !member.profiles.id || member.profiles.id === member.user_id)
          .map(member => [member.user_id, member] as const)
      : [],
  ), [roomId, snapshot?.room?.id, snapshot?.members]);
  const artScope = visible && !quiet && members.has(uid) ? visitScope : "";
  const authors = messages.map(item => item.user_id).filter(id => members.has(id));
  const levels = useChatLevels(roomId, artScope, authors);
  const bubbleOwners = useRoomBubbles(roomId, artScope, authors);
  const [selected, select] = useState<{id:string; scope:string; serial:number} | null>(null);
  const serial = useRef(0);
  const [feedHeight, setFeedHeight] = useState(0);
  const inspected = selected && selected.scope === artScope && artScope
    ? messages.find(item => item.id === selected.id && members.has(item.user_id)) : null;
  const badgeLevel = inspected ? levels.get(inspected.user_id)?.gifter : undefined;
  const showTier = badgeLevel ? gifterTier(badgeLevel) : null;
  useEffect(() => {
    if (!selected) return;
    if (!showTier) { select(null); return; }
    const timer = setTimeout(() => select(null), 3450);
    return () => clearTimeout(timer);
  }, [selected, showTier]);
  const list = useRef<FlatList>(null),
    pending = useRef(false),
    nearBottom = useRef(true),
    refresh = useRef<() => void>(() => {}),
    current = useRef({ roomId, uid, visitId }),
    translation = useRoomTranslation(roomId, uid, messages);
  const screenVisible = useRef(visible),
    previousVisible = useRef(visible);
  screenVisible.current = visible;
  const readControl = useRef({ pause() {}, resume() {} });
  useEffect(() => {
    if (previousVisible.current === visible) return;
    previousVisible.current = visible;
    if (visible) readControl.current.resume();
    else readControl.current.pause();
  }, [visible]);
  if (current.current.roomId !== roomId || current.current.uid !== uid || current.current.visitId !== visitId)
    current.current = { roomId, uid, visitId };
  useEffect(() => {
    let active = true,
      inflight = false,
      queued = false;
    let generation = 0;
    let abort: AbortController | undefined;
    let requestDeadline: ReturnType<typeof setTimeout> | undefined;
    setTranscript(undefined);
    setBody("");
    setReply(null);
    setError("");
    setBusy(false);
    pending.current = false;
    nearBottom.current = true;
    if (!uid || !visitId || !startedAt) {
      refresh.current = () => {};
      return;
    }
    const canRead = () => active && screenVisible.current && AppState.currentState === "active";
    const load = async () => {
      if (!canRead()) return;
      if (inflight) {
        queued = true;
        return;
      }
      inflight = true;
      const ticket = generation;
      const request = new AbortController();
      abort = request;
      const deadline = setTimeout(() => request.abort(), 15000);
      requestDeadline = deadline;
      try {
        const { data, error } = await supabase
          .from("room_messages")
          .select(messageFields)
          .eq("room_id", roomId)
          .gte("created_at", startedAt)
          .order("created_at", { ascending: false })
          .limit(150)
          .abortSignal(request.signal);
        if (canRead() && ticket === generation) {
          if (error) setError(error.message);
          else {
            setError("");
            // Keep this local check as well as the database predicate so an
            // older response can never reintroduce a previous visit's chat.
            setTranscript({
              scope: visitScope,
              messages: (data ?? []).filter((m) => Date.parse(m.created_at) >= Date.parse(startedAt)).reverse() as any,
            });
          }
        }
      } catch (e: any) {
        if (canRead() && ticket === generation)
          setError(e.message || "Room messages could not load. Retrying…");
      } finally {
        clearTimeout(deadline);
        inflight = false;
        if (canRead() && queued) {
          queued = false;
          void load();
        }
      }
    };
    refresh.current = () => {
      void load();
    };
    const controls = {
      pause() {
        ++generation;
        queued = false;
        abort?.abort();
      },
      resume() {
        void load();
      },
    };
    readControl.current = controls;
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") controls.resume();
      else controls.pause();
    });
    void load();
    const ch = supabase
      .channel("live-chat:" + roomId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_messages",
          filter: "room_id=eq." + roomId,
        },
        () => {
          void load();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void load();
      });
    const timer = setInterval(() => void load(), 8000);
    return () => {
      active = false;
      current.current = { ...current.current };
      abort?.abort();
      clearTimeout(requestDeadline);
      refresh.current = () => {};
      clearInterval(timer);
      app.remove();
      if (readControl.current === controls) readControl.current = { pause() {}, resume() {} };
      void supabase.removeChannel(ch);
    };
  }, [roomId, uid, visitId, startedAt, visitScope]);
  const open = useCallback(
    (m: Message) =>
      onPerson(
        members.get(m.user_id) ?? {
          user_id: m.user_id,
          room_role: "listener",
          seat_number: null,
          mic_muted: true,
          profiles: m.profiles,
        },
      ),
    [members, onPerson],
  );
  const send = async (text = body.trim()) => {
    if (pending.current || !text || !uid || !visitId || !startedAt ||
      snapshot?.me.chatRestricted || snapshot?.settings?.chat_enabled === false) return;
    const origin = current.current;
    const stillCurrent = () => current.current === origin;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.from("room_messages").insert({
        room_id: roomId,
        user_id: uid,
        body: text,
        reply_to: reply?.id ?? null,
      });
      if (error) throw error;
      if (!stillCurrent()) return;
      setBody("");
      setReply(null);
      nearBottom.current = true;
      refresh.current();
    } catch (e: any) {
      if (stillCurrent()) setError(e.message);
    } finally {
      if (stillCurrent()) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  const restricted =
    !visitId || !startedAt || snapshot?.me.chatRestricted || snapshot?.settings?.chat_enabled === false;
  const peach = tone.key === "peachfm";
  const race = tone.key === "slipstream";
  const jade = tone.key === "pavilion";
  const emptyMessage =
    !visitId || !startedAt
      ? "Connecting to room chat…"
      : restricted
        ? "Chat is restricted in this room."
        : "Say hello when you’re ready.";
  // The same input can live in the integrated room dock without moving its
  // draft, reply or visit-scoped send state into another component.
  const composer = (
    <View
      testID="room-message-composer"
      style={{
        flexDirection: "row",
        minWidth: 0,
        alignItems: "flex-end",
        backgroundColor: peach ? "#F3D6AF" : race ? "#030B21" : jade ? "#06252E" : tone.panel + "CE",
        borderWidth: 1,
        borderColor: peach ? "#BE8859" : tone.edge,
        borderTopWidth: peach ? 2 : 1,
        borderRadius: race ? 5 : jade || peach ? 12 : 23,
        paddingLeft: 11,
        paddingRight: 2,
      }}
    >
      <TextInput
        accessibilityLabel="Room message"
        numberOfLines={1}
        placeholder={!visitId || !startedAt ? "Connecting…" : restricted ? "Chat restricted" : "Say hi…"}
        placeholderTextColor={peach ? "#67432F" : tone.muted}
        value={body}
        onChangeText={setBody}
        onFocus={() => {
          nearBottom.current = true;
          list.current?.scrollToEnd({ animated: false });
        }}
        editable={!restricted && !busy}
        multiline
        keyboardAppearance={peach ? "light" : "dark"}
        selectionColor={peach ? "#8F301E" : tone.accent}
        maxLength={1000}
        style={{
          flex: 1,
          minWidth: 0,
          color: peach ? "#40251A" : tone.text,
          fontSize: 14,
          lineHeight: 20,
          minHeight: 44,
          maxHeight: 104,
          paddingVertical: 12,
          paddingRight: 3,
          textAlignVertical: "center",
          includeFontPadding: false,
        }}
      />
      {renderComposer && !body.trim() ? (
        <ReactionPicker canPost={!restricted && !busy} onPost={(text) => void send(text)} />
      ) : null}
      {!renderComposer || body.trim() ? (
        <IconButton
          icon={Send}
          label="Send message"
          disabled={restricted || busy || !body.trim()}
          color={peach ? "#883012" : tone.accent}
          onPress={() => void send()}
        />
      ) : null}
    </View>
  );
  return (
    <View style={{ flex: 1, minHeight: 0, width: "100%" }}>
      <FlatList
        testID="room-chat-feed"
        style={{ flex: 1, width: "100%" }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", paddingTop: 4, paddingBottom: 4 }}
        ref={list}
        data={messages}
        ListFooterComponent={ListenerReactions}
        keyExtractor={(m) => m.id}
        initialNumToRender={16}
        maxToRenderPerBatch={10}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentInsetAdjustmentBehavior="never"
        onLayout={({nativeEvent}) => {
          setFeedHeight(Math.floor(nativeEvent.layout.height));
          if (nearBottom.current) list.current?.scrollToEnd({ animated: false });
        }}
        onScroll={(e) => {
          const n = e.nativeEvent;
          nearBottom.current = n.contentSize.height - n.contentOffset.y - n.layoutMeasurement.height < 90;
        }}
        onContentSizeChange={() => {
          if (nearBottom.current) list.current?.scrollToEnd({ animated: true });
        }}
        renderItem={({ item, index }) => {
          const member = members.get(item.user_id);
          const badges = member && levels.get(item.user_id);
          return <ChatMessage
            glass={!!member && (bubbleOwners.get(item.user_id) ?? 0) > Date.now()}
            roomAdmin={!!member && ["moderator", "cohost"].includes(member.room_role)}
            vip={identities[item.user_id]?.vip}
            host={snapshot?.room?.created_by === item.user_id}
            level={badges && (badges.user ?? confirmedLevel(member?.profiles.level))}
            hostLevel={badges?.host}
            gifterLevel={badges?.gifter}
            animateGifter={visible && !quiet && (index ?? messages.indexOf(item)) >= messages.length - 5}
            onInspect={artScope ? () => select({ id:item.id, scope:artScope, serial: ++serial.current }) : undefined}
            message={item}
            reply={messages.find((m) => m.id === item.reply_to)}
            translation={translation.text(item.id)}
            onProfile={() => open(item)}
            onMention={(name) => {
              const m = snapshot?.members.find(
                (m) => m.profiles.username?.toLowerCase() === name.toLowerCase(),
              );
              if (m) onPerson(m);
            }}
            onActions={() =>
              Alert.alert("Message options", undefined, [
                { text: "Reply", onPress: () => setReply(item) },
                {
                  text: "Translate",
                  onPress: () => void translation.translate(item.id).catch((e) => setError(e.message)),
                },
                { text: "View member", onPress: () => open(item) },
                ...(item.user_id !== uid ? [{ text: "Report", onPress: () => onReport(item) }] : []),
                { text: "Cancel", style: "cancel" },
              ])
            }
          />;
        }}
        ListEmptyComponent={
          <Text
            style={[
              s.muted,
              {
                color: tone.light,
                alignSelf: "flex-start",
                marginHorizontal: 12,
                marginVertical: 4,
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 14,
                backgroundColor: tone.base + "D9",
              },
            ]}
          >
            {emptyMessage}
          </Text>
        }
      />
      {selected && inspected && showTier && badgeLevel ? (
        <GifterSpotlight key={selected.serial} tier={showTier} level={badgeLevel}
          name={inspected.profiles.display_name}
          space={feedHeight - messages.length * 77} />
      ) : null}
      {error || visitError ? (
        <Text
          accessibilityRole="alert"
          style={[
            s.error,
            {
              color: "#FFC6DB",
              fontSize: 12,
              paddingHorizontal: 12,
              paddingVertical: 6,
              marginHorizontal: 14,
              marginVertical: 4,
              borderRadius: 10,
              backgroundColor: "#231326CF",
            },
          ]}
        >
          {error || visitError}
        </Text>
      ) : null}
      {reply ? (
        <View
          style={[
            s.row,
            {
              paddingHorizontal: 12,
              marginHorizontal: 14,
              marginBottom: 5,
              borderRadius: 14,
              borderLeftWidth: 2,
              borderLeftColor: tone.accent,
              backgroundColor: tone.panel + "ED",
            },
          ]}
        >
          <Text numberOfLines={1} style={[s.muted, { flex: 1, color: tone.muted, fontSize: 12 }]}>
            Replying to {reply.profiles.display_name}
          </Text>
          <IconButton icon={X} label="Cancel reply" onPress={() => setReply(null)} />
        </View>
      ) : null}
      {renderComposer ? (
        renderComposer(composer, !!body.trim())
      ) : (
        <View style={[s.row, { gap: 7, paddingHorizontal: 12, marginTop: 5, alignItems: "flex-end" }]}>
          <View style={{ flex: 1, minWidth: 0 }}>{composer}</View>
          {trailingControl}
        </View>
      )}
    </View>
  );
}
