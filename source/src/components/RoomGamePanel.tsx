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
import { LinearGradient } from "expo-linear-gradient";
import {
  Brain,
  Crown,
  Gamepad2,
  Grid3X3,
  ShieldCheck,
  MessagesSquare,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react-native";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { BoardGameHub } from "../gaming/BoardGameHub";
import { useGameMusic } from "../gaming/useGameMusic";
import { useRoomVoice } from "../room/LiveRoomProvider";
const social = [
  ["quiz", "Quick Quiz", "Five fast rounds", Brain, ["#385468", "#627F8B"]],
  [
    "truth",
    "Truth or Dare",
    "Friendly room prompts",
    MessagesSquare,
    ["#484557", "#766A83"],
  ],
  [
    "tictactoe",
    "Tic-tac-toe",
    "Classic two-player duel",
    Grid3X3,
    ["#31594F", "#609783"],
  ],
] as const;
export function RoomGamePanel(props: {
  roomId: string;
  canManage?: boolean;
  initialGame?: import("../gaming/catalog").GameKey;
  initialPartyGame?: "truth";
  visible: boolean;
  onClose: () => void;
}) {
  const [party, setParty] = useState(props.visible && props.initialPartyGame === "truth");
  useEffect(() => {
    if (!props.visible) setParty(false);
    else if (props.initialPartyGame === "truth") setParty(true);
  }, [props.visible, props.initialPartyGame]);
  return party ? (
    <PartyGamePanel {...props} onClose={() => setParty(false)} />
  ) : (
    <BoardGameHub
      roomId={props.roomId}
      initialGame={props.initialGame}
      visible={props.visible}
      onClose={props.onClose}
      onParty={() => setParty(true)}
    />
  );
}
function PartyGamePanel({
  roomId,
  canManage = false,
  visible,
  onClose,
  initialPartyGame,
}: {
  roomId: string;
  canManage?: boolean;
  visible: boolean;
  onClose: () => void;
  initialPartyGame?: "truth";
}) {
  const { session } = useAuth(),
    uid = session?.user.id ?? "";
  const roomVoice = useRoomVoice();
  const [game, setGame] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [now, setNow] = useState(Date.now());
  useEffect(() => { setGame(null); setError(""); }, [roomId, uid]);
  const active = useRef(false),
    requestVersion = useRef(0),
    generation = useRef(0),
    reading = useRef(false),
    mutating = useRef(false),
    queued = useRef(false),
    refreshRef = useRef<() => Promise<void>>(async () => {});
  const call = useCallback(
    async (action: string, payload: any = {}) => {
      const { data, error } = await supabase.rpc("room_game_action", {
        p_room: roomId,
        p_action: action,
        p_payload: payload,
      });
      if (error)
        throw new Error(
          error.code === "PGRST202"
            ? "Games are awaiting the server update."
            : error.message,
        );
      return data;
    },
    [roomId],
  );
  const refresh = useCallback(async () => {
    if (!active.current) return;
    if (reading.current || mutating.current) { queued.current = true; return; }
    reading.current = true;
    const request = ++requestVersion.current, scope = generation.current;
    try {
      const value = await call("get");
      if (active.current && scope === generation.current && request === requestVersion.current) {
        setError("");
        setGame((current: any) => current?.id === value?.id && current?.version > value?.version ? current : value);
      }
    } catch (e: any) {
      if (active.current && scope === generation.current && request === requestVersion.current) setError(e.message);
    } finally {
      reading.current = false;
      if (queued.current && active.current) { queued.current = false; void refreshRef.current(); }
    }
  }, [call]);
  refreshRef.current = refresh;
  useEffect(() => {
    ++generation.current;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { if (timer !== undefined) { clearInterval(timer); timer = undefined; } };
    const stateChanged = (state: string) => {
      const foreground = visible && !!uid && state === "active";
      if (active.current === foreground && (!foreground || timer !== undefined)) return;
      active.current = foreground;
      ++generation.current;
      ++requestVersion.current;
      stop();
      if (foreground) {
        setNow(Date.now());
        void refresh();
        timer = setInterval(() => { setNow(Date.now()); void refresh(); }, 1500);
      } else queued.current = false;
    };
    stateChanged(AppState.currentState);
    const app = AppState.addEventListener("change", stateChanged);
    return () => {
      active.current = false;
      ++generation.current;
      ++requestVersion.current;
      queued.current = false;
      stop();
      app.remove();
    };
  }, [visible, refresh, uid]);
  const act = async (action: string, payload: any = {}) => {
    if (mutating.current || !active.current) return;
    mutating.current = true;
    const scope = generation.current;
    setBusy(true);
    setError("");
    ++requestVersion.current;
    try {
      const next = await call(action, { ...payload, sessionId: game?.id, version: game?.version });
      ++requestVersion.current;
      if (active.current && scope === generation.current) setGame(next);
    } catch (e: any) {
      if (active.current && scope === generation.current) { setError(e.message); queued.current = true; }
    } finally {
      mutating.current = false;
      setBusy(false);
      if (queued.current && active.current) { queued.current = false; void refreshRef.current(); }
    }
  };
  const music = useGameMusic(game?.status === "running" && social.some(g => g[0] === game?.game_key) ? game.game_key : null, visible, { voiceActive: roomVoice.joined && roomVoice.listening });
  const state = game?.state || {},
    players = state.players || [],
    joined = players.some((p: any) => p.id === uid),
    myTurn = players[state.turn]?.id === uid,
    seconds = state.deadline
      ? Math.max(
          0,
          Math.ceil((new Date(state.deadline).getTime() - now) / 1000),
        )
      : 0;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <LinearGradient colors={["#09080F", "#12101D", "#09080F"]} style={s.root}>
        <View style={s.header}>
          <View style={{flex:1}}>
            <Text style={s.eyebrow}>SNUGGLEE PLAY</Text>
            <Text style={s.title}>Room activities</Text>
            <Text style={s.sub}>Voice stays connected while you play</Text>
          </View>
          <Pressable accessibilityRole="switch" accessibilityLabel="Game music" accessibilityState={{checked:music.enabled}} disabled={!music.ready} onPress={music.toggle} style={s.close}>
            {music.enabled ? <Volume2 color="#BDA8FF" size={20}/> : <VolumeX color="#92889F" size={20}/>}
          </Pressable>
          <Pressable accessibilityLabel="Back to games lounge" onPress={onClose} style={s.close}>
            <X color="#F7F4FF" size={20} />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient colors={["#241A3A", "#171321"]} style={s.hero}>
            <View style={s.heroIcon}>
              <Crown color="#F4D38C" size={28} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.heroTitle}>Play together</Text>
              <Text style={s.heroText}>
                Free shared activities for this voice room.
              </Text>
            </View>
            <ShieldCheck color="#8AE3C1" size={22} />
          </LinearGradient>
          {music.error ? <Text accessibilityRole="alert" style={s.errorText}>{music.error}</Text> : null}
          {error ? (
            <View style={s.error}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}
          <Section
            title="Playable games"
            sub="Real lobby, turns, score and result"
            icon={<Gamepad2 color="#BDA8FF" size={21} />}
          />
          {!game || game.status === "finished" ? (
            <>
              {game?.state?.result ? (
                <View style={s.result}>
                  <Trophy color="#F0CA78" size={18} />
                  <Text style={s.resultText}>{game.state.result}</Text>
                </View>
              ) : null}
              <View style={s.socialGrid}>
                {social.filter(([key]) => !initialPartyGame || key === initialPartyGame).map(([key, title, sub, Icon, colors]) => (
                  <Pressable
                    key={key}
                    disabled={!canManage || busy}
                    onPress={() => void act("create", { game: key })}
                    style={s.socialCard}
                  >
                    <LinearGradient colors={colors as any} style={s.socialIcon}>
                      <Icon color="#fff" size={22} strokeWidth={1.8} />
                    </LinearGradient>
                    <View style={{ flex: 1 }}>
                      <Text style={s.cardTitle}>{title}</Text>
                      <Text style={s.cardSub}>{sub}</Text>
                    </View>
                    <Text style={s.hostOnly}>
                      {canManage ? "START" : "HOST"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          {game ? (
            <GameSession
              uid={uid}
              game={game}
              state={state}
              players={players}
              joined={joined}
              myTurn={myTurn}
              seconds={seconds}
              busy={busy}
              canManage={canManage}
              act={act}
            />
          ) : null}
          <Pressable onPress={onClose} style={s.back}>
            <Text style={s.backText}>Return to room</Text>
          </Pressable>
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}
function Section({
  title,
  sub,
  icon,
}: {
  title: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <View style={s.sectionHead}>
      <View>
        <Text style={s.sectionTitle}>{title}</Text>
        <Text style={s.sectionSub}>{sub}</Text>
      </View>
      {icon}
    </View>
  );
}
function GameSession({
  uid,
  game,
  state,
  players,
  joined,
  myTurn,
  seconds,
  busy,
  canManage,
  act,
}: any) {
  const title = social.find((g) => g[0] === game.game_key)?.[1] ?? "Room game";
  return (
    <View style={s.session}>
      <Text style={s.sessionEyebrow}>{String(game.status).toUpperCase()}</Text>
      <Text style={s.sessionTitle}>{title}</Text>
      <View style={s.playerRail}>
        {players.map((p: any, i: number) => (
          <View key={p.id} style={[s.player, i === state.turn && s.playerOn]}>
            <Text style={s.playerName}>
              {p.name}
              {p.id === uid ? " · YOU" : ""}
            </Text>
            <Text style={s.playerScore}>{state.scores?.[p.id] || 0} pts</Text>
          </View>
        ))}
      </View>
      {game.status === "lobby" ? (
        <View style={s.actionRow}>
          <Action
            title={joined ? "Leave lobby" : "Join lobby"}
            disabled={busy}
            onPress={() => void act(joined ? "leave" : "join")}
          />
          {canManage ? (
            <Action
              title="Start game"
              gold
              disabled={busy || players.length < 2}
              onPress={() => void act("start")}
            />
          ) : null}
        </View>
      ) : null}
      {game.status === "running" && game.game_key === "quiz" ? (
        <>
          <Text style={s.prompt}>
            Round {state.round}/5 · {seconds}s{`\n`}
            {state.prompt}
          </Text>
          {state.options?.map((x: string, i: number) => (
            <Action
              key={i}
              title={x}
              disabled={
                busy ||
                !joined ||
                state.answered?.includes(uid) ||
                seconds === 0
              }
              onPress={() => void act("answer", { answer: i })}
            />
          ))}
        </>
      ) : null}
      {game.status === "running" && game.game_key === "truth" ? (
        <>
          <Text style={s.prompt}>
            {players[state.turn]?.name}'s turn{`\n`}
            {state.prompt}
          </Text>
          <View style={s.actionRow}>
            {["truth", "dare", "skip", "done"].map((x) => (
              <Action
                key={x}
                title={x}
                disabled={busy || !myTurn}
                onPress={() => void act(x)}
              />
            ))}
          </View>
        </>
      ) : null}
      {game.status === "running" && game.game_key === "tictactoe" ? (
        <>
          <Text style={s.prompt}>{players[state.turn]?.name}'s turn</Text>
          <View style={s.board}>
            {state.board?.map((mark: string, i: number) => (
              <Pressable
                key={i}
                disabled={busy || !myTurn || !!mark}
                onPress={() => void act("move", { cell: i })}
                style={s.cell}
              >
                <Text style={s.mark}>{mark}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {canManage && game.status !== "finished" ? (
        <Action
          title="End session"
          danger
          disabled={busy}
          onPress={() => void act("end")}
        />
      ) : null}
    </View>
  );
}
function Action({ title, onPress, disabled, gold, danger }: any) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        s.action,
        gold && s.actionGold,
        danger && s.actionDanger,
        disabled && { opacity: 0.45 },
      ]}
    >
      {disabled && title === "Start game" ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <Text
          style={[
            s.actionText,
            gold && { color: "#17120A" },
            danger && { color: "#FFB3BE" },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}
const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingTop: 54,
    paddingHorizontal: 20,
    paddingBottom: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#FFFFFF10",
  },
  eyebrow: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2,
    color: "#BDA7FF",
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -1,
    color: "#F9F7FF",
    marginTop: 3,
  },
  sub: { fontSize: 11, color: "#898394", marginTop: 4 },
  close: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: "#FFFFFF0B",
    borderWidth: 1,
    borderColor: "#FFFFFF12",
    alignItems: "center",
    justifyContent: "center",
  },
  content: { padding: 18, paddingBottom: 42 },
  hero: {
    minHeight: 112,
    borderRadius: 25,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    borderWidth: 1,
    borderColor: "#B99AFF28",
  },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "#F2CE8020",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: { color: "#fff", fontSize: 17, fontWeight: "900" },
  heroText: { color: "#ABA4B8", fontSize: 10.5, lineHeight: 16, marginTop: 4 },
  error: {
    padding: 12,
    borderRadius: 15,
    backgroundColor: "#64283A80",
    marginTop: 12,
  },
  errorText: { color: "#FFD2DA", fontSize: 11 },
  sectionHead: {
    marginTop: 24,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { color: "#F8F6FF", fontSize: 18, fontWeight: "900" },
  sectionSub: { color: "#777181", fontSize: 9.5, marginTop: 3 },
  currencyBar: {
    height: 46,
    borderRadius: 16,
    backgroundColor: "#14121B",
    padding: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 11,
  },
  currencyLabel: {
    color: "#706A78",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginHorizontal: 7,
  },
  currencyChip: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  currencyChipOn: { backgroundColor: "#6846F5" },
  currencyText: { color: "#8B8494", fontSize: 9, fontWeight: "900" },
  currencyTextOn: { color: "#fff" },
  arcadeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  arcadeCard: {
    width: "48.5%",
    padding: 9,
    borderRadius: 22,
    backgroundColor: "#15131C",
    borderWidth: 1,
    borderColor: "#FFFFFF12",
  },
  art: {
    height: 112,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  artImage: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
  },
  playLabel: {
    position: "absolute",
    right: 8,
    bottom: 7,
    color: "#FFF",
    fontSize: 7.5,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  cardTitle: {
    color: "#F8F5FF",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 10,
  },
  cardSub: { color: "#85808E", fontSize: 8.5, lineHeight: 12, marginTop: 3 },
  reward: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 8 },
  coin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#F1C565",
    borderWidth: 2,
    borderColor: "#FFF0B0",
    alignItems: "center",
    justifyContent: "center",
  },
  coinText: { fontSize: 8, fontWeight: "900", color: "#513409" },
  rewardText: { color: "#D9B96F", fontSize: 8, fontWeight: "800" },
  playSurface: {
    borderRadius: 24,
    backgroundColor: "#15131C",
    borderWidth: 1,
    borderColor: "#A888FF35",
    padding: 11,
  },
  playHero: {
    height: 180,
    borderRadius: 18,
    overflow: "hidden",
    justifyContent: "flex-end",
    padding: 15,
  },
  playImage: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
  },
  playClose: {
    position: "absolute",
    right: 10,
    top: 10,
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#08070BB8",
    alignItems: "center",
    justifyContent: "center",
  },
  playTitle: { color: "#fff", fontSize: 24, fontWeight: "900" },
  playInstruction: {
    color: "#B6AFBE",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 13,
  },
  choiceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 11 },
  choice: {
    minWidth: "30%",
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: "#FFFFFF08",
    borderWidth: 1,
    borderColor: "#FFFFFF10",
    alignItems: "center",
    justifyContent: "center",
    padding: 7,
  },
  choiceOn: { backgroundColor: "#6544C950", borderColor: "#B89EFF66" },
  choiceText: {
    color: "#F5F0FC",
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center",
  },
  progress: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "#FFFFFF10",
    marginTop: 13,
    overflow: "hidden",
  },
  progressFill: { height: 4, backgroundColor: "#9C7AFF" },
  claim: {
    height: 48,
    borderRadius: 16,
    backgroundColor: "#E7C77E",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 7,
    marginTop: 13,
  },
  claimText: {
    color: "#17120A",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  rules: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#0D241E",
    marginTop: 12,
  },
  rulesText: { flex: 1, color: "#9CC9BA", fontSize: 9, lineHeight: 14 },
  socialGrid: { gap: 9 },
  socialCard: {
    minHeight: 76,
    borderRadius: 20,
    padding: 11,
    backgroundColor: "#15131C",
    borderWidth: 1,
    borderColor: "#FFFFFF11",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  socialIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  hostOnly: {
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.2,
    color: "#B9A6F7",
  },
  result: {
    padding: 13,
    borderRadius: 17,
    backgroundColor: "#2A2213",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 10,
  },
  resultText: { color: "#F3D793", fontSize: 11, fontWeight: "700" },
  session: {
    padding: 15,
    borderRadius: 24,
    backgroundColor: "#15131C",
    borderWidth: 1,
    borderColor: "#A888FF38",
    gap: 10,
  },
  sessionEyebrow: {
    color: "#B59CFF",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  sessionTitle: { color: "#fff", fontSize: 21, fontWeight: "900" },
  playerRail: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  player: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: "#FFFFFF08",
  },
  playerOn: { backgroundColor: "#7252D840" },
  playerName: { color: "#F4F0FA", fontSize: 9, fontWeight: "800" },
  playerScore: { color: "#847D8D", fontSize: 7.5, marginTop: 2 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    minHeight: 42,
    paddingHorizontal: 15,
    borderRadius: 14,
    backgroundColor: "#6846F5",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
  },
  actionGold: { backgroundColor: "#E8C57C" },
  actionDanger: { backgroundColor: "#522532" },
  actionText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  prompt: {
    color: "#E8E3EF",
    fontSize: 13,
    lineHeight: 20,
    padding: 13,
    borderRadius: 16,
    backgroundColor: "#FFFFFF08",
  },
  board: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  cell: {
    width: "31.5%",
    aspectRatio: 1,
    borderRadius: 16,
    backgroundColor: "#211B30",
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { fontSize: 35, fontWeight: "900", color: "#B89EFF" },
  back: {
    height: 49,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#FFFFFF18",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  backText: { color: "#E8E2F0", fontSize: 11, fontWeight: "900" },
});
