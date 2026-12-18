import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { useLiveRoom } from "../room/LiveRoomProvider";
import { useRoomVoiceAudioActive } from "../hooks/useRoomVoiceAudioActive";
import { useGameVoiceAudioActive } from "../gaming/useGameVoice";
import { acquirePrivateScreen } from "../components/PhotoLightbox";
import { ArrowLeft, ChevronRight, Languages, Lock, Mic, Send, Square } from "../components/VoiceIcons";
import { defaultLocale, localeLabel, matchVoice, VoicePicker } from "./VoicePicker";
import { FriendPortrait } from "./FriendPortrait";
import { FriendContactButton } from "./FriendContacts";
import {
  FriendSession,
  friends,
  moods,
  inputLimit,
  type Friend,
  type PrivateEngine,
} from "./FriendSession";

const mobile = Platform.OS === "android" || Platform.OS === "ios";
const onPhone = mobile ? requireOptionalNativeModule<PrivateEngine>("PrivateFriend") : null;
const model = Platform.OS === "ios" ? "Apple Intelligence" : "Gemini Nano";
const foreground = () => AppState.currentState === "active";
async function requestMic() {
  // iOS prompts for both permissions inside the on-device recognizer.
  if (Platform.OS !== "android") return Platform.OS === "ios";
  if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) return true;
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: "Talk to your AI friend",
    message: "Listen to one message on this device when you tap the microphone.",
    buttonPositive: "Allow",
    buttonNegative: "Not now",
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}
function Button({ label, action }: { label: string; action: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => [s.action, pressed && s.pressed]}
    >
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
}

type Props = NativeStackScreenProps<RootStackParamList, "PrivateFriend">;
export function PrivateFriendScreen({ navigation, route }: Props) {
  return (
    <FriendPanel
      navigation={navigation}
      initialFriend={route?.params?.friend}
      onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Main"))}
    />
  );
}

type RoomProps = Pick<NativeStackScreenProps<RootStackParamList, "Room">, "navigation"> & {
  roomId: string;
};
export function RoomFriendPanel({ navigation, roomId }: RoomProps) {
  const room = useLiveRoom();
  return <FriendPanel roomId={roomId} navigation={navigation} onBack={room.endFriend} />;
}

// Only an embedded panel with a reservation for this visit may use the solo
// room path. No navigation parameter can turn a shared chat into a private one.
function FriendPanel({
  navigation,
  roomId,
  initialFriend,
  onBack,
}: {
  navigation: Pick<Props["navigation"], "addListener">;
  roomId?: string;
  initialFriend?: Friend;
  onBack: () => void;
}) {
  const { session, profile } = useAuth();
  const id = session?.user.id;
  const adult = !!id && id === profile?.id && profile.age_confirmed && profile.onboarding_completed;
  const room = useLiveRoom();
  const inRoom = roomId !== undefined;
  const hasRoom =
    inRoom &&
    room.friendActive &&
    room.active?.roomId === roomId &&
    room.session.admitted &&
    !!room.session.visitId &&
    room.visible &&
    !room.error &&
    room.snapshot?.room.id === roomId &&
    room.snapshot.members.length === 1 &&
    room.snapshot.members[0]?.user_id === id;
  const roomBusy = useRoomVoiceAudioActive();
  const gameBusy = useGameVoiceAudioActive();
  const focused = useIsFocused();
  const [present, setPresent] = useState(foreground);
  const [picker, setPicker] = useState(false);
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const chat = useMemo(
    () =>
      new FriendSession({
        engine: onPhone,
        initialFriend,
        microphone: requestMic,
        active: foreground,
        locale: defaultLocale(),
        protect: acquirePrivateScreen,
        findVoice: matchVoice,
      }),
    [id, initialFriend, roomId],
  );
  const data = useSyncExternalStore(chat.subscribe, chat.read, chat.read);
  const { status, friend, phase, turns, voice, audible, locale, draft, languageReady, notice } = data;
  const ready = status === "ready";
  const idle = phase === "idle";
  const enabled = status !== "off";
  const allow =
    !!onPhone &&
    adult &&
    focused &&
    present &&
    (inRoom ? hasRoom : room.active === null) &&
    !roomBusy &&
    !gameBusy;

  useLayoutEffect(() => {
    chat.allow(allow);
    return () => chat.allow(false);
  }, [chat, allow]);
  useLayoutEffect(() => {
    // Cancel even before React has committed a navigation or background transition.
    const blur = navigation.addListener("blur", () => chat.allow(false));
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setPresent(true);
      // The first iOS microphone prompt can briefly make the app inactive.
      else if (state !== "inactive" || chat.read().phase !== "listening") {
        chat.allow(false);
        setPresent(false);
      }
    });
    return () => {
      sub.remove();
      blur();
    };
  }, [chat, navigation]);
  useEffect(() => {
    if (!ready || !allow) setPicker(false);
  }, [ready, allow, chat]);
  useLayoutEffect(() => {
    if (!inRoom) return;
    if (!focused || !adult || gameBusy || !hasRoom) {
      chat.allow(false);
      room.endFriend();
      return;
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      chat.allow(false);
      room.endFriend();
      return true;
    });
    return () => back.remove();
  }, [chat, inRoom, focused, adult, gameBusy, hasRoom, room.endFriend]);
  const close = () => {
    chat.allow(false);
    onBack();
  };
  const disable = () => {
    chat.clear("Conversation cleared.");
    if (inRoom) onBack();
  };
  const switchFriend = (name: Friend) => {
    if (friend === name) return;
    if (!turns.length && !draft && idle) {
      chat.selectFriend(name);
      return;
    }
    Alert.alert(
      "Start fresh with " + name + "?",
      "Switching clears this conversation and stops any audio.",
      [
        { text: "Keep chatting", style: "cancel" },
        { text: "Switch & clear", onPress: () => chat.selectFriend(name) },
      ],
    );
  };
  const accent = friends[friend].accent;
  const options = (
    <View style={s.moods}>
      {(Object.keys(moods) as Array<keyof typeof moods>).map((item) => (
        <Pressable
          key={item}
          accessibilityRole="radio"
          accessibilityState={{ checked: item === data.mood }}
          disabled={!idle}
          onPress={() => chat.chooseMood(item)}
          style={({ pressed }) => [
            s.pill,
            item === data.mood && { backgroundColor: accent },
            pressed && s.pressed,
          ]}
        >
          <Text style={[s.smallStrong, item === data.mood && s.ink]}>{item}</Text>
        </Pressable>
      ))}
    </View>
  );
  const badge = (
    <View style={s.badge}>
      <Lock size={15} color="#BEECDD" />
      <Text style={s.badgeText}>On this device</Text>
    </View>
  );

  function blocked() {
    const message = !adult
      ? "Private AI chat is for signed-in adults who have completed setup."
      : !mobile
        ? "Private chat requires the Android or iPhone app."
        : !onPhone
          ? "Use a new Snugglee build with on-device AI support."
          : room.active && !inRoom
            ? "Leave your live room before starting a private conversation. A minimized room can still use audio."
            : gameBusy
              ? "Turn off game voice before starting a private conversation."
              : roomBusy
                ? "Waiting for room audio to disconnect. If this continues, restart the app to reset audio."
                : "";
    return (
      <View style={s.center}>
        <Lock size={38} color="#C3B3FF" />
        <Text style={s.heading}>AI friend is off</Text>
        <Text style={[s.body, s.centerText]}>{message}</Text>
        {adult && onPhone && room.active && !inRoom && (
          <Button
            label="Leave room"
            action={() =>
              Alert.alert(
                "Leave your live room?",
                "Your AI friend will stay off until you turn it on.",
                [
                  { text: "Stay", style: "cancel" },
                  { text: "Leave room", onPress: () => room.leave() },
                ],
              )
            }
          />
        )}
      </View>
    );
  }

  function setup() {
    const busy = status === "preparing" || status === "checking";
    return (
      <ScrollView contentContainerStyle={s.setup}>
        {badge}
        <Text style={s.heading}>Who would you like{"\n"}to talk to?</Text>
        <View style={s.pair}>
          {(Object.keys(friends) as Friend[]).map((name) => {
            const selected = friend === name;
            const tint = friends[name].accent;
            return (
              <Pressable
                key={name}
                accessibilityRole="radio"
                accessibilityLabel={name + ", " + friends[name].gender + " AI friend"}
                accessibilityState={{ checked: selected }}
                disabled={enabled}
                onPress={() => switchFriend(name)}
                style={({ pressed }) => [
                  s.choice,
                  selected && { borderColor: tint },
                  pressed && s.pressed,
                ]}
              >
                <LinearGradient
                  style={s.portrait}
                  colors={name === "Mira" ? ["#54303B", "#30222D"] : ["#43355E", "#282238"]}
                >
                  <FriendPortrait name={name} size={110} phase="idle" />
                  <Text style={s.name}>{name}</Text>
                  <Text style={[s.sub, { color: tint }]}>
                    {name === "Mira" ? "Female · gentle" : "Male · playful"}
                  </Text>
                </LinearGradient>
              </Pressable>
            );
          })}
        </View>
        {id && <FriendContactButton owner={id} friend={friend} />}
        {options}
        {status === "off" ? (
          <>
            <Text style={[s.body, s.centerText]}>
              {inRoom
                ? "Only you can hear the AI. If someone joins, the AI switches off and room audio returns muted. "
                : ""}
              Snugglee keeps this chat in memory only. Leaving, switching it off or putting the app in
              the background clears it.
            </Text>
            <Text style={[s.sub, s.centerText]}>
              {model} runs locally on supported phones. Voice and language choices vary. Your keyboard
              has its own privacy settings.
              {Platform.OS === "android"
                ? " Google receives ML Kit usage and performance metrics."
                : ""}
            </Text>
            <Text style={[s.sub, s.centerText]}>
              AI can make mistakes. For urgent help, contact someone you trust or local emergency
              services.
            </Text>
            {!!notice && <Text style={s.notice}>{notice}</Text>}
            <Button label={"Turn on " + friend} action={() => void chat.enable()} />
          </>
        ) : busy ? (
          <>
            <ActivityIndicator size="large" color={accent} />
            <Text style={s.body}>
              {status === "preparing"
                ? "Preparing the model on your phone…"
                : "Checking on-device support…"}
            </Text>
          </>
        ) : (
          <>
            <Text style={[s.body, s.centerText]}>
              {status === "downloadable"
                ? "Gemini Nano needs a one-time download. It uses device storage and may use mobile data. Wi-Fi is recommended."
                : status === "downloading"
                  ? "Your phone is still downloading Gemini Nano. Check again when it finishes."
                  : Platform.OS === "ios"
                    ? "Apple Intelligence isn’t ready. Check that you have a supported iPhone with iOS 26 or newer, Apple Intelligence enabled, and its model installed."
                    : "Gemini Nano isn’t available right now. This feature requires a supported Android phone with AICore. There is no cloud fallback."}
            </Text>
            <Button
              label={status === "downloadable" ? "Download on Wi-Fi or mobile data" : "Check again"}
              action={() => void chat.enable(status === "downloadable")}
            />
          </>
        )}
      </ScrollView>
    );
  }

  const talking = !idle;
  const hasDraft = !!draft.trim();
  const openVoices = () => {
    Keyboard.dismiss();
    setPicker(true);
  };
  const phaseLabel =
    phase === "listening"
      ? "Listening…"
      : phase === "thinking"
        ? "Thinking…"
        : phase === "speaking"
          ? "Speaking…"
          : "";
  return (
    <LinearGradient
      colors={inRoom ? ["#20182CDD", "#191526BF", "#151220FA"] : ["#251D33", "#191526", "#151220"]}
      style={[s.page, { paddingTop: insets.top + 6, paddingBottom: Math.max(10, insets.bottom) }]}
    >
      <StatusBar style="light" />
      <View style={s.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={inRoom ? "Back to room and clear chat" : "Back and clear chat"}
          onPress={close}
          style={s.round}
        >
          <ArrowLeft size={24} />
        </Pressable>
        <View style={s.flex}>
          <Text accessibilityRole="header" style={s.name}>
            AI friend
          </Text>
          {inRoom && (
            <Text style={s.sub} numberOfLines={1}>
              {room.snapshot?.room.name} · Private
            </Text>
          )}
        </View>
        <Text style={s.sub}>{allow && enabled ? "On" : "Off"}</Text>
        <Switch
          accessibilityLabel="Enable AI friend"
          value={allow && enabled}
          disabled={!allow}
          onValueChange={(on) => (on ? void chat.enable() : disable())}
          trackColor={{ true: accent, false: "#524859" }}
          thumbColor="#FFFAF5"
        />
      </View>
      {!allow ? (
        blocked()
      ) : !ready ? (
        setup()
      ) : (
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={s.strip}>
            <Pressable
              style={s.identity}
              accessibilityRole="button"
              accessibilityLabel="Switch AI friend"
              onPress={() => switchFriend(friend === "Mira" ? "Arin" : "Mira")}
            >
              <FriendPortrait name={friend} phase={phase} size={46} />
              <View>
                <Text style={s.name}>{friend}</Text>
                <Text style={[s.sub, { color: accent }]}>Switch</Text>
              </View>
            </Pressable>
            <Pressable
              style={[s.selector, !idle && s.pressed]}
              disabled={!idle}
              accessibilityRole="button"
              accessibilityLabel={"Voice and language, " + localeLabel(locale)}
              onPress={openVoices}
            >
              <Languages color={accent} size={21} />
              <View style={s.flex}>
                <Text numberOfLines={1} style={s.smallStrong}>
                  {localeLabel(locale)}
                </Text>
                <Text numberOfLines={1} style={s.sub}>
                  {voice?.name || "Choose a voice"}
                </Text>
              </View>
              <ChevronRight size={16} />
            </Pressable>
          </View>
          <ScrollView
            ref={scroll}
            style={s.flex}
            contentContainerStyle={s.chat}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (turns.length) scroll.current?.scrollToEnd({ animated: false });
            }}
          >
            {!turns.length ? (
              <View style={s.empty}>
                <FriendPortrait name={friend} phase={phase} size={100} />
                <Text style={s.heading}>What’s on your mind?</Text>
                {id && <FriendContactButton owner={id} friend={friend} />}
                {options}
                <Text style={[s.body, s.centerText]}>
                  Type or tap the mic to talk. It stops after one message. Replies start silent.
                </Text>
              </View>
            ) : (
              turns.map((turn, i) => (
                <View key={i} style={s.turn}>
                  <View style={[s.bubble, s.user, { backgroundColor: accent }]}>
                    <Text style={[s.message, s.ink]}>{turn.user}</Text>
                  </View>
                  {!!turn.reply && (
                    <View style={s.answer}>
                      <FriendPortrait
                        name={friend}
                        size={34}
                        phase={i === turns.length - 1 && phase === "speaking" ? "speaking" : "idle"}
                      />
                      <View style={[s.bubble, s.reply]}>
                        <Text style={s.message}>{turn.reply}</Text>
                      </View>
                    </View>
                  )}
                </View>
              ))
            )}
            {talking && (
              <Text accessibilityLiveRegion="polite" style={[s.body, { color: accent }]}>
                {phaseLabel}
              </Text>
            )}
          </ScrollView>
          <View style={s.footer}>
            {!languageReady && (
              <Pressable accessibilityRole="button" onPress={openVoices}>
                <Text style={s.notice}>This AI language isn’t available. Choose another region.</Text>
              </Pressable>
            )}
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={s.notice}>
                {notice}
              </Text>
            )}
            <View style={s.spread}>
              {badge}
              {voice ? (
                <View style={s.inline}>
                  <Text style={s.smallStrong}>Read aloud</Text>
                  <Switch
                    accessibilityLabel="Read replies aloud"
                    value={audible}
                    onValueChange={(v) => chat.setAudible(v)}
                    trackColor={{ true: accent, false: "#51485F" }}
                    thumbColor="#FFFAF5"
                  />
                </View>
              ) : (
                <Pressable
                  disabled={!idle}
                  accessibilityRole="button"
                  style={s.voiceButton}
                  onPress={openVoices}
                >
                  <Text style={[s.smallStrong, { color: accent }]}>Set up voice</Text>
                </Pressable>
              )}
            </View>
            <View style={s.composer}>
              <TextInput
                style={s.input}
                accessibilityLabel="Private message"
                placeholderTextColor="#B6AFC4"
                value={draft}
                editable={idle && languageReady}
                multiline
                maxLength={inputLimit}
                placeholder={phaseLabel || "Message " + friend}
                onChangeText={(value) => chat.edit(value)}
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                textContentType="none"
                importantForAutofill="noExcludeDescendants"
                keyboardAppearance="dark"
              />
              <Pressable
                accessibilityLabel={talking ? "Stop" : hasDraft ? "Send message" : "Talk for one turn"}
                accessibilityRole="button"
                disabled={!languageReady && !talking}
                onPress={() => {
                  if (talking) chat.stop();
                  else if (hasDraft) void chat.send();
                  else {
                    Keyboard.dismiss();
                    void chat.listen();
                  }
                }}
                style={({ pressed }) => [
                  s.round,
                  { backgroundColor: accent },
                  (pressed || !languageReady) && s.pressed,
                ]}
              >
                {talking ? (
                  <Square size={19} color="#191526" />
                ) : hasDraft ? (
                  <Send size={23} color="#191526" />
                ) : (
                  <Mic size={24} color="#191526" />
                )}
              </Pressable>
            </View>
            <Text style={[s.tiny, s.centerText]}>
              {inRoom
                ? "Private · AI stops when someone joins"
                : "AI can make mistakes · Leaving clears this chat"}
            </Text>
          </View>
          <VoicePicker
            visible={picker}
            locale={locale}
            voices={data.voices}
            gender={friends[friend].gender}
            selectedId={voice?.id}
            sampling={data.sampling}
            onSample={(v, t) => void chat.sample(v, t)}
            onClose={() => {
              chat.stop();
              setPicker(false);
            }}
            onSelect={(region, v) => {
              chat.chooseVoice(region, v);
              setPicker(false);
            }}
          />
        </KeyboardAvoidingView>
      )}
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  round: {
    height: 46,
    width: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#342D42",
  },
  setup: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    gap: 16,
    paddingTop: 6,
    paddingBottom: 16,
    maxWidth: 540,
    width: "100%",
    alignSelf: "center",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 16 },
  heading: {
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.75,
    fontWeight: "800",
    color: "#FFF9F2",
    textAlign: "center",
  },
  name: { color: "#FFF9F2", fontSize: 21, fontWeight: "800", letterSpacing: -0.55 },
  body: { color: "#E5DEEC", fontSize: 15, lineHeight: 21 },
  sub: { color: "#C4BBD0", fontSize: 13, lineHeight: 18 },
  tiny: { color: "#B8AFC5", fontSize: 12, lineHeight: 16 },
  smallStrong: { fontSize: 13, fontWeight: "700", color: "#FFF9F2" },
  centerText: { textAlign: "center" },
  ink: { color: "#211526" },
  pair: { flexDirection: "row", gap: 12, alignSelf: "stretch" },
  choice: { flex: 1, borderRadius: 26, borderWidth: 2, borderColor: "transparent", overflow: "hidden" },
  portrait: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 3,
    gap: 3,
    flex: 1,
    borderRadius: 23,
  },
  moods: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: 6 },
  pill: {
    minHeight: 42,
    paddingHorizontal: 11,
    borderRadius: 24,
    justifyContent: "center",
    backgroundColor: "#383045",
  },
  pressed: { opacity: 0.58 },
  action: {
    alignSelf: "stretch",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFAB91",
  },
  actionText: { fontSize: 16, fontWeight: "800", textAlign: "center", color: "#281721" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: "#263B3D",
  },
  badgeText: { fontSize: 12, color: "#BEECDD", fontWeight: "700" },
  notice: { color: "#FFD6A7", fontSize: 14, lineHeight: 19, textAlign: "center", paddingVertical: 5 },
  strip: {
    marginHorizontal: 15,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    borderBottomWidth: 1,
    borderColor: "#40364D",
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 6 },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 8,
    maxWidth: 260,
    backgroundColor: "#372F46",
    padding: 11,
    borderRadius: 19,
  },
  chat: { flexGrow: 1, paddingVertical: 16, paddingHorizontal: 16, gap: 18 },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 8,
    paddingVertical: 14,
  },
  turn: { gap: 14 },
  answer: { flexDirection: "row", alignItems: "flex-end", gap: 5 },
  bubble: { paddingVertical: 12, paddingHorizontal: 15, borderRadius: 21, maxWidth: "85%" },
  user: { alignSelf: "flex-end", borderBottomRightRadius: 6 },
  message: { color: "#FFF9F2", fontSize: 16, lineHeight: 23, writingDirection: "auto" },
  reply: { backgroundColor: "#393045", borderBottomLeftRadius: 6, flexShrink: 1 },
  footer: { paddingHorizontal: 16, gap: 8 },
  inline: { flexDirection: "row", alignItems: "center", gap: 7 },
  spread: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 5,
  },
  voiceButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 29,
    padding: 6,
    paddingLeft: 18,
    backgroundColor: "#332C40",
    gap: 6,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 112,
    color: "#FFF9F2",
    fontSize: 16,
    paddingVertical: 11,
    textAlignVertical: "center",
  },
});
