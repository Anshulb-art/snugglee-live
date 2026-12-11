import { supabase } from './supabase';

export type EquipKind = 'badge' | 'cosmetic';
export type EquipAction = 'equip' | 'unequip';

export async function setEquippedStyle(kind: EquipKind, itemId: string, action: EquipAction) {
  const { data, error } = await supabase.rpc('equip_member_style', { p_kind: kind, p_item: itemId, p_equip: action === 'equip' });
  if (error) throw error;
  if (data?.error) throw new Error(String(data.error));
  return data;
}

export async function acquireCosmetic(itemId: string) {
  const { data, error } = await supabase.rpc('acquire_cosmetic', { p_item: itemId });
  if (error) throw error;
  return data as { ok: boolean; already_owned?: boolean; source?: string; expires_at?: string | null; vip_tier?: number };
}
