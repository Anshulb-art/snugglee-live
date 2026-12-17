import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  getAssistOffer,
  getAssistPlan,
  purchaseAssist,
  restoreAssist,
  type AssistOffer,
  type AssistPlan,
} from "../services/assistPlan";
import { useAppTheme } from "../theme/appearance";
import { ChevronRight, Crown, Sparkles } from "./VoiceIcons";

type Owner = { uid: string; onDismiss?: () => void };
type Status = {
  plan: AssistPlan | null;
  pending: boolean;
  refresh: () => void;
  accept: (p: AssistPlan) => void;
};

// Each surface is keyed to the signed-in user. Re-read only the caller's plan,
// never a conversation or its text. A stale request cannot overwrite a purchase.
export function useAssistStatus(uid: string): Status {
  const [plan, setPlan] = useState<AssistPlan | null>(null);
  const [pending, setPending] = useState(true);
  const ticket = useRef(0);
  const refresh = useCallback(() => {
    const n = ++ticket.current;
    setPending(true);
    getAssistPlan(uid)
      .then((data) => {
        if (ticket.current === n) setPlan(data);
      })
      .catch(() => {
        if (ticket.current === n) setPlan(null);
      })
      .finally(() => {
        if (ticket.current === n) setPending(false);
      });
  }, [uid]);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (value) => {
      if (value === "active") refresh();
    });
    return () => {
      ticket.current++;
      sub.remove();
    };
  }, [refresh]);
  useEffect(() => {
    if (!plan) return;
    const until =
      Math.min(
        Date.parse(plan.resetsAt),
        plan.pro && plan.expiresAt ? Date.parse(plan.expiresAt) : Infinity,
      ) - Date.now();
    if (!Number.isFinite(until) || until <= 0) return;
    const timer = setTimeout(refresh, Math.min(2147483000, until + 1000));
    return () => clearTimeout(timer);
  }, [plan, refresh]);
  return {
    plan,
    pending,
    refresh,
    accept(data) {
      ticket.current++;
      setPlan(data);
      setPending(false);
    },
  };
}

export function AssistMembership({ uid }: Owner) {
  return <SettingsPlans key={uid} uid={uid} />;
}

function SettingsPlans({ uid }: Owner) {
  const status = useAssistStatus(uid);
  return <AssistPlans uid={uid} status={status} />;
}

export function AssistPlans({ uid, status, onDismiss }: Owner & { status: Status }) {
  const { colors: c } = useAppTheme();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { plan, pending, refresh, accept } = status;
  const [open, setOpen] = useState(false);
  const [offer, setOffer] = useState<AssistOffer | null>(null);
  const [looking, setLooking] = useState(false);
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (plan?.pro) {
      setAwaiting(false);
      setMessage("");
    }
  }, [plan?.pro]);
  useEffect(() => {
    let live = true;
    setOffer(null);
    if (!open || !plan?.enabled || !plan.salesEnabled || plan.pro || pending) {
      setLooking(false);
      return;
    }
    setLooking(true);
    getAssistOffer(uid)
      .then((o) => {
        if (live) setOffer(o);
      })
      .catch(() => {
        if (live) setOffer(null);
      })
      .finally(() => {
        if (live) setLooking(false);
      });
    return () => {
      live = false;
    };
  }, [open, uid, plan?.pro, plan?.enabled, plan?.salesEnabled, pending]);
  async function change(restore: boolean) {
    if (
      lock.current ||
      !plan?.enabled ||
      !plan.salesEnabled ||
      pending ||
      (!restore && (!offer || plan.pro || awaiting))
    )
      return;
    lock.current = true;
    setWorking(true);
    setMessage("");
    try {
      const current = restore ? await restoreAssist(uid) : await purchaseAssist(uid, offer!);
      if (!mounted.current) return;
      accept(current);
      if (!current.pro) {
        if (!restore) setAwaiting(true);
        setMessage(
          restore
            ? "No active purchase was confirmed. Check your store account or refresh shortly."
            : "Waiting for store confirmation. Refresh or restore before trying again.",
        );
      }
    } catch (e) {
      if (mounted.current && !(e as { userCancelled?: boolean })?.userCancelled)
        setMessage("Couldn’t confirm with the store. If you were charged, use Restore purchases.");
    } finally {
      lock.current = false;
      if (mounted.current) setWorking(false);
    }
  }
  function legal(route: "Privacy" | "Terms") {
    onDismiss?.();
    navigation.navigate(route);
  }
  const link = (title: string, press: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={({ pressed }) => [s.link, { opacity: disabled || pressed ? 0.62 : 1 }]}
    >
      <Text style={{ fontWeight: "600", color: c.accent, fontSize: 14 }}>{title}</Text>
    </Pressable>
  );
  const enabled = plan?.enabled === true;
  const title = plan?.pro ? "Assist Pro" : "Assist";
  const label =
    pending && !plan
      ? "Checking plan…"
      : !plan || !enabled
        ? "On-device tools available"
        : plan.remaining +
          " of " +
          plan.limit +
          " Gemini requests left " +
          (plan.pro ? "today" : "this month");
  return (
    <View style={[s.container, { borderColor: c.line, backgroundColor: c.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Assist plans"
        accessibilityValue={{ text: title + ". " + label }}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [s.header, { opacity: pressed ? 0.68 : 1 }]}
      >
        <View style={[s.glyph, { backgroundColor: c.tint }]}>
          {plan?.pro ? <Crown size={22} color={c.accent} /> : <Sparkles size={22} color={c.accent} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[s.title, { color: c.text }]}>
            {title}
            {plan && !plan.pro ? "  ·  Free" : ""}
          </Text>
          <Text style={[s.detail, { color: c.muted }]}>{label}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <ChevronRight size={19} color={c.muted} />
        </View>
      </Pressable>
      {open && (
        <View style={[s.body, { borderTopColor: c.line }]}>
          {plan?.pro && <Text style={[s.title, { color: c.text }]}>Included with Free</Text>}
          <Text style={[s.detail, { color: c.muted }]}>
            Get reply ideas, tidy drafts and see chat highlights on your phone as often as you like. Free
            includes 3 Gemini requests a month when available.
          </Text>
          <View style={[s.pro, { backgroundColor: c.lilac }]}>
            <View style={s.row}>
              <Crown size={18} color={c.violet} />
              <Text style={[s.title, { color: c.violet }]}>Assist Pro</Text>
            </View>
            <Text style={[s.detail, { color: c.text }]}>
              Get 5 Gemini requests a day for replies, rewrites and summaries. Choose Warm or Direct for a
              more personal tone.
            </Text>
            {plan?.pro && plan.expiresAt ? (
              <Text style={[s.detail, { color: c.text }]}>
                Current access through {new Date(plan.expiresAt).toLocaleDateString()}.
              </Text>
            ) : null}
            {looking && <ActivityIndicator color={c.violet} />}
            {enabled && !plan?.pro && !looking && !offer && !pending && (
              <Text style={[s.detail, { color: c.muted }]}>
                Subscriptions aren’t available in this store yet.
              </Text>
            )}
            {enabled && plan?.salesEnabled && !plan.pro && offer && !awaiting && (
              <>
                <Text style={[s.detail, { color: c.text }]}>
                  Your store account is charged {offer.priceString} monthly. Renews automatically until you
                  cancel in store settings.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Subscribe to Assist Pro for " + offer.priceString + " per month"}
                  accessibilityState={{ disabled: working || pending }}
                  disabled={working || pending}
                  onPress={() => void change(false)}
                  style={({ pressed }) => [
                    s.buy,
                    { backgroundColor: c.violet, opacity: pressed || working || pending ? 0.65 : 1 },
                  ]}
                >
                  <Text style={[s.title, { color: c.lilac, textAlign: "center" }]}>
                    Subscribe for {offer.priceString} / month
                  </Text>
                </Pressable>
              </>
            )}
          </View>
          {!plan && !pending ? (
            <Text style={[s.detail, { color: c.muted }]}>
              Plan unavailable. You can still use Assist on this device.
            </Text>
          ) : plan && !enabled ? (
            <Text style={[s.detail, { color: c.muted }]}>
              Gemini is unavailable for this account right now. Purchases are paused.
            </Text>
          ) : null}
          {enabled && (
            <Text style={[s.detail, { color: c.muted }]}>
              Each Gemini request counts, even if it fails. Limits reset at midnight UTC, daily for Pro and on
              the first of the month for Free.
            </Text>
          )}
          {working && <ActivityIndicator color={c.accent} />}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={[s.detail, { color: c.text }]}>
              {message}
            </Text>
          )}
          <View style={s.row}>
            {link("Refresh plan", refresh, working || pending)}
            {enabled &&
              plan?.salesEnabled &&
              Platform.OS !== "web" &&
              link("Restore purchases", () => void change(true), working || pending)}
            {(plan?.pro || awaiting) &&
              Platform.OS !== "web" &&
              link("Manage subscription", () => {
                void Linking.openURL(
                  Platform.OS === "ios"
                    ? "https://apps.apple.com/account/subscriptions"
                    : "https://play.google.com/store/account/subscriptions",
                ).catch(() => setMessage("Open subscriptions in your phone’s store settings."));
              })}
          </View>
          <View style={s.row}>
            {link("Terms of Service", () => legal("Terms"))}
            {link("Privacy Policy", () => legal("Privacy"))}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: 18, marginVertical: 10, overflow: "hidden" },
  header: { minHeight: 66, padding: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 15, fontWeight: "700", flexShrink: 1 },
  glyph: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  detail: { fontSize: 13, lineHeight: 19 },
  body: { borderTopWidth: 1, padding: 13, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 12 },
  pro: { padding: 14, borderRadius: 15, gap: 9 },
  buy: {
    minHeight: 48,
    borderRadius: 14,
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  link: { minHeight: 44, justifyContent: "center" },
});
