import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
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
  Clock,
} from "lucide-react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { PremiumHeader } from "../components/PremiumHeader";
import { RootStackParamList } from "../navigation/RootNavigator";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { colors, spacing } from "../theme/tokens";
import { safeRNChild } from "../components/SafeRNChild";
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
  const { wallet, profile, refreshAccount } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState<{
    claimedToday: boolean;
    dayNumber: number;
    reward: Record<string, number>;
  } | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  useEffect(() => {
    Promise.all([
      supabase.from("crystal_shop_items").select("*").order("sort_order"),
      supabase.rpc("daily_check_in", { p_action: "status" }),
    ]).then(([shop, daily]) => {
      setItems((shop.data as Item[]) || []);
      if (!daily.error) setCheckIn(daily.data);
    });
  }, []);
  async function claimDaily() {
    if (checkingIn || checkIn?.claimedToday) return;
    setCheckingIn(true);
    try {
      const { data, error } = await supabase.rpc("daily_check_in", {
        p_action: "claim",
      });
      if (error) throw error;
      setCheckIn(data);
      await refreshAccount();
      Alert.alert(
        "Daily reward claimed",
        profile?.role === "super_admin"
          ? "100 coins, 50 User points and VIP 3 are active."
          : "Your daily reward and 50 User points were added.",
      );
    } catch (e: any) {
      Alert.alert("Check-in failed", e?.message ?? "Please try again.");
    } finally {
      setCheckingIn(false);
    }
  }
  async function redeem(item: Item) {
    if ((wallet?.crystals ?? 0) < item.crystal_price) return;
    try {
      setRedeeming(item.id);
      const { data, error } = await supabase.functions.invoke(
        "redeem-crystal-item",
        { body: { itemId: item.id } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      await refreshAccount();
      Alert.alert(
        "Redeemed",
        `${item.name} has been added to your Snugglee inventory/reward history.`,
      );
    } catch (e: any) {
      Alert.alert("Redemption failed", e?.message ?? "Try again.");
    } finally {
      setRedeeming(null);
    }
  }
  return (
    <ScrollView
      style={s.root}
      contentContainerStyle={{ paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
    >
      <PremiumHeader
        title="Crystal Center"
        subtitle="Earn free currency. Unlock useful rewards."
        onBack={() => navigation.goBack()}
      />
      <View style={s.content}>
        <View style={s.balance}>
          <View>
            <Text style={s.kicker}>YOUR CRYSTALS</Text>
            <Text style={s.big}>
              {(wallet?.crystals ?? 0).toLocaleString()}
            </Text>
            <Text style={s.hint}>Non-withdrawable engagement currency</Text>
          </View>
          <View style={s.gemOrb}>
            <Gem size={28} color="#A9D4DE" />
          </View>
        </View>
        <View style={s.daily}>
          <View style={{ flex: 1 }}>
            <Text style={s.dailyTitle}>DAY {checkIn?.dayNumber ?? "–"} CHECK-IN</Text>
            <Text style={s.dailyText}>
              {profile?.role === "super_admin"
                ? "100 daily coins · VIP 3 · 50 User points"
                : "Daily reward · 50 User points"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => void claimDaily()}
            disabled={!checkIn || checkIn.claimedToday || checkingIn}
            style={[s.dailyButton, checkIn?.claimedToday && s.dailyDone]}
          >
            {safeRNChild(
              checkingIn ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={s.dailyButtonText}>
                  {checkIn?.claimedToday ? "CLAIMED" : "CHECK IN"}
                </Text>
              ),
            )}
          </Pressable>
        </View>
        <View style={s.earn}>
          <Text style={s.sectionTitle}>How to earn</Text>
          <View style={s.earnRow}>
            <Earn
              icon={<Clock size={17} color={colors.cyan} />}
              t="Daily login"
              x="Streaks & wheel"
            />
            <Earn
              icon={<Zap size={17} color={colors.primary2} />}
              t="Room activity"
              x="Capped rewards"
            />
            <Earn
              icon={<Ticket size={17} color={colors.gold} />}
              t="Events"
              x="Quests & games"
            />
          </View>
        </View>
        <Pressable
          onPress={() => navigation.navigate("Progression")}
          style={s.rules}
        >
          <Text style={s.rulesTitle}>Crystals and levels</Text>
          <Text style={s.rulesText}>
            Crystals buy free rewards; they do not directly raise VIP,
            Aristocracy, Host or Gifter levels. Tap for the exact progression
            rules.
          </Text>
        </Pressable>
        <Text style={s.sectionTitle}>Crystal shop</Text>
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
                    <Gem size={13} color="#A9D4DE" />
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
                    onPress={() => redeem(item)}
                    disabled={!enough || redeeming === item.id}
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
            Redemptions are atomic server transactions: crystals are deducted on
            the backend and eligible cosmetics are granted with their expiry.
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
function Earn({ icon, t, x }: { icon: React.ReactNode; t: string; x: string }) {
  return (
    <View style={s.earnUnit}>
      {safeRNChild(icon)}
      <Text style={s.earnT}>{t}</Text>
      <Text style={s.earnX}>{x}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.md },
  balance: {
    minHeight: 150,
    borderRadius: 26,
    padding: 20,
    backgroundColor: "#172024",
    borderWidth: 1,
    borderColor: "rgba(142,195,206,.18)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    color: "#8EC3CE",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  big: { color: colors.text, fontSize: 38, fontWeight: "900", marginTop: 5 },
  hint: { color: colors.text3, fontSize: 9.5, marginTop: 4 },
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
    backgroundColor: "#201A39",
    borderWidth: 1,
    borderColor: "rgba(139,92,246,.35)",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dailyTitle: { color: "#C9B8FF", fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  dailyText: { color: colors.text2, fontSize: 9, marginTop: 5 },
  dailyButton: { minWidth: 92, height: 38, borderRadius: 13, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  dailyDone: { backgroundColor: colors.surface3 },
  dailyButtonText: { color: "#fff", fontSize: 9, fontWeight: "900", letterSpacing: .7 },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 22,
    marginBottom: 10,
  },
  earn: {},
  earnRow: { flexDirection: "row", gap: 8 },
  earnUnit: {
    flex: 1,
    minHeight: 86,
    borderRadius: 18,
    padding: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  earnT: { color: colors.text, fontWeight: "800", fontSize: 10, marginTop: 8 },
  earnX: { color: colors.text3, fontSize: 8, marginTop: 3 },
  rules: {
    marginTop: 14,
    borderRadius: 17,
    padding: 13,
    backgroundColor: "rgba(139,92,246,.08)",
    borderWidth: 1,
    borderColor: "rgba(139,92,246,.2)",
  },
  rulesTitle: { color: colors.primary2, fontSize: 10.5, fontWeight: "900" },
  rulesText: {
    color: colors.text2,
    fontSize: 8.5,
    lineHeight: 13,
    marginTop: 4,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  item: {
    width: "48.5%",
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
    fontSize: 12,
    fontWeight: "900",
    marginTop: 10,
  },
  itemDesc: {
    color: colors.text3,
    fontSize: 8.5,
    lineHeight: 13,
    marginTop: 4,
    minHeight: 27,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  price: { color: "#A9D4DE", fontSize: 11, fontWeight: "900" },
  duration: { color: colors.text3, fontSize: 8, marginLeft: "auto" },
  buy: {
    height: 33,
    borderRadius: 11,
    backgroundColor: "#D8C38D",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  disabled: { backgroundColor: "#252930" },
  buyText: {
    color: "#171717",
    fontSize: 8,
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
  noticeText: { flex: 1, color: colors.text3, fontSize: 9.5, lineHeight: 14 },
});
