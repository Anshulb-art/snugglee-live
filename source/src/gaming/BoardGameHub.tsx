import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronLeft,
  Volume2,
  VolumeX,
  ShieldCheck,
  Info,
} from "lucide-react-native";
import * as Crypto from "expo-crypto";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import {
  EntryMode,
  GameKey,
  gameInfo,
  games,
  GameMove,
  Table,
} from "./catalog";
import { GameArtwork } from "./GameArtwork";
import { discoverGames, gameCategories, type GameCategory } from "./discovery";
import { GameBoard } from "./GameBoard";
import { BoardRoomContext, boardMaxWidth } from "./boardFit";
import { refreshDelay } from "./refreshPace";
import { useGameMusic } from "./useGameMusic";
import { GameVoiceControls } from "./GameVoiceControls";
import { MatchChat } from "./MatchChat";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { GamePresentationProvider, useBoardPresentation } from './BoardPrimitives';
import { MatchHeader, MatchClock } from "./MatchHeader";
import { gamePresentation } from './gamePresentation';
type Reply = {
  match: Table | null;
  settings: {
    paid_enabled: boolean;
    coin_entry: number;
    crystal_entry: number;
  };
  canHost: boolean;
  messages?: { id: string; senderId: string; senderName: string; body: string; createdAt: string }[];
};
type Command = {
  action: string;
  requestId?: string;
  matchId?: string;
  version?: number;
  game?: GameKey;
  currency?: EntryMode;
  price?: number;
  move?: GameMove;
  text?: string;
};
export function BoardGameHub({
  roomId,
  matchId,
  onNewMatch,
  visible,
  onClose,
  onParty,
  initialGame,
}: {
  roomId?: string;
  matchId?: string;
  onNewMatch?: () => void;
  visible: boolean;
  onClose: () => void;
  onParty: () => void;
  initialGame?: GameKey;
}) {
  const { width: windowWidth, height } = useWindowDimensions();
  const { session, wallet, refreshAccount } = useAuth(),
    uid = session?.user.id || "",
    insets = useSafeAreaInsets();
  // The room a match gets: boards use it to stay on one screen on short phones and wide tablets.
  const room = React.useMemo(
    () => ({ width: windowWidth, height: height - insets.top - insets.bottom }),
    [windowWidth, height, insets.top, insets.bottom],
  );
  const [data, setData] = useState<Reply | null>(null),
    [error, setError] = useState(""),
    [connectionError, setConnectionError] = useState(""),
    [busy, setBusy] = useState(false),
    [currency, setCurrency] = useState<EntryMode>("free"),
    [now, setNow] = useState(Date.now()),
    [retry, setRetry] = useState<Command | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [search, setSearch] = useState(
      initialGame ? gameInfo(initialGame).title : "",
    ),
    [category, setCategory] = useState<GameCategory>("All"),
    [review, setReview] = useState(false);
  const active = useRef(false),
    inFlight = useRef(false),
    sequence = useRef(0),
    applied = useRef(0),
    epoch = useRef(0),
    latest = useRef<Reply | null>(null);
  const table = data?.match || null,
    running = table?.status === "running",
    hasTable = table && ["lobby", "running"].includes(table.status),
    info = table ? gameInfo(table.game_key) : null;
  const music = useGameMusic(
    running ? table!.game_key : null,
    visible && !!running,
    { voiceActive },
  );
  const call = useCallback(
    async (command: Command) => {
      const seq = ++sequence.current,
        generation = epoch.current;
      const { data: value, error: failure } = await supabase.functions.invoke(
        "game-hub",
        { body: { ...(roomId ? { roomId } : { matchId }), ...command }, timeout: 15000 },
      );
      if (failure) {
        let message = failure.message;
        try {
          const payload = await failure.context?.json();
          if (payload?.error) message = payload.error;
        } catch {}
        throw Object.assign(
          Error(message || "Could not reach the game server"),
          { retriable: !failure.context || failure.context.status >= 500 },
        );
      }
      if (value?.error)
        throw Object.assign(Error(value.error), { retriable: false });
      if (!value || !("match" in value))
        throw Error("Game server update required");
      if (value.match && value.serverTime)
        value.match.clockOffset = Date.parse(value.serverTime) - Date.now();
      if (
        active.current &&
        generation === epoch.current &&
        seq >= applied.current
      ) {
        applied.current = seq;
        latest.current = value;
        setData(value);
        if (command.action !== "get") setError("");
        setConnectionError("");
      }
      return value as Reply;
    },
    [roomId, matchId, uid],
  );
  useEffect(() => {
    active.current = visible;
    epoch.current++;
    inFlight.current = false;
    setBusy(false);
    setConnectionError("");
    if (!visible) return;
    let cancelled = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!cancelled && !inFlight.current && AppState.currentState === "active")
        try {
          await call({ action: "get" });
        } catch (e) {
          if (!cancelled && !inFlight.current) setConnectionError((e as Error).message);
        }
      // Faster while waiting for another player, slower on your own turn (refreshPace).
      if (!cancelled) timer = setTimeout(poll, refreshDelay(latest.current?.match, uid));
    };
    void poll();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelled = true;
      active.current = false;
      epoch.current++;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [visible, call, uid]);
  useEffect(() => {
    setData(null);
    setError("");
    latest.current = null;
    setRetry(null);
  }, [roomId, matchId, uid]);
  useEffect(() => setReview(false), [table?.id]);
  useEffect(() => {
    setSearch(initialGame ? gameInfo(initialGame).title : "");
    setCategory("All");
  }, [initialGame, roomId]);
  const act = useCallback(
    async (command: Command) => {
      if (inFlight.current) { if (command.action === "chat") throw Error("Wait for the current move, then send again."); return; }
      const generation = epoch.current;
      inFlight.current = true;
      setBusy(true);
      setError("");
      const current = latest.current?.match;
      const request = command.requestId
        ? command
        : {
            ...command,
            requestId: Crypto.randomUUID(),
            matchId: current?.id,
            version: current?.version,
          };
      try {
        await call(request);
        if (generation !== epoch.current) return;
        setRetry(null);
        void refreshAccount();
      } catch (e) {
        if (generation !== epoch.current) return;
        setError((e as Error).message);
        if ((e as Error & { retriable?: boolean }).retriable === false) {
          setRetry(null);
          void call({ action: "get" }).catch(() => {});
        } else setRetry(request);
        if (command.action === "chat") throw e;
      } finally {
        if (generation === epoch.current) {
          inFlight.current = false;
          setBusy(false);
        }
      }
    },
    [call, refreshAccount],
  );
  const move = useCallback(
    (value: GameMove) => {
      void act({
        action: "move",
        move: { ...value, round: latest.current?.match?.state.extra?.round },
      });
    },
    [act],
  );
  const price =
    currency === "coins"
      ? data?.settings.coin_entry || 10
      : currency === "crystals"
        ? data?.settings.crystal_entry || 1
        : 0;
  const available = currency === "free" || data?.settings.paid_enabled;
  const fee = (mode: EntryMode, n: number) =>
    mode === "free" ? "Free" : `${n} ${mode} per player`;
  const reconnect = () => {
    const generation = epoch.current;
    setError("");
    setRetry(null);
    void call({ action: "get" }).catch((e) => {
      if (generation === epoch.current) setConnectionError(e.message);
    });
  };
  const confirm = (title: string, message: string, command: Command) => {
    const generation = epoch.current;
    const match = latest.current?.match;
    Alert.alert(title, message, [
      { text: "Not now", style: "cancel" },
      { text: "Confirm", onPress: () => {
        if (generation !== epoch.current) return;
        if (latest.current?.match?.id !== match?.id || latest.current?.match?.status !== match?.status) {
          setError("The table changed. Check the match before confirming.");
          return;
        }
        void act(command);
      } },
    ]);
  };
  const me = table?.players.findIndex((p) => p.id === uid) ?? -1,
    isHost = table?.host_id === uid,
    seconds = table
      ? Math.max(
          0,
          Math.ceil(
            (Date.parse(table.turnDeadline) - now - (table.clockOffset || 0)) /
              1000,
          ),
        )
      : 0;
  const roomGames = React.useMemo(() => discoverGames(search, category), [search, category]);
  const materialKey = table?.game_key ?? initialGame ?? 'pool';
  const material = gamePresentation(materialKey);
  const rematchPrice = table?.currency === "coins" ? data?.settings.coin_entry
    : table?.currency === "crystals" ? data?.settings.crystal_entry : 0;
  return (
    <GamePresentationProvider game={materialKey}>
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[
          s.root,
          { paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: material.background },
        ]}
      >
        <View style={[s.header, { backgroundColor: material.surface, borderColor: material.trim + '45' }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={roomId ? "Return to voice room" : "Return to game lobby"}
            style={s.iconButton}
          >
            <ChevronLeft color="#E3E9E5" size={25} />
          </Pressable>
          {info ? <View style={{ width: 44, height: 44, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: material.trim + '65' }}><GameArtwork game={materialKey} height={44}/></View> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[s.brand, { color: material.trim }]}>{roomId ? "IN THIS ROOM" : "MATCH"}{hasTable ? ` · ${fee(table.currency,table.price).toUpperCase()}` : ""}</Text>
            <Text style={[s.title, { color: material.text }]} numberOfLines={2}>
              {info?.title || "Games"}
            </Text>
          </View>
          {hasTable && info ? <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show game rules"
            onPress={() => Alert.alert(info.title, info.rules)}
            style={s.music}
          >
            <Info size={19} color={material.light} />
            <Text style={[s.small,{color:material.muted}]}>Rules</Text>
          </Pressable> : null}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{
              checked: music.enabled,
              disabled: !music.ready,
            }}
            accessibilityLabel="Game music"
            disabled={!music.ready}
            onPress={music.toggle}
            style={s.music}
          >
            {music.enabled ? (
              <Volume2 color={material.light} size={19} />
            ) : (
              <VolumeX color={material.muted} size={19} />
            )}
            <Text style={[s.small,{color:material.muted}]}>
              {music.enabled ? "Music on" : "Music off"}
            </Text>
          </Pressable>
        </View>
        {running && table ? <View style={[s.voice,{borderColor:material.light+'1F'}]}>
          <View style={{flex:1}}>
            <GameVoiceControls material={material} matchId={roomId ? undefined : table.id} enabled={visible} onActiveChange={setVoiceActive} />
          </View>
          <MatchClock table={table} seconds={seconds}/>
        </View> : null}
        {music.error ? <Text accessibilityRole="alert" style={[s.small, { paddingHorizontal: 18, color: "#E7BDAC" }]}>{music.error}</Text> : null}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >
          {error || connectionError || retry ? (
            <View style={s.error}>
              <Text style={s.errorText}>
                {error || connectionError ||
                  "The last action was interrupted. Retry it safely or refresh the table."}
              </Text>
              {retry ? (
                <View style={s.row}>
                  <Action
                    title="Retry same request"
                    disabled={busy}
                    onPress={() => void act(retry)}
                  />
                  <Action
                    secondary
                    title="Refresh table"
                    disabled={busy}
                    onPress={reconnect}
                  />
                </View>
              ) : (
                <Action
                  secondary
                  title="Reconnect"
                  onPress={reconnect}
                />
              )}
            </View>
          ) : null}
          {!data && !error && !connectionError ? (
            <ActivityIndicator color="#B7CCBE" style={{ margin: 30 }} />
          ) : null}
          {!hasTable && matchId ? (
            table ? <View style={[s.result,{backgroundColor:material.surface}]}>
              <Text style={s.eyebrow}>MATCH COMPLETE</Text>
              <Text style={s.sectionTitle}>{table.state.winners.length ? table.state.winners.map(i => table.players[i]?.name).join(" & ") + " won" : "Match ended"}</Text>
              <Text style={s.muted}>{table.state.result || "The table has closed."}</Text>
              <GameBoard table={table} uid={uid} busy onMove={move} />
              <Action title="Play another match" onPress={() => onNewMatch?.()} />
            </View> : <Text style={s.muted}>{error || connectionError ? "Reconnect to restore your table." : "Connecting to your table…"}</Text>
          ) : !hasTable ? (
            <>

              {table?.state.result ? (
                <View style={[s.result,{backgroundColor:material.surface}]}>
                  <Text style={s.sectionTitle}>
                    {table.state.winners.length
                      ? table.state.winners
                          .map((i) => table.players[i]?.name)
                          .join(" & ") + " won"
                      : "Match ended"}
                  </Text>
                  <Text style={s.muted}>{table.state.result}</Text>
                  <View style={s.row}>
                    <Action
                      title={review ? "Hide final board" : "View final board"}
                      secondary
                      onPress={() => setReview(!review)}
                    />
                    {data?.canHost ? (
                      <Action
                        title="Rematch"
                        disabled={busy || !!retry || (table.currency !== "free" && !data.settings.paid_enabled)}
                        onPress={() =>
                          confirm(
                            `Play ${info!.title} again?`,
                            `${fee(table.currency, rematchPrice ?? 0)}. Everyone joins and accepts the entry again.`,
                            {
                              action: "create",
                              game: table.game_key,
                              currency: table.currency,
                              price: rematchPrice,
                            },
                          )
                        }
                      />
                    ) : null}
                  </View>
                  {review ? (
                    <GameBoard
                      table={table}
                      uid={uid}
                      busy={true}
                      onMove={move}
                    />
                  ) : null}
                </View>
              ) : null}
              <View style={s.wallet}>
                <Text style={s.small}>YOUR BALANCE</Text>
                <View style={s.row}>
                  <SnuggleeCoin size={24} />
                  <Text style={s.balance}>
                    {Number(wallet?.coins || 0).toLocaleString()}{" "}
                    <Text style={s.muted}>coins</Text> ◇{" "}
                    {Number(wallet?.crystals || 0).toLocaleString()}{" "}
                    <Text style={s.muted}>crystals</Text>
                  </Text>
                </View>
              </View>
              <View style={s.segment} accessibilityRole="radiogroup" accessibilityLabel="Room entry mode">
                {(["free", "coins", "crystals"] as EntryMode[]).map((mode) => (
                  <Pressable
                    key={mode}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: currency === mode }}
                    onPress={() => setCurrency(mode)}
                    style={[s.segmentItem, currency === mode && s.segmentOn]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        currency === mode && { color: "#E9EFE9" },
                      ]}
                    >
                      {mode[0].toUpperCase() + mode.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={s.muted}>
                {currency === "free"
                  ? data?.canHost ? "Open a free table for your room." : "Ask the host to open a table for your room."
                  : available ? fee(currency, price) + " · charged only when the match starts."
                  : "This entry mode is currently unavailable. You can play for free."}
              </Text>
              <TextInput
                accessibilityLabel="Search games"
                placeholder={`Find a game · ${games.length} playable tables`}
                placeholderTextColor="#84988C"
                value={search}
                onChangeText={setSearch}
                style={{
                  minHeight: 48,
                  paddingHorizontal: 16,
                  color: "#E3E9E2",
                  backgroundColor: "#20342A",
                  borderRadius: 12,
                  marginTop: 14,
                }}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 12 }}
              >
                {gameCategories.map((c) => (
                  <Pressable
                    key={c}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: category === c }}
                    onPress={() => setCategory(c)}
                    style={[
                      s.ruleButton,
                      {
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        backgroundColor: category === c ? "#395743" : "#21352A",
                        borderRadius: 12,
                      },
                    ]}
                  >
                    <Text style={s.small}>{c}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={s.catalog}>
                {!roomGames.length && <View style={{width:"100%",paddingVertical:8}}>
                  <Text style={s.sectionTitle}>No games found</Text>
                  <Action title="Show all games" secondary onPress={()=>{setCategory("All");setSearch("");}}/>
                </View>}
                {roomGames.map((game) => (
                    <View key={game.key} style={s.gameCard}>
                      <View
                        style={{
                          margin: -10,
                          marginBottom: 0,
                          borderTopLeftRadius: 15,
                          borderTopRightRadius: 15,
                          overflow: "hidden",
                        }}
                      >
                        <GameArtwork game={game.key} height={120} />
                      </View>
                      <View style={s.cardTop}>
                        <Text style={[s.gameName, { flex: 1 }]}>
                          {game.title}
                        </Text>
                        <Pressable
                          accessibilityLabel={`${game.title} rules`}
                          style={s.iconButton}
                          onPress={() => Alert.alert(game.title, game.rules)}
                        >
                          <Info size={18} color="#7F9188" />
                        </Pressable>
                      </View>
                      <Text style={s.small}>{game.tag}</Text>
                      <Action
                        title={
                          data?.canHost ? "Open table" : "Host opens table"
                        }
                        disabled={
                          !data?.canHost || busy || !!retry || !available
                        }
                        secondary
                        onPress={() =>
                          confirm(
                            `Open ${game.title}?`,
                            `${fee(currency, price)}. Every player accepts this entry price. No prize pool or cash winnings.`,
                            {
                              action: "create",
                              game: game.key,
                              currency,
                              price,
                            },
                          )
                        }
                      />
                    </View>
                  ))}
              </View>
              <Pressable style={s.party} onPress={onParty}>
                <Text style={s.sectionTitle}>Quick Quiz & Truth or Dare</Text>
                <Text style={s.muted}>
                  Open the existing free room activities →
                </Text>
              </Pressable>
              <View style={s.note}>
                <ShieldCheck color="#98B8A5" size={18} />
                <Text style={[s.small, { flex: 1 }]}>
                  Check the table rules before you join. Some games use house rules.
                </Text>
              </View>
            </>
          ) : table ? (
            <>
              <MatchHeader table={table} uid={uid} busy={busy || !!retry} />
              {table.status === "lobby" ? (
                <View style={[s.lobby, { backgroundColor: material.surface, borderColor: material.trim + '38', borderWidth: 1 }]}>
                  <View
                    style={{
                      width: "100%",
                      borderRadius: 16,
                      overflow: "hidden",
                    }}
                  >
                    <GameArtwork game={table.game_key} height={185} />
                  </View>
                  <Text style={s.introTitle}>
                    {table.players.length}/{info!.seats} seats filled
                  </Text>
                  <Text style={s.muted}>
                    Ask friends in this voice room to tap Games and join this
                    table.
                  </Text>
                  {me < 0 ? (
                    <Action
                      title={`Join · ${fee(table.currency, table.price)}`}
                      disabled={
                        busy || !!retry || table.players.length >= info!.seats
                      }
                      onPress={() =>
                        confirm(
                          "Join this table?",
                          `${fee(table.currency, table.price)}. By joining you authorise this entry charge when the host starts. No winnings. Cancellation or a ten-minute inactive table refunds all entries.`,
                          {
                            action: "join",
                            currency: table.currency,
                            price: table.price,
                          },
                        )
                      }
                    />
                  ) : isHost ? (
                    <Action
                      title="Start match"
                      disabled={
                        busy || !!retry || table.players.length !== info!.seats
                      }
                      onPress={() => void act({ action: "start" })}
                    />
                  ) : (
                    <Text style={s.eyebrow}>
                      SEAT RESERVED · WAITING FOR HOST
                    </Text>
                  )}
                </View>
              ) : (
                <BoardRoomContext.Provider value={room}>
                  <View style={{ width: "100%", maxWidth: boardMaxWidth(table.game_key, room.width, room.height), alignSelf: "center" }}>
                    <GameBoard
                      availableHeight={room.height}
                      table={table}
                      uid={uid}
                      busy={busy || !!retry}
                      onMove={move}
                    />
                  </View>
                </BoardRoomContext.Provider>
              )}
              {busy ? (
                <ActivityIndicator color="#AEC6B6" style={{ marginTop: 12 }} />
              ) : null}
              {running && matchId && me >= 0 ? <MatchChat key={`${table.id}:${uid}`} messages={data?.messages || []} uid={uid} disabled={busy || !!retry} onSend={async text => { await act({ action: "chat", text }); }} /> : null}
              {me >= 0 && <Text style={[s.small,{color:material.muted}]}>Closing this screen keeps your seat. Reopen Games to reconnect.</Text>}
              <View style={s.row}>
                {me >= 0 ? (
                  <Action
                    secondary
                    title={running ? "Resign" : "Leave table"}
                    disabled={busy || !!retry}
                    onPress={() =>
                      confirm(
                        running ? "Resign this match?" : "Leave this table?",
                        running
                          ? "The other player or team wins. Your entry ticket is not refunded for resigning."
                          : "You have not been charged.",
                        { action: running ? "resign" : "leave" },
                      )
                    }
                  />
                ) : null}
                {!matchId && (isHost || data?.canHost) ? (
                  <Action
                    secondary
                    title="Cancel table"
                    disabled={busy || !!retry}
                    onPress={() =>
                      confirm(
                        "Cancel the table?",
                        "The match ends for everyone. Any captured entries will be refunded.",
                        { action: "cancel" },
                      )
                    }
                  />
                ) : null}
                {seconds === 0 ? (
                  <Action
                    secondary
                    title="Close inactive table"
                    disabled={busy || !!retry}
                    onPress={() => void act({ action: "timeout" })}
                  />
                ) : null}
              </View>

            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
    </GamePresentationProvider>
  );
}
function Action({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const material = useBoardPresentation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={() => { if (!disabled) onPress(); }}
      disabled={disabled}
      style={[s.action, { backgroundColor: material.trim, borderColor: material.light + '65' }, secondary && { backgroundColor: material.surface, borderColor: material.trim + '65' }, disabled && { opacity: 0.4 }]}
    >
      <Text style={[s.actionText, { color: material.background }, secondary && { color: material.text }]}>
        {title}
      </Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0E201E" },
  header: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderColor: "#24332B",
  },
  iconButton: {
    width: 40,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  brand: { fontSize: 9, letterSpacing: 2, color: "#8BA494", fontWeight: "700" },
  title: { fontSize: 21, fontWeight: "600", color: "#E5EBE6", marginTop: 3 },
  music: { alignItems: "center", gap: 4, padding: 5, minWidth: 44, minHeight: 44 },
  small: { fontSize: 11, color: "#9EAEA3", lineHeight: 17 },
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  content: {
    padding: 14,
    gap: 12,
    paddingBottom: 38,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 8 },

  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.4,
    color: "#B4C9BB",
    fontWeight: "700",
  },
  introTitle: {
    fontSize: 26,
    color: "#E9EEE9",
    fontWeight: "600",
    letterSpacing: -0.6,
  },
  muted: { fontSize: 13, lineHeight: 20, color: "#A0B0A5" },
  wallet: { backgroundColor: "#1C2821", padding: 15, borderRadius: 15, gap: 5 },
  balance: { fontSize: 18, color: "#D6C293", fontWeight: "600" },
  segment: {
    flexDirection: "row",
    padding: 4,
    borderWidth: 1,
    borderColor: "#35473B",
    borderRadius: 13,
  },
  segmentItem: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 9,
  },
  segmentOn: { backgroundColor: "#344D3C" },
  segmentText: { fontSize: 13, color: "#8EA493", fontWeight: "600" },
  catalog: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  gameCard: {
    width: "47%",
    flexGrow: 1,
    backgroundColor: "#1B2B32",
    borderWidth: 1,
    borderColor: "#304237",
    borderRadius: 18,
    padding: 10,
    gap: 8,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  symbol: { fontSize: 48, lineHeight: 57 },
  gameName: { fontSize: 17, color: "#E6EDE6", fontWeight: "600" },
  action: {
    backgroundColor: "#B7CDBA",
    borderRadius: 11,
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 14,
    marginTop: 6,
    borderWidth: 1,
    borderBottomWidth: 3,
    borderBottomColor: '#4D3826',
  },
  actionText: { fontSize: 12, fontWeight: "700", color: "#17281D" },
  secondary: {
    backgroundColor: "#2A3E30",
    borderWidth: 1,
    borderColor: "#3D5744",
  },
  party: { backgroundColor: "#1A2620", padding: 18, borderRadius: 15, gap: 5 },
  sectionTitle: { fontSize: 16, color: "#DFEADF", fontWeight: "600" },
  note: { flexDirection: "row", gap: 10, paddingVertical: 10 },
  result: { padding: 18, borderRadius: 16, backgroundColor: "#2A3D2E", gap: 5 },
  error: { padding: 15, borderRadius: 12, backgroundColor: "#382B27", gap: 9 },
  errorText: { color: "#EAC7BB", fontSize: 13, lineHeight: 20 },
  ruleButton: {
    minHeight: 40,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  lobby: {
    padding: 16,
    alignItems: "center",
    gap: 18,
    backgroundColor: "#19261F",
    borderRadius: 20,
    minHeight: 270,
  },
});
