import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ArrowLeft, Coins, Gem, Gift, X } from "lucide-react-native";
import { SnuggleeCoin } from "../components/SnuggleeCoin";
import { StatusBar } from "expo-status-bar";
import { RootStackParamList } from "../navigation/RootNavigator";
import { GiftArtwork, resolveGiftArt } from "../components/GiftArtwork";
import { CatalogGift, GiftAnimation, giftCurrency, giftPrice } from "../components/GiftTray";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
type Receipt = {
  id: string;
  quantity: number;
  coin_value: number;
  created_at: string;
  gift_catalog: CatalogGift;
  profiles: { display_name: string };
};
export function GiftsReceivedScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "GiftsReceived">) {
  const { profile, socialStats } = useAuth(),
    insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"received" | "collection">("received"),
    [rows, setRows] = useState<Receipt[]>([]),
    [catalog, setCatalog] = useState<CatalogGift[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [preview, setPreview] = useState<CatalogGift | null>(null),
    [play, setPlay] = useState(0);
  const generation = useRef(0);
  const load = useCallback(async () => {
    if (!profile) return;
    const gen = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const [r, c] = await Promise.all([
        supabase
          .from("gift_receipts")
          .select(
            "id,quantity,coin_value,created_at,gift_catalog(id,sku,name,artwork_key,rarity,coin_price,crystal_price,diamond_yield),profiles!gift_receipts_sender_id_fkey(display_name)",
          )
          .eq("recipient_id", profile.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("gift_catalog")
          .select("id,sku,name,artwork_key,rarity,coin_price,crystal_price,diamond_yield")
          .eq("active", true)
          .order("coin_price"),
      ]);
      if (gen !== generation.current) return;
      if (r.error || c.error) throw r.error || c.error;
      setRows(
        (r.data ?? []).map((x: any) => ({
          ...x,
          gift_catalog: Array.isArray(x.gift_catalog)
            ? x.gift_catalog[0]
            : x.gift_catalog,
          profiles: Array.isArray(x.profiles) ? x.profiles[0] : x.profiles,
        })),
      );
      setCatalog(c.data ?? []);
    } catch (e: any) {
      if (gen === generation.current)
        setError(e.message || "Gifts could not load.");
    } finally {
      if (gen === generation.current) setLoading(false);
    }
  }, [profile?.id]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={loading && catalog.length > 0}
            onRefresh={() => void load()}
            tintColor="#8ECABC"
          />
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
      >
        <View style={[s.header, { paddingTop: insets.top + 8 }]}>
          <Pressable
            accessibilityLabel="Go back"
            style={s.close}
            onPress={() => navigation.goBack()}
          >
            <ArrowLeft size={22} color="#F1EEE7" />
          </Pressable>
          <Text style={s.headerText}>Your gift wall</Text>
          <View style={s.close} />
        </View>
        <View style={s.summary}>
          <Text style={s.kicker}>MOMENTS TO KEEP</Text>
          <Text style={s.heading}>Love, received.</Text>
          <Text style={s.summaryText}>
            {Number(
              socialStats?.gifts_received_count ??
                rows.reduce((n, r) => n + r.quantity, 0),
            ).toLocaleString()}{" "}
            gifts ·{" "}
            {Number(socialStats?.gift_value_received ?? 0).toLocaleString()}{" "}
            coin value
          </Text>
        </View>
        <View style={s.tabs}>
          {(["received", "collection"] as const).map((t) => (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              key={t}
              onPress={() => setTab(t)}
              style={[s.tab, tab === t && s.tabActive]}
            >
              <Text style={[s.tabText, tab === t && { color: "#F8E9FC" }]}>
                {t === "received" ? "Received" : "Gift collection"}
              </Text>
            </Pressable>
          ))}
        </View>
        {loading && !catalog.length ? (
          <View style={s.empty}>
            <ActivityIndicator color="#CEAFF1" />
          </View>
        ) : error ? (
          <View style={s.empty}>
            <Text style={s.error}>{error}</Text>
            <Pressable style={s.close} onPress={() => void load()}>
              <Text style={s.link}>Try again</Text>
            </Pressable>
          </View>
        ) : tab === "received" ? (
          rows.length ? (
            rows.map((r) => (
              <View key={r.id} style={s.receipt}>
                <GiftArtwork
                  kind={resolveGiftArt(r.gift_catalog?.artwork_key)}
                  size={72}
                />
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{r.gift_catalog?.name ?? "Gift"}</Text>
                  <Text style={s.caption}>
                    From {r.profiles?.display_name ?? "Member"}
                  </Text>
                  <Text style={s.caption}>{r.gift_catalog ? giftCurrency(r.gift_catalog) : 'coins'} gift</Text>
                  <Text style={s.date}>
                    {new Date(r.created_at).toLocaleDateString()}
                  </Text>
                </View>
                <Text style={s.quantity}>×{r.quantity}</Text>
              </View>
            ))
          ) : (
            <View style={s.empty}>
              <Gift size={42} color="#D6BC89" />
              <Text style={s.emptyTitle}>Your first gift is a moment away</Text>
              <Text style={s.emptyText}>
                Gifts sent to you in live rooms will appear here, with a little
                reminder of who made your day.
              </Text>
              <Pressable onPress={() => setTab("collection")} style={s.action}>
                <Text style={s.actionText}>Explore the collection</Text>
              </Pressable>
            </View>
          )
        ) : (
          <>
            <Text style={s.help}>
              Tap a gift to preview. Send it from the gift button in a live
              room.
            </Text>
            <View style={s.grid}>
              {catalog.map((g) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${g.name}`}
                  key={g.id}
                  onPress={() => {
                    setPreview(g);
                    setPlay((p) => p + 1);
                  }}
                  style={s.card}
                >
                  <GiftArtwork kind={resolveGiftArt(g.artwork_key)} size={82} />
                  <Text style={s.cardName} numberOfLines={2}>
                    {g.name}
                  </Text>
                  <View style={s.price}>
                    {giftCurrency(g) === "crystals" ? <Gem size={12} color="#87E4ED" /> : <SnuggleeCoin size={14} />}
                    <Text style={s.priceText}>
                      {giftPrice(g).toLocaleString()}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <Modal
        transparent
        visible={Boolean(preview)}
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={s.preview}>
          <Pressable
            accessibilityLabel="Close gift preview"
            style={StyleSheet.absoluteFill}
            onPress={() => setPreview(null)}
          />
          <View style={s.previewBox}>
            <Pressable
              accessibilityLabel="Close gift preview"
              onPress={() => setPreview(null)}
              style={[s.close, { alignSelf: "flex-end" }]}
            >
              <X size={22} color="#F1EEE7" />
            </Pressable>
            {preview ? (
              <GiftAnimation
                key={play}
                event={{
                  id: String(play),
                  giftName: preview.name,
                  artwork: preview.artwork_key,
                  sender: "Preview",
                  recipient: "Preview only",
                  quantity: 1,
                }}
                onComplete={() => {}}
              />
            ) : null}
            <Pressable onPress={() => setPlay((p) => p + 1)} style={s.action}>
              <Text style={s.actionText}>Replay preview</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#13191E" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { color: "#F1EEE7", fontWeight: "700", fontSize: 15 },
  summary: { padding: 24, paddingTop: 32 },
  kicker: {
    color: "#D6BC89",
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: "700",
  },
  heading: {
    fontSize: 29,
    color: "#F1EEE7",
    fontWeight: "700",
    marginTop: 13,
    letterSpacing: -1,
  },
  summaryText: { fontSize: 13, color: "#B5C0C4", marginTop: 12 },
  tabs: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#314047",
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: "#8ECABC" },
  tabText: { fontSize: 13, fontWeight: "700", color: "#B5C0C4" },
  empty: { padding: 32, alignItems: "center", gap: 16 },
  emptyTitle: {
    color: "#F1EEE7",
    fontSize: 19,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyText: {
    color: "#B5C0C4",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
  },
  action: {
    backgroundColor: "#8ECABC",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 22,
    marginTop: 8,
  },
  actionText: { fontSize: 13, color: "#14231F", fontWeight: "700" },
  error: { color: "#FFBFCF", fontSize: 13 },
  link: { color: "#C5A6E1" },
  receipt: {
    marginHorizontal: 20,
    marginBottom: 9,
    padding: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#3B2B47",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#211A2B",
  },
  name: { fontSize: 14, color: "#F2E5F2", fontWeight: "700" },
  caption: { fontSize: 12, color: "#BFAACA", marginTop: 4 },
  date: { fontSize: 10, color: "#927D9F", marginTop: 5 },
  quantity: {
    fontSize: 20,
    fontWeight: "700",
    color: "#EAC999",
    marginRight: 9,
  },
  help: {
    color: "#B7A2CA",
    fontSize: 12,
    lineHeight: 20,
    paddingHorizontal: 24,
    marginBottom: 14,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 14 },
  card: { width: "33.333%", alignItems: "center", padding: 8, minHeight: 147 },
  cardName: {
    color: "#EDDFEE",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
    minHeight: 32,
  },
  price: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 5 },
  priceText: { fontSize: 11, color: "#EAD19A", fontWeight: "700" },
  preview: {
    flex: 1,
    backgroundColor: "#070410E6",
    alignItems: "center",
    justifyContent: "center",
  },
  previewBox: { alignItems: "center", padding: 16 },
  previewHint: { color: "#D0B9DE", fontSize: 12 },
});
