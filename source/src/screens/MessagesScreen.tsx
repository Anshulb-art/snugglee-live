import { useThemeStyles, type AppPalette, useAppTheme } from "../theme/appearance";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  Bell,
  FileAudio,
  Gift,
  Image as Photo,
  Mic,
  Plus,
  Search,
  Heart,
  ChevronRight,
  Shield,
  Video,
  X,
} from "../components/VoiceIcons";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { PipSticker } from "../components/PipSticker";
import { readSticker } from "../components/stickerText";
import { Avatar } from "../components/Avatar";
import { AIContactRow, useAIContacts } from "../friend/FriendContacts";
import { useAuth } from "../context/AuthContext";
import { type InboxConversation, listInbox } from "../services/messaging";
import { OnlineDot } from "../components/OnlineDot";
import { OfficialTag, isOfficialIdentity } from "../components/OfficialTag";
import { useOnlineUsers } from "../hooks/useOnlineUsers";
import { supabase } from "../services/supabase";

const filters = ["All", "Friends", "Other chats", "Unread"] as const;
type Filter = (typeof filters)[number];
type Team = { title: string; body: string; created_at: string; unread: number };
const mediaIcons = { image: Photo, video: Video, voice: Mic, audio: FileAudio, gift: Gift };
const accent = "#FF8066";

function normalize(value: string) {
  return value
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function formatTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const today = new Date();
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const ago = Math.floor((day(today) - day(date)) / 86400000);
  if (ago === 0) return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (ago === 1) return "Yesterday";
  if (ago > 1 && ago < 7) return date.toLocaleDateString(undefined, { weekday: "short" });
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === today.getFullYear() ? undefined : "2-digit",
  });
}

function Count({ n }: { n: number }) {
  const s = useThemeStyles(buildStyles);

  return n > 0 ? (
    <View style={s.badge}>
      <Text style={s.badgeText}>{n > 99 ? "99+" : n}</Text>
    </View>
  ) : null;
}

export function MessagesScreen() {
  const { session } = useAuth();
  const user = session?.user.id;
  // A changed identity gets a fresh list and search state, even during loading.
  return user ? <Inbox key={user} user={user} /> : null;
}

function Inbox({ user }: { user: string }) {
  const { colors: palette, dark } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const insets = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [items, setItems] = useState<InboxConversation[]>([]);
  const [team, setTeam] = useState<Team | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const list = useRef<FlatList<InboxConversation>>(null);
  const online = useOnlineUsers(items.map((x) => x.peer.id));

  const load = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const [inbox, notices] = await Promise.all([
        listInbox(user),
        supabase
          .from("notifications")
          .select("title,body,created_at,read_at")
          .eq("user_id", user)
          .neq("type", "direct_message")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      if (seq !== generation.current) return;
      setItems(inbox);
      if (!notices.error) {
        const rows = notices.data ?? [];
        setTeam(rows.length ? { ...rows[0], unread: rows.filter((row) => !row.read_at).length } : null);
      }
      setFailed(!!notices.error);
    } catch {
      if (seq === generation.current) setFailed(true);
    } finally {
      if (seq === generation.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void load();
      let pending: ReturnType<typeof setTimeout> | undefined;
      let active = true;
      const channel = supabase
        .channel("inbox:" + user)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: "user_id=eq." + user,
          },
          () => {
            if (!active || pending) return;
            pending = setTimeout(() => {
              pending = undefined;
              if (active) void load();
            }, 500);
          },
        )
        .subscribe();
      return () => {
        active = false;
        generation.current++;
        clearTimeout(pending);
        void supabase.removeChannel(channel);
      };
    }, [user, load]),
  );

  const refresh = () => {
    setRefreshing(true);
    void load();
  };
  const compose = () => nav.navigate("NewMessage");
  const top = () => list.current?.scrollToOffset({ offset: 0, animated: false });
  const term = normalize(query).replace(/^[@#]/, "");
  const matches = (...parts: string[]) => !term || parts.some((p) => normalize(p).includes(term));
  const { saved } = useAIContacts(user);
  const contacts = filter === "Friends" || (filter === "All" && term)
    ? saved.filter((friend) => matches(friend, friend + " AI friend"))
    : [];
  const shown = items.filter((item) => {
    if (filter === "Friends" && !item.isFriend) return false;
    if (filter === "Other chats" && item.isFriend) return false;
    if (filter === "Unread" && !item.unread) return false;
    const { display_name, username, public_id } = item.peer;
    return matches(display_name, username, String(public_id), item.lastMessage);
  });
  const showTeam =
    filter !== "Other chats" &&
    (filter !== "Unread" || !!team?.unread) &&
    matches("Snugglee Team", team?.title || "", team?.body || "");
  const teamPreview =
    [team?.title, team?.body].filter(Boolean).join(" · ") || "Account updates and announcements";
  const hasUnread = items.some((x) => x.unread) || !!team?.unread;
  const empty = term
    ? "No matching chats"
    : filter === "Unread"
      ? "You’re all caught up"
      : filter === "Other chats"
        ? "No other chats"
        : filter === "Friends"
          ? "No chats with friends yet"
          : "Start a conversation";
  const reset = () => {
    setFilter("All");
    setQuery("");
    top();
  };

  function renderConversation({ item }: { item: InboxConversation }) {
    const { peer, unread, unreadCount, lastMessage, lastMessageAt } = item;
    const Attachment = item.lastMedia && mediaIcons[item.lastMedia];
    const pip = !item.lastMedia ? readSticker(lastMessage) : undefined;
    const preview = pip ? pip.label + " · Pip sticker" : lastMessage;
    const isOnline = online.has(peer.id);
    const name = peer.display_name || peer.username;
    return (
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"View " + name + "’s profile"}
          style={({ pressed }) => [s.portrait, pressed && s.pressed]}
          onPress={() => nav.navigate("MemberProfile", { userId: peer.id })}
        >
          <Avatar name={name} uri={peer.avatar_url} size={49} verified={peer.verified} />
          <OnlineDot online={isOnline} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            name,
            isOfficialIdentity(peer) ? "Official" : "",
            isOnline ? "Online" : "",
            unread ? unreadCount + " unread" : "",
            preview,
            formatTime(lastMessageAt),
          ]
            .filter(Boolean)
            .join(", ")}
          style={({ pressed }) => [s.copy, pressed && s.pressed]}
          onPress={() =>
            nav.navigate("Conversation", {
              conversationId: item.id,
              title: name,
              peerId: peer.id,
            })
          }
        >
          <View style={s.line}>
            <Text style={s.name} numberOfLines={1}>
              {name}
            </Text>
            {isOfficialIdentity(peer) && <OfficialTag compact />}
            <Text style={[s.time, unread && s.now]}>{formatTime(lastMessageAt)}</Text>
          </View>
          <View style={s.line}>
            {pip ? <PipSticker mood={pip.id} size={27} animate={false} /> : null}
            {Attachment ? <Attachment color={unread ? accent : palette.muted} size={18} /> : null}
            <Text style={[s.preview, unread && s.bold]} numberOfLines={1}>
              {preview}
            </Text>
            <Count n={unreadCount} />
          </View>
          {term ? (
            <Text style={s.identity} numberOfLines={1}>
              @{peer.username} · ID {peer.public_id}
            </Text>
          ) : null}
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[s.root, { paddingTop: insets.top + 10 }]}>
      <StatusBar style={dark ? "light":"dark"} />
      <View style={s.head}>
        <Text style={s.title} accessibilityRole="header">
          Messages
        </Text>
        <Pressable
          accessibilityLabel="New message"
          accessibilityRole="button"
          onPress={compose}
          style={({ pressed }) => [s.compose, pressed && s.pressed]}
        >
          <Plus size={19} color="#2A140F" strokeWidth={2.6} />
          <Text style={s.composeText}>New</Text>
        </Pressable>
      </View>
      <View style={s.search}>
        <Search size={22} color={palette.muted} />
        <TextInput
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            top();
          }}
          style={s.input}
          placeholder="Search chats, names or IDs"
          placeholderTextColor={palette.muted}
          accessibilityLabel="Search conversations"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardAppearance={dark ? "dark" : "light"}
          returnKeyType="search"
          maxLength={100}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => {
              setQuery("");
              top();
            }}
            style={s.clear}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <X size={19} color={palette.text} />
          </Pressable>
        ) : null}
      </View>
      <View style={s.tabs}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.filters}
        >
          {filters.map((label) => (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: filter === label }}
              style={[s.tab, label === filter && s.selected]}
              onPress={() => {
                setFilter(label);
                top();
              }}
            >
              <Text style={[s.tabText, label === filter && s.active]}>{label}</Text>
              {label === "Unread" && hasUnread ? <View style={s.dot} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        ref={list}
        data={shown}
        renderItem={renderConversation}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 92 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={accent} colors={[accent]} />
        }
        ListHeaderComponent={
          <>
            {!term && filter === "All" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="AI friend, private on-device chat"
                onPress={() => nav.navigate("PrivateFriend")}
                style={({ pressed }) => [s.friend, pressed && s.pressed]}
              >
                <LinearGradient colors={["#524067", "#372744"]} style={s.friendMark}>
                  <Heart size={24} color="#FFAC95" accent="#FFE5C8" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>AI friend</Text>
                  <Text style={[s.preview, { flex: 0 }]}>Talk privately on this device</Text>
                </View>
                <ChevronRight size={20} color={palette.muted} />
              </Pressable>
            )}
            {contacts.map((friend) => (
              <AIContactRow
                key={friend}
                owner={user}
                friend={friend}
                onOpen={() => nav.navigate("PrivateFriend", { friend })}
              />
            ))}
            {failed && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry inbox"
                onPress={refresh}
                style={s.retry}
              >
                <Text style={s.link}>Some updates couldn’t load. Tap to retry.</Text>
              </Pressable>
            )}
            {showTeam && (
              <Pressable
                accessibilityRole="button"
                onPress={() => nav.navigate("Notifications")}
                accessibilityLabel={"Snugglee Team, " + (team?.unread || 0) + " unread. " + teamPreview}
                style={({ pressed }) => [s.row, pressed && s.pressed]}
              >
                <LinearGradient
                  colors={["#FFD5AA", "#FF896E"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0.9, y: 1 }}
                  style={s.teamAvatar}
                >
                  <Bell size={29} color="#44241C" accent="#754332" />
                </LinearGradient>
                <View style={s.copy}>
                  <View style={s.line}>
                    <Text style={s.name} numberOfLines={1}>
                      Snugglee Team
                    </Text>
                    <Shield size={17} color={palette.accent} />
                    <Text style={[s.time, !!team?.unread && s.now]}>{formatTime(team?.created_at)}</Text>
                  </View>
                  <View style={s.line}>
                    <Text style={[s.preview, !!team?.unread && s.bold]} numberOfLines={1}>
                      {teamPreview}
                    </Text>
                    <Count n={team?.unread ?? 0} />
                  </View>
                </View>
              </Pressable>
            )}
          </>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={s.spinner} color={accent} />
          ) : failed || contacts.length > 0 || (showTeam && (!!term || filter === "Unread")) ? null : (
            <View style={s.empty}>
              <PipSticker mood={term ? "shy" : filter === "Unread" ? "clap" : "hello"} size={94} animate={false} />
              <Text style={s.emptyTitle}>{empty}</Text>
              <Pressable
                accessibilityRole="button"
                style={s.retry}
                onPress={term || filter === "Unread" ? reset : compose}
              >
                <Text style={s.link}>{term || filter === "Unread" ? "Show all chats" : "New message"}</Text>
              </Pressable>
            </View>
          )
        }
      />
    </View>
  );
}

const buildStyles = ({ colors: palette }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  head: {
    marginHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { flexShrink: 1, color: palette.text, fontSize: 32, fontWeight: "800", letterSpacing: -1 },
  friend: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, marginBottom: 4,
    padding: 12, borderRadius: 20, backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line },
  friendMark: { width: 43, height: 43, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  compose: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 22,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    backgroundColor: accent,
  },
  composeText: { color: "#2A140F", fontSize: 15, fontWeight: "800" },
  search: {
    marginHorizontal: 18,
    marginTop: 16,
    minHeight: 48,
    borderRadius: 16,
    borderColor: palette.line,
    borderWidth: 1,
    backgroundColor: palette.raised,
    paddingLeft: 14,
    gap: 9,
    flexDirection: "row",
    alignItems: "center",
  },
  input: { flex: 1, minHeight: 46, paddingVertical: 8, paddingRight: 8, color: palette.text, fontSize: 16 },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tabs: { marginTop: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  filters: { flexGrow: 1, paddingHorizontal: 18, gap: 19, justifyContent: "space-between" },
  tab: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 47,
    minWidth: 38,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  selected: { borderBottomColor: accent },
  tabText: { fontWeight: "600", color: palette.muted, fontSize: 15 },
  active: { color: palette.text, fontWeight: "800" },
  dot: { height: 6, width: 6, borderRadius: 3, backgroundColor: accent },
  row: { flexDirection: "row", alignItems: "center", gap: 13 },
  portrait: { width: 55, position: "relative", alignItems: "center" },
  pressed: { opacity: 0.65 },
  teamAvatar: { width: 55, height: 55, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  copy: {
    flex: 1,
    minHeight: 84,
    justifyContent: "center",
    gap: 5,
    paddingVertical: 14,
    borderBottomColor: palette.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { color: palette.text, fontWeight: "700", fontSize: 17, letterSpacing: -0.25, flexShrink: 1 },
  time: { color: palette.muted, fontSize: 12, marginLeft: "auto", fontVariant: ["tabular-nums"] },
  now: { color: palette.accent, fontWeight: "600" },
  preview: { color: palette.muted, flex: 1, fontSize: 15, lineHeight: 21 },
  bold: { color: palette.text, fontWeight: "600" },
  identity: { color: palette.muted, fontSize: 13 },
  badge: {
    backgroundColor: accent,
    height: 22,
    minWidth: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#2A140F", fontSize: 12, fontWeight: "800" },
  spinner: { marginTop: 40 },
  empty: { alignItems: "center", marginTop: 46, gap: 10 },
  emptyTitle: { color: palette.text, fontSize: 18, textAlign: "center", fontWeight: "700" },
  retry: { minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  link: { color: palette.accent, fontWeight: "700", fontSize: 15, textAlign: "center" },
});
