import { sendPhoneCode } from "../services/signIn";
import { safeRNChild } from "../components/SafeRNChild";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowLeft, ShieldCheck } from "lucide-react-native";
import { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { colors, radius, spacing } from "../theme/tokens";
type Props = NativeStackScreenProps<RootStackParamList, "OTP">;
export function OTPScreen({ navigation, route }: Props) {
  const pending = useRef(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(60);
  const phone = route.params.phone;
  const [resendAt, setResendAt] = useState(() => Date.now() + 60000);
  useEffect(() => {
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const verify = async () => {
    if (code.length !== 6 || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError("");
    try {
      const { error: e } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: "sms",
      });
      if (e) throw e;
    } catch (e: any) {
      setError(
        e?.message ||
          "Verification failed. Check your connection and try again.",
      );
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };
  const resend = async () => {
    if (Date.now() < resendAt || pending.current) return;
    pending.current = true;
    setLoading(true);
    setError("");
    try {
      await sendPhoneCode(phone);
      setResendAt(Date.now() + 60000);
      setCode("");
    } catch (e: any) {
      setError(e?.message || "The code could not be resent. Please try again.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.root}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      <Pressable onPress={() => navigation.goBack()} style={styles.back}>
        <ArrowLeft size={20} color={colors.text} />
      </Pressable>
      <View style={styles.content}>
        <View style={styles.icon}>
          <ShieldCheck size={29} color={colors.green} />
        </View>
        <Text style={styles.title}>Enter verification code</Text>
        <Text style={styles.sub}>We sent a 6-digit code to {phone}.</Text>
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
          maxLength={6}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          placeholder="000000"
          placeholderTextColor={colors.text3}
          style={styles.otp}
        />
        {safeRNChild(!!error && <Text style={styles.error}>{error}</Text>)}
        <Pressable
          disabled={code.length !== 6 || loading}
          onPress={verify}
          style={[
            styles.btn,
            (code.length !== 6 || loading) && styles.disabled,
          ]}
        >
          {safeRNChild(
            loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>Verify & continue</Text>
            ),
          )}
        </Pressable>
        <Pressable
          disabled={seconds > 0 || loading}
          style={{ minHeight: 48 }}
          onPress={resend}
        >
          <Text style={[styles.resend, seconds > 0 && styles.muted]}>
            {seconds > 0 ? `Resend available in ${seconds}s` : "Resend code"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg },
  back: {
    marginTop: 42,
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { marginTop: 36 },
  icon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: "rgba(118,168,142,.10)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(118,168,142,.22)",
  },
  title: { color: colors.text, fontSize: 28, fontWeight: "900", marginTop: 22 },
  sub: { color: colors.text2, marginTop: 8 },
  otp: {
    height: 64,
    marginTop: 28,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: 9,
    textAlign: "center",
  },
  error: { color: colors.red, fontSize: 12, marginTop: 12 },
  btn: {
    marginTop: 16,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.45 },
  btnText: { color: "#fff", fontWeight: "900", fontSize: 15 },
  resend: {
    color: colors.primary2,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 20,
  },
  muted: { color: colors.text3 },
});
