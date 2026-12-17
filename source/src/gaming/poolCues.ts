// The pool cues a player can own. A cue changes how the stick looks, never how
// a shot behaves: aim, power and physics are the same for every cue.

export type PoolCuePattern = "plain" | "points" | "bands" | "stripes" | "diamonds";
export type PoolCueStyle = {
  sku: string;
  name: string;
  /** Light and dark tone of the front half. */
  shaft: [string, string];
  /** Light and dark tone of the back half. */
  butt: [string, string];
  wrap: string;
  rings: string;
  accent: string;
  pattern: PoolCuePattern;
  tip: string;
};

/** What every player holds until they equip another cue. It is not sold. */
export const HOUSE_CUE: PoolCueStyle = {
  sku: "cue_house", name: "House Cue",
  shaft: ["#FFF0CA", "#C9A76F"], butt: ["#A77A4C", "#5E3F27"], wrap: "#3B2A1E", rings: "#E9D9B4", accent: "#D6B379",
  pattern: "plain", tip: "#648D9D",
};

// The catalogue rows with these SKUs are created by 20261217200100_pool_cue_catalog.sql.
const SOLD: PoolCueStyle[] = [
  { sku: "cue_maple_classic", name: "Maple Classic", shaft: ["#FFF6DC", "#DDBF86"], butt: ["#8A5A33", "#4A2C18"], wrap: "#20140D", rings: "#FFFFFF", accent: "#F1DCA8", pattern: "points", tip: "#5C93B8" },
  { sku: "cue_midnight_carbon", name: "Midnight Carbon", shaft: ["#5B626C", "#23272E"], butt: ["#2B2F36", "#0B0D10"], wrap: "#15181C", rings: "#C9D2DC", accent: "#8E99A6", pattern: "bands", tip: "#7FB6D9" },
  { sku: "cue_emerald_inlay", name: "Emerald Inlay", shaft: ["#FFF3D2", "#D2B47C"], butt: ["#1F7A55", "#0B3B29"], wrap: "#0A2A1E", rings: "#F2D27A", accent: "#F2D27A", pattern: "diamonds", tip: "#5C93B8" },
  { sku: "cue_crimson_flame", name: "Crimson Flame", shaft: ["#FFE9C9", "#E0A56A"], butt: ["#C9302C", "#5E0F12"], wrap: "#2A0B0C", rings: "#FFC24A", accent: "#FF9A2E", pattern: "points", tip: "#E8E4D8" },
  { sku: "cue_ocean_wave", name: "Ocean Wave", shaft: ["#F4FBFF", "#B9D7E6"], butt: ["#1E6FB8", "#0B2F5C"], wrap: "#0A2242", rings: "#BFF3FF", accent: "#5FD3F0", pattern: "stripes", tip: "#F2F6F8" },
  { sku: "cue_royal_gold", name: "Royal Gold", shaft: ["#FFF7D6", "#E2BE62"], butt: ["#E8C24F", "#8A6417"], wrap: "#4B2A78", rings: "#FFF2B8", accent: "#7A45C2", pattern: "diamonds", tip: "#6C4BB5" },
  { sku: "cue_neon_pulse", name: "Neon Pulse", shaft: ["#3A3F55", "#14172A"], butt: ["#1B1E38", "#080914"], wrap: "#0C0D1C", rings: "#4DF3FF", accent: "#FF4FD8", pattern: "stripes", tip: "#4DF3FF" },
  { sku: "cue_rose_quartz", name: "Rose Quartz", shaft: ["#FFF4F2", "#EBC9C6"], butt: ["#E58FA6", "#8C3F57"], wrap: "#5A2437", rings: "#FFFFFF", accent: "#FFD7E0", pattern: "bands", tip: "#F6EDEE" },
  { sku: "cue_member_ivory", name: "Member's Ivory", shaft: ["#FFFFFF", "#E6DFCF"], butt: ["#F3EBD9", "#B9A98A"], wrap: "#2B2A33", rings: "#C9A85A", accent: "#C9A85A", pattern: "points", tip: "#2B2A33" },
];

export const POOL_CUES: Record<string, PoolCueStyle> = Object.fromEntries([HOUSE_CUE, ...SOLD].map((cue) => [cue.sku, cue]));
export const POOL_CUE_SKUS = SOLD.map((cue) => cue.sku);

/** The look for a SKU. Unknown or missing SKUs get the house cue, so a newer catalogue never breaks an older app. */
export function poolCueStyle(sku?: string | null): PoolCueStyle {
  return (sku && Object.prototype.hasOwnProperty.call(POOL_CUES, sku) && POOL_CUES[sku]) || HOUSE_CUE;
}

export type CueOffer = {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  rarity?: string | null;
  coin_price?: number | null;
  crystal_price?: number | null;
  duration_days?: number | null;
  vip_required?: number | null;
};
export type CueHolding = { cosmetic_id: string; equipped?: boolean | null; expires_at?: string | null };
export type CueOfferView = {
  state: "equipped" | "owned" | "buy" | "members";
  /** What the button says. */
  action: string;
  /** Price line under the name; empty once owned for good. */
  price: string;
  canAfford: boolean;
};

const amount = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * How one shop row reads for this player. The server decides every purchase
 * again; this only keeps the button honest about what will happen.
 */
export function cueOfferView(
  offer: CueOffer,
  holdings: CueHolding[],
  wallet: { coins?: number | null; crystals?: number | null },
  now = Date.now(),
): CueOfferView {
  const held = holdings.find((h) => h.cosmetic_id === offer.id && (!h.expires_at || Date.parse(h.expires_at) > now));
  const term = offer.duration_days ? ` · ${offer.duration_days} days` : "";
  if (held) {
    const left = held.expires_at ? Math.max(1, Math.ceil((Date.parse(held.expires_at) - now) / 86400000)) : 0;
    const price = left ? `${left} ${left === 1 ? "day" : "days"} left` : "";
    return held.equipped ? { state: "equipped", action: "In use", price, canAfford: true } : { state: "owned", action: "Use", price, canAfford: true };
  }
  const crystals = Number(offer.crystal_price || 0), coins = Number(offer.coin_price || 0);
  if (crystals > 0) return { state: "buy", action: "Buy", price: `${amount(crystals)} Crystals${term}`, canAfford: Number(wallet.crystals || 0) >= crystals };
  if (coins > 0) return { state: "buy", action: "Buy", price: `${amount(coins)} Coins${term}`, canAfford: Number(wallet.coins || 0) >= coins };
  return { state: "members", action: "Claim", price: "Included with membership", canAfford: true };
}

// The calls below take the Supabase client as an argument, so this file stays
// free of app imports and can be tested with a stand-in client.
type Client = { from: (table: string) => any; rpc: (name: string, args?: Record<string, unknown>) => any };
const fail = (error: { message?: string } | null | undefined) => {
  if (error) throw new Error(error.message || "Please try again.");
};

/** Which cue each of these players has equipped. Players on the house cue are left out. */
export async function loadEquippedCues(client: Client, userIds: string[], now = Date.now()): Promise<Record<string, string>> {
  if (!userIds.length) return {};
  const { data, error } = await client.from("user_cosmetics")
    .select("user_id,expires_at,cosmetics(sku,type,active)").eq("equipped", true).in("user_id", userIds);
  fail(error);
  const found: Record<string, string> = {};
  for (const row of data || []) {
    const item = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
    if (!item || item.type !== "pool_cue" || item.active === false) continue;
    if (row.expires_at && Date.parse(row.expires_at) <= now) continue;
    found[row.user_id] = item.sku;
  }
  return found;
}

/** The cues on sale, in display order, and what this player already holds. */
export async function loadCueShop(client: Client, userId: string): Promise<{ offers: CueOffer[]; holdings: CueHolding[] }> {
  const [catalogue, mine] = await Promise.all([
    client.from("cosmetics").select("id,sku,name,description,rarity,coin_price,crystal_price,duration_days,vip_required").eq("type", "pool_cue").eq("active", true),
    client.from("user_cosmetics").select("cosmetic_id,equipped,expires_at").eq("user_id", userId),
  ]);
  fail(catalogue.error); fail(mine.error);
  const order = (sku: string) => { const i = POOL_CUE_SKUS.indexOf(sku); return i < 0 ? POOL_CUE_SKUS.length : i; };
  const offers = [...(catalogue.data || [])].sort((a: CueOffer, b: CueOffer) => order(a.sku) - order(b.sku) || a.name.localeCompare(b.name));
  const ids = new Set(offers.map((o: CueOffer) => o.id));
  return { offers, holdings: (mine.data || []).filter((h: CueHolding) => ids.has(h.cosmetic_id)) };
}

/** Buys (or claims) a cue and puts it in the player's hand. The server checks the price and the balance. */
export async function buyCue(client: Client, offerId: string) {
  fail((await client.rpc("purchase_cosmetic", { p_cosmetic: offerId })).error);
  await equipCue(client, offerId);
}

/** Equips an owned cue. */
export async function equipCue(client: Client, offerId: string) {
  fail((await client.rpc("equip_member_style", { p_kind: "cosmetic", p_item: offerId, p_equip: true })).error);
}

/** Goes back to the house cue by putting down whichever cue is equipped. */
export async function equipHouseCue(client: Client, holdings: CueHolding[]) {
  for (const held of holdings.filter((h) => h.equipped))
    fail((await client.rpc("equip_member_style", { p_kind: "cosmetic", p_item: held.cosmetic_id, p_equip: false })).error);
}
