import React, { useState } from "react";
import {
  Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Check, ChevronRight, LockKeyhole, X } from "lucide-react-native";
import { Avatar } from "./Avatar";
import { AnimatedSeatFrame } from "./AvatarFrame";
import { DuoPortrait } from "./HonorPortrait";

// Art assets only. These aren't shop records and cannot be purchased or equipped.
const designs = [
  { id: "victory_laurel", name: "Victory Laurel", art: require("../../assets/frames/victory_laurel.png") },
  { id: "frost_regalia", name: "Frost Regalia", art: require("../../assets/frames/frost_regalia.png") },
  { id: "sakura_blush", name: "Sakura Blush", art: require("../../assets/frames/sakura_blush.png") },
  { id: "jade_guardian", name: "Jade Guardian", art: require("../../assets/frames/jade_guardian.png") },
  { id: "amethyst_orbit", name: "Amethyst Orbit", art: require("../../assets/frames/amethyst_orbit.png") },
  { id: "ruby_phoenix", name: "Ruby Phoenix", art: require("../../assets/frames/ruby_phoenix.png") },
] as const;
type Design = (typeof designs)[number];
type Portrait = { name: string; uri?: string | null };
const featured = designs[5];

export function FrameStudio({ name, uri, disabled }: Portrait & { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Frame Studio"
        accessibilityHint="Privately try six solo frames and a duo frame"
        onPress={() => setOpen(true)}
        disabled={disabled}
        style={({ pressed }) => [s.banner, (pressed || disabled) && s.dim]}
      >
        <LinearGradient style={StyleSheet.absoluteFill} colors={["#522642", "#2B1B36", "#241B2D"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
        <Image accessible={false} style={s.badge} source={featured.art} resizeMode="contain" />
        <View style={s.flex}>
          <Text style={s.bannerTitle}>Frame Studio</Text>
          <Text style={s.copy}>Try six solo styles and a duo frame</Text>
        </View>
        <ChevronRight color={gold} size={20} />
      </Pressable>
      {open && <StudioSheet name={name} uri={uri} onClose={() => setOpen(false)} />}
    </>
  );
}

function Selector({ labels, second, onChange }: {
  labels: [string, string]; second: boolean; onChange: (second: boolean) => void;
}) {
  return (
    <View style={s.selector}>
      {labels.map((label, index) => {
        const selected = second === (index === 1);
        return (
          <Pressable
            key={label} accessibilityRole="radio" accessibilityLabel={label}
            accessibilityState={{ checked: selected }} onPress={() => onChange(index === 1)}
            style={[s.option, selected && s.selected]}
          >
            <Text style={[s.optionText, selected && s.selectedText]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Remount on each opening. Leaving My Bag, backgrounding or switching accounts
// also unmounts the studio, so neither the typed monogram nor a clock survives.
function StudioSheet({ name, uri, onClose }: Portrait & { onClose: () => void }) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [design, setDesign] = useState<Design>(featured);
  const [duo, setDuo] = useState(false);
  const [skyLoft, setSkyLoft] = useState(false);
  const [motion, setMotion] = useState(true);
  const [seat, setSeat] = useState(false);
  const [initials, setInitials] = useState("");
  const contentWidth = Math.min(524, width - insets.left - insets.right) - 32;
  const full = Math.max(100, Math.min(228, contentWidth - 24, Math.round(height * 0.275)));
  const diameter = seat ? 68 : full;
  // Avatar builds a two-letter monogram from the first letters of two words.
  const secondName = Array.from(initials).join(" ") || "?";
  const variant = `frame_${design.id}_${motion ? "motion" : "still"}` as const;
  const label = duo ? "Twin Bloom" : design.name;
  const small = contentWidth < 300;
  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[s.overlay, { paddingLeft: insets.left, paddingRight: insets.right, paddingTop: insets.top + 10 }]}
      >
        <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={s.sheet}>
          <View style={s.header}>
            <View style={s.flex}>
              <Text style={s.eyebrow}>PRIVATE PREVIEW</Text>
              <Text accessibilityRole="header" style={s.heading}>Frame Studio</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close Frame Studio" style={s.close} onPress={onClose}>
              <X size={21} color={cream} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
            contentContainerStyle={[s.body, { paddingBottom: Math.max(20, insets.bottom + 8) }]}
          >
            <Selector labels={["Solo", "Duo"]} second={duo} onChange={setDuo} />
            <Selector labels={["Lantern Room", "Sky Loft"]} second={skyLoft} onChange={setSkyLoft} />
            <View style={s.stage}>
              <Image
                accessible={false} source={skyLoft ? require("../../assets/room-scenes/skyloft.jpg") : require("../../assets/room-scenes/lantern.jpg")}
                style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" fadeDuration={0}
              />
              <LinearGradient style={StyleSheet.absoluteFill} colors={["#130A2280", "#170A233A", "#180F21FA"]} />
              <View
                accessible accessibilityRole="image"
                accessibilityLabel={duo ? label + " with your portrait and " + (initials || "a placeholder") : label + " on your portrait"}
                style={[s.art, { height: full + 12 }]}
              >
                {duo ? (
                  <DuoPortrait
                    left={{ name, uri }} right={{ name: secondName }}
                    size={seat ? 112 : Math.min(contentWidth - 16, full * 1.48, 310)}
                    motionEnabled={motion}
                  />
                ) : (
                  <AnimatedSeatFrame variant={variant} motionEnabled={motion} size={diameter - 24}>
                    <Avatar uri={uri} name={name} />
                  </AnimatedSeatFrame>
                )}
              </View>
              <Text accessibilityLiveRegion="polite" style={s.designName}>{label}</Text>
              <Text style={s.subtitle}>{duo ? "Paired portraits" : design.id === "victory_laurel" ? "Coin collection" : "Crystal collection"}</Text>
            </View>
            {duo ? (
              <View style={s.friend}>
                <View style={s.flex}>
                  <Text style={s.friendLabel}>Friend’s initials</Text>
                  <Text style={s.copy}>Only visible here. No invite is sent.</Text>
                </View>
                <TextInput
                  accessibilityLabel="Friend’s initials" autoCapitalize="characters" autoCorrect={false}
                  autoComplete="off" spellCheck={false} returnKeyType="done"
                  placeholder="AB" placeholderTextColor="#A390AE"
                  value={initials} style={s.field}
                  onChangeText={value => setInitials(Array.from(value.replace(/\s/g, "").toUpperCase()).slice(0, 2).join(""))}
                />
              </View>
            ) : (
              <View style={s.tray}>
                {designs.map(item => {
                  const active = design === item;
                  return (
                    <Pressable
                      key={item.id} accessibilityRole="radio" accessibilityLabel={item.name}
                      accessibilityState={{ checked: active }} onPress={() => setDesign(item)}
                      style={[s.tile, { width: small ? "31%" : "15.25%" }, active && s.activeTile]}
                    >
                      <Image source={item.art} resizeMode="contain" accessible={false} style={s.thumb} />
                      {active && <View style={s.check}><Check size={11} strokeWidth={3} color="#291A30" /></View>}
                    </Pressable>
                  );
                })}
              </View>
            )}
            <View style={[s.controls, contentWidth < 316 * fontScale && s.stack]}>
              <Selector labels={["Static", "Motion"]} second={motion} onChange={setMotion} />
              <Selector labels={["Full size", "Seat size"]} second={seat} onChange={setSeat} />
            </View>
            <View style={s.note}>
              <LockKeyhole size={15} color={gold} />
              <Text style={[s.copy, s.flex]}>Free to preview. Nothing is bought, earned or equipped here.</Text>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const gold = "#FAD69E", cream = "#FFF6E9";
const s = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.65 },
  banner: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, paddingHorizontal: 12, overflow: "hidden", marginBottom: 14, borderRadius: 16, borderWidth: 1, borderColor: "#64405C" },
  bannerTitle: { color: cream, fontSize: 16, fontWeight: "700", marginBottom: 3 },
  copy: { color: "#D8C8DF", fontSize: 12, lineHeight: 17 },
  badge: { width: 52, height: 52 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end", backgroundColor: "rgba(10,4,19,.78)" },
  sheet: { width: "100%", maxWidth: 524, maxHeight: "100%", backgroundColor: "#201527", borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 16, gap: 8 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#37273F" },
  eyebrow: { fontSize: 10, letterSpacing: 1.6, fontWeight: "700", color: gold, marginBottom: 3 },
  heading: { fontSize: 23, fontWeight: "700", color: cream },
  body: { paddingHorizontal: 16, gap: 12 },
  stage: { alignItems: "center", overflow: "hidden", borderRadius: 20, backgroundColor: "#170F23", paddingTop: 8, paddingBottom: 16 },
  art: { alignItems: "center", justifyContent: "center" },
  designName: { color: cream, textAlign: "center", fontSize: 19, fontWeight: "700", marginTop: 5, paddingHorizontal: 8 },
  subtitle: { color: gold, fontSize: 12, textAlign: "center", marginTop: 4, paddingHorizontal: 8 },
  controls: { flexDirection: "row", gap: 8 },
  stack: { flexDirection: "column" },
  selector: { flexDirection: "row", flexGrow: 1, flexShrink: 1, padding: 3, backgroundColor: "#130D1D", borderRadius: 16 },
  option: { flex: 1, paddingHorizontal: 3, paddingVertical: 6, minHeight: 44, borderRadius: 13, justifyContent: "center", alignItems: "center" },
  optionText: { color: "#E5D8EA", fontSize: 13, fontWeight: "600", textAlign: "center" },
  selected: { backgroundColor: gold },
  selectedText: { color: "#28172B", fontWeight: "700" },
  tray: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 6 },
  tile: { minHeight: 48, borderRadius: 13, borderWidth: 1.5, borderColor: "transparent", backgroundColor: "#33243B", alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  activeTile: { backgroundColor: "#51343C", borderColor: gold },
  thumb: { width: "92%", aspectRatio: 1, maxWidth: 54 },
  check: { position: "absolute", bottom: 1, right: 1, width: 16, height: 16, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: gold },
  friend: { flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 4 },
  friendLabel: { color: cream, fontWeight: "700", fontSize: 15, marginBottom: 2 },
  field: { minWidth: 74, minHeight: 48, paddingVertical: 8, paddingHorizontal: 10, fontSize: 19, fontWeight: "700", color: cream, textAlign: "center", borderRadius: 12, backgroundColor: "#130D1D", borderColor: "#76586F", borderWidth: 1 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, paddingTop: 2 },
});
