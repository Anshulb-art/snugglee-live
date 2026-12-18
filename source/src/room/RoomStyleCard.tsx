import type { EntranceStyle } from "./entranceStyle";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Crown, Play, Sparkles, X } from "../components/VoiceIcons";
import { RoomEntranceReplay } from "./RoomEntranceReplay";
import { resolveEntrance, isRetiredEntrance } from "../components/entranceCatalog";
import { useRoomTone } from "./RoomTone";

export type RoomCosmetic = {
  sku: string;
  type: string;
  name: string;
  rarity?: string;
  equipped?: boolean;
  expires_at?: string | null;
  active?: boolean;
};

// Use only the equipped items returned by the public showcase or the viewer's own bag.
// Invalid dates and missing ownership signals never grant a stage decoration.
export function equippedStyle(items: RoomCosmetic[] | null | undefined, now: number) {
  function find(type: "frame" | "entrance") {
    if (!Array.isArray(items)) return undefined;
    return items.find(
      (item) =>
        item?.type === type &&
        item.equipped === true &&
        item.active !== false &&
        typeof item.sku === "string" &&
        item.sku.trim() &&
        typeof item.name === "string" &&
        item.name.trim() &&
        (type !== "entrance" || !isRetiredEntrance(item.sku, item.name)) &&
        (item.expires_at == null || Date.parse(item.expires_at) > now),
    );
  }
  return { frame: find("frame"), entrance: find("entrance") };
}

export function useEquippedStyle(items?: RoomCosmetic[] | null) {
  const [version, recheck] = useState(0);
  const style = equippedStyle(items, Date.now());
  const expiry = Math.min(
    ...[style.frame, style.entrance].map((item) =>
      item?.expires_at ? Date.parse(item.expires_at) : Infinity,
    ),
  );
  useEffect(() => {
    if (!Number.isFinite(expiry)) return;
    const t = setTimeout(
      () => recheck((n) => n + 1),
      Math.min(2147483647, Math.max(1, expiry - Date.now() + 1)),
    );
    return () => clearTimeout(t);
  }, [expiry, version]);
  return style;
}

const grades = new Set(["common", "uncommon", "rare", "epic", "legendary", "mythic", "exclusive", "limited"]);
function Piece({ item }: { item: RoomCosmetic }) {
  const tone = useRoomTone();
  const isFrame = item.type === "frame";
  const Icon = isFrame ? Crown : Sparkles;
  const grade = typeof item.rarity === "string" && item.rarity.trim().toLowerCase();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: tone.lift,
          alignItems: "center",
          justifyContent: "center",
          borderColor: tone.edge,
          borderWidth: 1,
        }}
      >
        <Icon size={20} color={tone.accent} accent={tone.light} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: tone.accent, fontSize: 10, letterSpacing: 1.05, fontWeight: "700" }}>
          {isFrame ? "FRAME" : "ENTRANCE"}
          {grade && grades.has(grade) ? "  ·  " + grade.toUpperCase() : ""}
        </Text>
        <Text numberOfLines={2} style={{ color: tone.text, fontSize: 15, fontWeight: "700" }}>
          {item.name}
        </Text>
      </View>
    </View>
  );
}

export function RoomStyleCard({
  name,
  uri,
  mode = "ride",
  frame,
  entrance,
  paused = false,
}: {
  name: string;
  uri?: string | null;
  mode?: EntranceStyle;
  frame?: RoomCosmetic;
  entrance?: RoomCosmetic;
  paused?: boolean;
}) {
  const tone = useRoomTone();
  const [playing, setPlaying] = useState<{ run: number; subject: string } | null>(null);
  const generation = useRef(0);
  const [error, setError] = useState(false);
  const variant = entrance && resolveEntrance(entrance.sku, entrance.name);
  const subject = JSON.stringify([name, mode, entrance?.sku, entrance?.name, entrance?.expires_at]);
  const active = !paused && !!entrance && playing?.subject === subject;
  useEffect(() => {
    setError(false);
    setPlaying(null);
    return () => {
      generation.current++;
    };
  }, [subject, paused]);
  // A stopped player can still deliver a completion or an error. It cannot
  // close a replay of the same item, or replace its status with an old error.
  const finish = (failed: boolean) => {
    if (!playing || generation.current !== playing.run) return;
    generation.current++;
    setPlaying(null);
    setError(failed);
  };
  if (!frame && !entrance) return null;
  return (
    <View
      testID="room-equipped-style"
      style={{
        marginBottom: 14,
        gap: 12,
        borderRadius: 20,
        borderColor: tone.edge,
        borderWidth: 1,
        backgroundColor: tone.panel + "91",
        padding: 14,
      }}
    >
      <Text style={{ fontWeight: "800", fontSize: 12, letterSpacing: 1.3, color: tone.light }}>
        ROOM STYLE
      </Text>
      {frame && <Piece item={frame} />}
      {entrance && <Piece item={entrance} />}
      {active && variant && entrance && (
        <View
          testID="private-entrance-preview"
          pointerEvents="none"
          style={{ borderRadius: 16, overflow: "hidden" }}
        >
          <RoomEntranceReplay
            key={playing.run}
            mode={mode}
            uri={uri}
            frameSku={frame?.sku}
            name={name}
            sku={entrance.sku}
            entranceName={entrance.name}
            variant={variant}
            onComplete={() => finish(false)}
            onError={() => finish(true)}
          />
        </View>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: tone.light }}>
          The entrance couldn’t load. Try again.
        </Text>
      )}
      {variant && entrance && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active ? "Stop entrance preview" : "Preview entrance"}
          accessibilityHint="Only you see this preview"
          disabled={paused}
          onPress={() => {
            if (paused) return;
            setError(false);
            const run = ++generation.current;
            setPlaying(active ? null : { run, subject });
          }}
          style={({ pressed }) => ({
            gap: 7,
            minHeight: 46,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            backgroundColor: tone.accent,
            opacity: pressed ? 0.76 : 1,
          })}
        >
          {active ? <X size={18} color={tone.onAccent} /> : <Play size={18} color={tone.onAccent} />}
          <Text style={{ color: tone.onAccent, fontSize: 14, fontWeight: "800" }}>
            {active ? "Stop preview" : "Preview entrance"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
