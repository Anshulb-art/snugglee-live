import type { Decoration, DecorationOwnership } from "../services/memberDecorations";

export type Tier = { tier: number; name: string; required_points: number };
export type Cosmetic = { id: string; sku: string; name: string; type: string; description: string; duration_days: number | null; active: boolean };
export type Reward = { tier: number; cosmetic_id: string; cosmetics: Cosmetic };
export type Owned = { cosmetic_id: string; equipped: boolean; expires_at: string | null };
export type Benefit = {
  type: string;
  title: string;
  first: number;
  shown: number;
  choices: Reward[];
  decoration?: Decoration;
  state: "Locked" | "Owned" | "Equipped" | "Claim" | "Preview";
  count: number;
  upgrades: number[];
};
const labels: Record<string, string> = {
  frame: "Frames", entrance: "Entrances", entrance_banner: "Arrival ribbon",
  profile_border: "Profile border", profile_cover: "Profile cover", room_aura: "Room aura",
  chat_bubble: "Chat bubbles", mic_skin: "Mic skin", custom_id: "Custom ID",
  custom_theme: "Own theme", exclusive_banner: "Elite banner", profile_theme: "Profile theme",
};

export function activeUntil(expires: string | null, now: number) {
  return expires === null || Date.parse(expires) > now;
}

// A tier can introduce a category, add another design, or inherit it unchanged.
// Entitlement belongs to an actual item or to the server's claim threshold.
export function benefitCatalog(selected: number, rewards: Reward[], decorations: Decoration[],
  owned: Owned[], equipped: DecorationOwnership[], cosmeticTier: number, decorationTier: number,
  now: number, inventoryFailed = false): Benefit[] {
  const benefits: Benefit[] = [];
  for (const [type,title] of Object.entries(labels)) {
    const styles = rewards.filter(r => r.cosmetics.type === type && r.cosmetics.active);
    const variants = decorations.filter(d => d.category === type);
    const upgrades = [...new Set([...styles, ...variants].map(i => i.tier))]
      .filter(n => Number.isInteger(n) && n > 0 && n <= 8).sort((a,b) => a-b);
    if (!upgrades.length) continue;
    const first = upgrades[0];
    const shown = upgrades.filter(n => n <= selected).pop() || first;
    const decoration = variants.find(d => d.tier === shown);
    const choices = styles.filter(r => r.tier <= shown).sort((a,b) => b.tier-a.tier);
    const variantsHere = choices.filter(r => r.tier === shown);
    const ownedHere = decoration
      ? equipped.filter(o => o.decoration_id === decoration.id && activeUntil(o.expires_at, now))
      : owned.filter(o => variantsHere.some(r => r.cosmetic_id === o.cosmetic_id) && activeUntil(o.expires_at, now));
    const eligible = shown <= (decoration ? decorationTier : cosmeticTier);
    const state = inventoryFailed && !decoration ? "Preview" :
      ownedHere.some(o => o.equipped) ? "Equipped" : ownedHere.length > 0 ? "Owned" : eligible ? "Claim" : "Locked";
    benefits.push({type, title, first, shown, choices, decoration, state, count: variantsHere.length || 1, upgrades});
  }
  // Start with the newly introduced privilege and this rank's designs.
  const order = (i: Benefit) => i.first === selected ? 0 : i.shown === selected ? 1 :
    i.first <= selected ? 2 : 3;
  return benefits.sort((a,b) => order(a)-order(b) || a.first-b.first);
}
