import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useAuth } from "../context/AuthContext";
import { LiveRoomBackdrop } from "../components/LiveRoomBackdrop";
import { checkedRpc } from "./api";
import { RoomSeat, roomSeatKind, type RoomSeatKind } from "./RoomSeat";
import { getRoomTone, RoomToneProvider, useRoomTone } from "./RoomTone";
import { roomLook, roomLooks, type RoomLookKey } from "./roomThemes";

type Room = {
  id: string;
  style_key?: string;
  seat_style?: string;
  theme_key?: string;
  created_by: string;
  background_url?: string | null;
};
type Item = { key: Exclude<RoomSeatKind, "normal">; owned: boolean; price: number };
const options: { key: RoomSeatKind; name: string }[] = [
  { key: "normal", name: "Normal" },
  { key: "lotus", name: "Lotus cushion" },
  { key: "sofa", name: "Studio sofa" },
  { key: "race", name: "Race seat" },
];

// No client price defaults. Missing, invalid or duplicate offers cannot be purchased.
function offers(data: unknown): Item[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (x) =>
      x &&
      x.key !== "normal" &&
      roomSeatKind(x.key) === x.key &&
      typeof x.owned === "boolean" &&
      Number.isSafeInteger(x.price) &&
      x.price > 0 &&
      data.filter((v) => v?.key === x.key).length === 1,
  );
}

export function RoomStylePicker({ room, refresh }: { room: Room; refresh: () => Promise<void> }) {
  const { profile, session } = useAuth();
  const user = session?.user.id;
  if (!user || profile?.id !== user || user !== room.created_by) return null;
  if (!roomLook(room.style_key) || !room.seat_style) return null;
  // A confirmation cannot carry into another account or room.
  return <StyleEditor key={room.id + "/" + user} room={room} refresh={refresh} user={user} />;
}

function StyleEditor({
  room,
  refresh,
  user,
}: {
  room: Room;
  user: string;
  refresh: () => Promise<void>;
}) {
  const { wallet, refreshAccount } = useAuth();
  const tone = useRoomTone();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.15;
  const [style, chooseStyle] = useState<RoomLookKey>(roomLook(room.style_key)?.key ?? "radio");
  const [seat, chooseSeat] = useState(roomSeatKind(room.seat_style));
  const [match, setMatch] = useState(false);
  const [catalog, setCatalog] = useState<Item[] | null>(null);
  const [revision, retry] = useState(0);
  const [quote, setQuote] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [paidBalance, setPaidBalance] = useState<number | null>(null);
  const pending = useRef(false);
  const active = useRef(false);
  const balance = paidBalance ?? wallet?.coins;
  const selection = roomLook(style)!;
  const entry = catalog?.find((row) => row.key === seat);
  const seatName = options.find((opt) => opt.key === seat)!.name;
  const unlocked = seat === "normal" || entry?.owned === true;
  const preview = getRoomTone(selection.scene);
  const sufficient = balance != null && !!entry && balance >= entry.price;
  const unavailable = seat !== "normal" && !entry;
  const changed =
    style !== room.style_key ||
    seat !== roomSeatKind(room.seat_style) ||
    (match && (room.theme_key !== selection.scene || !!room.background_url));
  const frozen = busy || !!quote;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    let valid = true;
    setCatalog(null);
    void checkedRpc<unknown>("room_seat_catalog", {})
      .then((data) => {
        if (valid) setCatalog(offers(data));
      })
      .catch(() => {
        if (valid) setCatalog([]);
      });
    return () => {
      valid = false;
    };
  }, [revision]);

  const syncWallet = () => {
    void refreshAccount({ expectedUserId: user }).catch(() => {});
  };
  const reload = () => {
    if (pending.current) return;
    setQuote(null);
    setPaidBalance(null);
    setCatalog(null);
    retry((n) => n + 1);
    syncWallet();
  };

  const commit = async () => {
    if (!active.current || pending.current || !changed || unavailable) return;
    if (!unlocked) {
      if (!entry || !sufficient) return;
      if (!quote) {
        setMessage("");
        setQuote(entry);
        return;
      }
      if (quote.key !== seat || quote.price !== entry.price) return;
    }
    pending.current = true;
    setBusy(true);
    setMessage("");
    let acquired = false;
    let saving = unlocked;
    try {
      if (!unlocked && quote) {
        const receipt = await checkedRpc<{
          key: string;
          balance: number;
          charged: number;
          already_owned: boolean;
        }>("purchase_room_seat", {
          p_seat: quote.key,
          p_expected_price: quote.price,
          p_expected_user: user,
        });
        if (
          !receipt ||
          receipt.key !== seat ||
          !Number.isSafeInteger(receipt.balance) ||
          receipt.charged !== (receipt.already_owned ? 0 : quote.price)
        )
          throw new Error("Unconfirmed receipt");
        syncWallet();
        if (!active.current) return;
        acquired = true;
        setPaidBalance(receipt.balance);
        setCatalog(
          (items) => items?.map((row) => (row.key === seat ? { ...row, owned: true } : row)) ?? null,
        );
        saving = true;
      }
      const result = await checkedRpc<{
        style_key: string;
        seat_style: string;
        theme_key: string;
        background_url?: string;
      }>("set_live_room_style", {
        p_room: room.id,
        p_style: style,
        p_seat: seat,
        p_background: match ? selection.scene : null,
      });
      if (
        result?.style_key !== style ||
        result.seat_style !== seat ||
        (match && (result.theme_key !== selection.scene || result.background_url))
      )
        throw new Error("Unconfirmed style");
      if (!active.current) return;
      setMatch(false);
      setMessage(acquired ? seatName + " unlocked and applied." : "Room style applied.");
      // A missed read after a committed transaction is never a failed purchase.
      try {
        await refresh();
      } catch {
        if (active.current) setMessage("Style saved. Reopen room settings to update the preview.");
      }
    } catch (e) {
      if (!active.current) return;
      if (!saving) {
        setCatalog(null);
        retry((n) => n + 1);
        setPaidBalance(null);
        syncWallet();
        setMessage(
          e instanceof Error && /price changed/i.test(e.message)
            ? "Price changed. Check the updated price before buying."
            : "Purchase unconfirmed. Check ownership and your coin balance before trying again.",
        );
      } else {
        setMessage(
          acquired
            ? seatName + " is yours. Reopen settings and apply it at no extra cost."
            : "Could not confirm the change. Check your connection and host access.",
        );
      }
    } finally {
      pending.current = false;
      if (active.current) {
        setQuote(null);
        setBusy(false);
      }
    }
  };

  const label = busy
    ? "Saving…"
    : quote
      ? `Confirm · ${quote.price.toLocaleString()} coins`
      : unlocked
        ? changed
          ? "Apply room style"
          : "Current room style"
        : unavailable
          ? "Seat unavailable"
          : "Review purchase";
  const disabled = busy || !changed || unavailable || (!unlocked && !sufficient);

  return (
    <View style={s.box}>
      <Text style={[s.heading, { color: tone.text }]}>Theme</Text>
      <Text style={[s.copy, { color: tone.muted }]}>
        All three are free. Change the controls without changing your background.
      </Text>
      <View style={s.row} accessibilityRole="radiogroup">
        {roomLooks.map((look) => {
          const selected = look.key === style;
          const palette = getRoomTone(look.scene);
          return (
            <Pressable
              key={look.key}
              accessibilityRole="radio"
              accessibilityLabel={look.name + " theme"}
              accessibilityState={{ checked: selected, disabled: frozen }}
              disabled={frozen}
              style={({ pressed }) => [
                s.tile,
                {
                  flexBasis: compact && fontScale > 1.4 ? "100%" : "30%",
                  borderColor: selected ? palette.accent : tone.edge,
                  backgroundColor: palette.panel,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              onPress={() => {
                chooseStyle(look.key);
                setMessage("");
              }}
            >
              <View style={s.strip}>
                <LiveRoomBackdrop themeKey={look.scene} preview />
                {selected && (
                  <View
                    style={[s.dot, { backgroundColor: palette.accent, borderColor: palette.base }]}
                  />
                )}
              </View>
              <Text style={[s.name, { color: palette.text, padding: 6 }]}>{look.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel="Use matching background"
        accessibilityState={{ checked: match, disabled: frozen }}
        disabled={frozen}
        style={s.match}
        onPress={() => {
          setMatch(!match);
          setMessage("");
        }}
      >
        <View
          style={[
            s.tick,
            { borderColor: tone.accent, backgroundColor: match ? tone.accent : tone.base },
          ]}
        >
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: tone.base }} />
        </View>
        <Text style={[s.copy, { color: tone.light, flex: 1 }]}>
          {match
            ? "Replace this background with " + selection.name
            : "Also use the matching background"}
        </Text>
      </Pressable>
      <Text style={[s.heading, { color: tone.text }]}>Seat look</Text>
      <Text style={[s.copy, { color: tone.muted }]}>
        Decorate every open seat. Joining a mic is always free.
      </Text>
      <RoomToneProvider value={preview}>
        <View
          style={[s.preview, { backgroundColor: preview.base }]}
          testID="room-look-preview"
          pointerEvents="none"
        >
          <LiveRoomBackdrop
            themeKey={match ? selection.scene : room.theme_key}
            backgroundUrl={match ? null : room.background_url}
            roomId={room.id}
            hostId={room.created_by}
          />
          <View style={[s.sample, { backgroundColor: preview.base + "B3", borderColor: preview.edge }]}>
            {[1, 2, 3].map((n) => (
              <RoomSeat key={n} kind={seat} size={48} />
            ))}
          </View>
        </View>
        <View style={s.row} accessibilityRole="radiogroup">
          {options.map((opt) => {
            const item = catalog?.find((p) => p.key === opt.key);
            const selected = opt.key === seat;
            const cost =
              opt.key === "normal"
                ? "Free"
                : item?.owned
                  ? "Owned"
                  : item
                    ? item.price.toLocaleString() + " coins"
                    : catalog
                      ? "Unavailable"
                      : "Loading…";
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="radio"
                accessibilityLabel={opt.name + " · " + cost}
                accessibilityState={{ checked: selected, disabled: frozen }}
                disabled={frozen}
                style={({ pressed }) => [
                  s.tile,
                  s.seat,
                  {
                    flexBasis: compact ? "46%" : "22%",
                    borderColor: selected ? preview.accent : tone.edge,
                    opacity: pressed ? 0.68 : 1,
                    backgroundColor: selected ? preview.panel : tone.lift,
                  },
                ]}
                onPress={() => {
                  chooseSeat(opt.key);
                  setMessage("");
                }}
              >
                <RoomSeat kind={opt.key} size={40} />
                <Text style={[s.name, { color: selected ? preview.text : tone.text }]}>{opt.name}</Text>
                <Text style={[s.cost, { color: selected ? preview.accent : tone.accent }]}>{cost}</Text>
              </Pressable>
            );
          })}
        </View>
      </RoomToneProvider>
      {catalog && catalog.length < 3 && !quote && (
        <Pressable accessibilityRole="button" disabled={busy} onPress={reload} style={s.match}>
          <Text style={[s.copy, { color: tone.accent }]}>
            Some seats are unavailable. Reload prices
          </Text>
        </Pressable>
      )}
      {!unlocked && entry && (
        <View style={[s.info, { backgroundColor: tone.panel }]}>
          <Text style={[s.copy, { color: tone.text }]}>
            {quote
              ? "Buy " + seatName + " and apply it to this room?"
              : "One purchase unlocks this style permanently for your rooms."}
          </Text>
          <Text style={[s.copy, { color: tone.light }]}>
            {balance == null
              ? "Wallet unavailable"
              : `Balance · ${balance.toLocaleString()} coins` +
                (quote && sufficient
                  ? `   After purchase · ${(balance - entry.price).toLocaleString()}`
                  : "")}
          </Text>
          {!sufficient && (
            <Pressable accessibilityRole="button" onPress={reload} style={s.match}>
              <Text style={[s.copy, { color: tone.accent }]}>
                {balance == null ? "Refresh balance" : "Not enough coins · Refresh balance"}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        accessibilityState={{ disabled, busy }}
        style={({ pressed }) => [
          s.action,
          { backgroundColor: preview.accent, opacity: disabled ? 0.57 : pressed ? 0.76 : 1 },
        ]}
        onPress={commit}
      >
        <Text style={[s.name, { color: preview.onAccent, fontSize: 15 }]}>{label}</Text>
      </Pressable>
      {quote && (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={() => setQuote(null)}
          style={s.action}
        >
          <Text style={[s.name, { color: tone.light }]}>Cancel purchase</Text>
        </Pressable>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={[s.copy, { color: tone.light }]}>
          {message}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: 9, marginBottom: 21 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tile: { borderRadius: 13, borderWidth: 1.5, flexGrow: 1, overflow: "hidden", minHeight: 48 },
  strip: { height: 54, overflow: "hidden" },
  dot: {
    borderRadius: 8,
    width: 16,
    height: 16,
    position: "absolute",
    right: 5,
    top: 5,
    borderWidth: 3,
  },
  name: { fontWeight: "700", textAlign: "center", fontSize: 13 },
  cost: { textAlign: "center", fontSize: 12, fontWeight: "600" },
  heading: { fontWeight: "700", fontSize: 17 },
  copy: { fontSize: 13, lineHeight: 19 },
  tick: {
    width: 21,
    height: 21,
    borderWidth: 2,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  match: { minHeight: 44, flexDirection: "row", gap: 9, alignItems: "center" },
  preview: {
    borderRadius: 16,
    height: 115,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  sample: { flexDirection: "row", borderRadius: 28, padding: 12, borderWidth: 1, gap: 16 },
  seat: {
    paddingVertical: 12,
    paddingHorizontal: 3,
    gap: 7,
    alignItems: "center",
    justifyContent: "space-between",
  },
  action: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    padding: 10,
    borderRadius: 14,
  },
  info: { borderRadius: 14, padding: 12, gap: 4 },
});
