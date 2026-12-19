import { getRoomTone, RoomToneProvider } from "./RoomTone";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Crown, Users, Share2, Sparkles, Radio, Home } from "../components/VoiceIcons";
import { StatusBar } from "expo-status-bar";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { RoomAdmission, RoomAccessPanel } from "../components/RoomAccessPanel";
import { RoomShareSheet } from "../components/RoomShareSheet";
import { RoomEditor } from "../components/RoomEditor";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LiveRoomBackdrop, getRoomStyle } from "../components/LiveRoomBackdrop";
import { RoomGamePanel } from "../components/RoomGamePanel";
import { RoomBlocks } from "../components/RoomBlocks";
import { CatalogGift, GiftAnimation, GiftTray } from "../components/GiftTray";
import { useCosmeticPreferences, useEffectQuality } from "../cosmetics/preferences";
import { useRoomSocial } from "../hooks/useRoomSocial";
import { useKeyboardVisible } from "../hooks/useKeyboardVisible";
import { sendRoomGift } from "../services/gifting";
import { controlRoomMic } from "../services/mic";
import { moderationRank } from "../services/roomModeration";
import { supabase } from "../services/supabase";
import { useLiveRoom } from "./LiveRoomProvider";
import { liveAction, RoomPerson } from "./api";
import { Action, ink, roomStyles as s, Sheet } from "./RoomSurface";
import { RoomHeader, RoomProfile } from "./RoomHeader";
import { MicSeatGrid } from "./RoomStage";
import { RoomChat } from "./RoomChat";
import { RoomActivityTiles, ActivityKey } from "./RoomActivityTiles";
import { RoomActivityPanel } from "./RoomActivityPanel";
import { microphoneLabel } from "./microphoneLabels";
import type { GameKey } from "../gaming/catalog";
import { RoomActionBar, RoomConnectionIndicator } from "./RoomActionBar";
import { RoomAmbience } from "./RoomAmbience";
import { RoomReactionsProvider } from "./RoomReactions";
import { RoomReactionLayer } from "./RoomReactionLayer";
import { RoomHeartOverlay, RoomHeartOverlayHandle, RoomHeartOrigin } from "./RoomHeartOverlay";
import { RoomJoinEvent } from "./RoomEvents";
import { useMemberDecorations } from "../services/memberDecorations";
import { useMyAppearance, HostThemeLayer, PrestigeRibbon, roomDecorationIds, StageAura } from "./RoomPrivileges";
import { useRoomVisitStart } from "./useRoomVisitStart";
import { useCreatedRoomBackground } from "./useCreatedRoomBackground";
import { UserQuickProfile } from "./UserQuickProfile";
import { AudiencePanel, MicRequestPanel, RoomSettingsSheet, SeatPanel, RoomMusicPanel } from "./RoomPanels";
import { ContributionPanel } from "./ContributionPanel";
import { ModerationHistory } from "./ModerationSheet";
type Panel =
  | "more"
  | "manage"
  | "audience"
  | "speakers"
  | "admins"
  | "requests"
  | "settings"
  | "info"
  | "music"
  | "history"
  | "blocks"
  | "supporters"
  | null;
export function LiveRoomScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, "Room">) {
  const live = useLiveRoom(),
    { profile, session, wallet, refreshAccount } = useAuth(),
    uid = session?.user.id ?? "",
    insets = useSafeAreaInsets();
  // A local visual preference. It must never change room policy or microphone state.
  const quietKey = "room-quiet-v1:" + uid;
  const [comfort, setComfort] = useState({ key: "", quiet: false });
  const preferenceVersion = useRef(0);
  const quiet = comfort.key === quietKey && comfort.quiet;
  useEffect(() => {
    let active = true;
    const generation = ++preferenceVersion.current;
    if (uid)
      void AsyncStorage.getItem(quietKey)
        .then((value) => {
          if (active && preferenceVersion.current === generation)
            setComfort({ key: quietKey, quiet: value === "on" });
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid, quietKey]);
  const toggleQuiet = () => {
    ++preferenceVersion.current;
    setComfort({ key: quietKey, quiet: !quiet });
    void AsyncStorage.setItem(quietKey, quiet ? "off" : "on").catch(() =>
      Alert.alert("Quiet view", "Your choice will last for this visit. We couldn’t save it on this device."),
    );
  };
  const [panel, setPanel] = useState<Panel>(null),
    [person, setPerson] = useState<RoomPerson | null>(null),
    [seat, setSeat] = useState<number | null>(null),
    [share, setShare] = useState(false),
    [access, setAccess] = useState(false),
    [editor, setEditor] = useState(false),
    [games, setGames] = useState(!!route.params.game),
    [gameChoice, setGameChoice] = useState<GameKey | undefined>(route.params.game),
    [partyChoice, setPartyChoice] = useState<"truth" | undefined>(),
    [activity, setActivity] = useState<"pk" | "lucky">("pk"),
    [activityOpen, setActivityOpen] = useState(false),
    [gift, setGift] = useState(false),
    [recipient, setRecipient] = useState<string | null>(null);
  const keyboard = useKeyboardVisible();
  // The provider stays alive for the mini player. Visual playback belongs
  // only to the route actually on screen, even during a stack transition.
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);
  const hearts = useRef<RoomHeartOverlayHandle>(null);
  const onHeartBurst = useCallback((amount: number, origin?: RoomHeartOrigin) => {
    hearts.current?.burst(amount, origin);
  }, []);
  const { width: screenWidth, height: screenHeight, fontScale = 1 } = useWindowDimensions();
  const visit = useRoomVisitStart(
    route.params.roomId,
    uid,
    live.active?.roomId === route.params.roomId && live.session.admitted ? live.session.visitId : undefined,
  );
  useEffect(() => {
    setPanel(null);
    setPerson(null);
    setSeat(null);
    setShare(false);
    setAccess(false);
    setEditor(false);
    setGift(false);
    setRecipient(null);
    setGames(!!route.params.game);
    setGameChoice(route.params.game);
    setPartyChoice(undefined);
    setActivityOpen(false);
  }, [route.params.roomId]);
  const [catalog, setCatalog] = useState<CatalogGift[]>([]),
    [catalogError, setCatalogError] = useState(""),
    [catalogBusy, setCatalogBusy] = useState(false);
  useEffect(() => {
    live.enter({
      roomId: route.params.roomId,
      shareOpenKey: route.params.shareOpenKey,
    });
  }, [route.params.roomId, route.params.shareOpenKey, live.enter]);
  useFocusEffect(
    useCallback(() => {
      live.enter({
        roomId: route.params.roomId,
        shareOpenKey: route.params.shareOpenKey,
      });
      live.setVisible(true);
      return () => live.setVisible(false);
    }, [live.setVisible, live.enter, route.params.roomId, route.params.shareOpenKey]),
  );
  const snapshot = live.snapshot?.room.id === route.params.roomId ? live.snapshot : null;
  // Once a host closes games, a stale invitation or open panel must not
  // reappear when games are allowed again.
  useEffect(() => {
    if (snapshot?.room.games_enabled === false) {
      setGames(false);
      setActivityOpen(false);
      setPartyChoice(undefined);
    }
  }, [snapshot?.room.games_enabled, route.params.roomId]);
  const completeBackgroundReset = useCallback(() => {
    navigation.setParams({ resetBackground: undefined });
  }, [navigation]);
  const createdBackground = useCreatedRoomBackground({
    requested: route.params.resetBackground === true,
    roomId: route.params.roomId,
    userId: uid,
    hostId: snapshot?.room.created_by,
    admitted: live.active?.roomId === route.params.roomId && live.session.admitted,
    backgroundUrl: snapshot?.room.background_url,
    onComplete: completeBackgroundReset,
    refresh: live.refresh,
  });
  const roomInFront = focused && foreground && live.visible;
  const effects = useCosmeticPreferences();
  const quality = useEffectQuality();
  const motion = effects.roomMotion && !quiet && roomInFront;
  const giftPlayback = effects.gifts && !quiet && roomInFront;
  // Suppress effects at the queue boundary. Disabling playback clears pending
  // gifts without stopping social updates or changing anyone's entitlements.
  const social = useRoomSocial(route.params.roomId, uid, !!snapshot && live.session.admitted, giftPlayback, live.session.visitId);
  const canShowStyles = !!uid && roomInFront && !quiet && !live.session.busy && live.session.admitted &&
    live.active?.roomId === route.params.roomId && !createdBackground.preparing;
  const appearance = useMyAppearance(canShowStyles ? uid : "", route.params.roomId, live.session.visitId);
  const decorations = useMemberDecorations(
    canShowStyles ? roomDecorationIds(snapshot, social.notices, visit.startedAt, effects.entrances) : [],
    [uid, route.params.roomId, live.session.visitId].join(":"),
  );
  const openActivity = (key: ActivityKey) => {
    if (snapshot?.room.games_enabled === false) return;
    Keyboard.dismiss();
    if (key === "pk" || key === "lucky") {
      setGames(false);
      setActivity(key);
      setActivityOpen(true);
      return;
    }
    setActivityOpen(false);
    setGameChoice(key === "dice" || key === "ludo" ? key : undefined);
    setPartyChoice(key === "truth" ? "truth" : undefined);
    setGames(true);
  };
  const back = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Main"));
  const openPerson = useCallback((p: RoomPerson) => {
    setPanel(null);
    setPerson(p);
  }, []);
  const loadCatalog = useCallback(async () => {
    setCatalogBusy(true);
    setCatalogError("");
    try {
      const { data, error } = await supabase
        .from("gift_catalog")
        .select("id,sku,name,coin_price,crystal_price,diamond_yield,artwork_key,rarity")
        .eq("active", true)
        .order("coin_price");
      if (error) throw error;
      setCatalog((data ?? []) as CatalogGift[]);
    } catch (e: any) {
      setCatalogError(e.message);
    } finally {
      setCatalogBusy(false);
    }
  }, []);
  useEffect(() => {
    if (gift) void loadCatalog();
  }, [gift, loadCatalog]);
  if (live.active?.roomId !== route.params.roomId || live.session.busy)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: ink.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color={ink.gold} />
        <Text style={[s.muted, { marginTop: 16 }]}>Connecting to room…</Text>
        <Action label="Back" onPress={back} />
      </View>
    );
  if (!live.session.admitted)
    return (
      <RoomAdmission
        busy={live.session.busy}
        error={live.session.error}
        code={live.session.code}
        onJoin={(password) => void live.session.retry(password)}
        onBack={() => {
          live.leave();
          back();
        }}
      />
    );
  if (!snapshot)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: ink.bg,
          padding: 24,
          justifyContent: "center",
        }}
      >
        <Text style={s.text}>{live.error || "Loading room…"}</Text>
        <Action label="Retry room" onPress={live.refresh} />
        <Action label="Minimize room" onPress={back} />
        <Action
          label="Leave room"
          onPress={() => {
            live.leave();
            back();
          }}
        />
      </View>
    );
  const host = snapshot.room.created_by === uid,
    own = snapshot.members.find((m) => m.user_id === uid),
    rank = moderationRank(
      { id: uid, platformRole: profile?.role, roomRole: own?.room_role },
      snapshot.room.created_by,
    ),
    canModerate = rank >= 2;
  if (createdBackground.preparing)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: ink.bg,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <ActivityIndicator color={ink.gold} />
        <Text style={[s.muted, { marginTop: 16 }]}>Preparing your room…</Text>
        <Action label="Minimize room" onPress={back} />
      </View>
    );
  const tone = getRoomTone(snapshot.room.theme_key, snapshot.room.background_url, quiet, snapshot.room.style_key);
  const hostStyles = canShowStyles ? decorations.forUser(snapshot.room.created_by) : [];
  const hostBanner = hostStyles.find(row => row.membership_decorations.category === "exclusive_banner");
  const tileWidth = fontScale >= 1.8 ? "100%" as const
    : fontScale > 1.15 || screenWidth < 345 ? "50%" as const : "33.33%" as const;
  const gamesAbove = !quiet && !keyboard && snapshot.room.games_enabled !== false;
  // Fit a third row on a typical phone. On smaller
  // screens the stage scrolls independently so chat stays in reach.
  const manySeats = Number(snapshot.room.seat_count) > 9;
  const stageShare = fontScale >= 1.5 ? 0.34 : manySeats ? 0.53 : 0.46;
  const stageInvite =
    !keyboard &&
    screenWidth >= 336 &&
    fontScale < 1.4 &&
    snapshot.members.some(
      (m) =>
        m.user_id === snapshot.room.created_by &&
        m.seat_number != null &&
        m.seat_number >= 1 &&
        m.seat_number <= (snapshot.room.seat_count ?? 9),
    );
  const invitation = snapshot.invites.find((i) => i.user_id === uid);
  const showGift = giftPlayback && !!social.giftEvents[0];
  const modalOpen = !!(invitation || panel || person || seat !== null || share || access || editor ||
    ((games || activityOpen) && snapshot.room.games_enabled !== false) || gift);
  const covered = modalOpen || showGift;
  const selectPanel = (p: Panel) => {
    setPanel(p);
    Keyboard.dismiss();
  };
  const viewHost = () => {
    const person = snapshot.members.find((member) => member.user_id === snapshot.room.created_by);
    if (person) openPerson(person);
    else {
      setPanel(null);
      navigation.navigate("MemberProfile", { userId: snapshot.room.created_by });
    }
  };
  const shareRoom = () => {
    setPanel(null);
    setShare(true);
  };
  const titles: Record<string, string> = {
    more: "Room menu",
    manage: "Manage room",
    audience: "People in this room",
    speakers: "People in this room",
    admins: "Room admins",
    requests: "Microphone requests",
    settings: "Room settings",
    info: "Room profile",
    music: "Room music",
    history: "Moderation history",
    blocks: "Room block list",
    supporters: "Top supporters",
  };
  const end = () =>
    Alert.alert(
      "End this live room for everyone?",
      "Everyone will leave the voice session. Your permanent room link stays the same.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End room",
          style: "destructive",
          onPress: () =>
            void liveAction(snapshot.room.id, "end")
              .then(() => {
                live.leave();
                back();
              })
              .catch((e) => Alert.alert("Could not end room", e.message)),
        },
      ],
    );
  return (
    <RoomToneProvider value={tone}>
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tone.base }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        {quiet ? (
          <View
            testID="room-quiet-background"
            pointerEvents="none"
            style={{ position: "absolute", left: 0, top: 0, bottom: 0, right: 0, backgroundColor: "#101423" }}
          />
        ) : (
          <LiveRoomBackdrop
            loadFullScene={roomInFront}
            themeKey={snapshot.room.theme_key}
            backgroundUrl={snapshot.room.background_url}
            hostId={snapshot.room.created_by}
            roomId={snapshot.room.id}
          />
        )}
        {!!hostStyles.length && (
          <HostThemeLayer rows={hostStyles}
            useImage={!snapshot.room.background_url && (!snapshot.room.theme_key || snapshot.room.theme_key === "midnight")} />
        )}
        {motion && quality !== "standard" && !covered && !keyboard && (
          <RoomAmbience themeKey={snapshot.room.theme_key} backgroundUrl={snapshot.room.background_url} dense={quality === "ultra"} />
        )}
        <View
          style={{
            flex: 1,
            paddingTop: insets.top,
            paddingBottom: keyboard ? 0 : Math.max(6, insets.bottom),
          }}
        >
          <RoomHeader
            snapshot={snapshot}
            width={screenWidth}
            fontScale={fontScale}
            hearts={social.total}
            giftCoins={social.giftCoins}
            onSupporters={() => selectPanel("supporters")}
            compact={keyboard || screenHeight < 630}
            onBack={back}
            onShare={stageInvite ? undefined : shareRoom}
            onMore={() => selectPanel("more")}
            onAudience={() => selectPanel("audience")}
            onProfile={() => selectPanel("info")}
            onHost={viewHost}
          />
          <RoomConnectionIndicator />
          {createdBackground.error ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry room background"
              onPress={createdBackground.retry}
              style={{
                paddingHorizontal: 18,
                paddingVertical: 10,
                minHeight: 44,
                backgroundColor: tone.base + "EA",
              }}
            >
              <Text style={{ color: tone.accent, fontSize: 12, fontWeight:"700" }}>
                Your background could not be updated. Tap to retry.
              </Text>
            </Pressable>
          ) : null}
          <RoomReactionsProvider
            key={`pip:${snapshot.room.id}:${uid}:${live.session.visitId ?? "joining"}`}
            serverOffset={social.serverOffset}
            motionEnabled={motion}
            enabled={!quiet && roomInFront && !modalOpen && snapshot.settings?.allow_reactions !== false}
          >
            <RoomJoinEvent
              roomId={snapshot.room.id}
              key={`arrival:${snapshot.room.id}:${uid}:${live.session.visitId ?? "joining"}`}
              visitKey={`${snapshot.room.id}:${uid}:${live.session.visitId ?? "joining"}`}
              quiet={quiet}
              entrancesEnabled={effects.entrances}
              paused={!roomInFront || keyboard || covered}
              avatarFor={id=>snapshot.members.find(member=>member.user_id===id)?.profiles.avatar_url}
              idleBanner={hostBanner && !keyboard && !covered
                ? <PrestigeRibbon row={hostBanner} name={snapshot.room.name} /> : null}
              arrivalRibbon={(id, name) => {
                const row = decorations.forUser(id).find(r => r.membership_decorations.category === "entrance_banner");
                return row ? <PrestigeRibbon row={row} name={name} arrival /> : null;
              }}
              notices={social.notices}
              identities={social.identities}
              startedAt={visit.startedAt}
              onPerson={(id) => {
                const p = snapshot.members.find((m) => m.user_id === id);
                if (p) openPerson(p);
                else {
                  const n = social.notices.find((n) => n.user_id === id);
                  if (n)
                    openPerson({
                      user_id: id,
                      room_role: "listener",
                      seat_number: null,
                      mic_muted: true,
                      profiles: { display_name: n.display_name },
                    });
                }
              }}
            >
              {!keyboard ? (
                <ScrollView
                  testID="room-stage-scroll"
                  style={{
                    flexGrow: 0,
                    maxHeight: Math.max(
                      150,
                      Math.min(
                        manySeats ? 414 : 366,
                        (screenHeight - insets.top - insets.bottom) * stageShare - (showGift && screenHeight < 740 ? 66 : 0),
                      ),
                    ),
                  }}
                  contentContainerStyle={{ paddingBottom: 4 }}
                  showsVerticalScrollIndicator={manySeats}
                  indicatorStyle="white"
                >
                  {!!hostStyles.length && <StageAura rows={hostStyles} />}
                  <MicSeatGrid
                    visible={live.visible}
                    viewerId={uid}
                    appearance={appearance}
                    quiet={quiet}
                    motionEnabled={motion && !covered && !keyboard}
                    animateIdleFrames={quality !== "standard"}
                    collection={
                      quiet ? "Minimal"
                      : snapshot.room.style_key === "moon" ? "Palace"
                      : snapshot.room.style_key === "radio" ? "Music"
                      : snapshot.room.style_key === "drift" ? "Minimal"
                      : getRoomStyle(snapshot.room.theme_key, snapshot.room.background_url)
                    }
                    snapshot={snapshot}
                    onPerson={openPerson}
                    onSeat={setSeat}
                    onInvite={stageInvite ? shareRoom : undefined}
                  />
                  {canModerate && snapshot.requests.length ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => selectPanel("requests")}
                      style={{ alignSelf: "center", padding: 12, minHeight:44, borderRadius:22, borderWidth:1, borderColor:tone.edge, backgroundColor:tone.panel+"EC" }}
                    >
                      <Text style={{ color: tone.accent, fontSize: 12, fontWeight:"700" }}>
                        {snapshot.requests.length} mic request
                        {snapshot.requests.length === 1 ? "" : "s"} waiting
                      </Text>
                    </Pressable>
                  ) : null}
                </ScrollView>
              ) : null}
            </RoomJoinEvent>
            {gamesAbove ? (
              <RoomActivityTiles
                key={snapshot.room.id}
                enabled
                foldable
                onActivity={openActivity}
                onScene={host ? () => selectPanel("settings") : undefined}
              />
            ) : null}
            {showGift && social.giftEvents[0] ? (
              <View
                pointerEvents="box-none"
                style={{ alignSelf: "center", flexShrink: 0, maxWidth: "100%" }}
              >
                <Pressable
                  accessibilityRole="button"
                  style={{ alignSelf: "center" }}
                  accessibilityLabel={`${social.giftEvents[0].sender} sent ${social.giftEvents[0].quantity} ${social.giftEvents[0].giftName} to ${social.giftEvents[0].recipient}. View sender's profile`}
                  onPress={() => {
                    void (async () => {
                      const event = social.giftEvents[0];
                      const receipt = await supabase
                        .from("gift_receipts")
                        .select(
                          "sender_id,profiles!gift_receipts_sender_id_fkey(display_name,avatar_url,public_id,role,verified)",
                        )
                        .eq("id", event.id)
                        .eq("room_id", snapshot.room.id)
                        .maybeSingle();
                      if (receipt.error || !receipt.data?.sender_id || !receipt.data.profiles)
                        throw new Error("Sender profile unavailable.");
                      const sender = receipt.data as any;
                      openPerson(
                        snapshot.members.find((m) => m.user_id === sender.sender_id) ?? {
                          user_id: sender.sender_id,
                          room_role: "listener",
                          seat_number: null,
                          mic_muted: true,
                          profiles: sender.profiles,
                        },
                      );
                    })().catch((e) => Alert.alert("Gift sender", e.message));
                  }}
                >
                  <GiftAnimation key={social.giftEvents[0].id} event={social.giftEvents[0]} onComplete={social.finishGift} compact />
                </Pressable>
              </View>
            ) : null}
            <RoomChat
              appearance={appearance}
              key={`chat:${snapshot.room.id}:${uid}:${live.session.visitId ?? "joining"}`}
              visible={roomInFront}
              quiet={quiet}
              giftReceipts={social.giftReceipts}
              identities={social.identities}
              roomId={snapshot.room.id}
              visitId={live.session.visitId}
              startedAt={visit.startedAt}
              visitError={visit.error}
              renderComposer={(composer, hasDraft) => (
                <RoomActionBar
                  composer={composer}
                  gamesAbove={gamesAbove}
                  expanded={screenWidth < 352 || fontScale >= 1.25 || hasDraft || (!gamesAbove && screenWidth < 396)}
                  reactionControl={
                    <RoomReactionLayer
                      roomId={snapshot.room.id}
                      userId={uid}
                      total={social.total}
                      enabled={snapshot.settings?.allow_reactions !== false}
                      onBurst={onHeartBurst}
                    />
                  }
                  onGift={() => {
                    setRecipient(null);
                    setGift(true);
                  }}
                  onGames={() => openActivity("games")}
                  onMore={() => selectPanel("more")}
                />
              )}
              onPerson={openPerson}
              onReport={(m) =>
                navigation.navigate("Safety", {
                  roomId: snapshot.room.id,
                  userId: m.user_id,
                  messageId: m.id,
                })
              }
            />
          </RoomReactionsProvider>
        </View>
        {/* Animate above the seats, chat and dock. Touches pass through to the room. */}
        <View
          testID="room-heart-viewport"
          pointerEvents="none"
          style={{
            position: "absolute",
            zIndex: 12,
            top: insets.top,
            bottom: keyboard ? 0 : Math.max(6, insets.bottom),
            left: 0,
            right: 0,
          }}
        >
          {motion && snapshot.settings?.allow_reactions !== false && (
            <RoomHeartOverlay
              key={`heart-effect:${snapshot.room.id}:${uid}:${live.session.visitId ?? "joining"}`}
              ref={hearts}
              quality={quality}
              roomId={snapshot.room.id}
            />
          )}
        </View>
      </View>
      {invitation ? (
        <Sheet
          title="Microphone invitation"
          visible
          onClose={() =>
            void liveAction(snapshot.room.id, "decline_invite", {
              id: invitation.id,
            })
              .then(live.refresh)
              .catch((e) => Alert.alert("Invitation", e.message))
          }
        >
          <Text style={s.text}>
            {snapshot.members.find((m) => m.user_id === invitation.invited_by)?.profiles.display_name ??
              "A room moderator"}{" "}
            invited you to {microphoneLabel(invitation.seat_number)}.
          </Text>
          <Text style={s.muted}>You enter muted and can turn your microphone on when ready.</Text>
          <Action
            label="Accept microphone"
            onPress={async () => {
              await liveAction(snapshot.room.id, "accept_invite", {
                id: invitation.id,
              });
              await live.refresh();
            }}
          />
          <Action
            label="Decline invitation"
            onPress={async () => {
              await liveAction(snapshot.room.id, "decline_invite", {
                id: invitation.id,
              });
              await live.refresh();
            }}
          />
        </Sheet>
      ) : null}
      <Sheet
        title={titles[panel ?? ""] ?? "Room"}
        visible={!!panel}
        onClose={() => setPanel(null)}
        scroll={panel !== "audience" && panel !== "speakers" && panel !== "admins" && panel !== "supporters"}
      >
        {panel === "more" ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3, marginBottom: 8 }}>
              <Action label="Share room" tile={{caption:"Share", icon:Share2, width: tileWidth}} onPress={shareRoom} />
              <Action label="People" tile={{caption:"People", icon:Users, width: tileWidth}} onPress={() => setPanel("audience")} />
              <Action label="Top supporters" tile={{caption:"Top fans", icon:Crown, width: tileWidth}} onPress={() => setPanel("supporters")} />
              <Action label="My frames & entrances" tile={{caption:"My looks", icon:Sparkles, width: tileWidth}}
                onPress={() => { setPanel(null); navigation.navigate("Cosmetics"); }} />
              <Action label="Preview entrances" tile={{caption:"Entrances", icon:Radio, width: tileWidth}}
                onPress={() => { setPanel(null); navigation.navigate("Cosmetics", { showEntrances: true }); }} />
              <Action label="Room information" tile={{caption:"Room info", icon:Home, width: tileWidth}} onPress={() => setPanel("info")} />
            </View>
            {host ? <Action label="Themes & room settings" onPress={() => setPanel("settings")} /> : null}
            <Action
              label={quiet ? "Turn off Quiet view" : "Turn on Quiet view"}
              onPress={() => {
                toggleQuiet();
                setPanel(null);
              }}
            />
            <Text style={[s.muted, { marginHorizontal: 4, marginBottom: 8 }]}>
              Quiet view hides artwork and effects on this device. Voice, chat and games stay available.
            </Text>
            {snapshot.settings?.music_enabled ? (
              <Action label="Music & audio" onPress={() => setPanel("music")} />
            ) : null}
            {own?.seat_number && !host ? (
              <Action
                label="Leave microphone"
                onPress={async () => {
                  await controlRoomMic({
                    roomId: snapshot.room.id,
                    action: "leave_mic",
                  });
                  await live.refresh();
                }}
              />
            ) : null}
            {canModerate ? (
              <Action
                label={`Mic requests (${snapshot.requests.length})`}
                onPress={() => setPanel("requests")}
              />
            ) : null}
            {host || ["owner", "super_admin"].includes(profile?.role ?? "") ? (
              <Action label="Manage room" onPress={() => setPanel("manage")} />
            ) : null}
            <Action
              label="Report room"
              onPress={() => {
                setPanel(null);
                navigation.navigate("Safety", { roomId: snapshot.room.id });
              }}
            />
            <Action
              label="Leave room"
              danger
              onPress={() => {
                setPanel(null);
                live.leave();
                back();
              }}
            />
          </>
        ) : null}
        {panel === "manage" ? (
          <>
            <Action label="Back to room menu" onPress={() => setPanel("more")} />
            {host ? (
              <>
                <Action label="Edit room & settings" onPress={() => setPanel("settings")} />
                <Action label="Admin management" onPress={() => setPanel("admins")} />
                <Action label="Moderation history" onPress={() => setPanel("history")} />
                <Action label="Room block list" onPress={() => setPanel("blocks")} />
              </>
            ) : null}
            {["owner", "super_admin"].includes(profile?.role ?? "") ? (
              <Action
                label="Moderation Control Center"
                onPress={() => {
                  setPanel(null);
                  navigation.navigate("ModerationCenter", { roomId: snapshot.room.id });
                }}
              />
            ) : null}
            {host ? <Action label="End room for everyone" danger onPress={end} /> : null}
          </>
        ) : null}
        {panel === "audience" || panel === "admins" || panel === "speakers" ? (
          <AudiencePanel
            key={panel}
            tab={panel === "admins" ? "Admins" : panel === "speakers" ? "On mic" : "Audience"}
            onPerson={openPerson}
          />
        ) : null}
        {panel === "supporters" ? <ContributionPanel onPerson={openPerson} /> : null}
        {panel === "requests" ? <MicRequestPanel onPerson={openPerson} /> : null}
        {panel === "settings" ? (
          <RoomSettingsSheet
            onAccess={() => {
              setPanel(null);
              setAccess(true);
            }}
            onCover={() => {
              setPanel(null);
              setEditor(true);
            }}
            onShare={shareRoom}
          />
        ) : null}
        {panel === "music" ? <RoomMusicPanel /> : null}
        {panel === "history" ? <ModerationHistory roomId={snapshot.room.id} /> : null}
        {panel === "blocks" ? (
          <>
            <ModerationHistory roomId={snapshot.room.id} blockOnly />
            <RoomBlocks roomId={snapshot.room.id} />
          </>
        ) : null}
        {panel === "info" ? (
          <RoomProfile
            snapshot={snapshot}
            viewerId={uid}
            hearts={social.total}
            onHost={viewHost}
            onPerson={openPerson}
            onAudience={() => selectPanel("audience")}
            onSpeakers={() => selectPanel("speakers")}
            onSupporters={() => selectPanel("supporters")}
            onShare={!snapshot.room.is_private || host || ["owner", "super_admin"].includes(profile?.role ?? "")
              ? shareRoom : undefined}
            onAdmins={host ? () => selectPanel("admins") : undefined}
            onEdit={host ? () => selectPanel("settings") : undefined}
          />
        ) : null}
      </Sheet>
      {person && roomInFront && !invitation ? (
        <UserQuickProfile
          identity={social.identities[person.user_id]}
          key={snapshot.room.id + ":" + uid + ":" + person.user_id}
          person={person}
          onClose={() => setPerson(null)}
          onGift={(id) => {
            setRecipient(id);
            setGift(true);
          }}
        />
      ) : null}
      {seat !== null ? <SeatPanel number={seat} onClose={() => setSeat(null)} onPerson={openPerson} /> : null}
      <RoomShareSheet visible={share} roomId={snapshot.room.id} onClose={() => setShare(false)} />
      <RoomAccessPanel
        visible={access}
        roomId={snapshot.room.id}
        onClose={() => {
          setAccess(false);
          void live.refresh();
        }}
      />
      <RoomEditor
        visible={editor}
        room={snapshot.room}
        userId={uid}
        onClose={() => setEditor(false)}
        onSaved={live.refresh}
      />
      <RoomGamePanel
        visible={games && snapshot.room.games_enabled !== false}
        roomId={snapshot.room.id}
        canManage={canModerate}
        initialGame={gameChoice}
        initialPartyGame={partyChoice}
        onClose={() => setGames(false)}
      />
      <RoomActivityPanel
        roomId={snapshot.room.id}
        visible={activityOpen && snapshot.room.games_enabled !== false}
        activity={activity}
        onClose={() => setActivityOpen(false)}
        onGift={(userId) => {
          if (
            userId === uid ||
            snapshot.room.gifts_enabled === false ||
            !snapshot.members.some((member) => member.user_id === userId)
          )
            return;
          setActivityOpen(false);
          setRecipient(userId);
          setGift(true);
        }}
      />
      <GiftTray
        visible={gift}
        catalog={catalog}
        loading={catalogBusy}
        error={catalogError}
        recipients={snapshot.members
          .filter((m) => m.user_id !== uid)
          .map((m) => ({
            id: m.user_id,
            name: m.profiles.display_name,
            host: m.user_id === snapshot.room.created_by,
          }))}
        initialRecipient={recipient}
        balance={wallet?.coins ?? 0}
        crystalBalance={wallet?.crystals ?? 0}
        official={!!profile?.unlimited_system_spend}
        enabled={snapshot.room.gifts_enabled !== false}
        onClose={() => {
          setGift(false);
          setRecipient(null);
        }}
        onRetry={() => void loadCatalog()}
        onRecharge={() => {
          setGift(false);
          setRecipient(null);
          navigation.navigate("Recharge");
        }}
        onSend={async (g, to, quantity) => {
          const result = await sendRoomGift({
            roomId: snapshot.room.id,
            recipientId: to,
            giftId: g.id,
            quantity,
          });
          social.rememberGift({
            id: result.receipt_id,
            senderId: uid,
            recipientId: to,
            giftId: g.id,
            giftName: g.name,
            artwork: g.artwork_key,
            sender: profile?.display_name ?? "You",
            recipient: snapshot.members.find((m) => m.user_id === to)?.profiles.display_name ?? "Member",
            quantity,
            system: result.system_spend,
          });
          setGift(false);
          setRecipient(null);
          await refreshAccount();
        }}
      />
    </KeyboardAvoidingView>
    </RoomToneProvider>
  );
}
