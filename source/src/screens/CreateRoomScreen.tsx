import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { Users } from "../components/VoiceIcons";
import { roomAction } from "../services/roomSession";
import { savedRoomScene } from "../services/roomBackgrounds";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, TextInput, View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft, ChevronDown, ChevronUp, Gamepad2, Gift, Globe2, Lock,
  Music2, SlidersHorizontal,
} from "lucide-react-native";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { spacing } from "../theme/tokens";
import { RoomThemePicker } from "../components/RoomThemePicker";
import { gameInfo } from "../gaming/catalog";
import { safeRNChild } from "../components/SafeRNChild";

const langs = [
  ["en", "English"], ["ar", "العربية"], ["id", "Bahasa Indonesia"],
  ["hi", "हिन्दी"], ["de", "Deutsch"],
];

type Props = NativeStackScreenProps<RootStackParamList, "CreateRoom">;
export function CreateRoomScreen(props: Props) {
  const { session } = useAuth();
  const owner = session?.user.id ?? "";
  return <CreateRoomForm key={owner} owner={owner} {...props} />;
}

function CreateRoomForm({ navigation, route, owner }: Props & { owner: string }) {
  const { dark, tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const insets = useSafeAreaInsets();
  const selectedGame = route?.params?.game;
  const [name, setName] = useState(selectedGame ? `${gameInfo(selectedGame).title} room` : "");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("en");
  const selectedScene = route?.params?.initialScene;
  const [choice, setChoice] = useState<string | undefined>(() =>
    selectedScene === "peachfm" || selectedScene === "slipstream" || selectedScene === "pavilion"
      ? selectedScene : undefined,
  );
  const [previous, setPrevious] = useState<Awaited<ReturnType<typeof savedRoomScene>>>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const present = useRef(false);
  useEffect(() => {
    if (!owner) return;
    const request = new AbortController();
    let active = true;
    present.current = true;
    const timer = setTimeout(() => {
      active = false;
      request.abort();
      setLoadFailed(true);
    }, 9000);
    savedRoomScene(owner, request.signal)
      .then(saved => { if (active) setPrevious(saved); })
      .catch(() => { if (active) setLoadFailed(true); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; present.current = false; clearTimeout(timer); request.abort(); };
  }, [owner, attempt]);
  const theme = choice ?? previous?.key ?? "peachfm";
  const [seats, setSeats] = useState(8);
  const [privateRoom, setPrivateRoom] = useState(false);
  const [password, setPassword] = useState("");
  const [games, setGames] = useState(true);
  const [gifts, setGifts] = useState(true);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const creating = useRef(false);
  const disabled = !owner || saving || !name.trim() || previous === undefined;
  const selectedLanguage = langs.find(([code]) => code === language)?.[1] ?? "English";

  const create = async () => {
    if (!present.current || creating.current || disabled) return;
    creating.current = true;
    try {
      setSaving(true);
      const result = await roomAction(null, "create", {
        name: name.trim(), description: description.trim(), language, theme,
        seats: seats + 1, private: privateRoom,
        password: privateRoom ? password : "", games, gifts,
      });
      const roomId = result.roomId as string;
      if (!present.current) return;
      navigation.replace("Room", {
        roomId, ...(!previous || choice ? {resetBackground: true} : {}),
        ...(games && selectedGame ? { game: selectedGame } : {}),
      });
    } catch (e: any) {
      if (present.current) Alert.alert("Room could not be created", e?.message ?? "Try again.");
    } finally {
      creating.current = false;
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <StatusBar style={dark ? "light":"dark"} />
      <View style={[s.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={saving}
          onPress={() => navigation.goBack()} style={s.back}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <View style={s.heading}>
          <Text style={s.title}>Create a room</Text>
          <Text style={s.sub}>A space for your people.</Text>
        </View>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        {selectedGame ? (
          <View style={s.gameNote}>
            <Gamepad2 size={18} color={colors.goldSoft} />
            <Text style={s.gameText}>{gameInfo(selectedGame).title} with friends</Text>
          </View>
        ) : null}

        <Label text="Room name" />
        <TextInput accessibilityLabel="Room name" value={name} onChangeText={setName}
          editable={!saving} maxLength={60} placeholder="Your late-night lounge"
          placeholderTextColor={colors.text3} selectionColor={colors.goldSoft}
          returnKeyType="done" style={s.input} />

        <Label text="Room background" />
        {loadFailed ? (
          <View style={{gap: 8}}>
            <Text style={s.helper}>Couldn’t load your saved room background.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Retry room theme"
              style={s.gameNote} onPress={() => { setLoadFailed(false); retry(n => n + 1); }}>
              <Text style={s.gameText}>Try again</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Replace saved background with Peach FM"
              style={s.gameNote} onPress={() => { setLoadFailed(false); setChoice("peachfm"); setPrevious(null); }}>
              <Text style={s.gameText}>Replace saved background with Peach FM</Text>
            </Pressable>
          </View>
        ) : previous === undefined ? (
          <Text style={s.helper}>Checking your saved room theme…</Text>
        ) : (
          <RoomThemePicker value={choice ?? previous?.displayedKey ?? theme}
            savedPhoto={!choice && previous?.photo} onChange={setChoice} disabled={saving} />
        )}

        {previous && choice && (previous.photo || previous.displayedKey !== choice) ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text style={[s.helper, { flex: 1 }]}>Starting this room will replace your saved background.</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Keep saved background"
              style={{ minHeight: 44, justifyContent: "center" }} disabled={saving} onPress={() => setChoice(undefined)}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: "700" }}>Keep original</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={s.labelRow}>
          <Label text="Guest mic seats" />
          <Text style={s.hostNote}>+ your host seat</Text>
        </View>
        <View accessibilityRole="radiogroup" style={s.seats}>
          {safeRNChild([4, 6, 8, 12].map((n) => (
            <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} guest mic seats`}
              accessibilityState={{ selected: seats === n, disabled: saving }} disabled={saving}
              onPress={() => setSeats(n)} style={[s.seat, seats === n && s.chipOn]}>
              <Users size={17} color={seats === n ? "#151515" : colors.text3} />
              <Text style={[s.seatText, seats === n && s.selectedText]}>{n}</Text>
            </Pressable>
          )))}
        </View>

        <View style={s.options}>
          <Pressable accessibilityRole="button" accessibilityLabel="Room options"
            accessibilityState={{ expanded: optionsOpen }}
            onPress={() => setOptionsOpen((open) => !open)} style={s.optionsHeader}>
            <View style={s.optionIcon}><SlidersHorizontal size={20} color={colors.goldSoft} /></View>
            <View style={s.optionCopy}>
              <Text style={s.optionTitle}>Room options</Text>
              <Text style={s.optionSub}>
                {selectedLanguage} · {privateRoom ? "Private" : "Public"}
                {games ? " · Games" : ""}{gifts ? " · Gifts" : ""}
              </Text>
            </View>
            {optionsOpen ? <ChevronUp size={20} color={colors.text3} /> : <ChevronDown size={20} color={colors.text3} />}
          </Pressable>
          {optionsOpen ? (
            <View style={s.optionsBody}>
              <Label text="Language" />
              <View style={s.chips}>
                {safeRNChild(langs.map(([code, label]) => (
                  <Pressable key={code} accessibilityRole="radio" accessibilityLabel={`Room language: ${label}`}
                    accessibilityState={{ selected: language === code, disabled: saving }} disabled={saving}
                    onPress={() => setLanguage(code)} style={[s.chip, language === code && s.chipOn]}>
                    <Text style={[s.chipText, language === code && s.selectedText]}>{label}</Text>
                  </Pressable>
                )))}
              </View>
              <Label text="Description" />
              <TextInput accessibilityLabel="Room description" value={description} onChangeText={setDescription}
                editable={!saving} maxLength={300} placeholder="What brings everyone together?"
                placeholderTextColor={colors.text3} selectionColor={colors.goldSoft}
                multiline style={[s.input, s.description]} />

              <Toggle icon={<Lock size={19} color={colors.gold} />} title="Private room"
                sub="Join with a password or invitation" value={privateRoom} onChange={setPrivateRoom} disabled={saving} />
              {privateRoom ? (
                <View style={s.password}>
                  <Label text="Password (optional)" />
                  <TextInput accessibilityLabel="Private room password" value={password} onChangeText={setPassword}
                    editable={!saving} secureTextEntry autoCapitalize="none" autoCorrect={false} maxLength={72}
                    placeholder="At least 8 characters, if set" placeholderTextColor={colors.text3}
                    selectionColor={colors.goldSoft} style={s.input} />
                  <Text style={s.helper}>Leave empty for invitations only.</Text>
                </View>
              ) : null}
              <Toggle icon={<Gift size={19} color="#D7A998" />} title="Virtual gifts"
                sub="Let people share a little appreciation" value={gifts} onChange={setGifts} disabled={saving} />
              <Toggle icon={<Gamepad2 size={19} color={colors.green} />} title="Room games"
                sub="Play together while you talk" value={games} onChange={setGames} disabled={saving} />
              <View style={s.option}>
                <View style={s.optionIcon}><Music2 size={19} color={colors.cyan} /></View>
                <View style={s.optionCopy}>
                  <Text style={s.optionTitle}>Host music</Text>
                  <Text style={s.optionSub}>Add music from Host Controls inside your room.</Text>
                </View>
              </View>
              <View style={s.option}>
                <View style={s.optionIcon}><Globe2 size={19} color={colors.primary2} /></View>
                <View style={s.optionCopy}>
                  <Text style={s.optionTitle}>Discovery</Text>
                  <Text style={s.optionSub}>Public rooms can appear by country and language, and worldwide.</Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Create and enter room"
          accessibilityState={{ disabled, busy: saving }}
          disabled={disabled} onPress={create}
          style={[s.go, disabled && s.goDisabled]}>
          <Text style={s.goText}>{saving ? "Creating…" : "Create & enter room"}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Label({ text }: { text: string }) {
  const s = useThemeStyles(buildStyles);

  return <Text style={s.label}>{text}</Text>;
}
function Toggle({ icon, title, sub, value, onChange, disabled }: {
  icon: React.ReactNode; title: string; sub: string; value: boolean;
  onChange: (v: boolean) => void; disabled: boolean;
}) {
  const { tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  return (
    <View style={s.option}>
      <View style={s.optionIcon}>{safeRNChild(icon)}</View>
      <View style={s.optionCopy}>
        <Text style={s.optionTitle}>{title}</Text>
        <Text style={s.optionSub}>{sub}</Text>
      </View>
      <Switch accessibilityLabel={title} disabled={disabled} value={value} onValueChange={onChange}
        trackColor={{ false: "#31343B", true: "#796545" }} thumbColor={value ? colors.goldSoft : "#AAA"} />
    </View>
  );
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: spacing.md, paddingBottom: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  heading: { flex: 1 },
  back: { width: 44, height: 44, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 24, fontWeight: "800" },
  sub: { color: colors.text3, fontSize: 13, lineHeight: 19, marginTop: 3 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: spacing.md, paddingBottom: 24 },
  gameNote: { borderRadius: 14, padding: 12, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: colors.border, flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 4 },
  gameText: { flex: 1, color: colors.text2, fontSize: 14, fontWeight: "600" },
  label: { color: colors.text2, fontSize: 14, fontWeight: "700", marginTop: 18, marginBottom: 9 },
  input: { minHeight: 54, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1,
    borderColor: colors.border, color: colors.text, fontSize: 16, paddingHorizontal: 15, paddingVertical: 14 },
  description: { minHeight: 92, textAlignVertical: "top" },
  labelRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 10 },
  hostNote: { color: colors.text3, fontSize: 12 },
  seats: { flexDirection: "row", gap: 10 },
  seat: { flex: 1, minHeight: 50, borderRadius: 15, gap: 7, flexDirection: "row", alignItems: "center",
    justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  seatText: { color: colors.text2, fontSize: 16, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, borderRadius: 13, paddingHorizontal: 13, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.goldSoft, borderColor: colors.goldSoft },
  chipText: { color: colors.text2, fontSize: 13, fontWeight: "600" },
  selectedText: { color: "#151515" },
  options: { marginTop: 24, borderRadius: 20, overflow: "hidden", backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border },
  optionsHeader: { minHeight: 78, padding: 15, flexDirection: "row", alignItems: "center", gap: 12 },
  optionsBody: { paddingHorizontal: 15, paddingBottom: 8, borderTopWidth: 1, borderTopColor: colors.border },
  option: { minHeight: 80, borderBottomWidth: 1, borderBottomColor: colors.borderSoft, paddingVertical: 15,
    flexDirection: "row", gap: 11, alignItems: "center" },
  optionIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.white05,
    alignItems: "center", justifyContent: "center" },
  optionCopy: { flex: 1 },
  optionTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  optionSub: { color: colors.text3, fontSize: 12, lineHeight: 18, marginTop: 4 },
  password: { paddingBottom: 18 },
  helper: { color: colors.text3, fontSize: 12, lineHeight: 18, marginTop: 7 },
  footer: { paddingHorizontal: spacing.md, paddingTop: 12, borderTopWidth: 1,
    borderTopColor: colors.borderSoft, backgroundColor: colors.bg },
  go: { minHeight: 54, paddingVertical: 15, borderRadius: 17, backgroundColor: colors.goldSoft,
    alignItems: "center", justifyContent: "center" },
  goDisabled: { opacity: 0.5 },
  goText: { color: "#151515", fontSize: 16, fontWeight: "800" },
});
