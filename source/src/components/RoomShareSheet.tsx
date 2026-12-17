import { Users } from "./VoiceIcons";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import Svg, { Path, Rect } from "react-native-svg";
import qrcode from "qrcode-generator";
import {
  ArrowLeft,
  Check,
  Copy,
  Hash,
  MessageCircle,
  QrCode,
  Share2,
  X,
  ChartNoAxesCombined,
} from "lucide-react-native";
import { roomLink, shareMessage } from "../services/roomLinks";
import { roomShare, ShareRecipient, ShareRoom } from "../services/roomSharing";
import { Avatar } from "./Avatar";

export function RoomQRCode({ value }: { value: string }) {
  const matrix = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(value);
    q.make();
    const n = q.getModuleCount();
    let path = "";
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++)
        if (q.isDark(row, col)) path += `M${col + 4} ${row + 4}h1v1h-1z`;
    return { n: n + 8, path };
  }, [value]);
  return (
    <Svg
      accessibilityLabel="Room join QR code"
      width={224}
      height={224}
      viewBox={`0 0 ${matrix.n} ${matrix.n}`}
    >
      <Rect width={matrix.n} height={matrix.n} fill="#fff" />
      <Path d={matrix.path} fill="#111820" />
    </Svg>
  );
}

export function RoomShareMetrics({ roomId }: { roomId: string | null }) {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setData(null);
    setError("");
    void roomShare(roomId, "analytics")
      .then((v) => {
        if (current) setData(v);
      })
      .catch(() => {
        if (current) setError("Could not load sharing analytics.");
      });
    return () => {
      current = false;
    };
  }, [roomId, retry]);
  const metrics: [string, string][] = [
    ["shares", "Room shares"],
    ["linkOpens", "Share link opens"],
    ["joins", "Joins from share"],
    ["uniqueJoiners", "Unique joiners"],
    ["invites", "Invitations sent"],
  ];
  return (
    <View style={s.metrics}>
      <Text style={s.heading}>Sharing performance</Text>
      <Text style={s.muted}>Last 30 days</Text>
      {error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      ) : !data ? (
        <ActivityIndicator />
      ) : (
        <>
          {metrics.map(([key, title]) => (
            <View key={key} style={s.metric}>
              <Text style={s.body}>{title}</Text>
              <Text style={s.name}>
                {Number(data[key] || 0).toLocaleString()}
              </Text>
            </View>
          ))}
          <View style={s.metric}>
            <Text style={s.body}>Invite conversion</Text>
            <Text style={s.name}>
              {data.invites
                ? Math.round((100 * data.inviteJoins) / data.invites)
                : 0}
              %
            </Text>
          </View>
          <Text style={s.muted}>
            Shares count completed copy/share actions. Opens include app and
            browser visits. Joins are confirmed by the server.
          </Text>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => setRetry((v) => v + 1)}
        style={s.action}
      >
        <Text style={s.body}>Refresh analytics</Text>
      </Pressable>
    </View>
  );
}

export function RoomShareSheet({
  roomId,
  visible,
  onClose,
}: {
  roomId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [room, setRoom] = useState<ShareRoom | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [page, setPage] = useState<
      "share" | "invite" | "message" | "qr" | "analytics"
    >("share"),
    [people, setPeople] = useState<ShareRecipient[]>([]),
    [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState(""),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0),
    [peopleRetry, setPeopleRetry] = useState(0);
  const locked = useRef(false),
    generation = useRef(0);
  useEffect(() => {
    if (!visible) return;
    const gen = ++generation.current;
    setPage("share");
    setSelected([]);
    setSearch("");
    setNotice("");
    setError("");
    setRoom(null);
    setLoading(true);
    void roomShare<ShareRoom>(roomId, "details")
      .then((v) => {
        if (gen === generation.current) setRoom(v);
      })
      .catch((e) => {
        if (gen === generation.current) setError(e.message);
      })
      .finally(() => {
        if (gen === generation.current) setLoading(false);
      });
    return () => {
      generation.current++;
    };
  }, [roomId, visible, retry]);
  useEffect(() => {
    if (!visible || !["invite", "message"].includes(page)) return;
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      void roomShare<ShareRecipient[]>(roomId, "recipients", { search })
        .then((v) => {
          if (active)
            setPeople(page === "message" ? v.filter((p) => p.friend) : v);
        })
        .catch(() => {
          if (active) setError("Could not load your people. Try again.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, page, search, roomId, peopleRetry]);
  const record = useCallback(
    (channel: string) => {
      void roomShare(roomId, "record", {
        channel,
        requestKey: Crypto.randomUUID(),
      }).catch(() => {});
    },
    [roomId],
  );
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e: any) {
      setError(e.message || "Please try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const result = await roomShare(roomId, "invite", {
        recipients: selected,
        mode: page === "message" ? "message" : "invite",
      });
      const failed = result.results.filter(
        (r: any) => !["sent", "already_sent"].includes(r.status),
      );
      setSelected(failed.map((r: any) => r.userId));
      setNotice(
        `${result.sent} ${page === "message" ? "message" : "invitation"}${result.sent === 1 ? "" : "s"} sent.${result.results.some((r: any) => r.status === "already_sent") ? " Existing invitations were kept." : ""}`,
      );
      if (failed.length)
        setError(
          `${failed.length} could not be sent. Some recipients may be unavailable or the hourly limit was reached.`,
        );
    });
  const action = (
    title: string,
    Icon: any,
    onPress: () => void,
    sub?: string,
  ) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [s.action, pressed && s.pressed]}
    >
      <View style={s.actionIcon}>
        <Icon size={20} color="#D9BC7A" />
      </View>
      <View style={s.grow}>
        <Text style={s.body}>{title}</Text>
        {sub ? <Text style={s.muted}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={s.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close room sharing"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            s.sheet,
            { paddingBottom: Math.max(insets.bottom, 16), maxHeight: "92%" },
          ]}
        >
          <View style={s.handle} />
          <View style={s.header}>
            {page !== "share" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to share options"
                onPress={() => {
                  setPage("share");
                  setError("");
                  setNotice("");
                }}
                style={s.close}
              >
                <ArrowLeft color="#F2F3F1" size={21} />
              </Pressable>
            ) : null}
            <Text style={[s.heading, s.grow]}>
              {page === "qr"
                ? "Scan to join"
                : page === "invite"
                  ? "Invite friends"
                  : page === "message"
                    ? "Send in Snugglee"
                    : page === "analytics"
                      ? "Room analytics"
                      : "Share this room"}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close share sheet"
              onPress={onClose}
              style={s.close}
            >
              <X size={21} color="#F2F3F1" />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            {room && ["share", "qr"].includes(page) ? (
              <View style={s.room}>
                {room.coverUrl ? (
                  <Image source={{ uri: room.coverUrl }} style={s.cover} />
                ) : (
                  <View style={[s.cover, s.coverFallback]}>
                    <Users size={27} color="#D9BC7A" />
                  </View>
                )}
                <View style={s.grow}>
                  <Text numberOfLines={2} style={s.name}>
                    {room.name}
                  </Text>
                  <Text numberOfLines={1} style={s.muted}>
                    Hosted by {room.hostName}
                  </Text>
                  <Text selectable style={s.muted}>
                    Room ID {room.publicId}
                  </Text>
                  <Text style={s.status}>
                    {room.live ? "● Live now" : "Offline"}
                    {room.private ? " · Private" : ""}
                  </Text>
                </View>
              </View>
            ) : null}
            {loading ? (
              <ActivityIndicator color="#D9BC7A" style={{ margin: 20 }} />
            ) : null}
            {page === "share" && room ? (
              <>
                <Text selectable style={s.link}>
                  {roomLink(room.publicId)}
                </Text>
                {room.private ? (
                  <Text style={s.muted}>
                    Invitations are for the selected account. A copied link does
                    not unlock this private room.
                  </Text>
                ) : null}
                {action(
                  "Copy Link",
                  Copy,
                  () =>
                    void run(async () => {
                      await Clipboard.setStringAsync(roomLink(room.publicId));
                      setNotice("Room link copied.");
                      record("copy");
                    }),
                )}
                {action(
                  "Share",
                  Share2,
                  () =>
                    void run(async () => {
                      const result = await Share.share({
                        title: `${room.name} · Snugglee Live`,
                        message: shareMessage(room),
                      });
                      if (result.action === Share.sharedAction)
                        record("native");
                    }),
                  "Send through your favourite app",
                )}
                {action(
                  "Invite Friends",
                  Users,
                  () => {
                    setSelected([]);
                    setPage("invite");
                  },
                  "Friends and people you follow",
                )}
                {action(
                  "Send in Snugglee",
                  MessageCircle,
                  () => {
                    setSelected([]);
                    setPage("message");
                  },
                  "Share in a friend’s conversation",
                )}
                {action(
                  "Copy Room ID",
                  Hash,
                  () =>
                    void run(async () => {
                      await Clipboard.setStringAsync(room.publicId);
                      setNotice("Room ID copied.");
                      record("id");
                    }),
                )}
                {action("QR Code", QrCode, () => {
                  setPage("qr");
                  record("qr");
                })}
                {room.canViewAnalytics
                  ? action("Sharing analytics", ChartNoAxesCombined, () =>
                      setPage("analytics"),
                    )
                  : null}
              </>
            ) : null}
            {page === "qr" && room ? (
              <View style={s.qr}>
                <RoomQRCode value={roomLink(room.publicId)} />
                <Text style={s.body}>Scan to join this room on Snugglee</Text>
                <Text selectable style={s.link}>
                  {roomLink(room.publicId)}
                </Text>
              </View>
            ) : null}
            {page === "analytics" ? <RoomShareMetrics roomId={roomId} /> : null}
            {["invite", "message"].includes(page) ? (
              <>
                <TextInput
                  accessibilityLabel="Search friends or following"
                  placeholder="Search name or Snugglee ID"
                  placeholderTextColor="#909CA5"
                  value={search}
                  onChangeText={setSearch}
                  style={s.search}
                />
                <Text style={s.muted}>
                  {selected.length}/20 selected ·{" "}
                  {page === "message" ? "Friends" : "Friends & following"}
                </Text>
                {!loading && people.length === 0 ? (
                  <Text style={s.empty}>
                    No matching people.{" "}
                    {page === "message"
                      ? "Accept a friend request to share in a conversation."
                      : "Follow someone or add friends to invite them."}
                  </Text>
                ) : null}
                {people.map((p) => {
                  const checked = selected.includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Select ${p.display_name}`}
                      accessibilityState={{ checked }}
                      onPress={() =>
                        setSelected((v) =>
                          checked
                            ? v.filter((id) => id !== p.id)
                            : v.length < 20
                              ? [...v, p.id]
                              : v,
                        )
                      }
                      style={s.person}
                    >
                      <Avatar
                        uri={p.avatar_url}
                        name={p.display_name}
                        size={42}
                      />
                      <View style={s.grow}>
                        <Text style={s.body}>{p.display_name}</Text>
                        <Text style={s.muted}>
                          {p.friend ? "Friend" : "Following"} · {p.public_id}
                        </Text>
                      </View>
                      <View style={[s.checkbox, checked && s.checked]}>
                        {checked ? <Check size={16} color="#152027" /> : null}
                      </View>
                    </Pressable>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    page === "message" ? "Send room messages" : "Send Invite"
                  }
                  disabled={!selected.length || busy}
                  onPress={() => void send()}
                  style={[
                    s.send,
                    (!selected.length || busy) && { opacity: 0.45 },
                  ]}
                >
                  <Text style={s.sendText}>
                    {busy
                      ? "Sending…"
                      : page === "message"
                        ? "Send room messages"
                        : "Send Invite"}
                  </Text>
                </Pressable>
              </>
            ) : null}
            {error ? (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            ) : null}
            {notice ? (
              <Text accessibilityLiveRegion="polite" style={s.success}>
                {notice}
              </Text>
            ) : null}
            {error && !room
              ? action("Try again", Share2, () => setRetry((v) => v + 1))
              : error && ["invite", "message"].includes(page)
                ? action("Retry loading friends", Users, () =>
                    setPeopleRetry((v) => v + 1),
                  )
                : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#030709A8",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#172128",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#536068",
    alignSelf: "center",
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 8,
  },
  heading: { fontSize: 21, fontWeight: "700", color: "#F4F2EB" },
  grow: { flex: 1, minWidth: 0 },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: 22, paddingBottom: 12, gap: 8 },
  room: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    paddingVertical: 14,
  },
  cover: { width: 70, height: 70, borderRadius: 18 },
  coverFallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2B393E",
  },
  name: { fontSize: 17, fontWeight: "700", color: "#F4F2EB" },
  body: { fontSize: 15, fontWeight: "500", color: "#F0F2EF" },
  muted: { fontSize: 12, color: "#AAB7BE", lineHeight: 18 },
  status: { fontSize: 12, color: "#8ED4B4", marginTop: 4 },
  link: { fontSize: 12, color: "#D9BC7A", lineHeight: 18, paddingVertical: 8 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#344149",
  },
  actionIcon: { width: 32, alignItems: "center" },
  pressed: { backgroundColor: "#243139" },
  qr: { alignItems: "center", gap: 16, paddingVertical: 16 },
  search: {
    backgroundColor: "#243139",
    borderRadius: 12,
    color: "#FFF",
    padding: 14,
    fontSize: 15,
    minHeight: 48,
  },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 68,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#768790",
    alignItems: "center",
    justifyContent: "center",
  },
  checked: { backgroundColor: "#D9BC7A", borderColor: "#D9BC7A" },
  send: {
    backgroundColor: "#D9BC7A",
    borderRadius: 14,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  sendText: { fontWeight: "700", color: "#152027", fontSize: 15 },
  error: {
    fontSize: 13,
    lineHeight: 20,
    color: "#FFB8B3",
    paddingVertical: 10,
  },
  success: {
    fontSize: 13,
    lineHeight: 20,
    color: "#9CDAB9",
    paddingVertical: 10,
  },
  empty: {
    fontSize: 14,
    color: "#AAB7BE",
    lineHeight: 22,
    paddingVertical: 24,
  },
  metrics: {
    backgroundColor: "#172128",
    padding: 16,
    borderRadius: 16,
    gap: 10,
  },
  metric: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
    paddingVertical: 10,
  },
});
