import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { PoolCueContext, PoolCuePreview, type PoolCueAccess } from "./PoolCue";
import { buyCue, cueOfferView, HOUSE_CUE, loadCueShop, loadEquippedCues, equipCue, equipHouseCue, type CueHolding, type CueOffer } from "./poolCues";

const number = (n: number | null | undefined) => String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * The list of cues. It keeps no state: the provider below loads the data and
 * performs the purchases, so this can be drawn and checked from its props.
 */
export function CueShopSheet({ offers, holdings, wallet, busy, error, onBuy, onUse, onHouse, onClose }: {
  offers: CueOffer[] | null;
  holdings: CueHolding[];
  wallet: { coins?: number | null; crystals?: number | null };
  /** The id of the cue being bought or equipped, or "house". */
  busy: string | null;
  error: string | null;
  onBuy: (offer: CueOffer) => void;
  onUse: (offer: CueOffer) => void;
  onHouse: () => void;
  onClose: () => void;
}) {
  const now = Date.now();
  const holdingCue = holdings.some((h) => h.equipped && (!h.expires_at || Date.parse(h.expires_at) > now));
  return (
    <View style={s.sheet}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={s.title}>Cues</Text>
          <Text style={s.note}>A cue changes how your stick looks. Every cue plays the same.</Text>
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close cues" hitSlop={10} style={s.close}><Text style={s.closeText}>Done</Text></Pressable>
      </View>
      <Text style={s.wallet} accessibilityLabel={`You have ${number(wallet.coins)} Coins and ${number(wallet.crystals)} Crystals`}>
        {number(wallet.coins)} Coins · {number(wallet.crystals)} Crystals
      </Text>
      {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      <ScrollView style={s.list} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
        <View style={[s.row, !holdingCue && s.rowOn]}>
          <View style={s.info}>
            <Text style={s.name}>{HOUSE_CUE.name}</Text>
            <PoolCuePreview sku={HOUSE_CUE.sku} height={18} />
            <Text style={s.price}>Free for everyone</Text>
          </View>
          <Pressable disabled={!holdingCue || !!busy} onPress={onHouse} accessibilityRole="button"
            accessibilityLabel={holdingCue ? `Use ${HOUSE_CUE.name}` : `${HOUSE_CUE.name}, in use`} accessibilityState={{ disabled: !holdingCue || !!busy, selected: !holdingCue }}
            style={[s.button, !holdingCue && s.buttonOn, !!busy && s.dim]}>
            <Text style={s.buttonText}>{busy === "house" ? "…" : holdingCue ? "Use" : "In use"}</Text>
          </Pressable>
        </View>
        {offers === null ? <Text style={s.note}>Loading cues…</Text> : null}
        {offers !== null && !offers.length ? <Text style={s.note}>More cues are on the way.</Text> : null}
        {(offers || []).map((offer) => {
          const view = cueOfferView(offer, holdings, wallet, now);
          const blocked = !!busy || view.state === "equipped" || (view.state === "buy" && !view.canAfford);
          return (
            <View key={offer.id} style={[s.row, view.state === "equipped" && s.rowOn]}>
              <View style={s.info}>
                <View style={s.nameRow}>
                  <Text numberOfLines={1} style={s.name}>{offer.name}</Text>
                  {offer.rarity && offer.rarity !== "common" ? <Text style={s.rarity}>{offer.rarity.toUpperCase()}</Text> : null}
                </View>
                <PoolCuePreview sku={offer.sku} height={18} />
                {view.price ? <Text style={[s.price, view.state === "buy" && !view.canAfford && s.short]}>{view.price}{view.state === "buy" && !view.canAfford ? " · not enough yet" : ""}</Text> : null}
              </View>
              <Pressable disabled={blocked} accessibilityRole="button"
                accessibilityLabel={view.state === "equipped" ? `${offer.name}, in use` : `${view.action} ${offer.name}${view.state === "buy" ? ` for ${view.price}` : ""}`}
                accessibilityState={{ disabled: blocked, selected: view.state === "equipped" }}
                onPress={() => (view.state === "owned" ? onUse(offer) : onBuy(offer))}
                style={[s.button, view.state === "equipped" && s.buttonOn, view.state === "buy" && s.buttonBuy, blocked && view.state !== "equipped" && s.dim]}>
                <Text style={[s.buttonText, view.state === "buy" && s.buttonBuyText]}>{busy === offer.id ? "…" : view.action}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * Makes cues available to every pool table below it: which cue each player
 * holds, and a shop the table can open. Mounted once, near the top of the app.
 */
export function PoolCueProvider({ children }: { children: React.ReactNode }) {
  const { session, wallet, refreshAccount } = useAuth();
  const uid = session?.user.id;
  const [equipped, setEquipped] = useState<Record<string, string | undefined>>({});
  const [visible, setVisible] = useState(false);
  const [offers, setOffers] = useState<CueOffer[] | null>(null);
  const [holdings, setHoldings] = useState<CueHolding[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(new Set<string>());

  // A new account on this phone starts with nothing remembered.
  useEffect(() => { asked.current = new Set(); setEquipped({}); setOffers(null); setHoldings([]); setVisible(false); }, [uid]);

  const watch = useCallback((userIds: string[]) => {
    const fresh = userIds.filter((id) => id && !asked.current.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => asked.current.add(id));
    loadEquippedCues(supabase, fresh)
      .then((found) => setEquipped((known) => ({ ...known, ...Object.fromEntries(fresh.map((id) => [id, found[id]])) })))
      // Cues are decoration. If they cannot be loaded the table still plays, with house cues.
      .catch(() => fresh.forEach((id) => asked.current.delete(id)));
  }, []);

  const reload = useCallback(async () => {
    if (!uid) return;
    const shop = await loadCueShop(supabase, uid);
    setOffers(shop.offers); setHoldings(shop.holdings);
    const now = Date.now();
    const held = shop.holdings.find((h) => h.equipped && (!h.expires_at || Date.parse(h.expires_at) > now));
    setEquipped((known) => ({ ...known, [uid]: shop.offers.find((o) => o.id === held?.cosmetic_id)?.sku }));
  }, [uid]);

  const open = useCallback(() => {
    setError(null); setVisible(true);
    reload().catch((e) => setError(e?.message || "Cues could not be loaded. Please try again."));
  }, [reload]);

  const run = useCallback(async (key: string, task: () => Promise<void>, spends: boolean) => {
    setBusy(key); setError(null);
    try { await task(); } catch (e: any) { setError(e?.message || "Please try again."); }
    try { await Promise.all([reload(), spends ? refreshAccount().catch(() => {}) : null]); } catch { /* the list keeps its last state */ }
    setBusy(null);
  }, [reload, refreshAccount]);

  const onBuy = useCallback((offer: CueOffer) => {
    const view = cueOfferView(offer, holdings, wallet || {});
    if (view.state === "members") { void run(offer.id, () => buyCue(supabase, offer.id), false); return; }
    Alert.alert(`Get ${offer.name}?`, `${view.price}${offer.duration_days ? "" : " · yours to keep"}`, [
      { text: "Cancel", style: "cancel" },
      { text: "Buy", onPress: () => void run(offer.id, () => buyCue(supabase, offer.id), true) },
    ]);
  }, [holdings, wallet, run]);

  const value = useMemo<PoolCueAccess>(() => ({
    cueOf: (userId) => (userId ? equipped[userId] : undefined),
    watch,
    open: uid ? open : undefined,
  }), [equipped, watch, open, uid]);

  return (
    <PoolCueContext.Provider value={value}>
      {children}
      <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
        <View style={s.backdrop}>
          <CueShopSheet offers={offers} holdings={holdings} wallet={wallet || {}} busy={busy} error={error}
            onBuy={onBuy}
            onUse={(offer) => void run(offer.id, () => equipCue(supabase, offer.id), false)}
            onHouse={() => void run("house", () => equipHouseCue(supabase, holdings), false)}
            onClose={() => setVisible(false)} />
        </View>
      </Modal>
    </PoolCueContext.Provider>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "#00000099" },
  sheet: { maxHeight: "82%", padding: 16, paddingBottom: 24, gap: 10, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#0F2A23", borderTopWidth: 1, borderColor: "#2F5A49" },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { color: "#EAD8A9", fontSize: 20, fontWeight: "800" },
  note: { color: "#9DB8AC", fontSize: 12, lineHeight: 17 },
  close: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: "#1D3F33" },
  closeText: { color: "#E6F2EA", fontSize: 14, fontWeight: "700" },
  wallet: { color: "#E6F2EA", fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  error: { color: "#FFB399", fontSize: 13, fontWeight: "600" },
  list: { flexGrow: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "#27483C", backgroundColor: "#143328" },
  rowOn: { borderColor: "#84B59B", backgroundColor: "#1B4033" },
  info: { flex: 1, minWidth: 0, gap: 6 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flexShrink: 1, color: "#F3E9CF", fontSize: 15, fontWeight: "700" },
  rarity: { color: "#EAD8A9", fontSize: 9, fontWeight: "800", letterSpacing: 0.8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: "#2B4A3E", overflow: "hidden" },
  price: { color: "#B9D2C6", fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  short: { color: "#FFB399" },
  button: { minWidth: 72, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#84B59B", backgroundColor: "#1D3F33" },
  buttonOn: { borderColor: "#2F5A49", backgroundColor: "transparent" },
  buttonBuy: { borderColor: "#EAD8A9", backgroundColor: "#EAD8A9" },
  buttonText: { color: "#E6F2EA", fontSize: 14, fontWeight: "800" },
  buttonBuyText: { color: "#1A2B22" },
  dim: { opacity: 0.45 },
});
