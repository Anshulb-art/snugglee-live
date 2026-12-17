import React, { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { useAuth } from "../context/AuthContext";
import {
  BillingItem,
  billingCatalog,
  purchaseItem,
  restorePurchases,
} from "../services/billing";
function subscriptionPeriod(value: string | null) {
  const match = value?.match(/^P(\d+)([DWMY])$/);
  if (!match) return "period shown by your store";
  const count = Number(match[1]),
    unit = (
      { D: "day", W: "week", M: "month", Y: "year" } as Record<string, string>
    )[match[2]];
  return "every " + count + " " + unit + (count === 1 ? "" : "s");
}
export function RechargeScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Recharge">) {
  const ui = useScreenStyles();

  const { session, profile, wallet, refreshAccount } = useAuth(),
    uid = session!.user.id;
  const [items, setItems] = useState<BillingItem[]>([]),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");
    setItems([]);
    try {
      if (!profile?.unlimited_system_spend) setItems(await billingCatalog(uid));
    } catch (e: any) {
      if (e.code === "BILLING_COMING_SOON") setNotice(e.message);
      else setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [uid, profile?.unlimited_system_spend]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const purchase = async (item: BillingItem) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await purchaseItem(uid, item);
      setNotice(
        "Purchase received by the store. Your balance or VIP will update after server verification. You can refresh below; do not purchase again to retry delivery.",
      );
      await refreshAccount();
    } catch (e: any) {
      if (!e.userCancelled)
        setError(e.message || "Purchase could not be completed.");
    } finally {
      setBusy(false);
    }
  };
  const restore = async () => {
    setBusy(true);
    setError("");
    try {
      await restorePurchases(uid);
      await refreshAccount();
      setNotice(
        "Store purchases restored. Verified entitlements may take a moment to synchronize. Consumable coin balances are kept on your Snugglee account.",
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Coins & VIP" onBack={() => navigation.goBack()}>
      <Text style={ui.heading}>
        {profile?.unlimited_system_spend
          ? "∞"
          : (wallet?.coins || 0).toLocaleString()}{" "}
        coins
      </Text>
      {profile?.unlimited_system_spend ? (
        <Notice text="Your owner account has unlimited system spending. System gifts award no XP and do not count toward supporter rankings." />
      ) : (
        <>
          <Notice text="Coins buy premium gifts and cosmetics. They stay in the app and can’t be exchanged for cash." />
          <Notice text={notice} />
          <Notice error text={error} />
          {items.map((item) => (
            <View key={item.product_id} style={ui.card}>
              <Text style={ui.heading}>
                {item.kind === "coins"
                  ? (
                      Number(item.coins) + Number(item.bonus_coins)
                    ).toLocaleString() + " coins"
                  : item.product.title}
              </Text>
              <Text style={ui.text}>{item.product.description}</Text>
              {item.kind === "vip" ? (
                <Notice
                  text={
                    "Auto-renewing subscription · " +
                    subscriptionPeriod(item.product.subscriptionPeriod) +
                    ". The store shows renewal terms before you confirm. Manage or cancel through your store account."
                  }
                />
              ) : null}
              <Button
                title={item.product.priceString}
                busy={busy}
                onPress={() => void purchase(item)}
              />
            </View>
          ))}
          <Button
            title={loading ? "Loading store…" : "Refresh store"}
            busy={loading}
            disabled={busy}
            onPress={() => void load()}
          />
          <Button
            title="Restore store purchases"
            busy={busy}
            disabled={loading || !items.length}
            onPress={() => void restore()}
          />
          <Button
            title="Refresh balance & VIP"
            disabled={busy}
            onPress={() =>
              void refreshAccount().catch((e) => setError(e.message))
            }
          />
        </>
      )}
      <Button
        title="Purchase support"
        onPress={() => navigation.navigate("Support")}
      />
      <Button
        title="Terms of service"
        onPress={() => navigation.navigate("Terms")}
      />
      <Button
        title="Privacy policy"
        onPress={() => navigation.navigate("Privacy")}
      />
    </Page>
  );
}
