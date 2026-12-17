import { useRoomTone } from "./RoomTone";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { RoomHeartJewel } from "./RoomHeartJewel";
import * as Crypto from "expo-crypto";
import { supabase } from "../services/supabase";
import { checkedRpc } from "./api";
import { ink } from "./RoomSurface";
import type { RoomHeartOrigin } from "./RoomHeartOverlay";

type HeartBatch = { amount: number; key: string };
type HeartSession = {
  roomId: string;
  active: boolean;
  queued: number;
  pending: boolean;
  batch: HeartBatch | null;
  timer?: ReturnType<typeof setTimeout>;
};

export function RoomReactionLayer({
  roomId,
  userId,
  total,
  enabled,
  onBurst,
}: {
  roomId: string;
  userId: string;
  total: number | null;
  enabled: boolean;
  onBurst?: (amount: number, origin?: RoomHeartOrigin) => void;
}) {
  const tone = useRoomTone();
  const [confirmed, setConfirmed] = useState(total ?? 0);
  const [error, setError] = useState("");
  const session = useRef<HeartSession | null>(null);
  const burst = useRef(onBurst);
  burst.current = onBurst;

  const flush = async (currentSession: HeartSession) => {
    if (
      !currentSession.active ||
      session.current !== currentSession ||
      currentSession.pending ||
      (!currentSession.batch && !currentSession.queued)
    )
      return;
    clearTimeout(currentSession.timer);
    currentSession.timer = undefined;
    currentSession.pending = true;
    const current = currentSession.batch ?? {
      amount: Math.min(currentSession.queued, 20),
      key: Crypto.randomUUID(),
    };
    if (!currentSession.batch) currentSession.queued -= current.amount;
    currentSession.batch = current;
    try {
      const result = await checkedRpc("room_reaction_burst", {
        p_room: currentSession.roomId,
        p_count: current.amount,
        p_key: current.key,
      });
      if (!currentSession.active || session.current !== currentSession) return;
      currentSession.batch = null;
      setConfirmed((value) => Math.max(value, Number(result.total) || 0));
      const limited = result.code === "daily_limit";
      if (limited) currentSession.queued = 0;
      setError(limited ? "Heart limit reached. Try again later." : "");
    } catch {
      if (currentSession.active && session.current === currentSession)
        setError("Room hearts could not be sent.");
    } finally {
      if (currentSession.active && session.current === currentSession) {
        currentSession.pending = false;
        if (currentSession.queued && !currentSession.batch)
          currentSession.timer = setTimeout(() => void flush(currentSession), 350);
      }
    }
  };

  useEffect(() => {
    const current: HeartSession = {
      roomId,
      active: true,
      queued: 0,
      pending: false,
      batch: null,
    };
    session.current = current;
    setConfirmed(total ?? 0);
    setError("");
    const channel = supabase
      .channel("room-hearts:" + roomId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_reaction_pulses",
          filter: "room_id=eq." + roomId,
        },
        (event) => {
          if (!current.active || session.current !== current) return;
          const row = event.new as any;
          if (!row || row.actor_id === userId) return;
          const amount = Number(row.amount ?? 1);
          if (Number.isFinite(amount) && amount > 0) burst.current?.(Math.min(amount, 20));
        },
      )
      .subscribe();
    return () => {
      current.active = false;
      clearTimeout(current.timer);
      if (session.current === current) session.current = null;
      void supabase.removeChannel(channel);
    };
    // The room/user identity owns the queue and subscription. New server totals
    // must not discard an in-flight batch or resubscribe this visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, userId]);
  useEffect(() => {
    setConfirmed((value) => Math.max(value, total ?? 0));
  }, [total]);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Send a heart, ${confirmed} room hearts`}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        onPress={(event) => {
          const current = session.current;
          if (!enabled || !current?.active) return;
          const { pageX, pageY } = event?.nativeEvent ?? {};
          // Keyboard activation may supply (0, 0). In that case the overlay
          // knows the toolbar location better than the synthetic press.
          const origin =
            Number.isFinite(pageX) && Number.isFinite(pageY) && pageX > 0 && pageY > 0
              ? { pageX, pageY }
              : undefined;
          burst.current?.(1, origin);
          current.queued = Math.min(60, current.queued + 1);
          // Keep the first tap's deadline even if the user keeps tapping.
          // Otherwise an uninterrupted stream never reaches other listeners.
          if (!current.pending && current.timer === undefined) {
            current.timer = setTimeout(() => void flush(current), 180);
          }
        }}
        style={({ pressed }) => ({
          minWidth: 48,
          minHeight: 48,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 24,
          backgroundColor: pressed && enabled ? tone.lift : "transparent",
          opacity: enabled ? 1 : 0.4,
          transform: [{ scale: pressed && enabled ? 0.91 : 1 }],
        })}
      >
        <RoomHeartJewel size={31} rim={tone.light} sparkle />
        <Text
          numberOfLines={1}
          style={{ fontSize: 11, fontWeight: "700", color: tone.light, fontVariant: ["tabular-nums"] }}
        >
          {confirmed >= 1000 ? (confirmed / 1000).toFixed(1) + "K" : confirmed}
        </Text>
      </Pressable>
      {error ? (
        <Pressable
          disabled={!enabled}
          accessibilityState={{ disabled: !enabled }}
          onPress={() => {
            if (!enabled || !session.current?.active) return;
            setError("");
            void flush(session.current);
          }}
          accessibilityRole="button"
          accessibilityLabel={error + (session.current?.batch ? " Tap to retry" : " Tap to dismiss")}
          style={{
            position: "absolute",
            bottom: 53,
            right: 0,
            backgroundColor: tone.base,
            width: 190,
            borderRadius: 10,
            padding: 10,
          }}
        >
          <Text style={{ color: ink.danger, fontSize: 11 }}>{error}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
