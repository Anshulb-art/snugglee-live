import { useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as Clipboard from "expo-clipboard";
import { PremiumHeader } from "../components/PremiumHeader";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { spacing } from "../theme/tokens";

export function ReferralScreen({ navigation }: NativeStackScreenProps<RootStackParamList, "Referral">) {
  const s = useThemeStyles(buildStyles);

  const { session } = useAuth();
  const user = session?.user.id;
  const [code, setCode] = useState("");
  const [counts, setCounts] = useState("");
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const [sharing, setSharing] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState("");
  const applied = !!receipt;
  const generation = useRef(0);
  const lock = useRef(false);

  useFocusEffect(useCallback(() => {
    const seq = ++generation.current;
    setCode(""); setCounts(""); setSharing(""); setNotice(""); setInput("");
    setBusy(false); setReceipt(""); lock.current = false;
    if (!user) return;
    void (async () => {
      try {
        const [own, friends] = await Promise.all([
          supabase.from("referral_codes").select("code").eq("user_id", user).single(),
          supabase.from("referrals").select("status").eq("inviter_id", user),
        ]);
        if (seq !== generation.current) return;
        if (own.error || !own.data?.code) throw Error();
        setCode(own.data.code);
        if (!friends.error && friends.data) {
          const count = (status: string) => friends.data.filter(row => row.status === status).length;
          setCounts(count("qualified") + " qualified  ·  " + count("rewarded") + " rewarded");
        }
      } catch {
        if (seq === generation.current) setSharing("Invite code unavailable. Reopen this page to retry.");
      }
    })();
    return () => { generation.current++; };
  }, [user]));

  async function share(copy: boolean) {
    if (!code) return;
    const seq = generation.current;
    try {
      if (copy) await Clipboard.setStringAsync(code);
      else await Share.share({ message: "Come join me on Snugglee! My invite code is " + code + "." });
      if (copy && seq === generation.current) setSharing("Code copied.");
    } catch {
      if (seq === generation.current) setSharing("Select your code above to copy it manually.");
    }
  }

  async function apply() {
    if (!user || !input.trim() || lock.current || applied) return;
    const seq = generation.current;
    lock.current = true;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await supabase.rpc("apply_crystal_referral", { p_code: input.trim().toUpperCase() });
      if (seq !== generation.current) return;
      if (error || typeof data?.reason !== "string") throw Error();
      setReceipt(data.ok === true ? "Code applied" : data.alreadyApplied === true ? "Already used" : "");
      setNotice(data.reason);
    } catch {
      if (seq === generation.current) setNotice("Couldn’t confirm the code. Try again when you’re connected.");
    } finally {
      if (seq === generation.current) { lock.current = false; setBusy(false); }
    }
  }

  return <ScrollView style={s.page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 44 }}>
    <PremiumHeader title="Invite friends" subtitle="Bring someone into your next room." onBack={() => navigation.goBack()} />
    <View style={s.card}>
      <Text style={s.label}>YOUR INVITE CODE</Text>
      <Text selectable style={s.code}>{code || "—"}</Text>
      <Text style={s.body}>Check in first. Earn 50 Crystals when a new friend on a different device qualifies and uses your code. Your daily limit applies.</Text>
      <View style={s.row}>
        {["Copy", "Share"].map((title, i) => <Pressable key={title} accessibilityRole="button"
          disabled={!code} onPress={() => void share(i === 0)} style={[s.button, { flex: 1 }, !i && s.secondary]}>
          <Text style={s.action}>{title}</Text>
        </Pressable>)}
      </View>
      {sharing ? <Text style={s.body} accessibilityLiveRegion="polite">{sharing}</Text> : null}
      {counts ? <Text style={s.label}>{counts}</Text> : null}
    </View>
    <View style={s.card}>
      <Text style={s.title}>Have a friend’s code?</Text>
      <Text style={s.body}>In your first 7 days, check in and spend 15 active minutes in rooms on the same day. Then enter one code to reward your friend.</Text>
      <TextInput value={input} onChangeText={setInput} autoCorrect={false} autoCapitalize="characters"
        maxLength={32} placeholder="Invite code" accessibilityLabel="Friend’s invite code" placeholderTextColor="#A6A1BA"
        style={s.input} editable={!busy && !applied} />
      <Pressable accessibilityRole="button" disabled={!input.trim() || busy || applied} onPress={() => void apply()}
        style={[s.button, (!input.trim() || applied) && s.secondary]}>
        <Text style={s.action}>{busy ? "Checking…" : receipt || "Apply code"}</Text>
      </Pressable>
      {notice ? <Text style={s.body} accessibilityLiveRegion="polite">{notice}</Text> : null}
    </View>
    <Pressable accessibilityRole="button" style={s.buttonLink} onPress={() => navigation.navigate("CrystalCenter")}>
      <Text style={s.action}>Open Crystal Center →</Text>
    </Pressable>
  </ScrollView>;
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  card: { marginHorizontal: spacing.md, marginVertical: 8, padding: 20, gap: 14, borderRadius: 22, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: 20, fontWeight: "800" },
  label: { color: "#A9E9DE", fontSize: 14, fontWeight: "700" },
  code: { color: colors.text, fontWeight: "900", fontSize: 30, letterSpacing: 2 },
  body: { color: colors.text2, fontSize: 15, lineHeight: 22 },
  input: { padding: 14, fontSize: 16, color: colors.text, backgroundColor: colors.bg, borderRadius: 12, minHeight: 50 },
  row: { flexDirection: "row", gap: 12 },
  button: { minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#6146C0" },
  secondary: { backgroundColor: colors.surface3 },
  action: { color: "#fff", fontWeight: "700", fontSize: 15 },
  buttonLink: { alignItems: "center", padding: 18 },
});
