import { Platform } from "react-native";
import Purchases from "react-native-purchases";
import { verifyStoreUser, withStoreUser } from "./billing";
import { edgeAction } from "./release";

export type AssistPlan = {
  pro: boolean;
  remaining: number;
  limit: number;
  resetsAt: string;
  expiresAt: string | null;
  enabled: boolean;
  salesEnabled?: boolean;
};
export type AssistOffer = { priceString: string; productId: string };
type Status = { ready: boolean; assistProducts?: Record<string, string | null> };
const closed = "Assist Pro is unavailable right now.";

export async function getAssistPlan(uid: string): Promise<AssistPlan> {
  const plan = await edgeAction<AssistPlan & { uid: string }>("assist-message", { action: "plan" });
  if (
    !uid ||
    plan.uid !== uid ||
    typeof plan.pro !== "boolean" ||
    typeof plan.enabled !== "boolean" ||
    !Number.isInteger(plan.remaining) ||
    !Number.isInteger(plan.limit) ||
    plan.remaining < 0 ||
    plan.remaining > plan.limit ||
    !Number.isFinite(Date.parse(plan.resetsAt)) ||
    (plan.pro && !Number.isFinite(Date.parse(plan.expiresAt ?? "")))
  ) {
    throw new Error("Couldn't confirm your Assist plan.");
  }
  return plan;
}

async function currentProduct(uid: string) {
  const store = Platform.OS === "ios" ? "APP_STORE" : Platform.OS === "android" ? "PLAY_STORE" : null;
  if (!store) return null;
  const before = await getAssistPlan(uid);
  if (before.pro || !before.enabled || !before.salesEnabled) return null;
  const verification = await edgeAction<Status>("billing-status", { assistOnly: true });
  const sku = verification.assistProducts?.[store];
  if (!verification.ready || !sku) return null;
  const after = await getAssistPlan(uid);
  if (after.pro || !after.enabled || !after.salesEnabled) return null;
  return withStoreUser(uid, async () => {
    const items = await Purchases.getProducts([sku], Purchases.PRODUCT_CATEGORY.SUBSCRIPTION);
    return (
      items.find(
        (item) =>
          item.identifier === sku &&
          item.subscriptionPeriod === "P1M" &&
          item.price > 0 &&
          item.priceString &&
          (store === "APP_STORE" || (item.defaultOption?.isBasePlan && !item.defaultOption.isPrepaid)),
      ) ?? null
    );
  });
}

export async function getAssistOffer(uid: string): Promise<AssistOffer | null> {
  const product = await currentProduct(uid);
  return product ? { productId: product.identifier, priceString: product.priceString } : null;
}

let purchasePending = false;
async function checkout(uid: string, selection: AssistOffer | null) {
  if (purchasePending) throw new Error("A store request is already in progress.");
  purchasePending = true;
  try {
    if (selection) {
      // Never use a caller-provided product object or assume a fixed price.
      const current = await currentProduct(uid);
      if (!current) throw new Error(closed);
      if (current.identifier !== selection.productId || current.priceString !== selection.priceString) {
        throw new Error("The subscription changed. Review the current price first.");
      }
      await withStoreUser(uid, () => Purchases.purchaseStoreProduct(current));
    } else {
      if (Platform.OS !== "ios" && Platform.OS !== "android") throw new Error(closed);
      const before = await getAssistPlan(uid);
      if (!before.enabled || !before.salesEnabled) throw new Error(closed);
      const status = await edgeAction<Status>("billing-status", { assistOnly: true });
      if (!status.ready) throw new Error(closed);
      await withStoreUser(uid, () => Purchases.restorePurchases());
    }
    // A native success or a pending result never grants access locally.
    await verifyStoreUser(uid);
    await edgeAction<Status>("billing-status", { assistOnly: true });
    return await getAssistPlan(uid);
  } finally {
    purchasePending = false;
  }
}

export function purchaseAssist(uid: string, offer: AssistOffer): Promise<AssistPlan> {
  if (!offer) return Promise.reject(new Error(closed));
  return checkout(uid, offer);
}
export function restoreAssist(uid: string): Promise<AssistPlan> {
  return checkout(uid, null);
}
