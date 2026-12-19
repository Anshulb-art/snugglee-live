import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { setCosmeticPreference, useCosmeticPreferences, useEffectQuality } from "./preferences";
import { getCacheUsage, clearCosmeticCache, downloadPack, removePack } from "./storage";
import packs from "./packs.json";

const qualityOptions = [
  ["auto", "Auto"],
  ["standard", "Standard", "Use lighter entrances and fewer moving details."],
  ["high", "High", "Use HD entrances when available and show room effects."],
  ["ultra", "Ultra", "Add more particles and hearts. This uses more battery."],
] as const;
const switches = [
  ["dataSaver", "Data saver", "Keep cached artwork and block new pack downloads."],
  ["wifiOnly", "Wi-Fi only", "Download artwork and music packs only over Wi-Fi."],
  ["entrances", "Entrance effects", "Turn off to show a simple arrival notice."],
  ["gifts", "Gift animations", "You can still send and receive gifts with this off."],
  ["roomMotion", "Room animations", "Animate speaker rings, frames, reactions and backgrounds."],
] as const;
const groups = [
  ["film", "Entrances"],
  ["scene", "Room backgrounds"],
  ["music", "Game music"],
] as const;
const films = [
  ["film/kings_arrival", "King’s Arrival"],
  ["film/queens_arrival", "Queen’s Arrival"],
  ["film/red_sports_car", "Red Sports Car"],
  ["film/blazing_motorcycle", "Blazing Motorcycle"],
] as const;

type Usage = Awaited<ReturnType<typeof getCacheUsage>>;
type Action = { kind: "refresh" | "clear" } | { kind: "download" | "remove"; id: string };

function size(bytes: number) {
  if (!bytes) return "0 MB";
  if (bytes < 100_000) return "<0.1 MB";
  return Number((bytes / 1_000_000).toFixed(1)) + " MB";
}

export function CosmeticSettings() {
  const { colors } = useAppTheme();
  const s = useThemeStyles(buildStyles);
  const prefs = useCosmeticPreferences();
  const activeQuality = useEffectQuality();
  const activeOption = qualityOptions.find(([key]) => key === activeQuality) ?? qualityOptions[1];
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const operation = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  async function run(action: Action) {
    if (!mounted.current || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(action);
    setMessage("");
    let result = "";
    try {
      if (action.kind === "download") {
        const saved = await downloadPack(action.id, controller.signal);
        result = saved
          ? "Entrance downloaded."
          : prefs.wifiOnly
            ? "Check your connection and free space. This phone needs to detect Wi-Fi before it can download."
            : "Check your connection and free space, then try again.";
      } else if (action.kind === "clear") {
        await clearCosmeticCache();
        result = "Cache cleared.";
      } else if (action.kind === "remove") {
        await removePack(action.id);
        result = "Download removed.";
      }
    } catch {
      result = "Couldn’t update your downloads. Please try again.";
    }
    // A canceled task may already have completed a write. Read back the
    // actual cache after every action, including a failed or canceled one.
    if (operation.current !== controller) return;
    try {
      const current = await getCacheUsage();
      if (operation.current === controller) {
        setUsage(current);
        if (action.kind === "download" && controller.signal.aborted) {
          result = current.packs[action.id] ? "Entrance downloaded." : "Download canceled.";
        } else if (action.kind === "remove" && current.packs[action.id]) {
          result = "This entrance is still saved. Try removing it after playback.";
        } else if (action.kind === "clear" && current.bytes) {
          result = "Some files remain. Try clearing the cache after playback.";
        }
        setMessage(result);
      }
    } catch {
      if (operation.current === controller) {
        setUsage(null);
        setMessage("Couldn’t check storage. Tap Refresh to try again.");
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy(null);
      }
    }
  }

  useEffect(() => {
    mounted.current = true;
    void run({ kind: "refresh" });
    return () => {
      mounted.current = false;
      operation.current?.abort();
      operation.current = null;
    };
  }, []);

  function confirmRemoval(id?: string, title?: string) {
    Alert.alert(
      title ? "Remove " + title + " download?" : "Clear downloaded packs?",
      "Your items stay in your account. Basic artwork stays available and packs can download again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: id ? "Remove" : "Clear cache",
          style: "destructive",
          onPress: () => void run(id ? { kind: "remove", id } : { kind: "clear" }),
        },
      ],
    );
  }

  function saveFailed() {
    Alert.alert("Couldn’t save on this phone", "Check your free space and try again.");
  }

  const percent = usage?.limit ? Math.min(100, (100 * usage.bytes) / usage.limit) : 0;

  function button(label: string, press: () => void, disabled: boolean, name = label) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={press}
        style={({ pressed }) => [s.action, (pressed || disabled) && s.dim]}
      >
        <Text style={s.actionText}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <View>
      <Text style={s.note}>Changes save automatically on this phone. Reduce Motion takes priority.</Text>
      <Text style={s.label}>GRAPHICS QUALITY</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Graphics quality" style={s.options}>
        {qualityOptions.map(([key, title]) => {
          const active = prefs.quality === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={title}
              accessibilityState={{ checked: active }}
              onPress={() => void setCosmeticPreference("quality", key).catch(saveFailed)}
              style={[s.quality, active && s.selected]}
            >
              {active && <Check size={15} strokeWidth={3} color={colors.onAccent} />}
              <Text style={[s.title, active && { color: colors.onAccent }]}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.note} accessibilityLiveRegion="polite">
        {prefs.quality === "auto"
          ? "Auto selected " + activeOption[1] + " for this phone. "
          : prefs.quality !== activeQuality
            ? "Reduce Motion is using Standard. "
            : ""}
        {activeOption[2]}
      </Text>
      {switches.map(([key, title, description]) => (
        <View key={key} style={s.row}>
          <View style={s.copy}>
            <Text style={s.title}>{title}</Text>
            <Text style={s.hint}>{description}</Text>
          </View>
          <Switch
            accessibilityLabel={title}
            accessibilityHint={description}
            value={prefs[key]}
            trackColor={{ true: colors.accent, false: colors.muted }}
            thumbColor={colors.background}
            onValueChange={(enabled) => {
              if (enabled && (key === "dataSaver" || key === "wifiOnly") && busy?.kind === "download") {
                operation.current?.abort();
              }
              void setCosmeticPreference(key, enabled).catch(saveFailed);
            }}
          />
        </View>
      ))}
      <Text style={s.label}>DOWNLOADS ON THIS PHONE</Text>
      <View style={s.summary}>
        <View style={s.line}>
          <Text style={[s.title, s.copy]}>
            {usage ? size(usage.bytes) + " of " + size(usage.limit) : busy ? "Checking storage…" : "Storage unavailable"}
          </Text>
          {button("Refresh", () => void run({ kind: "refresh" }), !!busy, "Refresh storage")}
        </View>
        {usage && (
          <>
            <View style={s.track}>
              <View style={[s.fill, { width: `${percent}%` }]} />
            </View>
            {groups.map(([key, title]) => (
              <View key={key} style={s.line}>
                <Text style={[s.hint, s.copy]}>{title}</Text>
                <Text style={s.hint}>{size(usage.groups[key])}</Text>
              </View>
            ))}
            {button(busy?.kind === "clear" ? "Clearing…" : "Clear cache", () => confirmRemoval(), !!busy || !usage.bytes)}
          </>
        )}
        {!!message && <Text accessibilityLiveRegion="polite" style={s.hint}>{message}</Text>}
      </View>
      {usage && (
        <>
          <Text style={s.label}>HD ENTRANCES</Text>
          <Text style={s.hint}>
            {prefs.dataSaver
              ? "Turn off Data saver to download. You can still remove saved packs."
              : "Save artwork before entering a room. This won’t unlock or equip the item. Older downloads may be removed to free space."}
          </Text>
          {films.map(([id, title]) => {
            const saved = usage.packs[id] > 0;
            const bytes = usage.packs[id] || packs[id].files.reduce((sum, file) => sum + file.bytes, 0);
            const downloading = busy?.kind === "download" && busy.id === id;
            return (
              <View key={id} style={[s.row, s.wrap]}>
                <View style={s.packName}>
                  <Text style={s.title}>{title}</Text>
                  <Text style={s.hint}>
                    {downloading ? "Downloading…" : saved ? "Saved · " + size(bytes) : size(bytes)}
                  </Text>
                </View>
                {downloading
                  ? button("Cancel", () => operation.current?.abort(), false, "Cancel download of " + title)
                  : saved
                    ? button("Remove", () => confirmRemoval(id, title), !!busy, "Remove download of " + title)
                    : button("Download", () => void run({ kind: "download", id }), !!busy || prefs.dataSaver, "Download " + title)}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

const buildStyles = ({ colors }: AppPalette) =>
  StyleSheet.create({
    copy: { flex: 1 },
    packName: { flexBasis: 115, flexGrow: 1 },
    title: { color: colors.text, fontSize: 14, fontWeight: "700" },
    hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
    note: { color: colors.muted, fontSize: 13, marginTop: 9, lineHeight: 18 },
    label: { color: colors.muted, fontWeight: "700", fontSize: 11, letterSpacing: 1, marginTop: 22, marginBottom: 9 },
    options: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    quality: {
      flexGrow: 1, flexBasis: "45%", minHeight: 44, padding: 8, flexDirection: "row", flexWrap: "wrap",
      justifyContent: "center", alignItems: "center", gap: 4, borderRadius: 12, backgroundColor: colors.raised,
    },
    selected: { backgroundColor: colors.accent },
    action: {
      minHeight: 44, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12,
      alignItems: "center", justifyContent: "center", backgroundColor: colors.tint,
    },
    actionText: { color: colors.accent, fontSize: 13, fontWeight: "700" },
    dim: { opacity: 0.55 },
    row: {
      flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
    },
    wrap: { flexWrap: "wrap" },
    summary: { backgroundColor: colors.background, borderRadius: 14, padding: 12, gap: 9 },
    line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    track: { height: 7, borderRadius: 4, backgroundColor: colors.raised, overflow: "hidden" },
    fill: { height: "100%", backgroundColor: colors.accent },
  });
