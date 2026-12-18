import React, { useMemo, useState } from "react";
import {
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronRight, Languages, Play, Search, Square, X } from "../components/VoiceIcons";

type Gender = "male" | "female";
export type Voice = { id: string; locale: string; name: string; gender: Gender | "unknown" };

// Built-in text choices are independent of speech packs. Include every additional
// device locale below, even when the JS engine doesn't provide Intl.DisplayNames.
const languages: Record<string, [string, string, string, Record<string, string>]> = {
  en: [
    "English",
    "English",
    "Hi there. How's your day going?",
    {
      US: "United States",
      GB: "United Kingdom",
      IN: "India",
      AU: "Australia",
      CA: "Canada",
      IE: "Ireland",
      NZ: "New Zealand",
      SG: "Singapore",
      ZA: "South Africa",
      PH: "Philippines",
    },
  ],
  ar: [
    "Arabic",
    "العربية",
    "مرحبًا، كيف كان يومك؟",
    { SA: "Saudi Arabia", EG: "Egypt", AE: "United Arab Emirates", MA: "Morocco" },
  ],
  bn: ["Bengali", "বাংলা", "হ্যালো, তোমার দিন কেমন কাটছে?", { BD: "Bangladesh", IN: "India" }],
  yue: ["Cantonese", "廣東話", "你好，今日過得點呀？", { HK: "Hong Kong" }],
  zh: [
    "Chinese",
    "中文",
    "你好，今天过得怎么样？",
    { CN: "Mainland China", TW: "Taiwan", HK: "Hong Kong", SG: "Singapore" },
  ],
  cs: ["Czech", "Čeština", "Ahoj, jak se dnes máš?", { CZ: "Czechia" }],
  da: ["Danish", "Dansk", "Hej, hvordan går din dag?", { DK: "Denmark" }],
  nl: ["Dutch", "Nederlands", "Hoi, hoe gaat het vandaag?", { NL: "Netherlands", BE: "Belgium" }],
  fil: ["Filipino", "Filipino", "Kumusta ang araw mo?", { PH: "Philippines" }],
  fi: ["Finnish", "Suomi", "Hei, miten päiväsi sujuu?", { FI: "Finland" }],
  fr: [
    "French",
    "Français",
    "Bonjour, comment se passe ta journée ?",
    { FR: "France", CA: "Canada", BE: "Belgium", CH: "Switzerland" },
  ],
  de: [
    "German",
    "Deutsch",
    "Hallo, wie läuft dein Tag?",
    { DE: "Germany", AT: "Austria", CH: "Switzerland" },
  ],
  el: ["Greek", "Ελληνικά", "Γεια σου, πώς πάει η μέρα σου;", { GR: "Greece" }],
  gu: ["Gujarati", "ગુજરાતી", "નમસ્તે, તમારો દિવસ કેવો જાય છે?", { IN: "India" }],
  he: ["Hebrew", "עברית", "שלום, איך עובר היום שלך?", { IL: "Israel" }],
  hi: ["Hindi", "हिन्दी हिंदी", "नमस्ते, आपका दिन कैसा जा रहा है?", { IN: "India" }],
  hu: ["Hungarian", "Magyar", "Szia, hogy telik a napod?", { HU: "Hungary" }],
  id: ["Indonesian", "Bahasa Indonesia", "Halo, bagaimana harimu?", { ID: "Indonesia" }],
  it: ["Italian", "Italiano", "Ciao, come va la tua giornata?", { IT: "Italy", CH: "Switzerland" }],
  ja: ["Japanese", "日本語", "こんにちは。今日はどんな一日ですか？", { JP: "Japan" }],
  kn: ["Kannada", "ಕನ್ನಡ", "ನಮಸ್ಕಾರ, ನಿಮ್ಮ ದಿನ ಹೇಗಿದೆ?", { IN: "India" }],
  ko: ["Korean", "한국어", "안녕하세요. 오늘 하루는 어때요?", { KR: "South Korea" }],
  ms: ["Malay", "Bahasa Melayu", "Hai, apa khabar hari ini?", { MY: "Malaysia" }],
  ml: ["Malayalam", "മലയാളം", "നമസ്കാരം, ഇന്നത്തെ ദിവസം എങ്ങനെയുണ്ട്?", { IN: "India" }],
  mr: ["Marathi", "मराठी", "नमस्कार, तुमचा दिवस कसा चालला आहे?", { IN: "India" }],
  ne: ["Nepali", "नेपाली", "नमस्ते, तपाईंको दिन कस्तो छ?", { NP: "Nepal" }],
  nb: ["Norwegian", "Norsk Bokmål", "Hei, hvordan går det i dag?", { NO: "Norway" }],
  fa: ["Persian", "فارسی Farsi", "سلام، روزت چطور می‌گذره؟", { IR: "Iran" }],
  pl: ["Polish", "Polski", "Cześć, jak ci mija dzień?", { PL: "Poland" }],
  pt: ["Portuguese", "Português", "Olá, como está o seu dia?", { BR: "Brazil", PT: "Portugal" }],
  pa: ["Punjabi", "ਪੰਜਾਬੀ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਤੁਹਾਡਾ ਦਿਨ ਕਿਵੇਂ ਲੰਘ ਰਿਹਾ ਹੈ?", { IN: "India" }],
  ro: ["Romanian", "Română", "Bună, cum îți merge azi?", { RO: "Romania" }],
  ru: ["Russian", "Русский", "Привет, как проходит твой день?", { RU: "Russia" }],
  es: [
    "Spanish",
    "Español",
    "Hola, ¿cómo va tu día?",
    { ES: "Spain", MX: "Mexico", US: "United States", AR: "Argentina", CO: "Colombia", CL: "Chile" },
  ],
  sw: ["Swahili", "Kiswahili", "Habari, siku yako inaendaje?", { KE: "Kenya", TZ: "Tanzania" }],
  sv: ["Swedish", "Svenska", "Hej, hur har du det i dag?", { SE: "Sweden" }],
  ta: [
    "Tamil",
    "தமிழ்",
    "வணக்கம், இன்று எப்படி இருக்கிறீர்கள்?",
    { IN: "India", LK: "Sri Lanka", SG: "Singapore" },
  ],
  te: ["Telugu", "తెలుగు", "నమస్తే, మీ రోజు ఎలా గడుస్తోంది?", { IN: "India" }],
  th: ["Thai", "ไทย", "สวัสดี วันนี้เป็นยังไงบ้าง", { TH: "Thailand" }],
  tr: ["Turkish", "Türkçe", "Merhaba, günün nasıl geçiyor?", { TR: "Türkiye" }],
  uk: ["Ukrainian", "Українська", "Привіт, як минає твій день?", { UA: "Ukraine" }],
  ur: ["Urdu", "اردو", "سلام، آپ کا دن کیسا گزر رہا ہے؟", { PK: "Pakistan", IN: "India" }],
  vi: ["Vietnamese", "Tiếng Việt", "Xin chào, hôm nay bạn thế nào?", { VN: "Vietnam" }],
};

const choices = Object.entries(languages).flatMap(([code, entry]) =>
  Object.keys(entry[3]).map((region) => code + "-" + region),
);

const key = (locale: string) => locale.replace(/_/g, "-").toLowerCase();
const language = (locale: string) => languages[key(locale).split("-")[0]];

export function defaultLocale(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    // Calendar and numbering preferences aren't part of a speech locale.
    return locale.replace(/_/g, "-").split(/-[ux]-/i)[0] || "en-US";
  } catch {
    return "en-US";
  }
}

export function localeLabel(locale: string): string {
  const entry = language(locale);
  const parts = key(locale).split("-");
  if (entry && parts.length === 2 && entry[3][parts[1].toUpperCase()]) {
    return entry[0] + " · " + entry[3][parts[1].toUpperCase()];
  }
  try {
    const label = new Intl.DisplayNames(["en"], { type: "language" }).of(locale);
    if (label) return label;
  } catch {
    // Older versions of Hermes lack DisplayNames.
  }
  return entry ? entry[0] + " · " + locale : locale;
}

export function matchVoice(voices: Voice[], locale: string, gender: Gender): Voice | undefined {
  // A similar accent, a voice name or a pitch adjustment can't establish a match.
  return voices.find((voice) => key(voice.locale) === key(locale) && voice.gender === gender);
}

type Props = {
  visible: boolean;
  voices: Voice[];
  locale: string;
  gender: Gender;
  selectedId?: string;
  onSelect: (locale: string, voice?: Voice) => void;
  onClose: () => void;
  onSample: (voice: Voice, text: string) => void;
  sampling?: string;
};

function Radio({ selected }: { selected: boolean }) {
  return <View style={[s.radio, selected && s.selectedRadio]}>{selected && <View style={s.dot} />}</View>;
}

function LocaleList({
  current,
  voices,
  eligible,
  onPick,
}: {
  current: string;
  voices: Voice[];
  eligible: Voice[];
  onPick: (locale: string) => void;
}) {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const locales = new Map<string, string>();
    [current, defaultLocale(), ...voices.map((voice) => voice.locale), ...choices].forEach((locale) => {
      if (!locales.has(key(locale))) locales.set(key(locale), locale);
    });
    const spoken = new Set(eligible.map((voice) => key(voice.locale)));
    return Array.from(locales, ([id, locale]) => ({
      id,
      locale,
      label: localeLabel(locale),
      spoken: spoken.has(id),
      selected: id === key(current),
    })).sort(
      (a, b) =>
        Number(b.selected) - Number(a.selected) ||
        Number(b.spoken) - Number(a.spoken) ||
        a.label.localeCompare(b.label),
    );
  }, [voices, eligible, current]);
  const needle = query.trim().toLowerCase();
  const data = rows.filter(({ id, label, locale }) =>
    [id, label, language(locale)?.[1] ?? ""].some((value) => value.toLowerCase().includes(needle)),
  );
  return (
    <View style={s.flex}>
      <View style={s.search}>
        <Search color="#C3B3FF" size={20} />
        <TextInput
          style={[s.flex, s.label, { fontWeight: "400" }]}
          accessibilityLabel="Find a language or region"
          placeholder="Search languages or regions"
          placeholderTextColor="#C5BFD6"
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          importantForAutofill="no"
          textContentType="none"
          maxLength={70}
          value={query}
          onChangeText={setQuery}
        />
        {query !== "" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={s.icon}
            onPress={() => setQuery("")}
          >
            <X size={18} />
          </Pressable>
        )}
      </View>
      <FlatList
        data={data}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(row) => row.id}
        ListEmptyComponent={<Text style={s.hint}>No match. Try another language or region.</Text>}
        ListHeaderComponent={
          <Text style={s.hint}>
            AI and dictation support depend on your phone. Regions with matching offline voices appear
            first.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onPick(item.locale)}
            accessibilityRole="radio"
            accessibilityState={{ checked: item.selected }}
            style={({ pressed }) => [s.listRow, pressed && s.pressed]}
          >
            <View style={s.flex}>
              <Text style={s.label}>{item.label}</Text>
              <Text style={s.detail}>
                {item.locale}
                {item.spoken ? "  ·  Offline voice" : ""}
              </Text>
            </View>
            <Radio selected={item.selected} />
          </Pressable>
        )}
      />
    </View>
  );
}

export function VoicePicker(props: Props) {
  // Closing unmounts the search and any unapplied changes.
  return props.visible ? <Picker key={props.gender} {...props} /> : null;
}

function Picker({ voices, locale, gender, selectedId, onSelect, onClose, onSample, sampling }: Props) {
  const [browsing, setBrowsing] = useState(false);
  const [region, setRegion] = useState(locale);
  const [voiceId, setVoiceId] = useState(selectedId);
  const eligible = useMemo(
    () => voices.filter((v) => v.gender === gender || v.gender === "unknown"),
    [voices, gender],
  );
  const options = eligible.filter((v) => key(v.locale) === key(region));
  const selected = options.find((v) => v.id === voiceId);
  const dismiss = () => (browsing ? setBrowsing(false) : onClose());
  const pickRegion = (next: string) => {
    if (key(next) !== key(region)) {
      setRegion(next);
      setVoiceId(matchVoice(eligible, next, gender)?.id);
    }
    setBrowsing(false);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={dismiss}>
      <SafeAreaView style={s.page}>
        <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={s.heading}>
            <Text accessibilityRole="header" style={[s.title, s.flex]}>
              {browsing ? "Language & region" : "Voice & language"}
            </Text>
            <Pressable
              accessibilityLabel={browsing ? "Back to voices" : "Cancel changes"}
              accessibilityRole="button"
              onPress={dismiss}
              style={({ pressed }) => [s.icon, s.circle, pressed && s.pressed]}
            >
              <X size={21} />
            </Pressable>
          </View>
          {browsing ? (
            <LocaleList current={region} voices={voices} eligible={eligible} onPick={pickRegion} />
          ) : (
            <>
              <ScrollView contentContainerStyle={s.options}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Change language and region, " + localeLabel(region)}
                  onPress={() => setBrowsing(true)}
                  disabled={!!sampling}
                  style={({ pressed }) => [s.card, s.row, (pressed || !!sampling) && s.pressed]}
                >
                  <Languages color="#C3B3FF" size={26} />
                  <View style={s.flex}>
                    <Text style={s.detail}>Language & region</Text>
                    <Text style={s.label}>{localeLabel(region)}</Text>
                  </View>
                  <View style={I18nManager.isRTL && s.flip}>
                    <ChevronRight size={18} />
                  </View>
                </Pressable>
                <Text accessibilityRole="header" style={s.subtitle}>
                  Spoken replies
                </Text>
                <Text style={s.info}>
                  {options.length
                    ? "Preview an offline voice or keep replies silent. Samples play out loud."
                    : "No matching offline voice here. You can try text replies or choose another region."}
                </Text>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: !selected }}
                  style={({ pressed }) => [s.card, s.row, !selected && s.active, pressed && s.pressed]}
                  onPress={() => setVoiceId(undefined)}
                >
                  <Radio selected={!selected} />
                  <Text style={[s.label, s.flex]}>Text replies only</Text>
                </Pressable>
                {options.map((voice) => {
                  const active = selected?.id === voice.id;
                  const playing = sampling === voice.id;
                  const name = voice.name || voice.id;
                  return (
                    <View key={voice.id} style={[s.card, active && s.active]}>
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        onPress={() => setVoiceId(voice.id)}
                        style={({ pressed }) => [s.row, s.flex, pressed && s.pressed]}
                      >
                        <Radio selected={active} />
                        <View style={s.flex}>
                          <Text style={s.label}>{name}</Text>
                          <Text style={s.detail}>
                            {voice.gender === "unknown"
                              ? "Gender unlabeled"
                              : gender === "female"
                                ? "Female"
                                : "Male"}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={(playing ? "Stop preview of " : "Preview ") + name}
                        onPress={() => onSample(voice, language(voice.locale)?.[2] ?? "1, 2, 3.")}
                        style={({ pressed }) => [
                          s.icon,
                          s.sample,
                          playing && s.playing,
                          pressed && s.pressed,
                        ]}
                      >
                        {playing ? (
                          <Square color="#191526" size={18} />
                        ) : (
                          <Play color="#F8F3FF" size={20} />
                        )}
                      </Pressable>
                    </View>
                  );
                })}
                <Text style={s.hint}>
                  Your phone decides which languages support AI replies and speech recognition.
                </Text>
              </ScrollView>
              <Pressable
                accessibilityRole="button"
                onPress={() => onSelect(region, selected)}
                style={({ pressed }) => [s.apply, pressed && s.pressed]}
              >
                <Text style={s.applyText}>Apply</Text>
              </Pressable>
            </>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#191526", paddingHorizontal: 20 },
  flex: { flex: 1 },
  flip: { transform: [{ scaleX: -1 }] },
  pressed: { opacity: 0.6 },
  heading: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 18 },
  title: { fontSize: 24, fontWeight: "800", color: "#FFFAF5" },
  subtitle: { fontSize: 19, fontWeight: "700", color: "#FFFAF5", marginTop: 16 },
  label: { fontSize: 16, color: "#FFFAF5", fontWeight: "600", writingDirection: "auto" },
  detail: { fontSize: 13, color: "#CFC4EF", marginVertical: 2 },
  info: { color: "#DAD3E8", fontSize: 15, lineHeight: 21, marginBottom: 8 },
  hint: { color: "#C5BFD6", fontSize: 14, lineHeight: 20, marginVertical: 12 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sample: { backgroundColor: "#4F426F", marginEnd: 12 },
  playing: { backgroundColor: "#FF947E" },
  circle: { backgroundColor: "#322A46" },
  options: { gap: 10, paddingBottom: 18 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "#282338",
  },
  active: { backgroundColor: "#342948", borderColor: "#C3B3FF" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, minHeight: 62 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.6,
    borderColor: "#9E94B8",
    alignItems: "center",
    justifyContent: "center",
  },
  selectedRadio: { borderColor: "#FF947E" },
  dot: { height: 12, width: 12, borderRadius: 6, backgroundColor: "#FF947E" },
  search: {
    backgroundColor: "#282338",
    minHeight: 52,
    borderRadius: 18,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingStart: 14,
    paddingEnd: 5,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 64,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#514862",
  },
  apply: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    paddingVertical: 16,
    backgroundColor: "#FF947E",
    marginVertical: 12,
  },
  applyText: { color: "#271629", fontSize: 17, fontWeight: "800" },
});
