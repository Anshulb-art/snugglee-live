import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  RefreshControl,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Gem,
  Sparkles,
  Ticket,
  Zap,
  Palette,
  Shield,

} from "lucide-react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useFocusEffect } from "@react-navigation/native";
import { PremiumHeader } from "../components/PremiumHeader";
import { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { spacing } from "../theme/tokens";
import { safeRNChild } from "../components/SafeRNChild";
type Daily = {
  claimedToday: boolean;
  reward: { crystals: number; user_points: number };
  dailyCap: number;
  earnedToday: number;
  remainingToday: number;
  eligible: boolean;
  roomMinutes: number;
  roomAvailable: number;
  referralAvailable: number;
  credited: number;
  reason: string;
};
function validDaily(v: Daily | null): v is Daily {
  return !!v && typeof v.eligible === "boolean" && typeof v.claimedToday === "boolean" &&
    typeof v.reason === "string" && v.dailyCap > 0 && v.earnedToday <= v.dailyCap &&
    [v.dailyCap, v.earnedToday, v.remainingToday, v.reward?.crystals, v.reward?.user_points,
     v.roomMinutes, v.roomAvailable, v.referralAvailable, v.credited].every(n => Number.isSafeInteger(n) && n >= 0);
}
type Item = {
  id: string;
  name: string;
  category: string;
  description: string;
  artwork_key: string;
  crystal_price: number;
  duration_days: number | null;
};
export function CrystalCenterScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "CrystalCenter">) {
  const { tokens: colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const { wallet, session, refreshAccount } = useAuth();
  const user = session?.user.id;
  const [items, setItems] = useState<Item[]>([]);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState<Daily | null>(null);
  const [status, setStatus] = useState("");
  const [shopFailed, setShopFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const request = useRef(0);
  const locked = useRef(false);

  const reload = useCallback(async () => {
    if (!user || locked.current) return;
    const seq = ++request.current;
    setBusy("status");
    setStatus("");
    try {
      const [shop, daily] = await Promise.all([
        supabase.from("crystal_shop_items").select("*").order("sort_order"),
        supabase.rpc("daily_check_in", { p_action: "status" }),
      ]);
      if (seq !== request.current) return;
      setItems(shop.data ?? []);
      setShopFailed(!!shop.error);
      if (daily.error || !validDaily(daily.data)) throw Error();
      setCheckIn(daily.data);
    } catch {
      if (seq !== request.current) return;
      setCheckIn(null);
      setStatus("Rewards are unavailable. Pull down to retry.");
    } finally {
      if (seq === request.current) setBusy(null);
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    setCheckIn(null);
    setItems([]);
    setRedeeming(null);
    setBusy(null);
    void reload();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void reload();
    });
    return () => { request.current++; locked.current = false; listener.remove(); };
  }, [reload]));

  async function collect(action: "claim" | "room" | "referrals") {
    if (busy || locked.current || !checkIn?.eligible || !checkIn.remainingToday) return;
    locked.current = true;
    const seq = ++request.current;
    setBusy(action);
    setStatus("");
    try {
      const { data, error } = await supabase.rpc("daily_check_in", { p_action: action });
      if (seq !== request.current) return;
      if (error || !validDaily(data)) throw Error();
      setCheckIn(data);
      setStatus(data.credited > 0 ? "+" + data.credited + " Crystals added" :
        data.reason || "You're all caught up.");
      await refreshAccount();
    } catch {
      if (seq === request.current) setStatus("Pull down to check your latest balance before trying again.");
    } finally {
      if (seq === request.current) { setBusy(null); locked.current = false; }
    }
  }

  async function redeem(item: Item) {
    if (busy || locked.current || (wallet?.crystals ?? 0) < item.crystal_price) return;
    locked.current = true;
    const seq = ++request.current;
    setRedeeming(item.id);
    setBusy("redeem");
    try {
      const { data, error } = await supabase.functions.invoke("redeem-crystal-item", { body: { itemId: item.id } });
      if (seq !== request.current) return;
      if (error || data?.error) throw Error();
      await refreshAccount();
      if (seq === request.current) {
        setItems(all => all.filter(row => row.id !== item.id));
        if (data?.already_owned) Alert.alert("Already in your inventory", "No Crystals were charged.");
        else Alert.alert("Redeemed", item.name + " was added to your rewards.");
      }
    } catch {
      if (seq === request.current) Alert.alert("Couldn’t confirm redemption", "Check your wallet history before trying again.");
    } finally {
      if (seq === request.current) { setRedeeming(null); setBusy(null); locked.current = false; }
    }
  }
  const daily = checkIn;
  function task(action: "claim" | "room" | "referrals", title: string, detail: string, amount: number) {
    const done = action === "claim" && daily?.claimedToday;
    const remaining = Math.min(amount, daily?.remainingToday ?? 0);
    const enabled = !!daily?.eligible && !done && !busy && remaining > 0 &&
      (action === "claim" || daily.claimedToday);
    const label = !daily?.eligible ? "Locked" : done ? "Claimed" : remaining ? "Claim " + remaining : daily?.remainingToday ? "Waiting" : "At limit";
    return <View style={s.daily}>
      <View style={{ flex: 1 }}>
        <Text style={s.dailyTitle}>{title}</Text>
        <Text style={s.dailyText}>{detail}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={title + ", " + label}
        disabled={!enabled} onPress={() => void collect(action)} style={[s.dailyButton, !enabled && s.dailyDone]}>
        {busy === action ? <ActivityIndicator color="#fff"/> : <Text style={s.dailyButtonText}>{label}</Text>}
      </Pressable>
    </View>;
  }
  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={busy === "status"} tintColor="#C9B8FF" onRefresh={() => {
        if (!locked.current) { void reload(); void refreshAccount().catch(() => undefined); }
      }}/>}
      showsVerticalScrollIndicator={false}>
      <PremiumHeader title="Crystal Center" subtitle="Earn together. Spend in the app." onBack={() => navigation.goBack()} />
      <View style={s.content}>
        <View style={s.balance}>
          <View style={{ flex: 1 }}>
            <Text style={s.kicker}>YOUR CRYSTALS</Text>
            <Text style={s.big}>{(wallet?.crystals ?? 0).toLocaleString()}</Text>
            <Text style={s.hint}>Free rewards • No cash value</Text>
          </View>
          <View style={s.gemOrb}><Gem size={32} color="#A9E9DE" /></View>
        </View>
        {daily ? <>
          <Text style={s.sectionTitle}>Today   {daily.earnedToday} / {daily.dailyCap}</Text>
          <View style={s.track} accessible accessibilityRole="progressbar"
            accessibilityLabel="Crystals earned today" accessibilityValue={{ min: 0, max: daily.dailyCap, now: daily.earnedToday }}>
            <View style={[s.fill, {width: (100 * daily.earnedToday / daily.dailyCap + "%") as `${number}%`}]}/>
          </View>
          <Text style={s.hint}>{!daily.eligible || (daily.claimedToday && daily.remainingToday) ? "" : daily.remainingToday ? "Check in first. " : "Daily limit reached. "}Resets at 00:00 UTC.</Text>
          {!daily.eligible && daily.reason ? <Text style={s.feedback}>{daily.reason}</Text> : null}
          {task("claim", "Daily check-in", "+" + daily.reward.user_points + " User points", daily.reward.crystals)}
          {task("room", "Room time", daily.roomMinutes + " min today • 50 per 15 active minutes", daily.roomAvailable)}
          {task("referrals", "Invite friends", "50 per eligible friend", daily.referralAvailable)}
        </> : null}
        {status ? <Text accessibilityLiveRegion="polite" style={s.feedback}>{status}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Referral")} style={s.rules}>
          <Text style={s.rulesTitle}>Share or enter an invite code →</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Progression")} style={s.rules}>
          <Text style={s.rulesTitle}>How gift XP works →</Text>
          <Text style={s.rulesText}>Member gifts earn Gifter XP for the sender and Host XP for the recipient. Each Coin earns 10 XP. Every 10 Crystals earns 1 XP. Leftovers carry over. Staff gifts earn no XP.</Text>
        </Pressable>
        {shopFailed ? <Text style={s.feedback}>Shop unavailable. Pull down to retry.</Text> : null}
        <Text style={s.sectionTitle}>Crystal shop</Text>
        {!busy && !shopFailed && !items.length ? <Text style={s.hint}>No new items available today.</Text> : null}
        <View style={s.grid}>
          {safeRNChild(
            items.map((item) => {
              const enough = (wallet?.crystals ?? 0) >= item.crystal_price;
              return (
                <View key={item.id} style={s.item}>
                  <View style={s.itemIcon}>
                    {safeRNChild(icon(item.category))}
                  </View>
                  <Text style={s.itemName}>{item.name}</Text>
                  <Text numberOfLines={2} style={s.itemDesc}>
                    {item.description}
                  </Text>
                  <View style={s.priceRow}>
                    <Gem size={13} color={colors.cyan} />
                    <Text style={s.price}>
                      {item.crystal_price.toLocaleString()}
                    </Text>
                    {safeRNChild(
                      item.duration_days ? (
                        <Text style={s.duration}>{item.duration_days}d</Text>
                      ) : null,
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={"Redeem " + item.name + " for " + item.crystal_price + " Crystals"}
                    onPress={() => void redeem(item)}
                    disabled={!enough || !!busy}
                    style={[s.buy, !enough && s.disabled]}
                  >
                    {safeRNChild(
                      redeeming === item.id ? (
                        <ActivityIndicator size="small" color="#171717" />
                      ) : (
                        <Text
                          style={[
                            s.buyText,
                            !enough && { color: colors.text3 },
                          ]}
                        >
                          {enough ? "REDEEM" : "NEED MORE"}
                        </Text>
                      ),
                    )}
                  </Pressable>
                </View>
              );
            }),
          )}
        </View>
        <View style={s.notice}>
          <Shield size={16} color={colors.green} />
          <Text style={s.noticeText}>
            Crystals can’t be traded, withdrawn or converted to Coins. Check each item’s duration before redeeming.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
function icon(c: string) {
  if (c === "theme") return <Palette size={23} color="#B8A7D8" />;
  if (c === "game") return <Ticket size={23} color="#D3B373" />;
  if (c === "boost") return <Zap size={23} color="#8FC2C9" />;
  return <Sparkles size={23} color="#D4A6B1" />;
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.md },
  balance: {
    minHeight: 150,
    borderRadius: 26,
    padding: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(142,195,206,.18)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    color: colors.cyan,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  big: { color: colors.text, fontSize: 38, fontWeight: "900", marginTop: 5 },
  hint: { color: colors.text3, fontSize: 13, marginTop: 4 },
  gemOrb: {
    width: 67,
    height: 67,
    borderRadius: 24,
    backgroundColor: "rgba(142,195,206,.08)",
    borderWidth: 1,
    borderColor: "rgba(142,195,206,.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  daily: {
    marginTop: 12,
    minHeight: 72,
    borderRadius: 20,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(139,92,246,.35)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dailyTitle: { color: colors.primary2, fontSize: 13, fontWeight: "900", letterSpacing: 1 },
  dailyText: { color: colors.text2, fontSize: 13, marginTop: 5 },
  dailyButton: { minWidth: 98, minHeight: 46, borderRadius: 13, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  dailyDone: { backgroundColor: "#434250" },
  dailyButtonText: { color: "#fff", fontSize: 13, fontWeight: "900", letterSpacing: .7 },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 22,
    marginBottom: 10,
  },
  track: { height: 8, backgroundColor: "#342D46", borderRadius: 8, overflow: "hidden" },
  fill: { height: 8, backgroundColor: "#9CE9DC", borderRadius: 8 },
  feedback: { color: colors.green, fontSize: 14, lineHeight: 20, marginTop: 14 },
  rules: {
    marginTop: 14,
    borderRadius: 17,
    padding: 13,
    backgroundColor: "rgba(139,92,246,.08)",
    borderWidth: 1,
    borderColor: "rgba(139,92,246,.2)",
  },
  rulesTitle: { color: colors.primary2, fontSize: 13, fontWeight: "900" },
  rulesText: {
    color: colors.text2,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  item: {
    flexBasis: 144, flexGrow: 1,
    minHeight: 220,
    borderRadius: 21,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,.045)",
    alignItems: "center",
    justifyContent: "center",
  },
  itemName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900",
    marginTop: 10,
  },
  itemDesc: {
    color: colors.text3,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
    minHeight: 27,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  price: { color: colors.cyan, fontSize: 13, fontWeight: "900" },
  duration: { color: colors.text3, fontSize: 13, marginLeft: "auto" },
  buy: {
    height: 33,
    borderRadius: 11,
    backgroundColor: "#D8C38D",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  disabled: { backgroundColor: colors.surface3 },
  buyText: {
    color: "#171717",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  notice: {
    marginTop: 18,
    borderRadius: 17,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    gap: 10,
  },
  noticeText: { flex: 1, color: colors.text3, fontSize: 13, lineHeight: 19 },
});
