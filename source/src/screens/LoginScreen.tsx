import { BrandLogo } from '../components/BrandLogo';
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Check, ShieldCheck } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RootStackParamList } from "../navigation/RootNavigator";
import * as Application from "expo-application";
import * as AppleAuthentication from "expo-apple-authentication";
import { expo as appConfig } from "../../app.json";
import { signInWithGoogle } from "../services/signIn";
import { isAppleSignInAvailable, signInWithApple } from "../services/appleSignIn";
type Props = { navigation: NativeStackScreenProps<RootStackParamList, "Login">["navigation"] };
export function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [accepted, setAccepted] = useState(false),
    [busyProvider, setBusyProvider] = useState<"google" | "apple" | null>(null),
    [appleAvailable, setAppleAvailable] = useState(false),
    [error, setError] = useState("");
  const busy = busyProvider !== null;
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void isAppleSignInAvailable().then((available) => {
      if (active) setAppleAvailable(available);
    });
    return () => { active = false; };
  }, []);
  async function signIn(provider: "google" | "apple", browser = false) {
    if (!accepted || pending.current) return;
    pending.current = true;
    setBusyProvider(provider);
    setError("");
    try {
      if (provider === "apple") await signInWithApple();
      else await signInWithGoogle({ browser });
    } catch (e: any) {
      setError(e?.message || "Check your connection and try again.");
    } finally {
      pending.current = false;
      setBusyProvider(null);
    }
  }
  return (
    <LinearGradient colors={["#21152F", "#100E18", "#1D1428"]} style={s.root}>
      <View style={s.orb} />
      <ScrollView
        contentContainerStyle={[
          s.inner,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 },
        ]}
      >
        <View style={s.brand}>
          <BrandLogo height={128} />
          <Text style={s.eyebrow}>YOUR PEOPLE. YOUR PLACE.</Text>
          <Text style={s.title}>Welcome to Snugglee</Text>
          <Text style={s.subtitle}>A little closer, wherever you are.</Text>
        </View>
        <View style={s.card}>
          <View style={s.secure}>
            <ShieldCheck size={17} color="#D6B788" />
            <Text style={s.secureText}>Your next conversation starts here</Text>
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="I am 18 or older, agree to the Terms of Service, and have read the Privacy Policy"
            accessibilityState={{ checked: accepted }}
            onPress={() => setAccepted((v) => !v)}
            style={s.consent}
          >
            <View style={[s.checkbox, accepted && s.checked]}>
              {accepted ? <Check size={17} color="#fff" /> : null}
            </View>
            <Text style={s.consentText}>
              I am 18 or older, agree to the Terms of Service, and have read the Privacy Policy.
            </Text>
          </Pressable>
          <View style={s.links}>
            <Pressable
              onPress={() => navigation.navigate("Terms")}
              style={s.linkHit}
            >
              <Text style={s.link}>Read terms</Text>
            </Pressable>
            <Pressable
              onPress={() => navigation.navigate("Privacy")}
              style={s.linkHit}
            >
              <Text style={s.link}>Read privacy policy</Text>
            </Pressable>
          </View>
          {appleAvailable ? (
            <View style={s.appleContainer}>
              <View pointerEvents={!accepted || busy ? "none" : "auto"}>
                <AppleAuthentication.AppleAuthenticationButton
                  accessibilityLabel="Continue with Apple"
                  accessibilityState={{ disabled: !accepted || busy, busy: busyProvider === "apple" }}
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                  cornerRadius={16}
                  style={[s.appleButton, (!accepted || busy) && s.disabled]}
                  onPress={() => void signIn("apple")}
                />
              </View>
              {busyProvider === "apple" ? (
                <View accessibilityLiveRegion="polite" style={s.appleProgress}>
                  <ActivityIndicator size="small" color="#D6B788" />
                  <Text style={s.secureText}>Signing in with Apple…</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            accessibilityState={{ disabled: !accepted || busy, busy }}
            disabled={!accepted || busy}
            onPress={() => void signIn("google")}
            style={[s.button, s.google, (!accepted || busy) && s.disabled]}
          >
            {busyProvider === "google" ? (
              <ActivityIndicator color="#24202D" />
            ) : (
              <Text style={s.googleText}>Continue with Google</Text>
            )}
          </Pressable>
          {Platform.OS === "android" && process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ? (
            <Pressable accessibilityRole="button" disabled={!accepted || busy}
              onPress={() => void signIn("google", true)} style={s.linkHit}>
              <Text style={[s.link, { textAlign: "center" }]}>Use Google in browser instead</Text>
            </Pressable>
          ) : null}
          {error ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={s.error}
            >
              {error}
            </Text>
          ) : null}
          <Text style={s.note}>
            Already have an account? Use the same sign-in method to keep it.
            For an older phone-only account, contact support before creating another.
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate("CommunityGuidelines")}
          style={s.footer}
        >
          <Text style={s.footerText}>Community Guidelines</Text>
          <Text style={[s.footerText,{marginTop:10}]}>Snugglee {appConfig.version} · Build {Application.nativeBuildVersion ?? "preview"}</Text>
          <Text style={[s.note,{marginTop:8}]}>Up to 3 accounts on this device.</Text>
        </Pressable>
      </ScrollView>
    </LinearGradient>
  );
}
const s = StyleSheet.create({
  root: { flex: 1 },
  inner: {
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
    gap: 16,
  },
  orb: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "#7B46B21C",
    right: -90,
    top: 30,
  },
  brand: { alignItems: "center" },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 2,
    color: "#C3A4DD",
    fontWeight: "800",
    marginTop: 10,
  },
  title: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.8,
    color: "#FCF6FF",
    textAlign: "center",
    marginTop: 12,
  },
  subtitle: {
    fontSize: 15,
    color: "#C0B0CD",
    textAlign: "center",
    marginTop: 10,
  },
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: "#493753",
    borderRadius: 26,
    backgroundColor: "#21182ED9",
  },
  secure: { flexDirection: "row", alignItems: "center", gap: 8 },
  secureText: { flex: 1, fontSize: 13, lineHeight: 20, color: "#D6C6DF" },
  consent: {
    minHeight: 60,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    marginTop: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#B198C2",
    alignItems: "center",
    justifyContent: "center",
  },
  checked: { backgroundColor: "#9063C8" },
  consentText: { flex: 1, fontSize: 13, lineHeight: 20, color: "#D6C6DF" },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  linkHit: { minHeight: 48, justifyContent: "center" },
  link: { fontSize: 13, color: "#D6B4FB", textDecorationLine: "underline" },
  button: {
    minHeight: 56,
    borderRadius: 16,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  google: { backgroundColor: "#FAF7FF" },
  appleContainer: { marginBottom: 12 },
  appleButton: { width: "100%", height: 56 },
  appleProgress: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 10 },
  googleText: { color: "#26212F", fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.8 },
  note: {
    fontSize: 12,
    lineHeight: 18,
    color: "#BBADC7",
    marginTop: 18,
    textAlign: "center",
  },
  error: { fontSize: 14, lineHeight: 21, color: "#FFB3BE", marginTop: 16 },
  footer: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  footerText: { fontSize: 13, color: "#BFAACF" },
});
