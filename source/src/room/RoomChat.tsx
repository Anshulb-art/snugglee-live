import type { MyAppearance } from "./RoomPrivileges";
import { LevelBadge } from "../components/LevelBadge";
import { confirmedLevel, useChatLevels } from "./useChatLevels";
import { useRoomBubbles } from "./useRoomBubbles";
import { ListenerReactions, ReactionPicker, pipStickerFor } from "./RoomReactions";
import { useRoomTone } from "./RoomTone";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, FlatList, Keyboard, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Avatar } from "../components/Avatar";
import { Send, X } from "../components/VoiceIcons";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { useRoomTranslation } from "../hooks/useRoomTranslation";
import type { RoomGiftReceipt } from "../hooks/useRoomSocial";
import { useLiveRoom } from "./LiveRoomProvider";
import { IconButton, Sheet, roomStyles as s } from "./RoomSurface";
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
    avatar_url?: string | null;
    role?: string;
    verified?: boolean;
  };
};
type ReceiptLine = { id: string; created_at: string; receipt: string };
const messageFields =
  "id,user_id,body,created_at,reply_to,profiles!room_messages_user_id_fkey(display_name,username,public_id,avatar_url,role,verified)";

// Keep portraits still in the feed, even when the frame animates on a seat.
// Load the renderer only when the server has actually returned a frame.
function FramedPortrait({ sku, children }: { sku: string; children: React.ReactNode }) {
  const { AnimatedSeatFrame, resolveFrameVariant } =
    require("../components/AvatarFrame") as typeof import("../components/AvatarFrame");
  return (
    <AnimatedSeatFrame variant={resolveFrameVariant(sku)} motionEnabled={false} size={16}>
      {children}
    </AnimatedSeatFrame>
  );
}

export const ChatMessage = memo(function ChatMessage({
  message,
  translation,
  onProfile,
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
  frame,
}: {
  level?: number;
  hostLevel?: number;
  gifterLevel?: number;
  vip?: number;
  host?: boolean;
  roomAdmin?: boolean;
  glass?: boolean;
  frame?: string;
  message: Message;
  translation?: string;
  onProfile: () => void;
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
  const specialtyTrack = host ? "HOST" : "GIFTER";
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
  const portrait = (
    <Avatar
      name={message.profiles.display_name}
      uri={message.profiles.avatar_url}
      verified={message.profiles.verified}
      size={26}
    />
  );
  const longName = message.profiles.display_name.length > 22;
  const sender = (
    <Text
      onPress={onProfile}
      numberOfLines={longName ? 1 : undefined}
      style={{ color: byline, fontSize: 14, fontWeight: "700", fontStyle: race ? "italic" : "normal" }}
    >
      {message.profiles.display_name}
    </Text>
  );
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      onPress={onProfile}
      onLongPress={onActions}
      accessibilityActions={[{ name: "messageOptions", label: "Message options" }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === "messageOptions") onActions();
      }}
      accessibilityLabel={`${message.profiles.display_name}. ${message.body}${translation ? `. Translation. ${translation}` : ""}`}
      accessibilityHint={`${identity ? identity + ". " : ""}Open member profile. Long press for reply, translation and member options`}
      style={{
        alignSelf: "flex-start",
        maxWidth: "90%",
        minHeight: 44,
        justifyContent: "center",
        paddingVertical: frame ? 3 : 5,
        paddingLeft: frame ? 3 : 5,
        paddingRight: 13,
        marginHorizontal: 12,
        marginVertical: 2,
        borderRadius: race ? 4 : 21,
        borderTopRightRadius: jade ? 3 : race ? 4 : 21,
        borderTopLeftRadius: peach ? 3 : race ? 4 : 21,
        borderBottomRightRadius: race ? 16 : 21,
        backgroundColor: glass ? "#371F49F2" : peach ? "#FFF2D4F0" : race ? "#071332DA" : jade ? "#03272CE0" : tone.base + "D5",
        borderColor: glass ? "#D5A76F" : peach ? "#FFE6C0" : jade ? "#E3CC8955" : vip ? tone.edge : tone.accent + "1F",
        borderWidth: 1,
        borderLeftWidth: race ? 3 : 1,
        borderLeftColor: glass ? "#D5A76F" : race ? byline : undefined,
        borderBottomWidth: peach ? 2 : 1,
        borderBottomColor: glass ? "#A87455" : peach ? "#AA6435" : undefined,
        flexDirection: "row",
        gap: 6,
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
      <View pointerEvents="none" accessible={false} style={{ alignSelf: "flex-start", flexShrink: 0 }}>
        {frame ? <FramedPortrait sku={frame}>{portrait}</FramedPortrait> : portrait}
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
            {specialty && <LevelBadge track={specialtyTrack} level={specialty} compact />}
          </View>
        )}
        {(longName || !!sticker) && sender}
        {!sticker && <Text style={{ color: ink, fontSize: 15, lineHeight: 21 }}>
          {!longName && sender}
          {!longName && "  "}
          {message.body.split(/(@[a-zA-Z0-9_.]+)/g).map((t, i) =>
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
        </Text>}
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
  appearance,
  roomId,
  visitId,
  startedAt,
  visitError = "",
  onPerson,
  onReport,
  identities = {},
  giftReceipts,
  trailingControl,
  renderComposer,
  visible = true,
  quiet = false,
}: {
  appearance?: MyAppearance;
  visible?: boolean;
  quiet?: boolean;
  trailingControl?: React.ReactNode;
  renderComposer?: (composer: React.ReactNode, hasDraft: boolean) => React.ReactNode;
  identities?: Record<string, { vip?: number }>;
  giftReceipts?: readonly RoomGiftReceipt[];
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
    [optionsId, setOptionsId] = useState<string>(),
    [readThrough, setReadThrough] = useState<{ scope: string; id: string; time: number }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  // Key the transcript before effects run. A prior visit must never supply
  // an author ID for a new account's badge or bubble request.
  const messages = transcript?.scope === visitScope ? transcript.messages : [];
  const byId = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
  const selected = optionsId ? byId.get(optionsId) : undefined;
  const activeReply = reply ? byId.get(reply.id) : undefined;
  const members = useMemo(() => new Map(
    snapshot?.room?.id === roomId
      ? snapshot.members.filter(member => member.profiles && (!member.profiles.id || member.profiles.id === member.user_id))
          .map(member => [member.user_id, member] as const)
      : [],
  ), [roomId, snapshot?.room?.id, snapshot?.members]);
  const artScope = visible && !quiet && members.has(uid) ? visitScope : "";
  const authors = messages.map(item => item.user_id).filter(id => members.has(id));
  const levels = useChatLevels(roomId, artScope, authors);
  const bubbleOwners = useRoomBubbles(roomId, artScope, authors);
  const feed = useMemo((): (Message | ReceiptLine)[] => {
    if (!giftReceipts?.length || !visitScope || !startedAt || !members.has(uid)) return messages;
    const records = new Map<string, ReceiptLine>();
    // The existing level lookup checks room visibility and both block
    // directions for chat authors. Never turn a display name from the raw
    // event stream into an identity, or make extra requests for a receipt.
    const nameFor = (id: string) => levels.get(id) && members.get(id)?.profiles.display_name;
    const since = Date.parse(startedAt);
    for (const gift of giftReceipts) {
      const { id, created_at, senderId, recipientId, quantity } = gift;
      if (!id || !created_at || !senderId || !recipientId || !gift.giftName ||
          !Number.isSafeInteger(quantity) || quantity <= 0 || !(Date.parse(created_at) >= since)) continue;
      const mine = senderId === uid;
      const sender = mine ? "You" : nameFor(senderId);
      const recipient = recipientId === uid ? "you" : nameFor(recipientId);
      if (!sender || (!mine && !recipient)) continue;
      const receipt = `${sender} sent ${gift.giftName} ×${quantity}${recipient ? " to " + recipient : ""}`;
      records.set(id, { id: "gift:" + id, created_at, receipt });
    }
    return records.size ? [...messages, ...records.values()]
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) : messages;
  }, [giftReceipts, visitScope, startedAt, members, uid, messages, levels]);
  const list = useRef<FlatList>(null),
    input = useRef<TextInput>(null),
    pending = useRef(false),
    nearBottom = useRef(true),
    refresh = useRef<() => void>(() => {}),
    current = useRef({ roomId, uid, visitId }),
    translation = useRoomTranslation(roomId, uid, messages);
  // Keep the last read message as an anchor. Repeated polls, translations,
  // badge updates and deleted messages must not inflate the unread count.
  const anchor = readThrough?.scope === visitScope ? readThrough : undefined;
  const index = anchor ? messages.findIndex(message => message.id === anchor.id) : -1;
  const unread = !anchor ? 0 : index >= 0
    ? messages.length - index - 1
    : messages.filter(message => Date.parse(message.created_at) > anchor.time).length;
  const jumpToLatest = () => {
    nearBottom.current = true;
    setReadThrough(undefined);
    list.current?.scrollToEnd({ animated: false });
  };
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
    setOptionsId(undefined);
    setReadThrough(undefined);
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
          if (error) setError("Chat could not refresh. Retrying…");
          else {
            setError("");
            // Keep this local check as well as the database predicate so an
            // older response can never reintroduce a previous visit's chat.
            setTranscript({
              scope: visitScope,
              messages: ((data ?? []) as unknown as Message[]).filter((m) =>
                Date.parse(m.created_at) >= Date.parse(startedAt) &&
                typeof m.profiles?.display_name === "string" && typeof m.body === "string"
              ).reverse(),
            });
          }
        }
      } catch {
        if (canRead() && ticket === generation)
          setError("Chat could not refresh. Retrying…");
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
        reply_to: activeReply?.id ?? null,
      });
      if (error) throw error;
      if (!stillCurrent()) return;
      // The keyboard stays up. A slow post must not discard the next draft.
      setBody(draft => draft === body ? "" : draft);
      setReply(previous => previous?.id === activeReply?.id ? null : previous);
      jumpToLatest();
      refresh.current();
    } catch (e: any) {
      if (stillCurrent()) setError("Message not sent. Try again.");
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
        : "";
  const mention = selected && selected.user_id !== uid
    ? members.get(selected.user_id)?.profiles.username
    : undefined;
  const mentionPrefix = mention && /^[a-zA-Z0-9_.]+$/.test(mention) ? `@${mention} ` : "";
  const focusAfterSheet = () => {
    const origin = current.current;
    setTimeout(() => {
      if (screenVisible.current && current.current === origin) input.current?.focus();
    }, Platform.OS === "ios" ? 350 : 60);
  };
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
        ref={input}
        accessibilityLabel="Room message"
        placeholder={!visitId || !startedAt ? "Connecting…" : restricted ? "Chat restricted" : "Say hi…"}
        placeholderTextColor={peach ? "#67432F" : tone.muted}
        value={body}
        onChangeText={setBody}
        editable={!restricted}
        multiline
        keyboardAppearance={peach ? "light" : "dark"}
        selectionColor={peach ? "#8F301E" : tone.accent}
        maxLength={1000}
        style={{
          flex: 1,
          minWidth: 0,
          color: peach ? "#40251A" : tone.text,
          fontSize: 15,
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
      <View style={{ flex: 1, minHeight: 0 }}>
      <FlatList
        testID="room-chat-feed"
        style={{ flex: 1, width: "100%" }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", paddingTop: 4, paddingBottom: 4 }}
        ref={list}
        data={feed}
        ListFooterComponent={ListenerReactions}
        keyExtractor={(m) => m.id}
        initialNumToRender={16}
        maxToRenderPerBatch={10}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
        maintainVisibleContentPosition={anchor ? { minIndexForVisible: 0 } : undefined}
        onLayout={() => {
          if (nearBottom.current) list.current?.scrollToEnd({ animated: false });
        }}
        onScroll={(e) => {
          const n = e.nativeEvent;
          if (!n.layoutMeasurement.height) return;
          const atEnd = n.contentSize.height - n.contentOffset.y - n.layoutMeasurement.height < 32;
          if (atEnd === nearBottom.current) return;
          nearBottom.current = atEnd;
          const tail = messages[messages.length - 1];
          setReadThrough(!atEnd && tail
            ? { scope: visitScope, id: tail.id, time: Date.parse(tail.created_at) }
            : undefined);
        }}
        onContentSizeChange={() => {
          if (nearBottom.current) list.current?.scrollToEnd({ animated: false });
        }}
        renderItem={({ item }) => {
          if ("receipt" in item) return (
            <View
              testID="room-chat-gift"
              style={{
                alignSelf: "flex-start", maxWidth: "90%", marginHorizontal: 12, marginVertical: 3,
                paddingHorizontal: 12, paddingVertical: 7, borderRadius: race ? 5 : 16,
                backgroundColor: "#36230BE8", borderWidth: 1, borderColor: "#EDC77D88",
              }}
            >
              <Text style={{ color: "#FFE298", fontSize: 14, lineHeight: 20, fontWeight: "700" }}>
                {item.receipt}
              </Text>
            </View>
          );
          const member = members.get(item.user_id);
          const badges = member && levels.get(item.user_id);
          const frame = member && bubbleOwners.frames?.get(item.user_id);
          const own = member && !quiet && item.user_id === uid && appearance?.viewer === uid ? appearance : undefined;
          return <ChatMessage
            glass={!!member && (own?.glass || (bubbleOwners.get(item.user_id) ?? 0) > Date.now())}
            frame={frame && frame.until > Date.now() ? frame.sku : own?.frame}
            roomAdmin={!!member && ["moderator", "cohost"].includes(member.room_role)}
            vip={identities[item.user_id]?.vip}
            host={snapshot?.room?.created_by === item.user_id}
            level={badges && (badges.user ?? confirmedLevel(member?.profiles.level))}
            hostLevel={badges?.host}
            gifterLevel={badges?.gifter}
            message={member?.profiles.display_name ? { ...item, profiles: member.profiles } : item}
            reply={item.reply_to ? byId.get(item.reply_to) : undefined}
            translation={translation.text(item.id)}
            onProfile={() => open(item)}
            onMention={(name) => {
              const m = [...members.values()].find(
                (m) => m.profiles.username?.toLowerCase() === name.toLowerCase(),
              );
              if (m) onPerson(m);
            }}
            onActions={() => { Keyboard.dismiss(); setOptionsId(item.id); }}
          />;
        }}
        ListEmptyComponent={emptyMessage ? (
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
        ) : null}
      />
      {unread > 0 && (
        <Pressable
          testID="room-chat-jump"
          accessibilityRole="button"
          accessibilityLabel={`${unread} new ${unread === 1 ? "message" : "messages"}. Jump to latest`}
          onPress={jumpToLatest}
          style={({ pressed }) => ({
            position: "absolute", bottom: 1, right: 12, minHeight: 44, minWidth: 44,
            justifyContent: "center", opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{
            color: tone.onAccent, backgroundColor: tone.accent, fontSize: 13, fontWeight: "800",
            paddingHorizontal: 13, paddingVertical: 8, borderRadius: race ? 5 : 20, overflow: "hidden",
          }}>
            {unread > 99 ? "99+" : unread} new ↓
          </Text>
        </Pressable>
      )}
      </View>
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
      {activeReply ? (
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
            Replying to {activeReply.profiles.display_name} · {activeReply.body}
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
      {/* Native Android alerts expose at most three actions. A scrolling
          sheet keeps reply, translation and reporting reachable together. */}
      {visible && selected && (
        <Sheet visible title="Message options" onClose={() => setOptionsId(undefined)}>
          <Text numberOfLines={2} style={{ color: tone.muted, fontSize: 14, marginBottom: 8 }}>
            <Text style={{ color: tone.accent, fontWeight: "700" }}>{selected.profiles.display_name}  </Text>
            {selected.body}
          </Text>
          {[
            ...(!restricted && !busy ? [{
              label: "Reply",
              action: () => { setReply(selected); focusAfterSheet(); },
            }] : []),
            ...(!restricted && !busy && mentionPrefix && mentionPrefix.length + body.length <= 1000 ? [{
              label: `Mention @${mention}`,
              action: () => {
                if (!body.startsWith(mentionPrefix)) setBody(mentionPrefix + body);
                focusAfterSheet();
              },
            }] : []),
            {
              label: "Translate",
              action: () => {
                const origin = current.current;
                void translation.translate(selected.id).catch(() => {
                  if (origin === current.current) setError("Translation unavailable. Try again later.");
                });
              },
            },
            { label: "View member", action: () => open(selected) },
            ...(selected.user_id !== uid ? [{ label: "Report", action: () => onReport(selected) }] : []),
          ].map(({ label, action }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => { setOptionsId(undefined); action(); }}
              style={({ pressed }) => ({
                minHeight: 49, justifyContent: "center", paddingHorizontal: 10, borderRadius: 10,
                backgroundColor: pressed ? tone.panel : "transparent",
              })}
            >
              <Text style={{ color: label === "Report" ? "#FFBCC7" : tone.text, fontSize: 16, fontWeight: "600" }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </Sheet>
      )}
    </View>
  );
}
