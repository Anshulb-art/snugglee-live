import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight, Check, Gem, Headphones, Info, Users, X } from "lucide-react-native";
import * as Crypto from "expo-crypto";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { GameArtwork } from "./GameArtwork";
import { BoardGameHub } from "./BoardGameHub";
import { EntryMode, GameKey, Table, gameInfo } from "./catalog";
import { useAppTheme } from "../theme/appearance";

type Queue = {
  ticketId: string;
  status: "waiting" | "matched" | "cancelled" | "expired" | "completed";
  game: GameKey;
  currency: EntryMode;
  price: number;
  playersFound: number;
  playersNeeded: number;
  expiresAt: string;
};
type Reply = {
  queue: Queue | null;
  match: Table | null;
  settings: { paid_enabled: boolean; coin_entry: number; crystal_entry: number };
  serverTime?: string;
};
const currencyName = (mode: EntryMode) =>
  mode === "free" ? "Free" : mode === "coins" ? "Coins" : "Crystals";

/** Entry choice and a real server queue. The server owns membership, price and settlement. */
export function GameLobby({
  game,
  onClose,
  onRoomPlay,
  onMatched,
}: {
  game: GameKey | null;
  onClose: () => void;
  onRoomPlay: () => void;
  onMatched: (game: GameKey) => void;
}) {
  const { wallet, session, refreshAccount } = useAuth(),
    insets = useSafeAreaInsets();
  const [mode, setMode] = useState<EntryMode>("free"),
    [reply, setReply] = useState<Reply | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [rules, setRules] = useState(false),
    [playing, setPlaying] = useState(false);
  const openedMatch = useRef<string | null>(null);
  const requestSequence = useRef(0),
    appliedSequence = useRef(0);
  const generation = useRef(0),
    lock = useRef(false),
    latest = useRef<Reply | null>(null),
    callbacks = useRef({ onMatched, onClose });
  callbacks.current = { onMatched, onClose };
  const request = useCallback(
    async (operation: "status" | "join" | "cancel", extra: Record<string, unknown> = {}) => {
      const epoch = generation.current,
        sequence = ++requestSequence.current;
      const { data, error: failure } = await supabase.functions.invoke("game-hub", {
        body: { action: "matchmake", operation, ...extra },
      });
      if (epoch !== generation.current || sequence < requestSequence.current) return null;
      if (failure) {
        let message = failure.message;
        try {
          message = (await failure.context?.json())?.error || message;
        } catch {}
        if (epoch !== generation.current || sequence < requestSequence.current) return null;
        throw Error(message || "Could not connect. Please try again.");
      }
      if (data?.error) throw Error(data.error);
      if (!data || !("queue" in data) || !data.settings)
        throw Error("The matchmaking service is unavailable. Please try again.");
      if (epoch !== generation.current || sequence < appliedSequence.current) return null;
      appliedSequence.current = sequence;
      latest.current = data;
      setReply(data);
      return data as Reply;
    },
    [],
  );
  useEffect(() => {
    generation.current++;
    openedMatch.current = null;
    latest.current = null;
    setReply(null);
    setError("");
    setMode("free");
    setRules(false);
    setPlaying(false);
    if (!game || !session?.user.id) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (alive && !lock.current && AppState.currentState === "active") {
        try {
          const result = await request("status");
          if (alive && result) {
            setError("");
            if (
              result.queue?.status === "matched" &&
              result.match?.status === "running" &&
              openedMatch.current !== result.match.id
            ) {
              openedMatch.current = result.match.id;
              setPlaying(true);
              callbacks.current.onMatched(result.match.game_key);
            }
          }
        } catch (e) {
          if (alive) setError((e as Error).message);
        }
      }
      if (alive) timer = setTimeout(poll, 4000);
    };
    void poll();
    return () => {
      alive = false;
      generation.current++;
      clearTimeout(timer);
    };
  }, [game, session?.user.id, request]);
  const waiting = reply?.queue?.status === "waiting",
    activeMatch = reply?.match?.status === "running";
  const price =
    mode === "free" ? 0 : mode === "coins" ? reply?.settings.coin_entry : reply?.settings.crystal_entry;
  const enough =
    mode === "free" ||
    (price !== undefined && Number(mode === "coins" ? wallet?.coins || 0 : wallet?.crystals || 0) >= price);
  const allowed = !!reply && (mode === "free" || reply.settings.paid_enabled);
  const close = async () => {
    if (lock.current) return;
    if (!waiting) {
      onClose();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request("cancel", {
        ticketId: reply?.queue?.ticketId,
        requestId: Crypto.randomUUID(),
      });
      if (!result) return;
      // Cancellation can race with a real match. Always show the matched table instead of losing it.
      if (result?.match?.status === "running") {
        openedMatch.current = result.match.id;
        setPlaying(true);
        callbacks.current.onMatched(result.match.game_key);
      } else callbacks.current.onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const join = async () => {
    if (lock.current || !game || !allowed || !enough || price === undefined) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request("join", { game, currency: mode, price, requestId: Crypto.randomUUID() });
      if (result?.match?.status === "running") {
        openedMatch.current = result.match.id;
        setPlaying(true);
        callbacks.current.onMatched(result.match.game_key);
        void refreshAccount();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  // A returning user may have a queue for another title. The pending
  // ticket or table owns the displayed identity until the search ends.
  const current = activeMatch ? reply?.match?.game_key : waiting ? reply?.queue?.game : game;
  const info = current ? gameInfo(current) : null;
  const { colors: c, dark } = useAppTheme();
  const s = React.useMemo(() => makeStyles(c), [c]);
  const gem = dark ? "#9DCDE0" : "#23658E";
  return (
    <>
      <Modal
        visible={!!game && !playing}
        transparent
        animationType="slide"
        onRequestClose={() => void close()}
      >
        <View style={s.backdrop}>
          <View
            style={[
              s.sheet,
              {
                paddingBottom: insets.bottom + 14,
                backgroundColor: c.background,
                borderColor: c.line,
                borderWidth: 1,
              },
            ]}
          >
            <View style={s.handle} />
            <View style={s.header}>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{info?.title}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Game rules"
                accessibilityState={{ expanded: rules }}
                onPress={() => setRules(!rules)}
                style={s.icon}
              >
                <Info size={21} color={c.muted} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={waiting ? "Cancel matchmaking and close" : "Close game lobby"}
                disabled={busy}
                onPress={() => void close()}
                style={s.icon}
              >
                <X size={23} color={c.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
              {current && (
                <View style={s.art}>
                  <GameArtwork game={current} height={waiting || activeMatch ? 130 : 153} />
                </View>
              )}
              <View style={[s.facts, { justifyContent: "center" }]}>
                <Users size={15} color={c.accent} />
                <Text style={s.secondary}>{info?.seats} players</Text>
                <View style={s.dot} />
                <Headphones size={15} color={c.accent} />
                <Text style={s.secondary}>Voice optional</Text>
              </View>
              {rules && <Text style={s.rules}>{info?.rules}</Text>}
              {waiting ? (
                <View style={s.matching}>
                  <ActivityIndicator color={c.accent} size="large" />
                  <Text style={s.subtitle}>Finding your table…</Text>
                  <Text accessibilityLiveRegion="polite" style={s.secondary}>
                    {reply.queue!.playersFound} of {reply.queue!.playersNeeded} players ready
                  </Text>
                  <View style={s.players} accessible={false}>
                    {Array.from({ length: reply.queue!.playersNeeded }, (_, i) => (
                      <View key={i} style={[s.player, i < reply.queue!.playersFound && s.playerReady]}>
                        {i < reply.queue!.playersFound ? (
                          <Check color={c.accent} size={19} />
                        ) : (
                          <Users color={c.muted} size={19} />
                        )}
                      </View>
                    ))}
                  </View>
                  <Text style={s.note}>
                    {reply.queue!.currency === "free"
                      ? "Free match"
                      : reply.queue!.price + " " + reply.queue!.currency + " per player"}{" "}
                    · Starts when the table is full.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void close()}
                    style={s.secondaryButton}
                  >
                    <Text style={s.secondary}>Cancel search</Text>
                  </Pressable>
                </View>
              ) : activeMatch ? (
                <>
                  <Text style={s.subtitle}>
                    Your {gameInfo(reply!.match!.game_key).title} table is ready.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setPlaying(true)}
                    style={[s.primary, { backgroundColor: c.accent }]}
                  >
                    <Text style={s.primaryText}>Return to match</Text>
                    <ArrowRight size={18} color={c.onAccent} />
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={s.subtitle}>Choose your table</Text>
                  <View accessibilityRole="radiogroup" style={s.modes}>
                    {(["free", "coins", "crystals"] as EntryMode[]).map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: mode === value }}
                        disabled={busy}
                        onPress={() => setMode(value)}
                        style={[s.mode, mode === value && { backgroundColor: c.tint, borderColor: c.accent }]}
                      >
                        {mode === value && (
                          <View style={s.tick}>
                            <Check color={c.onAccent} size={12} strokeWidth={3} />
                          </View>
                        )}
                        {value === "coins" ? (
                          <SnuggleeCoin size={22} />
                        ) : value === "crystals" ? (
                          <Gem size={22} color={gem} />
                        ) : (
                          <Users size={22} color={c.accent} />
                        )}
                        <Text style={[s.modeName, mode === value && { color: c.text }]}>
                          {currencyName(value)}
                        </Text>
                        <Text style={s.cost}>
                          {value === "free"
                            ? "No entry fee"
                            : reply
                              ? `${value === "coins" ? reply.settings.coin_entry : reply.settings.crystal_entry} entry`
                              : "Loading…"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={s.wallet}>
                    <Text style={s.note}>Your balance</Text>
                    <View style={s.facts}>
                      <SnuggleeCoin size={17} />
                      <Text style={s.secondary}>{Number(wallet?.coins || 0).toLocaleString()}</Text>
                      <Gem size={16} color={gem} />
                      <Text style={s.secondary}>{Number(wallet?.crystals || 0).toLocaleString()}</Text>
                    </View>
                  </View>
                  <Text style={s.note}>
                    {!reply
                      ? "Connecting to game service…"
                      : !allowed
                        ? "This entry mode is currently unavailable."
                        : !enough
                          ? `You need ${price} ${mode} to enter this table.`
                          : mode === "free"
                            ? "Join a free match with other players. You can turn on your mic at any time."
                            : `Entry: ${price} ${mode}. Charged when the match starts. Cancelling the search is free. Entry tickets do not create a prize pool.`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Find a random match"
                    disabled={busy || !allowed || !enough}
                    onPress={() => void join()}
                    style={[
                      s.primary,
                      { backgroundColor: c.accent },
                      (busy || !allowed || !enough) && { opacity: 0.5 },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={c.onAccent} />
                    ) : (
                      <>
                        <Text style={s.primaryText}>Find a match</Text>
                        <ArrowRight size={19} color={c.onAccent} />
                      </>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={onRoomPlay}
                    style={s.secondaryButton}
                  >
                    <Headphones size={17} color={c.accent} />
                    <Text style={s.secondary}>Create a voice room with friends</Text>
                  </Pressable>
                </>
              )}
              {!!error && (
                <View style={s.error}>
                  <Text accessibilityRole="alert" style={s.errorText}>
                    {error}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void request("status")
                        .then(() => setError(""))
                        .catch((e) => setError(e.message))
                    }
                    style={s.icon}
                  >
                    <Text style={s.secondary}>Retry</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {playing && reply?.match && (
        <BoardGameHub
          visible
          matchId={reply.match.id}
          initialGame={reply.match.game_key}
          onClose={() => {
            setPlaying(false);
            void request("status").catch((e) => setError(e.message));
          }}
          onParty={() => {}}
          onNewMatch={() => {
            setPlaying(false);
            latest.current = null;
            setReply(null);
            void request("status").catch((e) => setError(e.message));
          }}
        />
      )}
    </>
  );
}
const makeStyles = (c: ReturnType<typeof useAppTheme>["colors"]) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "#000000B8", justifyContent: "flex-end", alignItems: "center" },
    sheet: {
      width: "100%",
      maxWidth: 620,
      maxHeight: "94%",
      backgroundColor: c.background,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      paddingHorizontal: 20,
    },
    handle: {
      height: 4,
      width: 34,
      borderRadius: 2,
      backgroundColor: c.line,
      alignSelf: "center",
      marginTop: 10,
    },
    header: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
    title: { fontSize: 24, fontWeight: "700", color: c.text, letterSpacing: -0.65 },
    icon: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
    art: { borderRadius: 17, overflow: "hidden" },
    facts: { flexShrink: 1, flexWrap: "wrap", flexDirection: "row", gap: 7, alignItems: "center" },
    secondary: { flexShrink: 1, color: c.text, fontSize: 14, lineHeight: 20 },
    dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: c.muted, marginHorizontal: 3 },
    subtitle: { fontSize: 18, color: c.text, fontWeight: "600" },
    modes: { flexDirection: "row", gap: 9 },
    mode: {
      flex: 1,
      paddingVertical: 12,
      minHeight: 96,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderRadius: 15,
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.surface,
    },
    tick: {
      position: "absolute",
      top: 6,
      right: 6,
      width: 17,
      height: 17,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.accent,
    },
    modeName: { textAlign: "center", fontSize: 14, color: c.muted, fontWeight: "600" },
    cost: { textAlign: "center", fontSize: 12, color: c.muted },
    wallet: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    note: { color: c.muted, fontSize: 13, lineHeight: 19 },
    primary: {
      minHeight: 52,
      backgroundColor: c.accent,
      borderRadius: 15,
      flexDirection: "row",
      gap: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: { fontSize: 15, color: c.onAccent, fontWeight: "700" },
    secondaryButton: {
      backgroundColor: c.surface,
      borderRadius: 15,
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    matching: { alignItems: "center", gap: 15, paddingVertical: 12 },
    players: { flexDirection: "row", gap: 12 },
    player: {
      width: 46,
      height: 46,
      borderRadius: 23,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: "center",
      justifyContent: "center",
    },
    playerReady: { backgroundColor: c.tint, borderColor: c.accent },
    rules: {
      fontSize: 14,
      lineHeight: 21,
      color: c.text,
      backgroundColor: c.surface,
      padding: 15,
      borderRadius: 14,
    },
    error: {
      padding: 12,
      backgroundColor: "#3C2A31",
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
    },
    errorText: { color: "#F0BBC5", fontSize: 14, lineHeight: 20, flex: 1 },
  });
