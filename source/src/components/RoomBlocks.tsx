import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { applyRoomModeration } from "../services/moderation";
import { supabase } from "../services/supabase";
type Block = { user_id: string; expires_at: string | null; profiles: any };
export function RoomBlocks({ roomId }: { roomId: string }) {
  const [rows, setRows] = useState<Block[]>([]),
    [loading, setLoading] = useState(true),
    [more, setMore] = useState(false),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const mounted = useRef(true),
    pending = useRef(false),
    offset = useRef(0),
    loadingRef = useRef(false);
  const load = useCallback(
    async (append = false) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      const start = append ? offset.current : 0;
      setLoading(true);
      setError("");
      const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), 15000);
      try {
        const { data, error } = await supabase
          .from("room_bans")
          .select(
            "user_id,expires_at,profiles!room_bans_user_id_fkey(display_name,public_id)",
          )
          .eq("room_id", roomId)
          .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
          .order("created_at", { ascending: false })
          .range(start, start + 49)
          .abortSignal(controller.signal);
        if (error) throw error;
        if (mounted.current) {
          const incoming = (data ?? []) as unknown as Block[];
          setRows((old) => (append ? [...old, ...incoming] : incoming));
          offset.current = start + incoming.length;
          setMore(incoming.length === 50);
        }
      } catch (e: any) {
        if (mounted.current)
          setError(e?.message || "Room blocks could not load.");
      } finally {
        clearTimeout(timer);
        loadingRef.current = false;
        if (mounted.current) setLoading(false);
      }
    },
    [roomId],
  );
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);
  const unblock = async () => {
    if (!selected || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await applyRoomModeration(roomId, selected, "room_unblock");
      if (mounted.current) {
        setSelected(null);
        await load();
      }
    } catch (e: any) {
      if (mounted.current)
        setError(e?.message || "Unable to unblock this member.");
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const button = (title: string, fn: () => void) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy || loading}
      onPress={fn}
      style={{
        minHeight: 48,
        justifyContent: "center",
        padding: 12,
        borderRadius: 12,
        backgroundColor: "#FFFFFF12",
      }}
    >
      <Text style={{ color: "#F3C987", fontWeight: "700", fontSize: 15 }}>
        {title}
      </Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 14, paddingBottom: 20 }}>
      <Text style={{ color: "#CBC5D7", fontSize: 14, lineHeight: 21 }}>
        Active room blocks and timed kicks. Unblocking allows them to join
        again.
      </Text>
      {loading ? <ActivityIndicator color="#F3C987" /> : null}
      {error ? (
        <>
          <Text accessibilityRole="alert" style={{ color: "#FFADAD" }}>
            {error}
          </Text>
          {button("Retry", () => void load())}
        </>
      ) : null}
      {!loading && !error && !rows.length ? (
        <Text style={{ color: "#FFF", fontSize: 16 }}>
          No active room blocks.
        </Text>
      ) : null}
      {rows.map((row) => (
        <View
          key={row.user_id}
          style={{
            padding: 14,
            borderRadius: 14,
            backgroundColor: "#FFFFFF08",
            gap: 8,
          }}
        >
          <Text style={{ color: "#FFF", fontSize: 16, fontWeight: "700" }}>
            {row.profiles?.display_name ?? "Member"} · ID{" "}
            {row.profiles?.public_id ?? "—"}
          </Text>
          <Text style={{ color: "#CBC5D7", fontSize: 14 }}>
            {row.expires_at
              ? `Until ${new Date(row.expires_at).toLocaleString()}`
              : "No expiry"}
          </Text>
          {selected === row.user_id ? (
            <>
              {button(
                busy ? "Unblocking…" : "Confirm unblock",
                () => void unblock(),
              )}
              {button("Cancel", () => setSelected(null))}
            </>
          ) : (
            button("Unblock room access", () => setSelected(row.user_id))
          )}
        </View>
      ))}
      {more ? button("Load more blocks", () => void load(true)) : null}
    </View>
  );
}
