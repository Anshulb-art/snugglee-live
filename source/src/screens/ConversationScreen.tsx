import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  ArrowLeft,
  FileAudio,
  Image as Photo,
  Languages,
  Mic,
  MoreHorizontal,
  Plus,
  Radio,
  Send,
  Sparkles,
  Video,
  X,
} from "../components/VoiceIcons";
import { roomLinkInText } from "../services/roomLinks";
import { PipSticker, type PipMood } from "../components/PipSticker";
import { stickerText, readSticker } from "../components/stickerText";
import { StickerSheet } from "../components/DirectSticker";
import { MessageAssist } from "../components/MessageAssist";
import { Avatar } from "../components/Avatar";
import { ChatAttachment, mediaSize } from "../components/ChatAttachment";
import { VoiceNoteRecorder, type VoiceClip } from "../components/VoiceNoteRecorder";
import { useFriendship } from "../hooks/useFriendship";
import { publicError } from "../services/publicError";
import { useKeyboardVisible } from "../hooks/useKeyboardVisible";
import { useAuth } from "../context/AuthContext";
import {
  attachmentErrorMessage,
  createMessageMediaUrl,
  createMessageMediaUrls,
  type DirectMessage,
  listMessages,
  markConversationRead,
  sendTextMessage,
  uploadMessageAttachment,
} from "../services/messaging";
import { supabase } from "../services/supabase";
import { edgeAction } from "../services/release";
import { Button } from "../components/ScreenKit";

type Props = NativeStackScreenProps<RootStackParamList, "Conversation">;
type Upload = Omit<Parameters<typeof uploadMessageAttachment>[0], "userId" | "conversationId">;
type Kind = Upload["type"];
type Cache = Record<string, { url: string; issued: number }>;
const coral = "#FF9278";
const languages = [
  ["en", "English"],
  ["tl", "Filipino"],
  ["ar", "العربية"],
  ["id", "Bahasa Indonesia"],
  ["de", "Deutsch"],
  ["hi", "हिन्दी"],
] as const;
const tools = [
  { title: "Photo", icon: Photo, kind: "image" },
  { title: "Video", icon: Video, kind: "video" },
  { title: "Audio file", icon: FileAudio, kind: "audio" },
] as const;

export function ConversationScreen(props: Props) {
  const { session } = useAuth();
  return <ConversationPanel key={session?.user.id + ":" + props.route.params.conversationId} {...props} />;
}
function ConversationPanel({ navigation, route }: Props) {
  const { colors: palette, dark } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const keyboardVisible = useKeyboardVisible();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const nearBottom = useRef(true);
  const [loadError, setLoadError] = useState("");
  const uid = session?.user.id ?? "";
  const { conversationId, title } = route.params;
  const [peerId, setPeerId] = useState(route.params.peerId);
  const friendship = useFriendship(uid, peerId);
  const [peer, setPeer] = useState<{ display_name: string; avatar_url: string | null } | null>(null);
  useEffect(() => {
    let current = true;
    if (peerId) {
      void supabase
        .from("profiles")
        .select("display_name,avatar_url")
        .eq("id", peerId)
        .maybeSingle()
        .then(({ data }) => {
          if (current) setPeer(data);
        });
    } else if (uid) {
      void supabase
        .from("conversation_members")
        .select("user_id")
        .eq("conversation_id", conversationId)
        .neq("user_id", uid)
        .limit(1)
        .maybeSingle()
        .then(({ data }) => {
          if (current && data) setPeerId(data.user_id);
        });
    }
    return () => {
      current = false;
    };
  }, [conversationId, uid, peerId]);

  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [sticker, setSticker] = useState<PipMood | null>(null);
  const [replay, setReplay] = useState<{ id: string; key: number } | null>(null);
  const lastMessage = useRef<string | null>(null);
  useEffect(() => {
    if (!replay) return;
    const timer = setTimeout(() => setReplay(null), 2200);
    return () => clearTimeout(timer);
  }, [replay]);
  const [recording, setRecording] = useState(false);
  const [draft, setDraft] = useState<Upload | null>(null);
  const [preview, setPreview] = useState(false);
  const [playing, setPlaying] = useState("");
  const [issue, setIssue] = useState("");
  const [language, setLanguage] = useState("en");
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const cache = useRef<Cache>({});
  const [media, setMedia] = useState<Cache>({});
  const alive = useRef(true);
  const sendingRef = useRef(false);
  const pickingRef = useRef(false);
  const version = useRef(0);
  const active = useRef(true);
  const permissionsVersion = useRef(0);
  const busy = sending || picking;
  const displayName = peer?.display_name || title;
  const stop = () => {
    setPlaying("");
    setPreview(false);
    setReplay(null);
    setSticker(null);
  };
  useEffect(() => {
    if (friendship.accepted) return;
    permissionsVersion.current++;
    setRecording(false);
    setAttachOpen(false);
    setAssistOpen(false);
    setDraft(null);
    setIssue("");
    stop();
  }, [friendship.accepted]);
  const load = useCallback(async () => {
    if (!uid || !active.current) return;
    const seq = ++version.current;
    try {
      const rows = await listMessages(conversationId);
      if (!alive.current || !active.current || seq !== version.current) return;
      const latest = rows[rows.length - 1];
      // Never replay the history on initial load, background resume or an echoed update.
      if (latest?.message_type === "text" && latest.id !== lastMessage.current && lastMessage.current !== null
        && nearBottom.current && readSticker(latest.body) && Date.now() - Date.parse(latest.created_at) < 15_000) {
        setReplay({ id: latest.id, key: 0 });
      }
      lastMessage.current = latest?.id ?? "";
      setMessages(rows);
      setLoadError("");
      setLoading(false);
      void markConversationRead(conversationId, uid).catch(() => undefined);
      const now = Date.now();
      const paths = [...new Set(rows.flatMap((m) => (m.media_url ? [m.media_url] : [])))];
      const missing = paths.filter(
        (path) => !cache.current[path]?.url || now - cache.current[path].issued > 50 * 60 * 1000,
      );
      if (!missing.length && paths.length === Object.keys(cache.current).length) return;
      const fresh = missing.length
        ? await createMessageMediaUrls(missing).catch(() => ({}) as Record<string, string>)
        : {};
      if (!alive.current || !active.current || seq !== version.current) return;
      const next: Cache = {};
      for (const path of paths) {
        next[path] = missing.includes(path) ? { url: fresh[path] || "", issued: now } : cache.current[path];
      }
      setPlaying((id) =>
        rows.some((m) => m.id === id && !!m.media_url && missing.includes(m.media_url)) ? "" : id,
      );
      cache.current = next;
      setMedia(next);
    } catch {
      if (alive.current && seq === version.current) {
        setLoading(false);
        setLoadError("Couldn’t load the conversation. Tap to retry.");
      }
    }
  }, [conversationId, uid]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      version.current++;
    };
  }, []);
  useEffect(() => {
    active.current = focused;
    if (!focused || !uid) {
      lastMessage.current = null;
      stop();
      setAssistOpen(false);
      setAttachOpen(false);
      setRecording(false);
      return;
    }
    void load();
    const channel = supabase
      .channel("dm:" + conversationId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: "conversation_id=eq." + conversationId,
        },
        () => void load(),
      )
      .subscribe();
    const sub = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (active.current) void load();
      else { lastMessage.current = null; stop(); }
    });
    const timer = setInterval(
      () => {
        if (Object.keys(cache.current).length) void load();
      },
      10 * 60 * 1000,
    );
    return () => {
      active.current = false;
      version.current++;
      sub.remove();
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [focused, conversationId, uid, load]);
  async function retry(path: string) {
    stop();
    const next = { ...cache.current };
    delete next[path];
    cache.current = next;
    setMedia(next);
    try {
      const url = await createMessageMediaUrl(path);
      if (!alive.current || !active.current) return;
      cache.current = { ...cache.current, [path]: { url, issued: Date.now() } };
      setMedia(cache.current);
    } catch {
      if (alive.current) {
        cache.current = { ...cache.current, [path]: { url: "", issued: 0 } };
        setMedia(cache.current);
        Alert.alert("Attachment unavailable", "Check your connection or ask your friend to share it again.");
      }
    }
  }

  async function send(attachment?: Upload, mood?: PipMood) {
    const body = mood ? stickerText(mood) : text.trim();
    if (sendingRef.current || !uid || !friendship.accepted || (!attachment && !body)) return false;
    sendingRef.current = true;
    setSending(true);
    setIssue("");
    try {
      if (attachment) await uploadMessageAttachment({ ...attachment, userId: uid, conversationId });
      else await sendTextMessage(conversationId, uid, body);
      if (!alive.current) return true;
      if (attachment) {
        setDraft(null);
        setPreview(false);
      } else if (mood) setSticker(null);
      else setText((value) => (value.trim() === body ? "" : value));
      nearBottom.current = true;
      void load();
      return true;
    } catch (e) {
      if (alive.current && !recording)
        setIssue(
          attachment
            ? attachmentErrorMessage(e)
            : "Message unsent. Check your connection and chat access, then try again.",
        );
      return false;
    } finally {
      sendingRef.current = false;
      if (alive.current) setSending(false);
    }
  }
  async function sendRecording(clip: VoiceClip) {
    const ok = await send({ type: "audio", ...clip });
    if (!ok) throw Error("Voice note unsent");
    if (alive.current) setRecording(false);
  }

  async function pick(kind: Kind) {
    if (!uid || !friendship.accepted || sendingRef.current || pickingRef.current) return;
    const permissions = permissionsVersion.current;
    pickingRef.current = true;
    setPicking(true);
    setIssue("");
    stop();
    setAttachOpen(false);
    Keyboard.dismiss();
    try {
      let chosen: Upload;
      if (kind === "audio") {
        const res = await DocumentPicker.getDocumentAsync({
          type: "audio/*",
          copyToCacheDirectory: true,
          multiple: false,
        });
        if (res.canceled || !res.assets[0]) return;
        const a = res.assets[0];
        chosen = { type: "audio", uri: a.uri, name: a.name, mimeType: a.mimeType ?? "", size: a.size };
      } else {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: kind === "image" ? ["images"] : ["videos"],
          quality: 0.88,
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        });
        if (res.canceled || !res.assets[0]) return;
        const a = res.assets[0];
        chosen = {
          type: kind,
          uri: a.uri,
          name: a.fileName ?? kind,
          mimeType: a.mimeType ?? "",
          size: a.fileSize,
        };
      }
      if (!alive.current || permissionsVersion.current !== permissions) return;
      if ((chosen.size ?? 0) > 50 * 1024 * 1024) {
        setIssue("Choose a file up to 50 MB.");
        return;
      }
      setDraft(chosen);
    } catch {
      if (alive.current) setIssue("Couldn’t open that file. Check access on your phone and try again.");
    } finally {
      pickingRef.current = false;
      if (alive.current) setPicking(false);
    }
  }
  async function translate(m: DirectMessage) {
    const key = language + "/" + m.id;
    if (translations[key]) {
      setTranslations((v) => ({ ...v, [key]: "" }));
      return;
    }
    try {
      const res = await edgeAction("translate-message", { messageId: m.id, language });
      if (alive.current) setTranslations((v) => ({ ...v, [key]: res.text }));
    } catch (e: any) {
      if (alive.current) Alert.alert("Translation", publicError(e.message));
    }
  }
  const mediaWidth = Math.min(272, Math.max(145, width - 102));
  function voice() {
    Keyboard.dismiss();
    stop();
    setIssue("");
    setRecording(true);
  }
  const showComposer = friendship.accepted && !recording && !draft;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[s.root, { paddingTop: insets.top, paddingBottom: keyboardVisible ? 0 : insets.bottom }]}
    >
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to messages"
          style={s.hit}
          onPress={() => navigation.goBack()}
        >
          <ArrowLeft color={palette.text} size={23} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View profile"
          disabled={!peerId}
          style={s.peer}
          onPress={() => navigation.navigate("MemberProfile", { userId: peerId! })}
        >
          <Avatar name={displayName} uri={peer?.avatar_url} size={34} />
          <View style={s.flex}>
            <Text numberOfLines={1} style={s.name}>
              {displayName}
            </Text>
            <Text style={s.sub}>View profile</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open message assist"
          disabled={recording || busy}
          style={s.assist}
          onPress={() => {
            stop();
            Keyboard.dismiss();
            setAssistOpen(true);
          }}
        >
          <Sparkles color={palette.accent} accent={palette.gold} size={23} />
          {width >= 350 && <Text style={s.assistLabel}>Assist</Text>}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Safety and reporting"
          style={s.hit}
          onPress={() => navigation.navigate("Safety", { userId: peerId })}
        >
          <MoreHorizontal color={palette.text} size={23} />
        </Pressable>
      </View>
      {loadError ? (
        <Pressable accessibilityRole="button" onPress={() => void load()} style={s.error}>
          <Text style={s.warning}>{loadError}</Text>
        </Pressable>
      ) : null}
      <ScrollView
        ref={scroll}
        style={s.flex}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={48}
        onScroll={({ nativeEvent: e }) => {
          nearBottom.current = e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 86;
        }}
        onLayout={() => {
          if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        onContentSizeChange={() => {
          if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false });
        }}
      >
        {loading ? (
          <ActivityIndicator color={palette.accent} />
        ) : messages.length === 0 && !loadError ? (
          <View style={s.empty}>
            <Avatar name={displayName} uri={peer?.avatar_url} size={72} />
            <Text style={s.title}>{displayName}</Text>
            <Text style={s.muted}>Say hello with a message, a photo or a voice note.</Text>
          </View>
        ) : null}
        {messages.map((m, i) => {
          const mine = m.sender_id === uid;
          const prev = messages[i - 1];
          const stamp = new Date(m.created_at);
          const day = !prev || stamp.toDateString() !== new Date(prev.created_at).toDateString();
          const link = roomLinkInText(m.body || "");
          const translated = translations[language + "/" + m.id];
          const path = m.media_url;
          const kind = m.message_type;
          const pip = kind === "text" && !path ? readSticker(m.body) : undefined;
          const play = replay?.id === m.id && focused && !sticker && !recording && !assistOpen && !attachOpen;
          const showMedia = path && (kind === "image" || kind === "video" || kind === "audio");
          const grouped =
            !day && prev?.sender_id === m.sender_id && stamp.getTime() - Date.parse(prev.created_at) < 180000;
          return (
            <React.Fragment key={m.id}>
              {day && (
                <Text style={s.date}>
                  {stamp.toDateString() === new Date().toDateString()
                    ? "Today"
                    : stamp.toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                </Text>
              )}
              <View style={[s.wrap, mine ? s.right : s.left, grouped && { marginTop: 4 }]}>
                <View style={[s.bubble, mine ? s.mine : s.theirs, showMedia && s.mediaBubble]}>
                  {showMedia && (
                    <View style={{ width: mediaWidth, maxWidth: "100%" }}>
                      <ChatAttachment
                        kind={kind}
                        uri={media[path]?.url}
                        name={m.media_name}
                        bytes={m.media_size_bytes}
                        durationMs={m.voice_duration_ms}
                        peaks={m.voice_peaks}
                        active={playing === m.id}
                        onActivate={() => {
                          if (!recording) {
                            setPreview(false);
                            setPlaying(m.id);
                          }
                        }}
                        onRetry={() => void retry(path)}
                      />
                    </View>
                  )}
                  {pip ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={"Replay " + pip.label + " sticker"}
                      onPress={() => setReplay(prev => ({ id: m.id, key: (prev?.key ?? 0) + 1 }))}>
                      {/* Bound SVG cost in old histories. A tap still opens any earlier sticker. */}
                      {play || i >= messages.length - 16 ? (
                        <PipSticker key={play ? replay?.key : "still"} mood={pip.id} size={96} animate={play} />
                      ) : (
                        <Text style={s.body}>{pip.label} · Pip sticker</Text>
                      )}
                    </Pressable>
                  ) : m.body ? (
                    <Pressable
                      accessibilityHint={kind === "text" ? "Hold to translate" : undefined}
                      onLongPress={kind === "text" ? () => void translate(m) : undefined}
                    >
                      <Text style={s.body}>{m.body}</Text>
                    </Pressable>
                  ) : null}
                  {translated ? <Text style={s.translation}>{translated}</Text> : null}
                  {link && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Join shared room"
                      style={s.join}
                      onPress={() => navigation.navigate("SharedRoom", link)}
                    >
                      <Radio size={20} color={palette.accent} />
                      <Text style={s.assistLabel}>Join room</Text>
                    </Pressable>
                  )}
                  <View style={s.meta}>
                    {translated ? (
                      <Pressable accessibilityRole="button" onPress={() => void translate(m)}>
                        <Text style={s.time}>Hide translation</Text>
                      </Pressable>
                    ) : null}
                    <Text style={s.time}>
                      {stamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              </View>
            </React.Fragment>
          );
        })}
      </ScrollView>
      {issue ? (
        <View style={s.error}>
          <Text accessibilityRole="alert" style={s.warning}>
            {issue}
          </Text>
        </View>
      ) : null}
      {!friendship.accepted ? (
        <View style={s.pad}>
          {friendship.loading ? (
            <ActivityIndicator />
          ) : friendship.error ? (
            <Button title="Retry connection check" onPress={() => void friendship.reload()} />
          ) : (
            <Button
              title={friendship.label}
              busy={friendship.busy}
              disabled={friendship.label === "Friend request sent"}
              onPress={() =>
                Alert.alert(
                  friendship.label,
                  "Messaging opens after the request is accepted. Privacy settings still apply.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: friendship.row?.status === "pending" ? "Accept" : "Send request",
                      onPress: () =>
                        void friendship
                          .act()
                          .catch(() => Alert.alert("Couldn’t connect", "Please try again.")),
                    },
                  ],
                )
              }
            />
          )}
        </View>
      ) : recording ? (
        <View style={s.composer}>
          <VoiceNoteRecorder
            key={uid + ":" + conversationId}
            onCancel={() => setRecording(false)}
            onSend={sendRecording}
          />
        </View>
      ) : draft ? (
        <View style={s.draft}>
          <View style={s.draftHead}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Discard attachment"
              disabled={sending}
              style={s.hit}
              onPress={() => {
                stop();
                setDraft(null);
                setIssue("");
              }}
            >
              <X color={palette.text} size={21} />
            </Pressable>
            <View style={s.flex}>
              <Text numberOfLines={1} style={s.main}>
                Send to {displayName}
              </Text>
              <Text style={s.sub}>
                {mediaSize(draft.size) || "Up to 50 MB"}
                {text ? "  ·  Your text stays in drafts" : ""}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"Send " + draft.type}
              style={s.send}
              disabled={sending}
              onPress={() => {
                stop();
                void send(draft);
              }}
            >
              {sending ? <ActivityIndicator color="#321923" /> : <Send size={23} color="#321923" />}
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 262 }} contentContainerStyle={{ alignItems: "center" }}>
            <View style={{ width: mediaWidth }}>
              <ChatAttachment
                kind={draft.type}
                uri={draft.uri}
                bytes={draft.size}
                name={draft.type === "audio" ? "Audio" : draft.name}
                active={preview}
                onActivate={() => {
                  if (!sending) {
                    setPlaying("");
                    setPreview(true);
                  }
                }}
              />
            </View>
          </ScrollView>
        </View>
      ) : null}
      {showComposer && (
        <View style={s.composer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add photo, video or audio"
            style={s.add}
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              stop();
              setAttachOpen(true);
            }}
          >
            {picking ? (
              <ActivityIndicator color={palette.accent} />
            ) : (
              <Plus color={palette.text} size={23} strokeWidth={2.2} />
            )}
          </Pressable>
          <View style={s.inputWrap}>
            <TextInput
              accessibilityLabel="Message"
              value={text}
              onChangeText={(value) => {
                setText(value);
                setIssue("");
              }}
              onFocus={() => {
                nearBottom.current = true;
                scroll.current?.scrollToEnd({ animated: false });
              }}
              multiline
              keyboardAppearance={dark ? "dark" : "light"}
              placeholder="Message…"
              placeholderTextColor={palette.muted}
              cursorColor={palette.accent}
              selectionColor={palette.accent}
              style={s.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose a sticker"
              style={s.hit}
              disabled={busy}
              onPress={() => {
                Keyboard.dismiss();
                stop();
                setIssue("");
                setSticker("hello");
              }}
            >
              <PipSticker size={32} mood="hello" animate={false} />
            </Pressable>
            {!text.trim() && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose a photo"
                  style={s.hit}
                  disabled={busy}
                  onPress={() => void pick("image")}
                >
                  <Photo color={palette.text} size={23} accent={palette.accent} />
                </Pressable>
                {width >= 380 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose a video"
                    style={s.hit}
                    disabled={busy}
                    onPress={() => void pick("video")}
                  >
                    <Video color={palette.text} size={22} accent={palette.accent} />
                  </Pressable>
                )}
              </>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={text.trim() ? "Send message" : "Record voice note"}
            disabled={busy}
            style={({ pressed }) => [s.send, (pressed || busy) && { opacity: 0.72 }]}
            onPress={text.trim() ? () => void send() : voice}
          >
            {sending ? (
              <ActivityIndicator color="#301521" />
            ) : text.trim() ? (
              <Send size={24} color="#301521" />
            ) : (
              <Mic size={25} color="#301521" />
            )}
          </Pressable>
        </View>
      )}

      {showComposer && focused && sticker ? (
        <StickerSheet selected={sticker} to={displayName} sending={sending} issue={issue}
          onSelect={mood => { setSticker(mood); setIssue(""); }}
          onSend={() => { void send(undefined, sticker); }}
          onClose={() => setSticker(null)} />
      ) : null}
      <Modal
        visible={attachOpen}
        transparent
        animationType="none"
        onRequestClose={() => setAttachOpen(false)}
      >
        <Pressable
          accessibilityLabel="Dismiss attachments"
          style={s.backdrop}
          onPress={() => setAttachOpen(false)}
        />
        <View
          style={[
            s.sheet,
            { position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 16 },
          ]}
        >
          <View style={s.handle} />
          <View style={s.draftHead}>
            <Text style={[s.title, s.flex]}>Share with {displayName}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close attachments"
              onPress={() => setAttachOpen(false)}
              style={s.hit}
            >
              <X color={palette.text} />
            </Pressable>
          </View>
          <View style={s.tools}>
            {tools.map((t) => (
              <Pressable
                key={t.kind}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={"Attach " + t.title.toLowerCase()}
                style={s.tile}
                onPress={() => void pick(t.kind)}
              >
                <t.icon
                  size={29}
                  color={t.kind === "video" ? palette.violet : t.kind === "image" ? coral : (dark?"#87E5CD":"#146855")}
                />
                <Text style={s.toolText}>{t.title}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New voice note"
            style={[s.draftHead, { minHeight: 48 }]}
            disabled={busy}
            onPress={() => {
              setAttachOpen(false);
              voice();
            }}
          >
            <Mic size={24} color={palette.accent} />
            <Text style={s.main}>Record a voice note</Text>
          </Pressable>
          <Text style={s.sub}>Up to 50 MB per file. Review before sending.</Text>
        </View>
      </Modal>
      <Modal
        visible={assistOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAssistOpen(false)}
      >
        <Pressable
          style={s.backdrop}
          accessibilityLabel="Dismiss Assist"
          onPress={() => setAssistOpen(false)}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          pointerEvents="box-none"
          style={{ flex: 1, paddingTop: insets.top + 20, justifyContent: "flex-end" }}
        >
          <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
            <View style={s.handle} />
            <View style={s.draftHead}>
              <Sparkles color={palette.accent} accent={palette.gold} size={28} />
              <Text style={[s.title, s.flex]}>Assist</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close Assist"
                style={s.hit}
                onPress={() => setAssistOpen(false)}
              >
                <X color={palette.text} size={22} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
              {assistOpen && friendship.accepted && uid ? (
                <MessageAssist
                  onDismiss={() => setAssistOpen(false)}
                  key={uid + ":" + conversationId}
                  conversationId={conversationId}
                  uid={uid}
                  draft={text}
                  messages={messages}
                  onUse={(value) => {
                    setText(value);
                    setIssue("");
                    setAssistOpen(false);
                  }}
                />
              ) : (
                <Text style={s.muted}>Connect with this person to use Assist.</Text>
              )}
              <View style={s.languages}>
                <Languages color={palette.text} size={22} />
                <Text style={[s.main, s.flex]}>Translate messages into</Text>
              </View>
              <Text style={s.sub}>Hold a text message to translate it.</Text>
              <View style={s.tools}>
                {languages.map(([code, label]) => (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: language === code }}
                    key={code}
                    onPress={() => setLanguage(code)}
                    style={[s.lang, language === code && s.selected]}
                  >
                    <Text style={[s.toolText, language === code && { color: palette.accent }]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}
const buildStyles = ({ colors: palette, dark }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  header: {
    paddingHorizontal: 6,
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderBottomColor: palette.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  hit: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  peer: { minHeight: 50, flex: 1, flexDirection: "row", gap: 9, alignItems: "center", marginRight: 6 },
  flex: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, fontWeight: "700", letterSpacing: -0.35, color: palette.text },
  sub: { fontSize: 13, lineHeight: 18, color: palette.muted, marginTop: 2 },
  assist: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 9,
    borderRadius: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: palette.tint,
  },
  assistLabel: { color: palette.accent, fontSize: 14, fontWeight: "700" },
  list: { flexGrow: 1, paddingHorizontal: 15, paddingBottom: 12 },
  date: { marginVertical: 21, textAlign: "center", color: palette.muted, fontSize: 13, fontWeight: "500" },
  wrap: { marginTop: 11, maxWidth: "85%" },
  right: { alignSelf: "flex-end" },
  left: { alignSelf: "flex-start" },
  bubble: { borderRadius: 21, paddingHorizontal: 15, paddingTop: 11, paddingBottom: 8, minWidth: 78 },
  mine: {
    backgroundColor: (dark?"#563037":"#FFE3D9"),
    borderBottomRightRadius: 6,
    borderColor: (dark?"#744049":"#FAD1C3"),
    borderWidth: StyleSheet.hairlineWidth,
  },
  theirs: { backgroundColor: palette.raised, borderBottomLeftRadius: 6 },
  mediaBubble: { paddingTop: 5, paddingHorizontal: 5 },
  body: { fontSize: 16, lineHeight: 22, color: palette.text },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    paddingHorizontal: 4,
    gap: 12,
    marginTop: 5,
  },
  time: { fontSize: 11.5, lineHeight: 15, fontVariant: ["tabular-nums"], color: palette.muted },
  translation: {
    fontSize: 15,
    lineHeight: 21,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: (dark?"#FFFFFF29":"#421F2429"),
    color: (dark?"#AEECD5":"#0D6250"),
  },
  join: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  empty: { flex: 1, gap: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 26 },
  muted: { fontSize: 15, lineHeight: 22, color: palette.muted, textAlign: "center" },
  title: { fontSize: 21, fontWeight: "700", letterSpacing: -0.5, color: palette.text },
  pad: { padding: 16 },
  composer: {
    paddingVertical: 11,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: palette.surface,
    borderTopColor: palette.line,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  add: {
    width: 44,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.raised,
    borderRadius: 23,
  },
  inputWrap: {
    flex: 1,
    minHeight: 46,
    alignItems: "center",
    borderRadius: 23,
    flexDirection: "row",
    paddingHorizontal: 4,
    backgroundColor: palette.raised,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: palette.text,
    fontSize: 16,
    lineHeight: 21,
    paddingHorizontal: 10,
    paddingVertical: 11,
    maxHeight: 120,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: coral,
  },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "#06060AA6" },
  sheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 18,
    paddingTop: 9,
    gap: 10,
    flexShrink: 1,
  },
  handle: { height: 4, width: 38, borderRadius: 2, alignSelf: "center", backgroundColor: "#51505C" },
  draft: { padding: 12, borderTopColor: palette.line, borderTopWidth: 1, gap: 9, backgroundColor: palette.surface },
  draftHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginVertical: 10 },
  tile: {
    borderRadius: 18,
    backgroundColor: palette.raised,
    minHeight: 90,
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
  },
  main: { fontSize: 16, fontWeight: "600", color: palette.text },
  languages: { marginTop: 23, gap: 10, flexDirection: "row", alignItems: "center" },
  lang: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: palette.raised,
  },
  selected: { backgroundColor: palette.tint },
  toolText: { color: palette.text, fontSize: 14, fontWeight: "600" },
  error: { backgroundColor: palette.tint, padding: 13 },
  warning: { fontSize: 14, color: palette.accent },
});
