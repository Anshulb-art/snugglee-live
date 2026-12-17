import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { Gift, Swords, Trophy } from "lucide-react-native";
import { Avatar } from "../components/Avatar";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { ink, roomStyles, Sheet } from "./RoomSurface";

type Participant = { id: string; name: string; avatar_url?: string | null; seated?: boolean };
type Competitor = Participant & { score: number };
type PK = {
  id: string;
  status: "pending" | "active" | "completed" | "cancelled" | "declined" | "expired";
  host: Competitor;
  opponent: Competitor;
  startsAt?: string | null;
  endsAt?: string | null;
  expiresAt?: string | null;
  duration: number;
  version: number;
};
type Snapshot = {
  serverTime: string;
  canManage: boolean;
  canStartPk: boolean;
  eligible: Participant[];
  eligibleCount: number;
  pk: PK | null;
  draw: null | { id: string; winner: Participant; createdAt: string; participantCount: number };
};
type Mutation = { identity: string; action: string; payload: Record<string, unknown> };
type Request = { controller: AbortController; generation: number };
type RequestError = Error & { definitive?: boolean };

function Button({ label, disabled = false, onPress, primary = false }: {
  label: string; disabled?: boolean; onPress: () => void; primary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled}
    onPress={() => { if (!disabled) onPress(); }}
    style={({ pressed }) => [s.button, primary && s.primary, { opacity: disabled ? 0.38 : pressed ? 0.7 : 1 }]}
  ><Text style={[s.buttonText, primary && { color: ink.bg }]}>{label}</Text></Pressable>;
}

function PersonScore({ person, onGift, disabled }: { person: Competitor; onGift?: (id: string) => void; disabled: boolean }) {
  const score = person.score >= 1000000
    ? Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(person.score)
    : person.score.toLocaleString();
  return <View style={s.competitor}>
    <Avatar name={person.name} uri={person.avatar_url} size={48} />
    <Text numberOfLines={2} style={s.name}>{person.name}</Text>
    <Text accessibilityLabel={`${person.name}: ${person.score} coins`} numberOfLines={1}
      adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1.8} style={s.score}>{score}</Text>
    <Text style={s.caption}>gift coins</Text>
    {onGift ? <Button label={`Gift ${person.name}`} disabled={disabled} onPress={() => onGift(person.id)} /> : null}
  </View>;
}

function readSnapshot(value: unknown): Snapshot {
  const data = value as Snapshot | null;
  const validPerson = (person: Participant | null | undefined) => Boolean(person && typeof person.id === "string" && typeof person.name === "string");
  const validScore = (person: Competitor) => validPerson(person) && Number.isSafeInteger(person.score) && person.score >= 0;
  const validTime = (value: string | null | undefined) => typeof value === "string" && Number.isFinite(Date.parse(value));
  if (!data || !Array.isArray(data.eligible) || !data.eligible.every(validPerson)
    || !Number.isSafeInteger(data.eligibleCount) || data.eligibleCount < data.eligible.length || data.eligibleCount > 1000
    || typeof data.canManage !== "boolean" || typeof data.canStartPk !== "boolean" || !validTime(data.serverTime)
    || (data.pk && (typeof data.pk.id !== "string" || !validScore(data.pk.host) || !validScore(data.pk.opponent)
      || !["pending", "active", "completed", "cancelled", "declined", "expired"].includes(data.pk.status)
      || ![60, 180, 300].includes(data.pk.duration) || !Number.isSafeInteger(data.pk.version)
      || (data.pk.status === "pending" && !validTime(data.pk.expiresAt)) || (data.pk.status === "active" && !validTime(data.pk.endsAt))))
    || (data.draw && (typeof data.draw.id !== "string" || !validPerson(data.draw.winner) || !validTime(data.draw.createdAt)
      || !Number.isSafeInteger(data.draw.participantCount) || data.draw.participantCount < 2))) {
    throw new Error("Room activities could not be loaded. Please retry.");
  }
  return data;
}

async function request(roomId: string, action: string, payload: Record<string, unknown>, controller: AbortController): Promise<Snapshot> {
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const { data, error } = await supabase.rpc("room_activity", { p_room: roomId, p_action: action, p_payload: payload }).abortSignal(controller.signal);
    if (error) {
      const failure: RequestError = new Error(error.code === "PGRST202"
        ? "Room activities aren't available on this server yet. Please try again later."
        : error.message || "The connection was interrupted. Please retry.");
      // A database rejection rolls back the transaction. A lost/aborted response
      // does not confirm whether it committed, so retain its original key.
      failure.definitive = Boolean(error.code && !["57014", "08000", "08003", "08006"].includes(error.code));
      throw failure;
    }
    return readSnapshot(data);
  } finally { clearTimeout(timeout); }
}

/** Opening only reads; each mutation requires an explicit tap. */
export function RoomActivityPanel({ roomId, visible, activity, onClose, onGift }: {
  roomId: string; visible: boolean; activity: "pk" | "lucky"; onClose: () => void; onGift?: (userId: string) => void;
}) {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? profile?.id ?? "";
  const identity = `${roomId}:${userId}:${activity}`;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState(""), [actionError, setActionError] = useState("");
  const [retryPending, setRetryPending] = useState(false);
  const [opponentId, setOpponentId] = useState(""), [duration, setDuration] = useState(180);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [now, setNow] = useState(Date.now());
  const clockOffset = useRef(0), generation = useRef(0);
  const current = useRef({ identity, roomId, userId, visible, foreground, activity });
  const snapshotRef = useRef<Snapshot | null>(null), readRequest = useRef<Request | null>(null);
  const mutationRequest = useRef<Request | null>(null), mutation = useRef<Mutation | null>(null);
  const catchup = useRef(false), refreshRef = useRef<() => Promise<void>>(async () => {});
  current.current = { identity, roomId, userId, visible, foreground, activity };

  const enabled = useCallback(() => {
    const ctx = current.current;
    return Boolean(ctx.visible && ctx.foreground && ctx.roomId && ctx.userId);
  }, []);
  const apply = useCallback((next: Snapshot) => {
    clockOffset.current = Date.parse(next.serverTime) - Date.now();
    snapshotRef.current = next; setSnapshot(next); setNow(Date.now());
  }, []);
  const refresh = useCallback(async () => {
    if (!enabled()) return;
    if (readRequest.current || mutationRequest.current) { catchup.current = true; return; }
    const ctx = current.current, entry = { controller: new AbortController(), generation: generation.current };
    readRequest.current = entry; setLoading(true);
    try {
      const next = await request(ctx.roomId, "get", {}, entry.controller);
      if (readRequest.current === entry && entry.generation === generation.current && ctx.identity === current.current.identity && enabled()) {
        apply(next); setReadError("");
      }
    } catch (error: unknown) {
      if (readRequest.current === entry && entry.generation === generation.current && enabled())
        setReadError(error instanceof Error ? error.message : "Room activities could not be loaded. Please retry.");
    } finally {
      if (readRequest.current === entry) {
        readRequest.current = null; setLoading(false);
        if (catchup.current && enabled()) { catchup.current = false; void refreshRef.current(); }
      }
    }
  }, [apply, enabled]);
  refreshRef.current = refresh;

  useEffect(() => {
    generation.current += 1; snapshotRef.current = null; setSnapshot(null);
    setOpponentId(""); setReadError(""); setLoading(false); setBusy(false); catchup.current = false;
    if (mutation.current?.identity !== identity) mutation.current = null;
    setRetryPending(Boolean(mutation.current));
    setActionError(mutation.current ? "The last action wasn't confirmed. Retry to check its result safely." : "");
    if (!visible) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { if (timer !== undefined) { clearInterval(timer); timer = undefined; } };
    const changeState = (state: string) => {
      const active = state === "active", wasActive = current.current.foreground;
      current.current.foreground = active; setForeground(active);
      if (!active) {
        stop(); catchup.current = false;
        readRequest.current?.controller.abort(); readRequest.current = null; setLoading(false);
      } else if (!wasActive || timer === undefined) {
        setNow(Date.now()); void refresh(); timer = setInterval(() => { void refresh(); }, 5000);
      }
    };
    changeState(AppState.currentState);
    const subscription = AppState.addEventListener("change", changeState);
    return () => {
      generation.current += 1; stop(); subscription.remove();
      readRequest.current?.controller.abort(); readRequest.current = null;
      mutationRequest.current?.controller.abort(); mutationRequest.current = null; catchup.current = false;
    };
  }, [identity, visible, refresh]);

  const pk = snapshot?.pk ?? null;
  const deadline = activity === "pk"
    ? pk?.status === "active" ? pk.endsAt : pk?.status === "pending" ? pk.expiresAt : null
    : snapshot?.draw ? new Date(Date.parse(snapshot.draw.createdAt) + 10000).toISOString() : null;
  const secondsLeft = deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now - clockOffset.current) / 1000)) : 0;
  const ticking = secondsLeft > 0;
  useEffect(() => {
    if (!visible || !foreground || !deadline || !ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visible, foreground, deadline, ticking]);
  const countdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  const execute = useCallback(async (intent: Mutation) => {
    if (!enabled() || mutationRequest.current || intent.identity !== current.current.identity) return;
    readRequest.current?.controller.abort(); readRequest.current = null; catchup.current = false; setLoading(false);
    const entry = { controller: new AbortController(), generation: generation.current };
    mutationRequest.current = entry; setBusy(true); setActionError("");
    try {
      const next = await request(current.current.roomId, intent.action, intent.payload, entry.controller);
      if (mutationRequest.current !== entry || entry.generation !== generation.current || intent.identity !== current.current.identity) return;
      apply(next); mutation.current = null; setRetryPending(false); setReadError("");
    } catch (error: unknown) {
      if (mutationRequest.current !== entry || entry.generation !== generation.current || intent.identity !== current.current.identity) return;
      if ((error as RequestError)?.definitive) mutation.current = null;
      setRetryPending(Boolean(mutation.current));
      setActionError(error instanceof Error ? error.message : "The action wasn't confirmed. Please retry.");
    } finally {
      if (mutationRequest.current === entry) {
        mutationRequest.current = null; setBusy(false);
        if (catchup.current && enabled()) { catchup.current = false; void refreshRef.current(); }
      }
    }
  }, [apply, enabled]);

  const send = useCallback((action: string) => {
    const snap = snapshotRef.current, ctx = current.current;
    if (!enabled() || !snap || mutation.current || mutationRequest.current) return;
    const activePK = snap.pk, pendingPK = activePK?.status === "pending", runningPK = activePK?.status === "active";
    const isOpponent = activePK?.opponent.id === ctx.userId, payload: Record<string, unknown> = {};
    if (action === "start_pk") {
      if (ctx.activity !== "pk" || !snap.canStartPk || !snap.eligible.some(p => p.id === ctx.userId && p.seated) || pendingPK || runningPK
        || !snap.eligible.some(p => p.id === opponentId && p.seated && p.id !== ctx.userId) || ![60, 180, 300].includes(duration)) return;
      payload.opponentId = opponentId; payload.duration = duration;
    } else if (action === "draw") {
      if (ctx.activity !== "lucky" || !snap.canManage || snap.eligibleCount < 2
        || (snap.draw && Date.parse(snap.draw.createdAt) + 10000 > Date.now() + clockOffset.current)) return;
    } else {
      if (ctx.activity !== "pk" || !activePK || (!pendingPK && !runningPK)) return;
      if (["accept_pk", "decline_pk"].includes(action) && (!pendingPK || !isOpponent)) return;
      if (action === "cancel_pk" && activePK.host.id !== ctx.userId && !isOpponent) return;
      if (!["accept_pk", "decline_pk", "cancel_pk"].includes(action)) return;
      const ending = pendingPK ? activePK.expiresAt : activePK.endsAt;
      if (ending && Date.parse(ending) <= Date.now() + clockOffset.current) return;
      payload.pkId = activePK.id; payload.version = activePK.version;
    }
    const intent = { identity: ctx.identity, action, payload: {
      ...payload, requestKey: Crypto.randomUUID(), issuedAt: new Date(Date.now() + clockOffset.current).toISOString(),
    } };
    mutation.current = intent; setRetryPending(true); void execute(intent);
  }, [duration, enabled, execute, opponentId]);

  const controlsDisabled = !visible || !foreground || !snapshot || busy || retryPending || !userId;
  const activePK = pk?.status === "active", pendingPK = pk?.status === "pending", livePK = activePK || pendingPK;
  const hasTime = Boolean(deadline && secondsLeft > 0);
  const eligibleOpponents = snapshot?.eligible.filter(p => p.id !== userId && p.seated).slice(0, 100) ?? [];
  const selectedAvailable = eligibleOpponents.some(p => p.id === opponentId) && Boolean(snapshot?.eligible.some(p => p.id === userId && p.seated));
  const winner = pk?.status === "completed" ? pk.host.score === pk.opponent.score ? "It's a tie" : `${pk.host.score > pk.opponent.score ? pk.host.name : pk.opponent.name} wins` : "";
  const giftFor = (person: Competitor) => activePK && person.id !== userId && snapshot?.eligible.some(p => p.id === person.id) ? onGift : undefined;

  return <Sheet visible={visible} title={activity === "pk" ? "Room PK" : "Lucky Draw"} onClose={onClose}>
    <View style={s.intro}>
      {activity === "pk" ? <Swords size={22} color={ink.gold} /> : <Gift size={22} color={ink.gold} />}
      <View style={s.introText}><Text style={s.heading}>{activity === "pk" ? "A friendly room showdown" : "Someone's lucky moment"}</Text>
        <Text style={roomStyles.muted}>{activity === "pk" ? "Two people, one room. Cheer them on with gifts." : "Pick one person from the people currently in this room."}</Text></View>
    </View>
    <View style={s.notice}><Text style={s.noticeText}>{activity === "pk" ? "No entry fee or prize pot. Only member Coin gifts during an accepted PK score points. Staff gifts and Crystal gifts earn none." : "Free draw · no coins are charged or awarded"}</Text></View>
    {!userId ? <Text accessibilityRole="alert" style={roomStyles.error}>Sign in to use room activities.</Text> : null}
    {loading && !snapshot ? <ActivityIndicator accessibilityLabel="Loading room activity" color={ink.gold} style={{ margin: 16 }} /> : null}
    {readError ? <View><Text accessibilityRole="alert" style={roomStyles.error}>{readError}</Text><Button label="Retry loading activity" disabled={!visible || !foreground || !userId || loading || busy} onPress={() => { void refresh(); }} /></View> : null}
    {actionError ? <Text accessibilityRole="alert" style={roomStyles.error}>{actionError}</Text> : null}
    {retryPending && actionError ? <View style={s.notice}><Text style={roomStyles.muted}>Retrying checks the same action; it won't start another one.</Text><Button label="Retry last action" disabled={!visible || !foreground || !userId || busy} onPress={() => { if (mutation.current) void execute(mutation.current); }} /></View> : null}
    {busy ? <ActivityIndicator accessibilityLabel="Updating room activity" color={ink.gold} style={{ marginVertical: 8 }} /> : null}
    {activity === "pk" && snapshot ? <>
      {pk ? <View style={s.card}>
        <View style={s.statusRow}><Text style={s.status}>{pendingPK ? "INVITATION" : activePK ? "LIVE PK" : pk.status.toUpperCase()}</Text>{livePK ? <Text accessibilityLabel={`${pendingPK ? "Invitation" : "PK"} time remaining ${countdown}`} style={s.timer}>{hasTime ? countdown : "Finishing…"}</Text> : <Trophy size={18} color={ink.gold} />}</View>
        <View style={s.match}><PersonScore person={pk.host} onGift={giftFor(pk.host)} disabled={controlsDisabled || !hasTime} /><Text style={s.vs}>VS</Text><PersonScore person={pk.opponent} onGift={giftFor(pk.opponent)} disabled={controlsDisabled || !hasTime} /></View>
        {winner ? <Text style={s.result}>{winner}</Text> : null}
        {pendingPK ? <Text style={roomStyles.muted}>{pk.opponent.id === userId ? `${pk.host.name} invited you to a ${Math.round(pk.duration / 60)} minute PK. Accept when you're ready.` : `Waiting for ${pk.opponent.name} to accept. Gifts start counting after acceptance.`}</Text> : null}
        {pendingPK && pk.opponent.id === userId ? <View style={s.actions}><View style={s.flex}><Button label="Accept PK" primary disabled={controlsDisabled || !hasTime} onPress={() => send("accept_pk")} /></View><View style={s.flex}><Button label="Decline PK" disabled={controlsDisabled || !hasTime} onPress={() => send("decline_pk")} /></View></View> : null}
        {livePK && (pk.host.id === userId || (activePK && pk.opponent.id === userId)) ? <Button label={pendingPK ? "Cancel invitation" : "End PK"} disabled={controlsDisabled || !hasTime} onPress={() => send("cancel_pk")} /> : null}
      </View> : <Text style={s.empty}>No PK yet. A little friendly competition starts with an invitation.</Text>}
      {!livePK && snapshot.canStartPk ? <>
        {!snapshot.eligible.some(p => p.id === userId && p.seated) ? <Text style={roomStyles.muted}>Join the host microphone before inviting someone.</Text> : null}
        <Text style={roomStyles.section}>CHOOSE A PARTNER ON MIC</Text>
        {!eligibleOpponents.length ? <Text style={roomStyles.muted}>Invite someone onto a microphone first.</Text> : <View style={s.people}>{eligibleOpponents.map(person => <Pressable key={person.id} accessibilityRole="radio" accessibilityLabel={`Choose ${person.name} for PK`} accessibilityState={{ checked: opponentId === person.id, disabled: controlsDisabled }} disabled={controlsDisabled} onPress={() => { if (!controlsDisabled) setOpponentId(person.id); }} style={[s.person, opponentId === person.id && s.selected, controlsDisabled && { opacity: 0.4 }]}><Avatar name={person.name} uri={person.avatar_url} size={30} /><Text numberOfLines={1} style={s.personName}>{person.name}</Text><View style={[s.radio, opponentId === person.id && s.radioSelected]} /></Pressable>)}</View>}
        <Text style={roomStyles.section}>PK LENGTH</Text><View style={s.actions}>{[60, 180, 300].map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value / 60} minute PK`} accessibilityState={{ checked: duration === value, disabled: controlsDisabled }} disabled={controlsDisabled} onPress={() => { if (!controlsDisabled) setDuration(value); }} style={[s.duration, duration === value && s.selected, controlsDisabled && { opacity: 0.4 }]}><Text style={s.buttonText}>{value / 60} min</Text></Pressable>)}</View>
        <Button label="Send PK invitation" primary disabled={controlsDisabled || !selectedAvailable} onPress={() => send("start_pk")} />
      </> : !livePK ? <Text style={roomStyles.muted}>The room host can invite someone on mic to start a PK.</Text> : null}
    </> : null}
    {activity === "lucky" && snapshot ? <>
      {snapshot.draw ? <View style={s.card}><View style={s.statusRow}><Text style={s.status}>LATEST WINNER</Text><Trophy size={20} color={ink.gold} /></View><View style={s.winner}><Avatar name={snapshot.draw.winner.name} uri={snapshot.draw.winner.avatar_url} size={64} /><Text style={s.result}>{snapshot.draw.winner.name}</Text><Text style={roomStyles.muted}>Picked from {snapshot.draw.participantCount} people</Text></View></View> : <Text style={s.empty}>No winner has been drawn yet.</Text>}
      <View style={s.statusRow}><Text style={s.heading}>In the next draw</Text><Text style={roomStyles.muted}>{snapshot.eligibleCount} {snapshot.eligibleCount === 1 ? "person" : "people"}</Text></View>
      {snapshot.eligible.length ? <Text style={[roomStyles.muted, { marginVertical: 10 }]}>{snapshot.eligible.slice(0, 100).map(person => person.name).join(" · ")}{snapshot.eligibleCount > Math.min(snapshot.eligible.length, 100) ? ` · and ${snapshot.eligibleCount - Math.min(snapshot.eligible.length, 100)} more` : ""}</Text> : <Text style={s.empty}>There are no eligible people in the room right now.</Text>}
      {snapshot.eligibleCount === 1 ? <Text style={roomStyles.muted}>At least two people are needed for a draw.</Text> : null}
      {snapshot.canManage && secondsLeft > 0 ? <Text accessibilityLiveRegion="polite" style={roomStyles.muted}>Next draw in {secondsLeft}s</Text> : null}
      {snapshot.canManage ? <Button label="Draw a participant" primary disabled={controlsDisabled || snapshot.eligibleCount < 2 || secondsLeft > 0} onPress={() => send("draw")} /> : <Text style={roomStyles.muted}>The room host or an admin can run this free draw.</Text>}
    </> : null}
  </Sheet>;
}

const s = StyleSheet.create({
  intro: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  introText: { flex: 1, gap: 3 }, heading: { color: ink.text, fontSize: 15, fontWeight: "600" },
  notice: { backgroundColor: "#E8CC970B", borderWidth: 1, borderColor: "#E8CC9724", borderRadius: 12, padding: 12, marginBottom: 12, gap: 7 },
  noticeText: { color: ink.gold, fontSize: 12, lineHeight: 18 },
  card: { backgroundColor: ink.bg, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: ink.line, gap: 12, marginBottom: 14 },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  status: { color: ink.gold, fontSize: 11, fontWeight: "700", letterSpacing: 1.4 },
  timer: { color: ink.text, fontSize: 18, fontWeight: "700", fontVariant: ["tabular-nums"] },
  match: { flexDirection: "row", alignItems: "center", gap: 6 },
  competitor: { flex: 1, minWidth: 0, alignItems: "center", gap: 5 },
  name: { color: ink.text, fontSize: 14, lineHeight: 19, textAlign: "center", fontWeight: "600" },
  score: { color: ink.gold, fontSize: 28, fontWeight: "700", fontVariant: ["tabular-nums"], maxWidth: "100%", textAlign: "center" },
  caption: { color: ink.muted, fontSize: 11 }, vs: { color: ink.muted, fontSize: 12, fontWeight: "700" },
  result: { color: ink.gold, fontSize: 20, lineHeight: 27, fontWeight: "700", textAlign: "center" },
  winner: { alignItems: "center", gap: 8, paddingVertical: 12 }, empty: { color: ink.muted, fontSize: 14, lineHeight: 21, paddingVertical: 18 },
  actions: { flexDirection: "row", gap: 8, marginVertical: 10 }, flex: { flex: 1 },
  button: { minHeight: 46, minWidth: 44, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, justifyContent: "center", alignItems: "center", backgroundColor: ink.raised, marginVertical: 4 },
  primary: { backgroundColor: ink.gold }, buttonText: { color: ink.text, fontSize: 14, fontWeight: "600", textAlign: "center" },
  people: { gap: 7 }, person: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.bg },
  personName: { flex: 1, color: ink.text, fontSize: 14 }, selected: { borderColor: ink.gold, backgroundColor: "#F0D5A414" },
  radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 1, borderColor: ink.muted }, radioSelected: { borderWidth: 5, borderColor: ink.gold },
  duration: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: ink.line },
});
