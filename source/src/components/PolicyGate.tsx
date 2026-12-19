import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../services/supabase";
import { useAppTheme } from "../theme/appearance";
import { BrandLogo } from "./BrandLogo";
import { Button, Notice, useScreenStyles } from "./ScreenKit";
import policies from "../content/legalPolicies.json";

type Props = {
  userId: string;
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
};

function saveFailure(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (message === "Accept the current terms and confirm adult eligibility") {
    return `The server could not accept policy version ${policies.version}. Check for an app update or contact ${policies.email}.`;
  }
  if (code === "PGRST301" || code === "PGRST303") {
    return "Your session is no longer valid. Sign out and sign in again.";
  }
  return "Could not save your acceptance. Check your connection and try again.";
}

// Changing accounts must discard any pending check, save or checkbox state.
export function PolicyGate(props: Props) {
  return <AccountPolicies key={props.userId} {...props} />;
}

function AccountPolicies({ userId, onSignOut, children }: Props) {
  const ui = useScreenStyles();
  const urlFor = (route: string) => route === "privacy" ? policies.privacy.publishedUrl : `${policies.domain}/${route}`;
  const { colors } = useAppTheme();
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState<"checking" | "failed" | "review" | "accepted">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);

  useEffect(() => {
    let active = true;
    setStatus("checking");
    setError("");
    async function check() {
      try {
        const { data, error } = await supabase
          .from("policy_acceptances")
          .select("policy_version")
          .eq("user_id", userId)
          .eq("policy_version", policies.version)
          .maybeSingle();
        if (error) throw error;
        if (active) setStatus(data?.policy_version === policies.version ? "accepted" : "review");
      } catch {
        if (!active) return;
        setStatus("failed");
        setError("Unable to check your policy acceptance. Please retry.");
      }
    }
    void check();
    return () => { active = false; };
  }, [userId, attempt]);

  async function accept() {
    if (status !== "review" || !checked || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc("accept_launch_policies", {
        p_version: policies.version,
        p_adult: true,
        p_accepted: true,
      });
      if (error) throw error;
      setStatus("accepted");
    } catch (error) {
      setError(saveFailure(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (status === "accepted") return <>{children}</>;

  // Inset the viewport, so even scrolled content stays outside Android's system bars.
  return (
    <SafeAreaView style={ui.root} edges={["top", "bottom", "left", "right"]}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingVertical: 14, gap: 12, maxWidth: 620, width: "100%", alignSelf: "center" }}
      >
        <BrandLogo height={70} style={{ alignSelf: "center" }} decorative />
        <Text accessibilityRole="header" style={ui.heading}>Before you join Snugglee</Text>
        <Text style={ui.text}>Read our rules for a respectful adult community. These apply to every member, including staff.</Text>
        <Text style={ui.text}>For account security, successful sign-ins record your connection IP, device model, operating system and app version for 30 days, along with confirmed sign-out times and counts of recorded sign-ins and sign-outs. These records are private and available to the platform owner through audited security tools. The Privacy Policy explains the details.</Text>
        <View style={{ borderRadius: 16, backgroundColor: colors.surface, paddingHorizontal: 14 }}>
        {(["terms", "privacy", "community", "child-safety"] as const).map(route => (
          <Pressable
            key={route}
            accessibilityRole="link"
            style={{ minHeight: 44, alignItems: "center", flexDirection: "row", gap: 8 }}
            onPress={() => void Linking.openURL(urlFor(route))
              .catch(() => setError(`Open ${urlFor(route)} in your browser.`))}
          >
            <Text style={{ color: colors.violet, flex: 1, fontWeight: "600" }}>{policies[route].title}</Text>
            <Text accessible={false} style={{color: colors.violet, fontSize: 17}}>↗</Text>
          </Pressable>
        ))}
        </View>
        {status === "checking" && <ActivityIndicator color={colors.violet} />}
        {status === "review" && (
          <>
            <Pressable
              style={{ flexDirection: "row", gap: 11, minHeight: 44, alignItems: "flex-start", paddingVertical: 4 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked, disabled: busy }}
              disabled={busy}
              onPress={() => setChecked(v => !v)}
            >
              <View accessible={false} style={{width: 23, height: 23, borderRadius: 6, backgroundColor: checked ? colors.violet : colors.background, borderWidth: 2, borderColor: colors.violet, alignItems: "center", justifyContent: "center"}}>
                {checked && <Text allowFontScaling={false} style={{ color: colors.background, fontWeight: "900", fontSize: 15 }}>✓</Text>}
              </View>
              <Text style={[ui.text, {flex: 1}]}>I am 18 or older, agree to the Terms and Community Guidelines, and have read the Privacy Policy and Child Safety Standards.</Text>
            </Pressable>
            <Button title="Accept & continue" disabled={!checked} busy={busy} onPress={() => void accept()} />
          </>
        )}
        <Notice error text={error} />
        {status === "failed" && <Button title="Retry" onPress={() => setAttempt(v => v + 1)} />}
        <Pressable accessibilityRole="button" accessibilityLabel="Sign out" disabled={busy}
          style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}
          onPress={() => void onSignOut().catch(() => setError("Could not sign out. Try again."))}>
          <Text style={{ color: colors.violet, fontWeight: "600" }}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
