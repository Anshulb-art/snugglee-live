import {roomLinkInText} from '../services/roomLinks';
import { Avatar } from "../components/Avatar";
import { useFriendship } from "../hooks/useFriendship";
import { publicError } from "../services/publicError";
import { safeRNChild } from "../components/SafeRNChild";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useKeyboardVisible } from "../hooks/useKeyboardVisible";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  ArrowLeft,
  Bot,
  FileAudio,
  Image as ImageIcon,
  Languages,
  MoreHorizontal,
  Paperclip,
  Send,
  Sparkles,
  Video,
  X,
} from "lucide-react-native";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import {
  createMessageMediaUrl,
  DirectMessage,
  listMessages,
  markConversationRead,
  sendTextMessage,
  smartReplySuggestions,
  uploadMessageAttachment,
} from "../services/messaging";
import { supabase } from "../services/supabase";
import { edgeAction } from "../services/release";
import {
  MediaPlayer,
  PhotoViewer,
  AudioPlayer,
} from "../components/MediaPlayer";
import { Button, Notice } from "../components/ScreenKit";
import { colors, spacing } from "../theme/tokens";
type Props = NativeStackScreenProps<RootStackParamList, "Conversation">;
export function ConversationScreen({ navigation, route }: Props) {
  const { session, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const scroll = useRef<ScrollView>(null),
    nearBottom = useRef(true);
  const [loadError, setLoadError] = useState("");
  const uid = session?.user.id ?? "";
  const { conversationId, title } = route.params;
  const [peerId, setPeerId] = useState(route.params.peerId);
  const friendship = useFriendship(uid, peerId);
  const [peer, setPeer] = useState<{
    display_name: string;
    avatar_url: string | null;
  } | null>(null);
  useEffect(() => {
    let active = true;
    setPeer(null);
    if (peerId)
      void supabase
        .from("profiles")
        .select("display_name,avatar_url")
        .eq("id", peerId)
        .maybeSingle()
        .then(({ data }) => {
          if (active) setPeer(data);
        });
    return () => {
      active = false;
    };
  }, [peerId]);
  useEffect(() => {
    let active = true;
    if (!peerId && uid)
      void supabase
        .from("conversation_members")
        .select("user_id")
        .eq("conversation_id", conversationId)
        .neq("user_id", uid)
        .limit(1)
        .maybeSingle()
        .then(({ data, error }) => {
          if (active && !error && data) setPeerId(data.user_id);
        });
    return () => {
      active = false;
    };
  }, [conversationId, uid, peerId]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [translationLanguage, setTranslationLanguage] = useState("en");
  const [assistResult, setAssistResult] = useState(""),
    [assistBusy, setAssistBusy] = useState(false);
  const requestAssist = async (mode: string) => {
    setAssistBusy(true);
    try {
      const data = await edgeAction("assist-message", {
        mode,
        conversationId,
        draft: text,
      });
      setAssistResult(data.text);
    } catch (e: any) {
      Alert.alert("Message assistance", publicError(e.message));
    } finally {
      setAssistBusy(false);
    }
  };
  const load = useCallback(async () => {
    try {
      const data = await listMessages(conversationId);
      setMessages(data);
      setLoadError("");
      if (uid) void markConversationRead(conversationId, uid);
      const paths = data.filter((x) => x.media_url).map((x) => x.media_url!);
      const missing = paths.filter((p) => !mediaUrls[p]);
      if (missing.length) {
        const pairs = await Promise.all(
          missing.map(async (p) => {
            try {
              return [p, await createMessageMediaUrl(p)] as const;
            } catch {
              return [p, ""] as const;
            }
          }),
        );
        setMediaUrls((v) => ({ ...v, ...Object.fromEntries(pairs) }));
      }
    } catch {
      setLoadError("Could not load this conversation. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [conversationId, uid]);
  useEffect(() => {
    void load();
    const channel = supabase
      .channel(`dm:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, conversationId]);
  const lastIncoming = useMemo(
    () =>
      [...messages].reverse().find((m) => m.sender_id !== uid && m.body)
        ?.body ?? "",
    [messages, uid],
  );
  const suggestions = useMemo(
    () => smartReplySuggestions(lastIncoming),
    [lastIncoming],
  );
  const send = async (body = text) => {
    const clean = body.trim();
    if (!clean || !uid || !friendship.accepted || sending) return;
    try {
      setSending(true);
      await sendTextMessage(conversationId, uid, clean);
      setText("");
      nearBottom.current = true;
      await load();
    } catch (e: any) {
      Alert.alert(
        "Message not sent",
        e?.code === "42501"
          ? "Messaging is unavailable. You may need an accepted friend request, or this person’s privacy settings may prevent messages."
          : "Please check your connection and try again.",
      );
    } finally {
      setSending(false);
    }
  };
  const pickMedia = async () => {
    if (!friendship.accepted || sending) return;
    setAttachOpen(false);
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0] || !uid) return;
    const a = res.assets[0];
    const type = (a.type === "video" ? "video" : "image") as "image" | "video";
    const name =
      a.fileName ?? `${type}-${Date.now()}.${type === "video" ? "mp4" : "jpg"}`;
    const mime = a.mimeType ?? (type === "video" ? "video/mp4" : "image/jpeg");
    try {
      setSending(true);
      await uploadMessageAttachment({
        conversationId,
        userId: uid,
        uri: a.uri,
        name,
        mimeType: mime,
        size: a.fileSize,
        type,
      });
      await load();
    } catch (e: any) {
      Alert.alert(
        "Upload failed",
        "Please check your connection and file size, then try again.",
      );
    } finally {
      setSending(false);
    }
  };
  const pickAudio = async () => {
    if (!friendship.accepted || sending) return;
    setAttachOpen(false);
    const res = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets[0] || !uid) return;
    const a = res.assets[0];
    try {
      setSending(true);
      await uploadMessageAttachment({
        conversationId,
        userId: uid,
        uri: a.uri,
        name: a.name,
        mimeType: a.mimeType ?? "audio/mpeg",
        size: a.size,
        type: "audio",
      });
      await load();
    } catch (e: any) {
      Alert.alert(
        "Upload failed",
        "Please check your connection and file size, then try again.",
      );
    } finally {
      setSending(false);
    }
  };
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const requestTranslation = async (m: DirectMessage) => {
    try {
      const data = await edgeAction("translate-message", {
        messageId: m.id,
        language: translationLanguage,
      });
      setTranslations((v) => ({ ...v, [m.id]: data.text }));
    } catch (e: any) {
      Alert.alert("Translation", publicError(e.message));
    }
  };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={[s.root, { paddingTop: insets.top, paddingBottom: keyboardVisible ? 0 : insets.bottom }]}
    >
      <View style={s.header}>
        <Pressable onPress={() => navigation.goBack()} style={s.icon}>
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View profile"
          disabled={!peerId}
          onPress={() =>
            navigation.navigate("MemberProfile", { userId: peerId! })
          }
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Avatar
            name={peer?.display_name || title}
            uri={peer?.avatar_url}
            size={40}
          />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={s.title}>
              {peer?.display_name || title}
            </Text>
            <Text style={s.sub}>View profile</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => setAssistOpen(true)} style={s.icon}>
          <Sparkles size={18} color={colors.goldSoft} />
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate("Safety", { userId: peerId })}
          style={s.icon}
        >
          <MoreHorizontal size={19} color={colors.text2} />
        </Pressable>
      </View>
      {loadError ? <Notice error text={loadError} /> : null}
      <ScrollView
        ref={scroll}
        onScroll={({ nativeEvent: e }) => {
          nearBottom.current =
            e.contentSize.height -
              e.layoutMeasurement.height -
              e.contentOffset.y <
            80;
        }}
        scrollEventThrottle={32}
        onContentSizeChange={() => {
          if (nearBottom.current)
            scroll.current?.scrollToEnd({ animated: false });
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        contentInsetAdjustmentBehavior="never"
        onLayout={() => {
          if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        style={{ flex: 1 }}
        contentContainerStyle={s.messages}
      >
        {safeRNChild(
          loading ? (
            <ActivityIndicator color={colors.primary2} />
          ) : messages.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.emptyTitle}>Say hello</Text>
              <Text style={s.emptyText}>
                You can send text, images, video and audio files. Tap their name
                above to view their profile.
              </Text>
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id}><MessageBubble
                message={m}
                mine={m.sender_id === uid}
                avatarUrl={
                  m.sender_id === uid ? profile?.avatar_url : peer?.avatar_url
                }
                name={
                  m.sender_id === uid
                    ? profile?.display_name || "You"
                    : peer?.display_name || title
                }
                onProfile={() =>
                  navigation.navigate("MemberProfile", { userId: m.sender_id })
                }
                mediaUrl={m.media_url ? mediaUrls[m.media_url] : ""}
                translation={translations[m.id]}
                onTranslate={() => requestTranslation(m)}
              />{roomLinkInText(m.body || '') ? <Pressable accessibilityRole="button" accessibilityLabel="Join shared room" onPress={() => navigation.navigate('SharedRoom', roomLinkInText(m.body || '')!)} style={{padding:12,alignSelf:'flex-start'}}><Text style={{color:colors.primary2,fontWeight:'700'}}>Join room →</Text></Pressable> : null}</View>
            ))
          ),
        )}
      </ScrollView>
      {safeRNChild(
        lastIncoming ? (
          <ScrollView
            horizontal
            style={{ flexGrow: 0, maxHeight: 52 }}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.suggestions}
          >
            <View style={s.smartLabel}>
              <Bot size={13} color={colors.primary2} />
              <Text style={s.smartLabelText}>SMART</Text>
            </View>
            {safeRNChild(
              suggestions.map((x) => (
                <Pressable
                  key={x}
                  onPress={() => setText(x)}
                  style={s.suggestion}
                >
                  <Text style={s.suggestionText}>{x}</Text>
                </Pressable>
              )),
            )}
          </ScrollView>
        ) : null,
      )}
      {!friendship.accepted ? (
        <View style={{ padding: 16 }}>
          {friendship.loading ? (
            <ActivityIndicator />
          ) : friendship.error ? (
            <Button
              title="Retry connection check"
              onPress={() => void friendship.reload()}
            />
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
                      text:
                        friendship.row?.status === "pending"
                          ? "Accept"
                          : "Send request",
                      onPress: () =>
                        void friendship
                          .act()
                          .catch(() =>
                            Alert.alert(
                              "Could not connect",
                              "Please try again.",
                            ),
                          ),
                    },
                  ],
                )
              }
            />
          )}
        </View>
      ) : (
        <View style={s.composer}>
          <Pressable onPress={() => setAttachOpen(true)} style={s.attach}>
            <Paperclip size={19} color={colors.text2} />
          </Pressable>
          <TextInput
            accessibilityLabel="Message"
            value={text}
            onChangeText={setText}
            onFocus={() => {
              nearBottom.current = true;
              scroll.current?.scrollToEnd({ animated: false });
            }}
            multiline
            textAlignVertical="top"
            cursorColor={colors.primary2}
            selectionColor={colors.primary2}
            keyboardAppearance="dark"
            placeholder="Message…"
            placeholderTextColor={colors.text3}
            style={s.input}
          />
          <Pressable
            disabled={sending || !text.trim()}
            onPress={() => send()}
            style={[s.send, (!text.trim() || sending) && { opacity: 0.45 }]}
          >
            {safeRNChild(
              sending ? (
                <ActivityIndicator size="small" color="#151515" />
              ) : (
                <Send size={18} color="#151515" />
              ),
            )}
          </Pressable>
        </View>
      )}
      <Modal
        visible={attachOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAttachOpen(false)}
      >
        <Pressable style={s.backdrop} onPress={() => setAttachOpen(false)} />
        <View style={[s.sheet, { bottom: insets.bottom + 16 }]}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Attach to message</Text>
            <Pressable onPress={() => setAttachOpen(false)}>
              <X size={20} color={colors.text2} />
            </Pressable>
          </View>
          <Pressable onPress={pickMedia} style={s.sheetRow}>
            <View style={s.sheetIcon}>
              <ImageIcon size={20} color="#B7A7D6" />
            </View>
            <View>
              <Text style={s.sheetRowTitle}>Photo or video</Text>
              <Text style={s.sheetRowSub}>Share a photo or video</Text>
            </View>
          </Pressable>
          <Pressable onPress={pickAudio} style={s.sheetRow}>
            <View style={s.sheetIcon}>
              <FileAudio size={20} color="#88B7AD" />
            </View>
            <View>
              <Text style={s.sheetRowTitle}>Audio file</Text>
              <Text style={s.sheetRowSub}>MP3, M4A, WAV or OGG</Text>
            </View>
          </Pressable>
        </View>
      </Modal>
      <Modal
        visible={assistOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAssistOpen(false)}
      >
        <Pressable style={s.backdrop} onPress={() => setAssistOpen(false)} />
        <View style={[s.assistSheet, { bottom: insets.bottom + 16 }]}>
          <View style={s.sheetHead}>
            <View>
              <Text style={s.sheetTitle}>Snugglee Assist</Text>
              <Text style={s.assistSub}>
                Draft replies, rewrite, and summarize
              </Text>
            </View>
            <Pressable onPress={() => setAssistOpen(false)}>
              <X size={20} color={colors.text2} />
            </Pressable>
          </View>
          <View style={s.assistCard}>
            <Sparkles size={19} color={colors.goldSoft} />
            <View style={{ flex: 1 }}>
              <Text style={s.assistTitle}>Reply ideas</Text>
              <Button
                title="Suggest a reply"
                busy={assistBusy}
                onPress={() => void requestAssist("reply")}
              />
              <Button
                title="Rewrite my draft"
                busy={assistBusy}
                disabled={!text.trim()}
                onPress={() => void requestAssist("rewrite")}
              />
              <Button
                title="Summarize conversation"
                busy={assistBusy}
                onPress={() => void requestAssist("summarize")}
              />
              {assistResult ? (
                <>
                  <Notice text={assistResult} />
                  <Button
                    title="Use as draft"
                    onPress={() => {
                      setText(assistResult);
                      setAssistOpen(false);
                    }}
                  />
                </>
              ) : null}
              <Text style={s.assistText}>
                Local reply suggestions work without AI. When you request AI
                assistance, the recent conversation is sent to the configured
                provider. Review every suggestion before sending.
              </Text>
            </View>
          </View>
          <View style={s.assistCard}>
            <Languages size={19} color={colors.cyan} />
            <View style={{ flex: 1 }}>
              <Text style={s.assistTitle}>Translation target</Text>
              <Text style={s.assistText}>
                Choose the language you want cached translations in.
              </Text>
              <View style={s.langs}>
                {safeRNChild(
                  [
                    ["en", "English"],
                    ["tl", "Tagalog / Filipino"],
                    ["ar", "العربية"],
                    ["id", "Bahasa Indonesia"],
                    ["de", "Deutsch"],
                    ["hi", "हिन्दी"],
                  ].map(([code, label]) => (
                    <Pressable
                      key={code}
                      onPress={() => setTranslationLanguage(code)}
                      style={[s.lang, translationLanguage === code && s.langOn]}
                    >
                      <Text
                        style={[
                          s.langText,
                          translationLanguage === code && { color: "#151515" },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  )),
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
function MessageBubble({
  message,
  mine,
  mediaUrl,
  translation,
  onTranslate,
  avatarUrl,
  name,
  onProfile,
}: {
  message: DirectMessage;
  mine: boolean;
  mediaUrl?: string;
  translation?: string;
  onTranslate: () => void;
  avatarUrl?: string | null;
  name: string;
  onProfile: () => void;
}) {
  return (
    <View
      style={[
        s.bubbleWrap,
        {
          flexDirection: mine ? "row-reverse" : "row",
          alignItems: "flex-end",
          gap: 8,
        },
      ]}
    >
      <Pressable
        accessibilityLabel={"View " + name + " profile"}
        onPress={onProfile}
      >
        <Avatar name={name} uri={avatarUrl} size={30} />
      </Pressable>
      <View style={[s.bubble, mine ? s.mine : s.theirs]}>
        {message.body ? <Text style={s.body}>{message.body}</Text> : null}
        {translation ? (
          <View
            style={{
              marginTop: 7,
              paddingTop: 7,
              borderTopWidth: 1,
              borderTopColor: colors.borderSoft,
            }}
          >
            <Text
              style={{ color: colors.cyan, fontSize: 10, fontWeight: "900" }}
            >
              TRANSLATION
            </Text>
            <Text style={s.body}>{translation}</Text>
          </View>
        ) : null}
        {message.message_type === "image" && mediaUrl ? (
          <View style={{ width: 230 }}>
            <PhotoViewer uri={mediaUrl} />
          </View>
        ) : null}
        {message.message_type === "video" && mediaUrl ? (
          <View style={{ width: 240 }}>
            <MediaPlayer uri={mediaUrl} />
          </View>
        ) : null}
        {message.message_type === "audio" && mediaUrl ? (
          <AudioPlayer uri={mediaUrl} />
        ) : null}
        {message.media_url && !mediaUrl ? (
          <Notice
            error
            text="Media could not load. Reopen this conversation to retry."
          />
        ) : null}
        <View style={s.meta}>
          <Text style={s.metaText}>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
          {message.body ? (
            <Pressable onPress={onTranslate}>
              <Text style={s.translate}>Translate</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: 0 },
  header: {
    height: 58,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: colors.text, fontWeight: "900", fontSize: 15 },
  sub: { color: colors.text3, fontSize: 12, marginTop: 3 },
  messages: { padding: spacing.md, paddingBottom: 18, gap: 9 },
  empty: {
    alignSelf: "center",
    marginTop: 100,
    maxWidth: 310,
    alignItems: "center",
  },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: "900" },
  emptyText: {
    color: colors.text3,
    fontSize: 11.5,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 7,
  },
  bubbleWrap: { alignItems: "flex-start" },
  bubble: {
    maxWidth: "82%",
    borderRadius: 18,
    padding: 11,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  mine: { backgroundColor: "#24202E", borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  body: { color: colors.text, fontSize: 16, lineHeight: 23 },
  meta: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "flex-end",
    alignItems: "center",
    marginTop: 7,
  },
  metaText: { color: colors.text3, fontSize: 10 },
  translate: { color: colors.cyan, fontSize: 10, fontWeight: "900" },
  mediaImage: {
    width: 220,
    height: 180,
    borderRadius: 13,
    marginTop: 4,
    backgroundColor: colors.bgElevated,
  },
  mediaTile: {
    minWidth: 210,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    padding: 10,
    borderRadius: 13,
    backgroundColor: colors.white05,
  },
  mediaTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "900",
    maxWidth: 160,
  },
  mediaSub: { color: colors.text3, fontSize: 12, marginTop: 3 },
  suggestions: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 7,
    alignItems: "center",
  },
  smartLabel: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(169,149,211,.08)",
  },
  smartLabelText: { color: colors.primary2, fontSize: 10, fontWeight: "900" },
  suggestion: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 11,
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  suggestionText: { color: colors.text2, fontSize: 10 },
  composer: {
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-end",
  },
  attach: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
  },
  send: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.goldSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,.64)" },
  sheet: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 16,
    borderRadius: 24,
    backgroundColor: "#181A20",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  sheetHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: "900" },
  sheetRow: {
    minHeight: 68,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  sheetIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.white05,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetRowTitle: { color: colors.text, fontWeight: "900", fontSize: 12.5 },
  sheetRowSub: { color: colors.text3, fontSize: 9.5, marginTop: 3 },
  assistSheet: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 16,
    borderRadius: 24,
    backgroundColor: "#181A20",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  assistSub: { color: colors.text3, fontSize: 9, marginTop: 3 },
  assistCard: {
    marginTop: 10,
    padding: 13,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 10,
  },
  assistTitle: { color: colors.text, fontWeight: "900", fontSize: 12.5 },
  assistText: {
    color: colors.text3,
    fontSize: 9.5,
    lineHeight: 14,
    marginTop: 4,
  },
  langs: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 9 },
  lang: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  langOn: { backgroundColor: colors.goldSoft, borderColor: colors.goldSoft },
  langText: { color: colors.text2, fontSize: 8.5, fontWeight: "800" },
});
