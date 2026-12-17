import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { styles, type EntranceStyle, readEntranceStyle, saveEntranceStyle } from "./entranceStyle";

/** A choice stays local to the preview until the member explicitly saves it. */
export function usePresentation(owner?: string) {
  const [record, update] = useState<{
    owner: string;
    selected: EntranceStyle;
    saved: EntranceStyle | null;
    status: string;
  }>({ owner: "", selected: "ride", saved: null, status: "" });
  const initial = { owner: owner || "", selected: "ride" as const, saved: null, status: "" };
  const current = record.owner === owner ? record : initial;
  const epoch = useRef(0);
  const lock = useRef(false);
  useEffect(() => {
    lock.current = false;
    const run = ++epoch.current;
    update({ ...initial, status: owner ? "loading" : "" });
    if (owner)
      void readEntranceStyle(owner, 3500).then((value) => {
        if (epoch.current === run) update({ owner, selected: value ?? "ride", saved: value, status: "" });
      });
    return () => {
      ++epoch.current;
    };
  }, [owner]);
  const choose = (selected: EntranceStyle) => {
    if (!owner || lock.current) return;
    ++epoch.current;
    update({ ...current, selected, status: "" });
  };
  const save = async () => {
    if (!owner || lock.current) return;
    lock.current = true;
    const run = ++epoch.current;
    update({ ...current, status: "saving" });
    const ok = await saveEntranceStyle(current.selected);
    if (run !== epoch.current) return;
    lock.current = false;
    update({ ...current, saved: ok ? current.selected : current.saved, status: ok ? "saved" : "error" });
  };
  return { ...current, choose, save };
}

export function EntranceStylePicker({
  choice,
  preview = false,
}: {
  choice: ReturnType<typeof usePresentation>;
  preview?: boolean;
}) {
  const { selected, choose, status, saved } = choice;
  const busy = status === "saving";
  const active = styles.find((x) => x.id === selected)!;
  return (
    <View style={s.wrap}>
      {!preview && <Text style={s.heading}>How you arrive</Text>}
      <View style={s.tabs}>
        {styles.map(({ id, name }) => (
          <Pressable
            key={id}
            disabled={busy}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected === id, disabled: busy }}
            accessibilityLabel={name + " entrance"}
            onPress={() => choose(id)}
            style={[s.tab, selected === id && s.on]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[s.label, selected === id && s.dark]}>
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.body}>{active.detail}</Text>
      {!preview && (
        <View>
          {status === "loading" ? (
            <Text style={s.body}>Checking your entrance style…</Text>
          ) : selected === saved ? (
            <Text accessibilityLiveRegion="polite" style={s.success}>
              {active.name} selected for your entrances
            </Text>
          ) : (
            <Pressable
              disabled={busy}
              accessibilityRole="button"
              onPress={() => void choice.save()}
              style={s.save}
            >
              <Text style={s.action}>{busy ? "Saving…" : "Use " + active.name + " for my entrances"}</Text>
            </Pressable>
          )}
          {status === "error" && (
            <Text accessibilityRole="alert" style={s.error}>
              Couldn’t save your style. You can still preview it here.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { marginVertical: 11, gap: 9 },
  heading: { fontSize: 17, fontWeight: "700", color: "#FFF8EE" },
  tabs: { flexDirection: "row", padding: 4, borderRadius: 17, backgroundColor: "#0C151B", gap: 3 },
  tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 13 },
  on: { backgroundColor: "#F1D4A1" },
  label: { color: "#DFEAEA", fontWeight: "700", fontSize: 13, textAlign: "center" },
  dark: { color: "#301D10" },
  body: { color: "#C1CDCF", fontSize: 13, lineHeight: 19 },
  save: {
    borderWidth: 1,
    borderColor: "#536D68",
    borderRadius: 15,
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
  },
  action: { color: "#ACE5D0", fontWeight: "700", fontSize: 14 },
  success: { color: "#ACE5D0", fontSize: 13 },
  error: { marginTop: 8, color: "#FFBDAD", fontSize: 13, lineHeight: 19 },
});
