import { useSafeAreaInsets } from "react-native-safe-area-context";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  Image as ImageIcon,
  Languages,
  Mic2,
  Plus,
  Search,
  Sparkles,
  Video,
} from "lucide-react-native";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Avatar } from "../components/Avatar";
import { useAuth } from "../context/AuthContext";
import { InboxConversation, listInbox } from "../services/messaging";
import { clean } from "../theme/clean";
import { safeRNChild } from "../components/SafeRNChild";
import { OnlineDot } from "../components/OnlineDot";
import { OfficialTag, isOfficialIdentity } from "../components/OfficialTag";
import { useOnlineUsers } from "../hooks/useOnlineUsers";
import { supabase } from "../services/supabase";
export function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { session } = useAuth();
  const [items, setItems] = useState<InboxConversation[]>([]);
  const [team, setTeam] = useState<{
    title: string;
    body: string;
    created_at: string;
    unread: number;
  } | null>(null);
  const [tab, setTab] = useState<"friends" | "other">("friends");
  const shown = items.filter((item) =>
    tab === "friends" ? item.isFriend : !item.isFriend,
  );
  const online = useOnlineUsers(items.map((x) => x.peer.id));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!session?.user) return;
    try {
      setError("");
      const [inbox, notices] = await Promise.all([
        listInbox(session.user.id),
        supabase
          .from("notifications")
          .select("title,body,created_at,read_at")
          .eq("user_id", session.user.id)
          .neq("type", "direct_message")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      setItems(inbox);
      if (!notices.error) {
        const rows = notices.data ?? [];
        setTeam(
          rows.length
            ? {
                title: rows[0].title,
                body: rows[0].body,
                created_at: rows[0].created_at,
                unread: rows.filter((x) => !x.read_at).length,
              }
            : null,
        );
      }
    } catch (e: any) {
      setError(e?.message ?? "Could not load messages.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session?.user?.id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    void load();
  };
  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={[s.content, { paddingTop: insets.top + 16 }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={clean.purple}
        />
      }
    >
      <StatusBar style="dark" />
      <View style={s.head}>
        <View>
          <Text style={s.title}>Messages</Text>
          <Text style={s.sub}>Private conversations and media.</Text>
        </View>
        <View style={s.headActions}>
          <Pressable onPress={() => nav.navigate("NewMessage")} style={s.icon}>
            <Search size={19} color={clean.text} />
          </Pressable>
          <Pressable onPress={() => nav.navigate("NewMessage")} style={s.new}>
            <Plus size={17} color="#fff" />
          </Pressable>
        </View>
      </View>
      <View style={s.smartStrip}>
        <Capability
          icon={<ImageIcon size={17} color={clean.purple} />}
          title="Photos"
        />
        <Capability
          icon={<Video size={17} color={clean.pink} />}
          title="Video"
        />
        <Capability
          icon={<Mic2 size={17} color={clean.green} />}
          title="Audio"
        />
        <Capability
          icon={<Languages size={17} color={clean.cyan} />}
          title="Translate"
        />
        <Capability
          icon={<Sparkles size={17} color={clean.gold} />}
          title="AI assist"
        />
      </View>
      <View style={s.tabs}>
        <Pressable onPress={() => setTab("friends")}>
          <Text style={tab === "friends" ? s.tabOn : s.tab}>Friends</Text>
        </Pressable>
        <Pressable onPress={() => setTab("other")}>
          <Text style={tab === "other" ? s.tabOn : s.tab}>Other chats</Text>
        </Pressable>
      </View>
      {tab === "friends" ? (
        <Pressable
          onPress={() => nav.navigate("Notifications")}
          style={[s.row, s.teamRow]}
        >
          <LinearGradient colors={["#12B8FF", "#1769E0"]} style={s.teamAvatar}>
            <Text style={s.teamMark}>S</Text>
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <View style={s.nameRow}>
              <Text style={s.teamName}>Snugglee Team</Text>
              <Text style={s.time}>{formatTime(team?.created_at ?? null)}</Text>
            </View>
            <Text
              style={[s.preview, team?.unread ? s.previewUnread : null]}
              numberOfLines={1}
            >
              {team
                ? team.title
                : "Official rewards, roles, safety and update messages"}
            </Text>
            <Text style={s.idLine} numberOfLines={1}>
              {team?.body ??
                "This official system conversation is always available."}
            </Text>
          </View>
          {team?.unread ? (
            <View style={s.unreadBadge}>
              <Text style={s.unreadText}>
                {team.unread > 99 ? "99+" : team.unread}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {safeRNChild(
        loading ? (
          <View style={s.center}>
            <ActivityIndicator color={clean.purple} />
          </View>
        ) : error ? (
          <Empty
            title="Inbox unavailable"
            text={error}
            action="Try again"
            onPress={refresh}
          />
        ) : shown.length === 0 && tab === "other" ? (
          <Empty
            title="Your inbox is ready"
            text="Start a conversation. Your friends appear here. Existing conversations with other people are under Other chats."
            action="New message"
            onPress={() => nav.navigate("NewMessage")}
          />
        ) : shown.length ? (
          shown.map((item) => (
            <Pressable
              key={item.id}
              onPress={() =>
                nav.navigate("Conversation", {
                  conversationId: item.id,
                  title: item.peer.display_name,
                  peerId: item.peer.id,
                })
              }
              style={s.row}
            >
              <Pressable
                onPress={() =>
                  nav.navigate("MemberProfile", { userId: item.peer.id })
                }
                accessibilityLabel="View profile"
                style={{ position: "relative" }}
              >
                <Avatar
                  name={item.peer.display_name}
                  uri={item.peer.avatar_url}
                  size={54}
                  verified={item.peer.verified}
                />
                <OnlineDot online={online.has(item.peer.id)} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <View style={s.nameRow}>
                  <Text style={s.name}>{item.peer.display_name}</Text>
                  {isOfficialIdentity(item.peer) ? <OfficialTag compact /> : null}
                  <Text style={s.time}>{formatTime(item.lastMessageAt)}</Text>
                </View>
                <Text
                  style={[s.preview, item.unread && s.previewUnread]}
                  numberOfLines={1}
                >
                  {item.lastMessage}
                </Text>
                <Text style={s.idLine}>
                  @{item.peer.username} · ID {item.peer.public_id}
                  {online.has(item.peer.id) ? " · Online" : ""}
                </Text>
              </View>
              {safeRNChild(
                item.unread ? (
                  <View style={s.unreadBadge}>
                    <Text style={s.unreadText}>
                      {item.unreadCount > 99 ? "99+" : item.unreadCount}
                    </Text>
                  </View>
                ) : null,
              )}
            </Pressable>
          ))
        ) : null,
      )}
      <View style={{ height: 90 }} />
    </ScrollView>
  );
}
function Capability({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <View style={s.cap}>
      <View style={s.capIcon}>{safeRNChild(icon)}</View>
      <Text style={s.capText}>{title}</Text>
    </View>
  );
}
function Empty({
  title,
  text,
  action,
  onPress,
}: {
  title: string;
  text: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyEmoji}>💬</Text>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyText}>{text}</Text>
      <Pressable onPress={onPress} style={s.emptyAction}>
        <Text style={s.emptyActionText}>{action}</Text>
      </Pressable>
    </View>
  );
}
function formatTime(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: clean.bg },
  content: { paddingHorizontal: 17, paddingTop: 53, paddingBottom: 30 },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    color: clean.text,
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -0.8,
  },
  sub: { color: clean.text3, fontSize: 11.5, marginTop: 4 },
  headActions: { flexDirection: "row", gap: 8 },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: clean.card,
    borderWidth: 1,
    borderColor: clean.line,
    alignItems: "center",
    justifyContent: "center",
  },
  new: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: clean.purple,
    alignItems: "center",
    justifyContent: "center",
  },
  smartStrip: { flexDirection: "row", gap: 7, marginTop: 19, backgroundColor:clean.card, borderWidth:1, borderColor:clean.line, borderRadius:22, paddingHorizontal:9, paddingVertical:12, shadowColor:'#2B1D55', shadowOpacity:.04, shadowRadius:10, shadowOffset:{width:0,height:4}, elevation:1 },
  cap: { flex: 1, alignItems: "center", gap: 6 },
  capIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: clean.cardSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  capText: { fontSize: 8.5, color: clean.text3, fontWeight: "800" },
  tabs: {
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 25,
    marginTop: 16,
  },
  tabOn: {
    height: 50,
    textAlignVertical: "center",
    fontSize: 12,
    fontWeight: "900",
    color: clean.purple,
    borderBottomWidth: 2,
    borderBottomColor: clean.purple,
  },
  tab: { fontSize: 12, fontWeight: "800", color: clean.text3 },
  center: { height: 180, alignItems: "center", justifyContent: "center" },
  row: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderWidth: 1,
    borderColor: clean.line,
    borderRadius: 20,
    backgroundColor: clean.card,
    paddingHorizontal: 11,
    marginTop: 8,
  },
  teamRow: {
    backgroundColor: "#F7F3FF",
    marginTop: 8,
    borderRadius: 18,
    paddingHorizontal: 10,
  },
  teamAvatar: {
    width: 54,
    height: 54,
    borderRadius: 19,
    backgroundColor: clean.purple,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#E9E0FF",
  },
  teamMark: { color: "#fff", fontSize: 23, fontWeight: "900" },
  teamName: { color: "#1769E0", fontSize: 13.5, fontWeight: "900" },
  nameRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  name: { color: clean.text, fontSize: 13.5, fontWeight: "900" },
  time: { color: clean.text3, fontSize: 9 },
  preview: { color: clean.text3, fontSize: 11.5, marginTop: 4 },
  previewUnread: { color: clean.text2, fontWeight: "800" },
  idLine: { color: clean.text3, fontSize: 8.5, marginTop: 3 },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: { color: "#fff", fontSize: 10, fontWeight: "900" },
  empty: {
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  emptyEmoji: { fontSize: 44 },
  emptyTitle: {
    color: clean.text,
    fontSize: 17,
    fontWeight: "900",
    marginTop: 10,
  },
  emptyText: {
    color: clean.text3,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 6,
  },
  emptyAction: {
    height: 40,
    borderRadius: 20,
    backgroundColor: clean.purple,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  emptyActionText: { color: "#fff", fontSize: 11, fontWeight: "900" },
});
