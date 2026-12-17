import { Platform } from "react-native";
import Purchases, { PurchasesStoreProduct } from "react-native-purchases";
import { supabase } from "./supabase";
import { edgeAction, releaseAction } from "./release";
export type BillingItem = {
  product_id: string;
  store: string;
  kind: "coins" | "vip";
  coins: number;
  bonus_coins: number;
  vip_tier: number | null;
  product: PurchasesStoreProduct;
};
let identityTask: Promise<void> = Promise.resolve();
// Hold the RevenueCat identity through the entire native operation, including
// store dialogs. A second account cannot switch the SDK in the middle.
export async function withStoreUser<T>(userId: string, operation: () => Promise<T>): Promise<T> {
  const key =
    Platform.OS === "ios"
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
      : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  if (!key) throw new Error("Purchases are not available in this build yet.");
  const pending = identityTask.then(async () => {
    await verifyStoreUser(userId);
    if (await Purchases.isConfigured()) {
      if ((await Purchases.getAppUserID()) !== userId) await Purchases.logIn(userId);
    } else Purchases.configure({ apiKey: key, appUserID: userId });
    await verifyStoreUser(userId);
    if ((await Purchases.getAppUserID()) !== userId) throw new Error("Store account changed.");
    return operation();
  });
  identityTask = pending.then(
    () => {},
    () => {},
  );
  return pending;
}
export async function verifyStoreUser(userId: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId || data.user.is_anonymous)
    throw new Error("Sign in again before purchasing.");
}
export async function billingCatalog(userId: string): Promise<BillingItem[]> {
  const catalog = await releaseAction("billing_catalog");
  if (!catalog.settings?.billing_enabled)
    throw Object.assign(
      new Error(
        "Coins and VIP purchases are coming soon. Your existing items and balances remain available.",
      ),
      { code: "BILLING_COMING_SOON" },
    );
  await edgeAction("billing-status", {});
  return withStoreUser(userId, async () => {
    const store = Platform.OS === "ios" ? "APP_STORE" : "PLAY_STORE";
    const mappings = catalog.products.filter((p: any) => p.store === store);
    const coins = mappings.filter((p: any) => p.kind === "coins").map((p: any) => p.product_id);
    const vip = mappings.filter((p: any) => p.kind === "vip").map((p: any) => p.product_id);
    const products = (
      await Promise.all([
        coins.length ? Purchases.getProducts(coins, Purchases.PRODUCT_CATEGORY.NON_SUBSCRIPTION) : [],
        vip.length ? Purchases.getProducts(vip, Purchases.PRODUCT_CATEGORY.SUBSCRIPTION) : [],
      ])
    ).flat();
    return mappings.flatMap((m: any) => {
      const product = products.find((p) => p.identifier === m.product_id);
      return product ? [{ ...m, product }] : [];
    });
  });
}
export async function purchaseItem(userId: string, item: BillingItem) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) throw new Error("Sign in again before purchasing.");
  await edgeAction("billing-status", {});
  return withStoreUser(userId, () => Purchases.purchaseStoreProduct(item.product));
}
export async function restorePurchases(userId: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) throw new Error("Sign in again before restoring purchases.");
  await edgeAction("billing-status", {});
  return withStoreUser(userId, () => Purchases.restorePurchases());
}
