import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowRight, Check, Gem, Headphones, Info, Users, X } from "lucide-react-native";
import * as Crypto from "expo-crypto";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { GameArtwork } from "./GameArtwork";
import { BoardGameHub } from "./BoardGameHub";
import { EntryMode, GameKey, Table, gameInfo } from "./catalog";
import { gamePresentation } from "./gamePresentation";

type Queue = { ticketId: string; status: "waiting" | "matched" | "cancelled" | "expired" | "completed"; game: GameKey; currency: EntryMode; price: number; playersFound: number; playersNeeded: number; expiresAt: string };
type Reply = { queue: Queue | null; match: Table | null; settings: { paid_enabled: boolean; coin_entry: number; crystal_entry: number }; serverTime?: string };
const currencyName = (mode: EntryMode) => mode === "free" ? "Free" : mode === "coins" ? "Coins" : "Crystals";

/** Entry choice and a real server queue. The server owns membership, price and settlement. */
export function GameLobby({ game, onClose, onRoomPlay, onMatched }: { game: GameKey | null; onClose: () => void; onRoomPlay: () => void; onMatched: (game: GameKey) => void }) {
  const { wallet, session, refreshAccount } = useAuth(), insets = useSafeAreaInsets();
  const [mode, setMode] = useState<EntryMode>("free"), [reply, setReply] = useState<Reply | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [rules, setRules] = useState(false), [playing, setPlaying] = useState(false);
  const openedMatch = useRef<string | null>(null);
  const requestSequence = useRef(0), appliedSequence = useRef(0);
  const generation = useRef(0), lock = useRef(false), latest = useRef<Reply | null>(null), callbacks = useRef({ onMatched, onClose });
  callbacks.current = { onMatched, onClose };
  const request = useCallback(async (operation: "status" | "join" | "cancel", extra: Record<string, unknown> = {}) => {
    const epoch = generation.current, sequence = ++requestSequence.current;
    const { data, error: failure } = await supabase.functions.invoke("game-hub", { body: { action: "matchmake", operation, ...extra } });
    if (epoch !== generation.current || sequence < requestSequence.current) return null;
    if (failure) {
      let message = failure.message;
      try { message = (await failure.context?.json())?.error || message; } catch {}
      if (epoch !== generation.current || sequence < requestSequence.current) return null;
      throw Error(message || "Could not connect. Please try again.");
    }
    if (data?.error) throw Error(data.error);
    if (!data || !("queue" in data) || !data.settings) throw Error("The matchmaking service is unavailable. Please try again.");
    if (epoch !== generation.current || sequence < appliedSequence.current) return null;
    appliedSequence.current = sequence;
    latest.current = data; setReply(data);
    return data as Reply;
  }, []);
  useEffect(() => {
    generation.current++; openedMatch.current = null; latest.current = null; setReply(null); setError(""); setMode("free"); setRules(false); setPlaying(false);
    if (!game || !session?.user.id) return;
    let alive = true, timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (alive && !lock.current && AppState.currentState === "active") {
        try {
          const result = await request("status");
          if (alive && result) {
            setError("");
            if (result.queue?.status === "matched" && result.match?.status === "running" && openedMatch.current !== result.match.id) {
              openedMatch.current = result.match.id; setPlaying(true); callbacks.current.onMatched(result.match.game_key);
            }
          }
        } catch (e) { if (alive) setError((e as Error).message); }
      }
      if (alive) timer = setTimeout(poll, 4000);
    };
    void poll();
    return () => { alive = false; generation.current++; clearTimeout(timer); };
  }, [game, session?.user.id, request]);
  const waiting = reply?.queue?.status === "waiting", activeMatch = reply?.match?.status === "running";
  const price = mode === "free" ? 0 : mode === "coins" ? reply?.settings.coin_entry : reply?.settings.crystal_entry;
  const enough = mode === "free" || (price !== undefined && Number(mode === "coins" ? wallet?.coins || 0 : wallet?.crystals || 0) >= price);
  const allowed = !!reply && (mode === "free" || reply.settings.paid_enabled);
  const close = async () => {
    if (lock.current) return;
    if (!waiting) { onClose(); return; }
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await request("cancel", { ticketId: reply?.queue?.ticketId, requestId: Crypto.randomUUID() });
      if (!result) return;
      // Cancellation can race with a real match. Always show the matched table instead of losing it.
      if (result?.match?.status === "running") { openedMatch.current = result.match.id; setPlaying(true); callbacks.current.onMatched(result.match.game_key); }
      else callbacks.current.onClose();
    } catch (e) { setError((e as Error).message); }
    finally { lock.current = false; setBusy(false); }
  };
  const join = async () => {
    if (lock.current || !game || !allowed || !enough || price === undefined) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const result = await request("join", { game, currency: mode, price, requestId: Crypto.randomUUID() });
      if (result?.match?.status === "running") { openedMatch.current = result.match.id; setPlaying(true); callbacks.current.onMatched(result.match.game_key); void refreshAccount(); }
    } catch (e) { setError((e as Error).message); }
    finally { lock.current = false; setBusy(false); }
  };
  const info = game ? gameInfo(game) : null;
  const material = gamePresentation(game ?? "pool");
  return <>
    <Modal visible={!!game && !playing} transparent animationType="slide" onRequestClose={() => void close()}>
      <View style={s.backdrop}><View style={[s.sheet, { paddingBottom: insets.bottom + 14, backgroundColor: material.background, borderColor: material.trim + "65", borderWidth: 1 }]}>
        <View style={s.handle} />
        <View style={s.header}><View style={{ flex: 1 }}><Text style={[s.eyebrow, { color: material.trim }]}>YOUR NEXT GAME</Text><Text style={s.title}>{info?.title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Game rules" onPress={() => setRules(!rules)} style={s.icon}><Info size={21} color="#BEC7C9" /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={waiting ? "Cancel matchmaking and close" : "Close game lobby"} disabled={busy} onPress={() => void close()} style={s.icon}><X size={23} color="#F2F0E9" /></Pressable></View>
        <ScrollView contentContainerStyle={{ gap: 17 }} showsVerticalScrollIndicator={false}>
          {game && <View style={[s.art, { borderWidth: 1, borderColor: material.trim + "65" }]}><GameArtwork game={game} height={175} /></View>}
          <View style={s.facts}><Users size={15} color="#CDB887" /><Text style={s.secondary}>{info?.seats} players</Text><View style={s.dot}/><Headphones size={15} color="#91C8B5" /><Text style={s.secondary}>Voice optional</Text></View>
          {rules && <Text style={s.rules}>{info?.rules}</Text>}
          {waiting ? <View style={s.matching}>
            <ActivityIndicator color="#91C8B5" size="large"/><Text style={s.subtitle}>Finding your table…</Text>
            <Text accessibilityLiveRegion="polite" style={s.secondary}>{reply.queue!.playersFound} of {reply.queue!.playersNeeded} players ready</Text>
            <View style={s.players}>{Array.from({ length: reply.queue!.playersNeeded }, (_, i) => <View key={i} style={[s.player, i < reply.queue!.playersFound && s.playerReady]}>{i < reply.queue!.playersFound ? <Check color="#A5DAC5" size={19}/> : <Users color="#637780" size={19}/>}</View>)}</View>
            <Text style={s.note}>Matching real players in {currencyName(reply.queue!.currency)} mode. The game starts when the table is full.</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void close()} style={s.secondaryButton}><Text style={s.secondary}>Cancel search</Text></Pressable>
          </View> : activeMatch ? <>
            <Text style={s.subtitle}>Your {gameInfo(reply!.match!.game_key).title} table is ready.</Text>
            <Pressable accessibilityRole="button" onPress={() => setPlaying(true)} style={[s.primary, { backgroundColor: material.trim }]}><Text style={s.primaryText}>Return to match</Text><ArrowRight size={18} color="#17272B"/></Pressable>
          </> : <>
            <Text style={s.subtitle}>Choose your table</Text>
            <View accessibilityRole="radiogroup" style={s.modes}>{(["free", "coins", "crystals"] as EntryMode[]).map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value }} disabled={busy} onPress={() => setMode(value)} style={[s.mode, mode === value && { backgroundColor: material.surface, borderColor: material.trim }]}>{value === "coins" ? <SnuggleeCoin size={22}/> : value === "crystals" ? <Gem size={22} color="#9DCDE0"/> : <Users size={22} color="#A5DAC5"/>}<Text style={[s.modeName, mode === value && { color: "#F1EEE7" }]}>{currencyName(value)}</Text><Text style={s.cost}>{value === "free" ? "No entry fee" : reply ? `${value === "coins" ? reply.settings.coin_entry : reply.settings.crystal_entry} entry` : "Loading…"}</Text></Pressable>)}</View>
            <View style={s.wallet}><Text style={s.note}>Your balance</Text><View style={s.facts}><SnuggleeCoin size={17}/><Text style={s.secondary}>{Number(wallet?.coins || 0).toLocaleString()}</Text><Gem size={16} color="#9DCDE0"/><Text style={s.secondary}>{Number(wallet?.crystals || 0).toLocaleString()}</Text></View></View>
            <Text style={s.note}>{!reply ? "Connecting to game service…" : !allowed ? "This entry mode is currently unavailable." : !enough ? `You need ${price} ${mode} to enter this table.` : mode === "free" ? "A free match with real people. Turn voice and music on whenever you like." : `Entry: ${price} ${mode}. Charged when the match starts. Cancelling the search is free. Entry tickets do not create a prize pool.`}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Find a random match" disabled={busy || !allowed || !enough} onPress={() => void join()} style={[s.primary, { backgroundColor: material.trim }, (busy || !allowed || !enough) && { opacity: 0.5 }]}>{busy ? <ActivityIndicator color="#17272B"/> : <><Text style={s.primaryText}>Find a match</Text><ArrowRight size={19} color="#17272B"/></>}</Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={onRoomPlay} style={s.secondaryButton}><Headphones size={17} color="#BBC9C8"/><Text style={s.secondary}>Create a voice room with friends</Text></Pressable>
          </>}
          {!!error && <View style={s.error}><Text accessibilityRole="alert" style={s.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void request("status").then(() => setError("")).catch(e => setError(e.message))} style={s.icon}><Text style={s.secondary}>Retry</Text></Pressable></View>}
        </ScrollView>
      </View></View>
    </Modal>
    {playing && reply?.match && <BoardGameHub visible matchId={reply.match.id} initialGame={reply.match.game_key} onClose={() => { setPlaying(false); void request("status").catch(e => setError(e.message)); }} onParty={() => {}} onNewMatch={() => { setPlaying(false); latest.current = null; setReply(null); void request("status").catch(e => setError(e.message)); }} />}
  </>;
}
const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "#000000B8", justifyContent: "flex-end", alignItems: "center" }, sheet: { width: "100%", maxWidth: 620, maxHeight: "94%", backgroundColor: "#172129", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20 }, handle: { height: 4, width: 34, borderRadius: 2, backgroundColor: "#53636C", alignSelf: "center", marginTop: 10 }, header: { flexDirection: "row", alignItems: "center", paddingVertical: 16 }, eyebrow: { fontSize: 9, letterSpacing: 1.7, fontWeight: "700", color: "#CDB887" }, title: { fontSize: 25, fontWeight: "700", color: "#F2F0E9", marginTop: 5 }, icon: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" }, art: { borderRadius: 17, overflow: "hidden" }, facts: { flexDirection: "row", gap: 7, alignItems: "center" }, secondary: { color: "#BDC9CC", fontSize: 12, lineHeight: 18 }, dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: "#627782", marginHorizontal: 3 }, subtitle: { fontSize: 18, color: "#F2F0E9", fontWeight: "600" }, modes: { flexDirection: "row", gap: 9 }, mode: { flex: 1, minHeight: 101, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 15, borderWidth: 1, borderColor: "#344550", backgroundColor: "#1D2C35" }, modeSelected: { borderColor: "#8ABCA9", backgroundColor: "#263D3E" }, modeName: { fontSize: 13, color: "#AFBEC4", fontWeight: "600" }, cost: { fontSize: 10, color: "#9CABB1" }, wallet: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }, note: { color: "#95A6AF", fontSize: 11, lineHeight: 17 }, primary: { minHeight: 52, backgroundColor: "#A9D6C1", borderRadius: 15, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center" }, primaryText: { fontSize: 15, color: "#17272B", fontWeight: "700" }, secondaryButton: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, matching: { alignItems: "center", gap: 15, paddingVertical: 12 }, players: { flexDirection: "row", gap: 12 }, player: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: "#3C505D", alignItems: "center", justifyContent: "center" }, playerReady: { backgroundColor: "#294B43", borderColor: "#79AD98" }, rules: { fontSize: 12, lineHeight: 20, color: "#BBC7CB", backgroundColor: "#21313C", padding: 15, borderRadius: 14 }, error: { padding: 12, backgroundColor: "#3C2A31", borderRadius: 12, flexDirection: "row", alignItems: "center" }, errorText: { color: "#F0BBC5", fontSize: 12, lineHeight: 18, flex: 1 },
});
