export const roles = {
  super_admin: "Super Admin",
  store: "Store & Events Manager",
  safety: "Trust & Safety Moderator",
};
export type Role = keyof typeof roles;
export const sections = {
  store: ["Gifts", "Campaigns"],
  safety: ["Reports"],
  super_admin: ["Gifts", "Campaigns", "Reports", "Coin packs", "Staff", "History"],
} as const;
export type Section = typeof sections[Role][number];
export type Item = { id: string; name: string; active: boolean };
type Gift = Item & { currency: "COIN" | "CRYSTAL"; price: number };
type Report = { id: string; room_id: string | null; category: string; details: string | null;
  status: "open" | "reviewing"; created_at: string };
type Log = { id: number; occurred_at: string; admin_id: string; action: string; target_id: string;
  target_user_id?: string; amount?: number; currency?: string; reason: string;
  changes: { active?: boolean; from?: string; to?: string; kind?: string } };
type Product = { product_id: string; store: string; coins: number; bonus_coins: number; active: boolean };
export type Snapshot = { role: Role; checkedAt: string; gifts?: Gift[]; banners?: Item[];
  events?: (Item & { starts_at: string })[]; managers?: number[]; reports?: Report[];
  products?: Product[]; billing?: { enabled: boolean; environment: string }; log?: Log[] };
export type Change = { label: string } & (
  { action: "gift" | "banner"; id: string; active: boolean } |
  { action: "manager"; publicId: number; active: boolean } |
  { action: "report"; id: string; previous: Report["status"]; status: "reviewing" | "resolved" | "dismissed" }
);

export function publicConfig(url = "", key = "") {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
      !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return null;
  return { url, key };
}

export function asSnapshot(data: unknown): Snapshot | null {
  if (!data || typeof data !== "object") return null;
  const s = data as Snapshot;
  if (!Object.hasOwn(roles,s.role) || typeof s.checkedAt !== "string") return null;
  if (s.role !== "safety" && ![s.gifts,s.events,s.banners].every(Array.isArray)) return null;
  if (s.role !== "store" && !Array.isArray(s.reports)) return null;
  if (s.role === "super_admin" && ![s.managers,s.products,s.log].every(Array.isArray)) return null;
  return s;
}

export function parameters(change: Change, reason: string) {
  const clean = reason.trim();
  if (clean.length < 5 || clean.length > 250) throw new Error("Provide a reason.");
  const { action, label: _label, ...payload } = change;
  return { p_action: action, p_payload: { ...payload, reason: clean } };
}
