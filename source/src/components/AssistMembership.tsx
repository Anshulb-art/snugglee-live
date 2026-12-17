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
  getAssistOffers,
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
  const [offers, setOffers] = useState<AssistOffer[]>([]);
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
  const tier = plan?.tier ?? (plan?.pro ? "pro" : "free");
  const paid = tier === "assist" || tier === "pro";
  const enabled = plan?.enabled === true;
  const selling = enabled && plan?.salesEnabled === true && !paid && !awaiting;
  useEffect(() => {
    if (paid) {
      setAwaiting(false);
      setMessage("");
    }
  }, [paid]);
  useEffect(() => {
    let live = true;
    setOffers([]);
    if (!open || !selling || pending) {
      setLooking(false);
      return;
    }
    setLooking(true);
    getAssistOffers(uid)
      .then((data) => {
        if (live) setOffers(data);
      })
      .catch(() => {
        if (live) setOffers([]);
      })
      .finally(() => {
        if (live) setLooking(false);
      });
    return () => {
      live = false;
    };
  }, [open, uid, selling, pending]);
  async function change(offer: AssistOffer | null) {
    if (
      lock.current ||
      !plan?.enabled ||
      !plan.salesEnabled ||
      pending ||
      (offer && (!selling || !offers.includes(offer)))
    )
      return;
    lock.current = true;
    setWorking(true);
    setMessage("");
    try {
      const current = offer ? await purchaseAssist(uid, offer) : await restoreAssist(uid);
      if (!mounted.current) return;
      accept(current);
      if (current.tier !== "assist" && !current.pro) {
        if (offer) setAwaiting(true);
        setMessage(
          offer
            ? "Waiting for store confirmation. Refresh or restore your purchase before trying again."
            : "No active purchase confirmed. Check your store account or refresh shortly.",
        );
      }
    } catch (e) {
      if (mounted.current && !(e as { userCancelled?: boolean })?.userCancelled)
        setMessage("The store couldn’t confirm your plan. Refresh or restore purchases before trying again.");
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
  const title = tier === "pro" ? "Assist Pro" : tier === "assist" ? "Assist" : "Assist plans";
  const label =
    pending && !plan
      ? "Checking plan…"
      : !plan || !enabled
        ? "On-device tools available"
        : plan.remaining + " of " + plan.limit + " AI requests left " + (paid ? "today" : "this month");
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
        <View style={[s.glyph, { backgroundColor: tier === "pro" ? c.lilac : c.tint }]}>
          {tier === "pro" ? <Crown size={22} color={c.violet} /> : <Sparkles size={22} color={c.accent} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[s.title, { color: c.text }]}>{title}</Text>
          <Text style={[s.detail, { color: c.muted }]}>{label}</Text>
        </View>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <ChevronRight size={19} color={c.muted} />
        </View>
      </Pressable>
      {open && (
        <View style={[s.body, { borderTopColor: c.line }]}>
          <Text style={[s.detail, { color: c.muted }]}>
            Reply ideas, draft cleanup and highlights are free on your phone. You can try 3 AI requests a
            month when available.
          </Text>
          {(["assist", "pro"] as const).map((key) => {
            const isPro = key === "pro",
              selected = tier === key;
            const offer = offers.find((item) => item.tier === key);
            const accent = isPro ? c.violet : c.accent,
              bg = isPro ? c.lilac : c.tint;
            const name = isPro ? "Assist Pro" : "Assist";
            const price = offer?.introPriceString
              ? offer.introPriceString + " for the first month, then " + offer.priceString + " per month"
              : offer?.priceString + " per month";
            return (
              <View
                key={key}
                style={[
                  s.pro,
                  { backgroundColor: bg, borderWidth: 1, borderColor: selected ? accent : "transparent" },
                ]}
              >
                <View style={s.row}>
                  {isPro ? <Crown size={20} color={accent} /> : <Sparkles size={19} color={accent} />}
                  <Text style={[s.title, { fontSize: 18, color: accent }]}>{name}</Text>
                  {selected && (
                    <Text style={[s.detail, { color: accent, fontWeight: "700" }]}>Your plan</Text>
                  )}
                </View>
                <Text style={[s.detail, { color: c.text }]}>
                  {isPro
                    ? "60 AI requests a day. All Assist features plus Witty and Concise tones."
                    : "20 AI requests a day for replies, rewrites and summaries. Includes Warm and Direct tones."}
                </Text>
                {selected && plan?.expiresAt ? (
                  <Text style={[s.detail, { color: c.text }]}>
                    Current access through {new Date(plan.expiresAt).toLocaleDateString()}.
                  </Text>
                ) : null}
                {selling && offer && !pending && (
                  <>
                    <Text style={[s.price, { color: c.text }]}>
                      {offer.introPriceString || offer.priceString}
                      <Text style={[s.detail, { fontWeight: "500" }]}>
                        {offer.introPriceString ? "  first month" : "  / month"}
                      </Text>
                    </Text>
                    <Text style={[s.detail, { color: c.text }]}>
                      {offer.introPriceString ? "Then " + offer.priceString + " per month. " : ""}Renews
                      monthly until you cancel in store settings.
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Subscribe to " + name + " for " + price}
                      accessibilityState={{ disabled: working }}
                      disabled={working}
                      onPress={() => void change(offer)}
                      style={({ pressed }) => [
                        s.buy,
                        { backgroundColor: accent, opacity: pressed || working ? 0.65 : 1 },
                      ]}
                    >
                      <Text style={[s.title, { color: bg, textAlign: "center" }]}>{"Choose " + name}</Text>
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
          {(looking || working) && <ActivityIndicator color={c.accent} />}
          {!pending && !plan ? (
            <Text style={[s.detail, { color: c.muted }]}>
              Plan unavailable. You can still use the tools on this device.
            </Text>
          ) : plan && !enabled ? (
            <Text style={[s.detail, { color: c.muted }]}>
              Online Assist is unavailable for this account right now. Purchases are paused.
            </Text>
          ) : !paid && !awaiting && !looking && !pending && !offers.length ? (
            <Text style={[s.detail, { color: c.muted }]}>
              Subscriptions are unavailable in this store right now.
            </Text>
          ) : null}
          {enabled && (
            <Text style={[s.detail, { color: c.muted }]}>
              Each AI request counts, even if it fails. Limits reset at midnight UTC, daily for subscribers
              and on the first of each month for free access.
            </Text>
          )}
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
              link("Restore purchases", () => void change(null), working || pending)}
            {(paid || awaiting) &&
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
  price: { fontSize: 22, fontWeight: "700", letterSpacing: -0.5 },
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
