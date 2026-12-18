import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Coins, Gem, Play, X } from "lucide-react-native";
import { SnuggleeCoin } from "./SnuggleeCoin";
import { GiftArtwork, GIFT_COLORS, resolveGiftArt } from "./GiftArtwork";
import { GiftBloom } from "./GiftBloom";

export type CatalogGift = {
  id: string;
  sku: string;
  name: string;
  artwork_key: string;
  rarity: string;
  coin_price: number;
  crystal_price?: number | null;
  currency_type?: "COIN" | "CRYSTAL";
  diamond_yield?: number;
};
export type GiftRecipient = { id: string; name: string; host?: boolean };
export type GiftEvent = {
  id: string;
  giftName: string;
  artwork: string;
  sender: string;
  recipient: string;
  quantity: number;
  system?: boolean;
  created_at?: string;
  senderId?: string;
  recipientId?: string;
  giftId?: string;
};
export const giftCurrency = (g: CatalogGift): 'coins' | 'crystals' => g.crystal_price != null ? 'crystals' : 'coins';
export const giftPrice = (g: CatalogGift): number => Number(g.crystal_price ?? g.coin_price);
const categories = ["All", "Love", "Celebration", "Luxury"] as const;
const love = new Set(["rose", "heart", "teddy", "butterfly", "ring"]);
const luxury = new Set([
  "car",
  "galaxy",
  "castle",
  "diamond",
  "wings",
  "phoenix",
  "yacht",
]);

export function GiftAnimation({
  event,
  onComplete,
  compact = false,
}: {
  event: GiftEvent;
  onComplete: () => void;
  compact?: boolean;
}) {
  const motion = useRef(new Animated.Value(0)).current;
  const { width, fontScale } = useWindowDimensions();
  const bannerWidth = Math.min(328, Math.max(168, width - 32));
  const art = resolveGiftArt(event.artwork);
  const duration = compact ? 2600 : 3100;
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active && !changed) setReducedMotion(value);
    }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", value => {
      changed = true;
      if (active) setReducedMotion(value);
    });
    return () => { active = false; listener.remove(); };
  }, []);
  const done = useRef(onComplete);
  done.current = onComplete;
  useEffect(() => {
    let active = true, completed = false;
    const finish = () => { if (active && !completed) { completed = true; done.current(); } };
    motion.setValue(0);
    const animation = Animated.timing(motion, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) finish(); });
    const watchdog = setTimeout(finish, duration + 400);
    return () => { active = false; clearTimeout(watchdog); animation.stop(); };
  }, [event.id, motion, duration]);

  const tone = GIFT_COLORS[art];
  const size = compact ? (bannerWidth < 268 || fontScale > 1.4 ? 64 : 86) : 180;
  const accent = art === "rose" ? "#FFB3CA" : tone;
  const label = `${event.sender} sent ${event.quantity} ${event.giftName} to ${event.recipient}`;
  return (
    <Animated.View
      pointerEvents="none"
      accessible
      accessibilityLabel={event.system ? label + ", official gift" : label}
      accessibilityLiveRegion="polite"
      style={[
        s.celebration,
        compact && s.compact,
        {
          width: bannerWidth,
          opacity: motion.interpolate({ inputRange: [0, .07, .85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateY: reducedMotion ? 0 : motion.interpolate({
            inputRange: [0, .12, .83, 1], outputRange: [10, 0, 0, -9],
          }) }],
        },
      ]}
    >
      <View style={[s.eventCaption, compact && {
        paddingRight: size - 3, minHeight: size - 12, width: "100%",
      }, { borderColor: tone + "70" }]}>
        <View style={s.eventRoute}>
          <Text style={s.eventText} numberOfLines={1}>{event.sender}</Text>
          <Text style={[s.routeArrow, { color: accent }]}>→</Text>
          <Text style={[s.eventText, { color: "#FFFFFF" }]} numberOfLines={1}>{event.recipient}</Text>
        </View>
        <View style={s.eventRoute}>
          <Text style={[s.eventTitle, compact && s.compactTitle]} numberOfLines={1}>{event.giftName}</Text>
          <Animated.View style={[s.multiplier, { backgroundColor: accent, transform: [{
            scale: reducedMotion ? 1 : motion.interpolate({
              inputRange: [0, .22, .28, .36, 1], outputRange: [1, 1, 1.18, 1, 1],
            }),
          }] }]}>
            <Text style={s.multiplierText}>×{event.quantity}</Text>
          </Animated.View>
        </View>
        {event.system ? <Text style={s.eventMeta}>Official gift</Text> : null}
      </View>
      <View style={compact ? s.inlineArt : undefined}>
        <GiftBloom
          art={art}
          size={size}
          progress={motion}
          reduced={reducedMotion}
          quantity={event.quantity}
          travel={compact ? Math.max(0, bannerWidth - size - 12) : 0}
        />
      </View>
    </Animated.View>
  );
}

export function GiftTray({
  visible,
  catalog,
  loading,
  error,
  recipients,
  initialRecipient,
  balance,
  crystalBalance = 0,
  official,
  enabled,
  onClose,
  onRetry,
  onRecharge,
  onSend,
  singleGift = false,
}: {
  visible: boolean;
  catalog: CatalogGift[];
  loading: boolean;
  error: string;
  recipients: GiftRecipient[];
  initialRecipient: string | null;
  balance: number;
  crystalBalance?: number;
  official: boolean;
  enabled: boolean;
  singleGift?: boolean;
  onClose: () => void;
  onRetry: () => void;
  onRecharge: () => void;
  onSend: (
    gift: CatalogGift,
    recipient: string,
    quantity: number,
  ) => Promise<void>;
}) {
  const insets = useSafeAreaInsets(),
    { width, height } = useWindowDimensions();
  const [currency, setCurrency] = useState<"coins" | "crystals">("coins");
  const [category, setCategory] = useState<(typeof categories)[number]>("All"),
    [selected, setSelected] = useState<string | null>(null),
    [recipient, setRecipient] = useState<string | null>(null),
    [quantity, setQuantity] = useState(1),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [noticeKind, setNoticeKind] = useState<"success" | "error">("success"),
    [preview, setPreview] = useState<GiftEvent | null>(null);
  const pending = useRef(false), presentation = useRef(0), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; presentation.current++; }; }, []);
  useEffect(() => { if (singleGift) setQuantity(1); }, [singleGift]);
  useEffect(() => {
    presentation.current++;
    if (visible) {
      setRecipient(
        initialRecipient && recipients.some((r) => r.id === initialRecipient)
          ? initialRecipient
          : (recipients[0]?.id ?? null),
      );
      setQuantity(1);
      setNotice("");
      setPreview(null);
    }
  }, [visible, initialRecipient]);
  useEffect(() => {
    if (!recipients.some((r) => r.id === recipient))
      setRecipient(initialRecipient && recipients.some(person => person.id === initialRecipient)
        ? initialRecipient : recipients[0]?.id ?? null);
  }, [recipients, recipient, initialRecipient]);
  const filtered = useMemo(
    () =>
      catalog.filter(
        (g) =>
          giftCurrency(g) === currency && (category === "All" ||
          (category === "Love"
            ? love.has(g.artwork_key)
            : category === "Luxury"
              ? luxury.has(g.artwork_key)
              : !love.has(g.artwork_key) && !luxury.has(g.artwork_key))),
      ),
    [catalog, category, currency],
  );
  const gift = filtered.find((g) => g.id === selected);
  const available = currency === "crystals" ? crystalBalance : balance;
  const CurrencyIcon = currency === "crystals" ? Gem : SnuggleeCoin;
  const amount = singleGift ? 1 : quantity;
  const unitPrice = gift ? giftPrice(gift) : 0;
  const validPrice = Number.isSafeInteger(unitPrice) && unitPrice > 0 &&
    (!gift?.currency_type || gift.currency_type === (currency === "coins" ? "COIN" : "CRYSTAL")) &&
    (currency !== "crystals" || Number(gift?.coin_price) === 0);
  const cost = gift ? unitPrice * amount : 0;
  const canSend = Boolean(
    visible && !loading && !error && gift && validPrice && Number.isSafeInteger(cost) &&
    recipient && recipients.some(person => person.id === recipient) && enabled && !busy &&
    (official || Number.isFinite(available) && available >= cost),
  );
  const columns = width < 360 ? 3 : 4;
  const artworkSize = Math.min(96, Math.floor((Math.min(width, 620) - 20) / columns) - 14);
  async function send() {
    if (!canSend || !gift || !recipient || pending.current) return;
    pending.current = true;
    const view = presentation.current;
    setBusy(true);
    setNotice("");
    try {
      await onSend(gift, recipient, amount);
      if (mounted.current && view === presentation.current) {
        setNoticeKind("success");
        setNotice(`${gift.name} ×${amount} sent`);
      }
    } catch (e: any) {
      if (mounted.current && view === presentation.current) {
        setNoticeKind("error");
        setNotice(e?.message || "Gift could not be sent. Please try again.");
      }
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function close() {
    if (!pending.current) onClose();
  }
  const browseHeader = <>
<ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.recipientScroll}
            contentContainerStyle={s.recipientRail}
          >
            <Text style={s.to}>TO</Text>
            {recipients.map((r) => (
              <Pressable
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Send gift to ${r.name}${r.host ? ", host" : ""}`}
                accessibilityState={{ selected: recipient === r.id }}
                key={r.id}
                onPress={() => setRecipient(r.id)}
                style={[s.recipient, recipient === r.id && s.recipientSelected]}
              >
                <Text style={s.recipientText} numberOfLines={1}>
                  {r.name}
                  {r.host ? " · Host" : ""}
                </Text>
                {recipient === r.id ? (
                  <Check size={12} color="#E7CFA8" />
                ) : null}
              </Pressable>
            ))}
            {!recipients.length ? (
              <Text style={s.subtitle}>
                Another person needs to join before you can send a gift.
              </Text>
            ) : null}
          </ScrollView>
          <View style={s.currencyTabs}>
            {(["coins", "crystals"] as const).map(c => <Pressable key={c} disabled={busy} accessibilityRole="tab" accessibilityLabel={`${c === 'coins' ? 'Coin' : 'Crystal'} gifts`} accessibilityState={{selected: currency === c}} style={[s.currencyTab, currency === c && s.currencyActive]} onPress={() => {setCurrency(c); setCategory('All'); setSelected(null); setPreview(null); setNotice('');}}>
              {c === 'coins' ? <SnuggleeCoin size={18}/> : <Gem size={16} color="#87E4ED"/>}
              <Text style={s.recipientText}>{c === 'coins' ? 'Coins' : 'Crystals'}</Text>
            </Pressable>)}
          </View>
          <View style={s.categories}>
            {categories.map((c) => (
              <Pressable
                key={c}
                disabled={busy}
                accessibilityRole="tab"
                accessibilityLabel={`${c} gift collection`}
                accessibilityState={{ selected: category === c }}
                onPress={() => {
                  setCategory(c);
                  setPreview(null);
                }}
                style={[s.category, category === c && s.categorySelected]}
              >
                <Text
                  style={[
                    s.categoryText,
                    category === c && { color: "#F3ECFF" },
                  ]}
                >
                  {c}
                </Text>
              </Pressable>
            ))}
          </View>
  </>;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <View style={s.modalRoot}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Close gifts"
          onPress={close}
        />
        <View
          style={[
            s.sheet,
            {
              height: Math.min(740, height - insets.top - 12),
              maxHeight: height - insets.top - 12,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={s.handle} />
          <View style={s.headingRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={s.heading}>Gifts</Text>
              <Text style={s.subtitle}>
                {official
                  ? "System gifts don’t award XP."
                  : currency === "crystals"
                    ? "Member gifts · 1 XP per 10 Crystals"
                    : "Member gifts · 10 XP per Coin"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close gifts"
              disabled={busy}
              onPress={close}
              style={s.close}
            >
              <X size={22} color="#DDD7ED" />
            </Pressable>
          </View>
          <FlatList
            key={columns}
            data={loading || error ? [] : filtered}
            numColumns={columns}
            keyExtractor={(g) => g.id}
            style={s.giftGrid}
            contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            ListHeaderComponent={browseHeader}
            ListEmptyComponent={
              <View style={s.empty}>
                {loading ? <><ActivityIndicator color="#E7CFA8"/><Text style={s.subtitle}>Loading gifts…</Text></> : error ? <><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry gift catalogue" onPress={onRetry} style={s.retry}><Text style={s.recipientText}>Try again</Text></Pressable></> : <Text style={s.subtitle}>No gifts in this collection yet.</Text>}
              </View>
            }
              renderItem={({ item: g }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${g.name}, ${giftPrice(g)} ${giftCurrency(g)}. Select gift.`}
                  accessibilityState={{ selected: selected === g.id }}
                  disabled={busy}
                  onPress={() => {
                    setSelected(g.id);
                    setNotice("");
                  }}
                  style={[
                    s.giftCard,
                    { width: `${100 / columns}%` },
                    selected === g.id && s.selectedGift,
                  ]}
                >
                  <GiftArtwork
                    kind={resolveGiftArt(g.artwork_key)}
                    size={artworkSize}
                  />
                  <Text numberOfLines={2} style={s.giftName}>
                    {g.name}
                  </Text>
                  <View style={s.price}>
                    <CurrencyIcon size={12} color={currency === "crystals" ? "#87E4ED" : "#F8D28C"} />
                    <Text style={s.priceText}>
                      {giftPrice(g).toLocaleString()}
                    </Text>
                  </View>
                  {selected === g.id ? (
                    <View style={s.check}>
                      <Check size={11} color="#fff" />
                    </View>
                  ) : null}
                </Pressable>
              )}
          />
          {preview ? (
            <View pointerEvents="none" style={s.preview}>
              <GiftAnimation
                key={preview.id}
                event={preview}
                compact
                onComplete={() => setPreview(null)}
              />
            </View>
          ) : null}
          {gift ? (
            <View style={s.selection}>
              <View style={{ flex: 1 }}>
                <Text style={s.selectedName} numberOfLines={1}>{gift.name}</Text>
                <Text style={s.subtitle}>
                  {official
                    ? "Official gift"
                    : currency === "crystals"
                      ? "Each person’s progress carries over."
                      : "XP for sender and recipient"}
                </Text>
              </View>
              <Pressable
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Preview ${gift.name} without sending`}
                onPress={() =>
                  setPreview({
                    id: String(Date.now()),
                    giftName: gift.name,
                    artwork: gift.artwork_key,
                    quantity: amount,
                    sender: "Preview",
                    recipient: "Preview only",
                  })
                }
                style={s.previewButton}
              >
                <Play size={14} color="#E7CFA8" />
                <Text style={s.previewText}>Preview</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={s.selectHint}>Choose a gift to preview or send</Text>
          )}
          {notice ? (
            <Text accessibilityLiveRegion="polite" accessibilityRole={noticeKind === "error" ? "alert" : undefined} style={[s.notice, noticeKind === "error" && s.errorNotice]}>
              {notice}
            </Text>
          ) : null}
          {!enabled ? (
            <Text style={s.notice}>Gifting is paused in this room.</Text>
          ) : null}
          <View style={s.quantityRow}>
            <Text style={s.subtitle}>Quantity</Text>
            {(singleGift ? [1] : [1, 10, 99]).map((n) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quantity ${n}`}
                accessibilityState={{ selected: quantity === n }}
                disabled={busy}
                key={n}
                onPress={() => setQuantity(n)}
                style={[s.qty, quantity === n && s.qtySelected]}
              >
                <Text style={s.recipientText}>×{n}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={official ? "Official gift access" : currency === "crystals" ? "Crystal balance" : "Recharge Coins"}
              disabled={busy || official || currency === "crystals"}
              onPress={onRecharge}
              style={s.wallet}
            >
              <View style={s.price}>
                <CurrencyIcon size={17} color={currency === "crystals" ? "#87E4ED" : "#F8D28C"} />
                <Text style={s.balance}>
                  {official ? "∞" : Number(available).toLocaleString()}
                </Text>
              </View>
              <Text style={s.walletLink}>
                {official ? "Official access" : currency === "crystals" ? "Crystals available" : "Recharge ›"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                gift
                  ? `Send ${amount} ${gift.name} to ${recipients.find((r) => r.id === recipient)?.name || "recipient"} for ${official ? 0 : cost} ${currency}`
                  : "Select a gift first"
              }
              disabled={!canSend}
              onPress={() => void send()}
              style={[s.send, !canSend && { opacity: 0.45 }]}
            >
              {busy ? (
                <ActivityIndicator color="#211527" />
              ) : (
                <>
                  <Text style={s.sendText}>Send gift</Text>
                  <Text style={s.sendCost}>
                    {official
                      ? "Official gift"
                      : `${cost.toLocaleString()} ${currency}`}
                  </Text>
                </>
              )}
            </Pressable>
          </View>
          {gift && !official && available < cost ? (
            <Text style={s.insufficient}>
              You need {(cost - available).toLocaleString()} more {currency}.
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: "rgba(8,5,15,.65)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#1A1424",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    alignSelf: "center",
    width: "100%",
    maxWidth: 620,
    borderWidth: 1,
    borderColor: "#40314A",
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 3,
    backgroundColor: "#64536A",
    marginTop: 10,
    marginBottom: 8,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  heading: { fontSize: 21, fontWeight: "600", color: "#F0EEE7", letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: "#BAABBF", lineHeight: 18 },
  close: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  giftGrid: { flex: 1, minHeight: 56 },
  recipientScroll: { flexGrow: 0, marginVertical: 10 },
  recipientRail: { paddingHorizontal: 18, alignItems: "center", gap: 8 },
  to: { fontSize: 10, fontWeight: "800", color: "#BAABBF", marginRight: 2 },
  recipient: {
    borderWidth: 1,
    borderColor: "#42344B",
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: 180,
  },
  recipientSelected: { backgroundColor: "#372C42", borderColor: "#C8A8D9" },
  recipientText: { fontSize: 12, fontWeight: "700", color: "#EFE5F0" },
  currencyTabs: { flexDirection: 'row', marginHorizontal: 16, padding: 3, borderRadius: 14, backgroundColor: '#120E1A', gap: 3 },
  currencyTab: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  currencyActive: { backgroundColor: '#382D43' },
  categories: {
    flexDirection: "row",
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#34283E",
    marginBottom: 8,
  },
  category: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  categorySelected: { borderBottomColor: "#E7CFA8" },
  categoryText: { fontSize: 12, color: "#BEAEC5", fontWeight: "700" },
  giftCard: {
    minHeight: 129,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "transparent",
    padding: 4,
  },
  selectedGift: { backgroundColor: "#372B43", borderColor: "#C8A8D9" },
  giftName: {
    fontSize: 11,
    color: "#F4EDF7",
    fontWeight: "600",
    maxWidth: "100%",
    minHeight: 28,
    textAlign: "center",
    lineHeight: 14,
  },
  price: { flexDirection: "row", gap: 5, alignItems: "center", marginTop: 3 },
  priceText: { fontSize: 11, color: "#F8D28C", fontWeight: "700" },
  check: {
    position: "absolute",
    right: 5,
    top: 5,
    borderRadius: 10,
    backgroundColor: "#694D7D",
    padding: 3,
  },
  empty: { padding: 24, alignItems: "center", gap: 12 },
  error: { fontSize: 13, color: "#FFB9C2", textAlign: "center" },
  retry: { padding: 12 },
  selection: {
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: "#34283E",
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  selectedName: { color: "#F0EEE7", fontSize: 14, fontWeight: "600" },
  previewButton: {
    flexDirection: "row",
    gap: 5,
    minHeight: 44,
    alignItems: "center",
  },
  previewText: { color: "#E7CFA8", fontSize: 12, fontWeight: "700" },
  selectHint: {
    padding: 16,
    color: "#C0ADC8",
    fontSize: 13,
    textAlign: "center",
  },
  errorNotice: { color: "#F0BCC5" },
  quantityRow: {
    paddingHorizontal: 20,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  qty: {
    minWidth: 46,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#40314A",
    borderRadius: 10,
  },
  qtySelected: { borderColor: "#C8A8D9", backgroundColor: "#372B43" },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
  },
  wallet: { flex: 1, minHeight: 48, justifyContent: "center" },
  balance: { color: "#F8D28C", fontSize: 17, fontWeight: "800" },
  walletLink: { color: "#D1BDDB", fontSize: 12, marginTop: 4 },
  send: {
    minWidth: 154,
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 17,
    backgroundColor: "#E7CFA8",
    alignItems: "center",
    justifyContent: "center",
  },
  sendText: { fontSize: 14, fontWeight: "800", color: "#2B1B27" },
  sendCost: { fontSize: 11, color: "#634B54", marginTop: 2 },
  notice: {
    color: "#DFCEE6",
    fontSize: 12,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  insufficient: {
    paddingHorizontal: 20,
    marginTop: 6,
    color: "#FFB6B6",
    fontSize: 12,
  },
  preview: { position: "absolute", alignSelf: "center", top: 100, maxWidth: "100%", zIndex: 10 },
  celebration: { alignItems: "center", flexDirection: "column-reverse", gap: 6 },
  compact: { justifyContent: "center", minHeight: 82 },
  inlineArt: { position: "absolute", right: 0 },
  eventCaption: {
    maxWidth: "100%", borderRadius: 22, borderWidth: 1,
    backgroundColor: "#1C1126F5", paddingHorizontal: 16, paddingVertical: 9,
    justifyContent: "center", gap: 4,
  },
  eventRoute: { flexDirection: "row", alignItems: "center", gap: 7 },
  eventText: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#E5D8E9" },
  routeArrow: { fontSize: 14, fontWeight: "800" },
  eventTitle: { flexShrink: 1, color: "#FFF3DD", fontSize: 20, fontWeight: "800" },
  compactTitle: { fontSize: 16 },
  multiplier: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  multiplierText: { color: "#281529", fontSize: 12, fontWeight: "900", fontVariant: ["tabular-nums"] },
  eventMeta: { color: "#F0CF9F", fontSize: 10 },
});
