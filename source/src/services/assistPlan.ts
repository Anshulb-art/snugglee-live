import { Platform } from "react-native";
import Purchases, { type PurchasesStoreProduct, type SubscriptionOption } from "react-native-purchases";
import { verifyStoreUser, withStoreUser } from "./billing";
import { edgeAction } from "./release";

type Tier = "assist" | "pro";
type Store = "APP_STORE" | "PLAY_STORE";
export type AssistPlan = {
  tier: "free" | Tier;
  pro: boolean;
  remaining: number;
  limit: number;
  resetsAt: string;
  expiresAt: string | null;
  enabled: boolean;
  salesEnabled?: boolean;
};
export type AssistOffer = { tier: Tier; priceString: string; productId: string; introPriceString?: string };
type Products = Record<Tier, Record<Store, string | null>> & { introOfferId: string | null };
type Status = { ready: boolean; assistProducts?: Products };
type Selection = { offer: AssistOffer; item: PurchasesStoreProduct; option?: SubscriptionOption };
const closed = "Assist subscriptions are unavailable right now.";

export async function getAssistPlan(uid: string): Promise<AssistPlan> {
  const plan = await edgeAction<AssistPlan & { uid: string }>("assist-message", { action: "plan" });
  if (
    !uid ||
    plan.uid !== uid ||
    !["free", "assist", "pro"].includes(plan.tier) ||
    plan.pro !== (plan.tier === "pro") ||
    typeof plan.enabled !== "boolean" ||
    typeof plan.salesEnabled !== "boolean" ||
    !Number.isInteger(plan.remaining) ||
    !Number.isInteger(plan.limit) ||
    plan.limit <= 0 ||
    plan.remaining < 0 ||
    plan.remaining > plan.limit ||
    !Number.isFinite(Date.parse(plan.resetsAt)) ||
    (plan.tier !== "free" && !Number.isFinite(Date.parse(plan.expiresAt ?? "")))
  ) {
    throw new Error("Couldn't confirm your Assist plan.");
  }
  return plan;
}

const monthlyUSD = { assist: 1999, pro: 2999 } as const;
function dollars(value: number, cents: number) {
  return Math.round(value * 1_000_000) === cents * 10_000;
}
function introValid(item: PurchasesStoreProduct, value: number) {
  return value > 0 && value < item.price && (item.currencyCode !== "USD" || dollars(value, 999));
}
async function ios(item: PurchasesStoreProduct, offer: AssistOffer): Promise<Selection | null> {
  const intro = item.introPrice;
  if (!intro) return { offer, item };
  // iOS applies introductory periods automatically. Never present an
  // unexpected trial, multiple discounted months or a discounted Pro product.
  if (
    offer.tier !== "assist" ||
    intro.cycles !== 1 ||
    intro.period !== "P1M" ||
    !intro.priceString?.trim() ||
    !introValid(item, intro.price)
  )
    return null;
  let eligible = false;
  try {
    const status = await Purchases.checkTrialOrIntroductoryPriceEligibility([item.identifier]);
    eligible =
      status[item.identifier]?.status ===
      Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE;
  } catch {
    // Unknown eligibility never advertises a discount.
  }
  return { offer: eligible ? { ...offer, introPriceString: intro.priceString } : offer, item };
}

function android(item: PurchasesStoreProduct, offer: AssistOffer, introId: string | null): Selection | null {
  const [id, baseId] = item.identifier.split(":");
  const options = (item.subscriptionOptions ?? []).filter((opt) => {
    const renewal = opt.pricingPhases?.[opt.pricingPhases.length - 1];
    return (
      opt.storeProductId === item.identifier &&
      opt.productId === id &&
      !opt.isPrepaid &&
      !opt.installmentsInfo &&
      renewal?.recurrenceMode === 1 &&
      renewal.billingPeriod?.iso8601 === "P1M" &&
      renewal.price.currencyCode === item.currencyCode &&
      renewal.price.amountMicros === Math.round(item.price * 1_000_000) &&
      !!renewal.price.formatted?.trim()
    );
  });
  const base = options.find((opt) => opt.isBasePlan && opt.id === baseId && opt.pricingPhases.length === 1);
  if (!base) return null;
  // Only allow the configured new-customer offer returned as eligible by
  // the store. Never buy a default option that could be a different trial.
  const promo =
    offer.tier === "assist" && introId
      ? options.find(
          (opt) =>
            !opt.isBasePlan &&
            opt.id === baseId + ":" + introId &&
            opt.pricingPhases.length === 2 &&
            opt.pricingPhases[0].billingPeriod?.iso8601 === "P1M" &&
            opt.pricingPhases[0].recurrenceMode === 2 &&
            opt.pricingPhases[0].billingCycleCount === 1 &&
            opt.pricingPhases[0].price.currencyCode === item.currencyCode &&
            !!opt.pricingPhases[0].price.formatted?.trim() &&
            introValid(item, opt.pricingPhases[0].price.amountMicros / 1_000_000),
        )
      : undefined;
  return {
    item,
    option: promo ?? base,
    offer: promo ? { ...offer, introPriceString: promo.pricingPhases[0].price.formatted } : offer,
  };
}

async function currentProducts(uid: string, selection?: AssistOffer): Promise<AssistOffer[]> {
  const store = Platform.OS === "ios" ? "APP_STORE" : Platform.OS === "android" ? "PLAY_STORE" : null;
  if (!store) return [];
  const before = await getAssistPlan(uid);
  if (before.tier !== "free" || !before.enabled || !before.salesEnabled) return [];
  // The sync re-reads both entitlements from the store. A paying member
  // manages the incumbent subscription instead of opening a second one.
  const verification = await edgeAction<Status>("billing-status", { assistOnly: true });
  const products = verification.assistProducts;
  if (!verification.ready || !products?.pro || !products?.assist) return [];
  const after = await getAssistPlan(uid);
  if (after.tier !== "free" || !after.enabled || !after.salesEnabled) return [];
  const tiers = ["assist", "pro"] as const;
  const ids = tiers.map((t) => products[t][store]).filter((id): id is string => !!id);
  if (!ids.length || new Set(ids.map((id) => id.split(":")[0])).size !== ids.length) return [];
  return withStoreUser(uid, async () => {
    // Play queries subscription IDs. Returned StoreProducts include the
    // base plan, so still require the exact server-approved pair below.
    const lookupIds = store === "PLAY_STORE" ? ids.map((id) => id.split(":")[0]) : ids;
    const items = await Purchases.getProducts(lookupIds, Purchases.PRODUCT_CATEGORY.SUBSCRIPTION);
    const candidates: Selection[] = [];
    for (const tier of tiers) {
      const item = items.find((i) => i.identifier === products[tier][store]);
      if (
        !item ||
        item.subscriptionPeriod !== "P1M" ||
        !Number.isFinite(item.price) ||
        item.price <= 0 ||
        !item.priceString?.trim() ||
        !/^[A-Z]{3}$/.test(item.currencyCode) ||
        (item.currencyCode === "USD" && !dollars(item.price, monthlyUSD[tier]))
      )
        continue;
      const offer = { tier, productId: item.identifier, priceString: item.priceString };
      const candidate =
        store === "APP_STORE" ? await ios(item, offer) : android(item, offer, products.introOfferId);
      if (candidate) candidates.push(candidate);
    }
    if (selection) {
      const current = candidates.find(
        ({ offer }) =>
          offer.tier === selection.tier &&
          offer.productId === selection.productId &&
          offer.priceString === selection.priceString &&
          offer.introPriceString === selection.introPriceString,
      );
      if (!current) throw new Error("The subscription changed. Review the current price first.");
      await verifyStoreUser(uid);
      if (current.option) await Purchases.purchaseSubscriptionOption(current.option);
      else await Purchases.purchaseStoreProduct(current.item);
    }
    return candidates.map((c) => c.offer);
  });
}

export function getAssistOffers(uid: string): Promise<AssistOffer[]> {
  return currentProducts(uid);
}
let purchasePending = false;
async function checkout(uid: string, selection: AssistOffer | null) {
  if (purchasePending) throw new Error("A store request is already in progress.");
  purchasePending = true;
  try {
    if (selection) {
      try {
        if (!(await currentProducts(uid, selection)).length) throw new Error(closed);
      } catch (error) {
        const code = (error as { code?: string })?.code;
        if (!code || code !== Purchases.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) throw error;
        // Pending status never activates the plan locally. Reconcile below.
      }
    } else {
      if (Platform.OS !== "ios" && Platform.OS !== "android") throw new Error(closed);
      const before = await getAssistPlan(uid);
      if (!before.enabled || !before.salesEnabled) throw new Error(closed);
      const status = await edgeAction<Status>("billing-status", { assistOnly: true });
      if (!status.ready) throw new Error(closed);
      await withStoreUser(uid, () => Purchases.restorePurchases());
    }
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
