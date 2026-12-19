import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { X, LockKeyhole, Check, ImagePlus } from "lucide-react-native";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { profileImageBytes } from "../services/profileImageBytes";
import {
  DECORATION_DETAILS,
  DECORATION_LABELS,
  Decoration,
  DecorationOwnership,
  updateDecoration,
} from "../services/memberDecorations";
import { DecorationPreview } from "./MemberDecorationArt";
import { TIER_COLORS } from "./TierEmblem";
export type DecorationPicker = {
  catalog: Decoration[];
  owned: DecorationOwnership[];
  open: (item: Decoration) => void;
  retry: () => void;
  loading: boolean;
  error: string;
};

export function MembershipDecorations({
  children,
  refreshToken = 0,
  kind,
  selected,
  current,
  owner,
  bag = false,
}: {
  kind: "vip" | "aristocracy";
  selected: number;
  current: number;
  owner: boolean;
  bag?: boolean;
  refreshToken?: number;
  children?: (picker: DecorationPicker) => React.ReactNode;
}) {
  const { profile } = useAuth(),
    insets = useSafeAreaInsets();
  const [catalog, setCatalog] = useState<Decoration[]>([]),
    [owned, setOwned] = useState<DecorationOwnership[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<Decoration | null>(null),
    [busy, setBusy] = useState(false),
    [alias, setAlias] = useState(""),
    [accent, setAccent] = useState("#C4AEFF"),
    [imagePath, setImagePath] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const request = useRef(0),
    pending = useRef(false);
  const load = useCallback(async () => {
    const ticket = ++request.current;
    setLoading(true);
    try {
      const [a, b] = await Promise.all([
        supabase
          .from("membership_decorations")
          .select("id,kind,tier,category,name,duration_days")
          .eq("kind", kind)
          .eq("active", true)
          .order("tier"),
        supabase
          .from("user_membership_decorations")
          .select("user_id,decoration_id,equipped,expires_at,settings")
          .eq("user_id", profile?.id || ""),
      ]);
      if (ticket !== request.current) return;
      if (a.error || b.error) throw a.error || b.error;
      setCatalog((a.data || []) as Decoration[]);
      setOwned((b.data || []) as DecorationOwnership[]);
      setError("");
    } catch {
      if (ticket === request.current)
        {
          setCatalog([]);
          setOwned([]);
          setError("Decorations could not load. Tap to retry.");
        }
    } finally {
      if (ticket === request.current) setLoading(false);
    }
  }, [kind, profile?.id]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        request.current++;
      };
    }, [load, refreshToken]),
  );
  const active = (id: string) =>
    owned.find(
      (o) => o.decoration_id === id && Date.parse(o.expires_at) > Date.now(),
    );
  const items = bag
    ? catalog.filter((c) => owned.some((o) => o.decoration_id === c.id))
    : catalog.filter((c) => c.tier === selected);
  function open(c: Decoration) {
    const o = active(c.id);
    if (busy || loading || error || !catalog.some(d => d.id === c.id)) return;
    setPreview(c);
    setAlias(o?.settings?.alias || "");
    setAccent(o?.settings?.accent || TIER_COLORS[c.tier - 1]);
    setImagePath(o?.settings?.image_path || null);
    setNotice("");
  }
  async function act(action: "claim" | "equip" | "unequip" | "customize") {
    if (!preview || pending.current || error || (action === "claim" && !eligible)) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    try {
      await updateDecoration(
        action,
        preview.id,
        action === "customize"
          ? preview.category === "custom_id"
            ? { alias }
            : { accent, image_path: imagePath }
          : {},
      );
      await load();
      setNotice(
        action === "claim"
          ? "Claimed. Choose Equip to use it."
          : action === "unequip"
            ? "Unequipped."
            : "Saved and equipped.",
      );
    } catch (e: any) {
      setNotice(
        e?.message || "Your reward could not be updated. Please try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function upload() {
    if (pending.current || !profile) return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    let path: string | undefined;
    try {
      const pick = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.75,
        base64: true,
      });
      if (pick.canceled || !pick.assets?.[0]) return;
      const { data, ext, contentType } = profileImageBytes(
        pick.assets[0].base64,
        "cover",
      );
      path = `${profile.id}/membership-${Date.now()}.${ext}`;
      const { error: e } = await supabase.storage
        .from("covers")
        .upload(path, data, { contentType, upsert: false });
      if (e) throw e;
      const url = supabase.storage.from("covers").getPublicUrl(path)
        .data.publicUrl;
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(
          () =>
            reject(
              new Error(
                "The image could not be opened. Please choose another.",
              ),
            ),
          15000,
        );
        Image.getSize(
          url,
          () => {
            clearTimeout(t);
            resolve();
          },
          () => {
            clearTimeout(t);
            reject(new Error("Choose a readable image."));
          },
        );
      });
      // Save immediately: closing the editor cannot leave a successful upload unassigned.
      await updateDecoration("customize", preview!.id, {
        accent,
        image_path: path,
      });
      setImagePath(path);
      await load();
      setNotice("Theme image saved and equipped.");
    } catch (e: any) {
      if (path)
        await supabase.storage
          .from("covers")
          .remove([path])
          .catch(() => {});
      setNotice(e?.message || "Upload failed. Your previous theme is kept.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const o = preview ? active(preview.id) : undefined,
    eligible = Boolean(preview && (owner || current >= preview.tier));
  return (
    <View style={children ? undefined : s.section}>
      {children ? children({ catalog, owned, open, loading, error, retry: () => void load() }) : (
        <>
      <Text style={s.eyebrow}>MAKE EVERY DETAIL YOURS</Text>
      <Text style={s.title}>
        {bag
          ? `${kind === "vip" ? "VIP" : "Aristocracy"} signatures`
          : "Signature privileges"}
      </Text>
      <Text style={s.sub}>
        {bag
          ? "Your claimed decorations, with their actual expiry dates."
          : "Preview the tier’s covers, ribbons and personal touches. Earlier tiers remain available from the tier selector."}
      </Text>
      {error ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void load()}
          style={s.retry}
        >
          <Text style={s.error}>{error}</Text>
        </Pressable>
      ) : loading ? (
        <ActivityIndicator color="#CFB3F3" />
      ) : items.length ? (
        <View style={s.grid}>
          {items.map((c) => {
            const own = active(c.id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Preview ${c.name}`}
                key={c.id}
                onPress={() => open(c)}
                style={s.tile}
              >
                <View style={s.tileHead}>
                  <Text style={s.tier}>TIER {c.tier}</Text>
                  {own?.equipped ? (
                    <Check size={14} color="#B6E2BA" />
                  ) : current < c.tier && !owner ? (
                    <LockKeyhole size={14} color="#AF9EC0" />
                  ) : null}
                </View>
                <View style={s.mini}>
                  <DecorationPreview
                    item={c}
                    name={profile?.display_name || "You"}
                    settings={own?.settings}
                  />
                </View>
                <Text style={s.tileTitle}>{DECORATION_LABELS[c.category]}</Text>
                <Text style={s.days}>
                  {own?.expires_at
                    ? `Until ${new Date(own.expires_at).toLocaleDateString()}`
                    : `${c.duration_days} days`}
                </Text>
                <Text style={s.open}>
                  {own?.equipped
                    ? "Equipped"
                    : own
                      ? "Owned · manage"
                      : "Preview & claim"}{" "}
                  →
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={s.sub}>
          {bag
            ? "Claim a signature reward from your membership collection."
            : "More signature privileges unlock at the next tier."}
        </Text>
      )}
        </>
      )}
      <Modal
        visible={!!preview}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!busy) setPreview(null);
        }}
      >
        <View style={s.backdrop}>
          <View
            style={[s.modal, { paddingBottom: Math.max(20, insets.bottom) }]}
          >
            <View style={s.modalHead}>
              <Text style={[s.title, { flex: 1 }]}>
                {preview ? DECORATION_LABELS[preview.category] : ""}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close signature preview"
                disabled={busy}
                onPress={() => setPreview(null)}
                style={s.close}
              >
                <X size={24} color="#F8EDFF" />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {preview ? (
                <>
                  <Text style={s.tier}>
                    {kind === "vip" ? "VIP" : "NOBILITY"} · TIER {preview.tier}
                  </Text>
                  <View style={{ marginVertical: 18 }}>
                    <DecorationPreview
                      item={preview}
                      name={profile?.display_name || "You"}
                      settings={{ alias, accent, image_path: imagePath }}
                    />
                  </View>
                  <Text style={s.description}>
                    {DECORATION_DETAILS[preview.category]}
                  </Text>
                  <Text style={s.sub}>
                    {o
                      ? `Expires ${new Date(o.expires_at).toLocaleString()}`
                      : `${preview.duration_days} days from claim${kind === "vip" ? ", capped by VIP expiry" : ""}. No extra unlock fee.`}
                  </Text>
                  {o && preview.category === "custom_id" ? (
                    <>
                      <Text style={s.label}>CUSTOM ID</Text>
                      <TextInput
                        accessibilityLabel="Custom ID"
                        editable={!busy}
                        value={alias}
                        onChangeText={(v) =>
                          setAlias(v.toLowerCase().replace(/[^a-z0-9]/g, ""))
                        }
                        maxLength={12}
                        autoCapitalize="none"
                        autoCorrect={false}
                        placeholder="yourname"
                        placeholderTextColor="#94829F"
                        style={s.input}
                      />
                    </>
                  ) : null}
                  {o && preview.category === "custom_theme" ? (
                    <>
                      <Text style={s.label}>ACCENT COLOUR</Text>
                      <View style={s.swatches}>
                        {TIER_COLORS.map((color) => (
                          <Pressable
                            key={color}
                            accessibilityRole="radio"
                            accessibilityLabel={color}
                            accessibilityState={{ selected: accent === color }}
                            disabled={busy}
                            onPress={() => setAccent(color)}
                            style={[
                              s.swatch,
                              {
                                backgroundColor: color,
                                borderColor:
                                  accent === color ? "#fff" : "transparent",
                              },
                            ]}
                          />
                        ))}
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void upload()}
                        style={s.outline}
                      >
                        <ImagePlus size={20} color="#DEC6F5" />
                        <Text style={s.buttonText}>Upload theme image</Text>
                      </Pressable>
                      {imagePath ? (
                        <Pressable
                          disabled={busy}
                          onPress={() => setImagePath(null)}
                          style={s.close}
                        >
                          <Text style={s.sub}>Remove image, then save</Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : null}
                  {error ? <Pressable onPress={() => void load()} style={s.retry}><Text style={s.error}>{error}</Text></Pressable> : null}
                  {notice && !error ? (
                    <Text accessibilityLiveRegion="polite" style={s.notice}>
                      {notice}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !!error || (!o && !eligible)}
                    onPress={() =>
                      void act(
                        !o
                          ? "claim"
                          : preview.category === "custom_id" ||
                              preview.category === "custom_theme"
                            ? "customize"
                            : o.equipped
                              ? "unequip"
                              : "equip",
                      )
                    }
                    style={[
                      s.button,
                      (busy || !!error || (!o && !eligible)) && { opacity: 0.45 },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color="#FFF" />
                    ) : (
                      <Text style={s.buttonText}>
                        {!o
                          ? eligible
                            ? "Claim reward"
                            : `Unlocks at tier ${preview.tier}`
                          : preview.category === "custom_id" ||
                              preview.category === "custom_theme"
                            ? "Save & equip"
                            : o.equipped
                              ? "Unequip"
                              : "Equip"}
                      </Text>
                    )}
                  </Pressable>
                  {o?.equipped &&
                  (preview.category === "custom_id" ||
                    preview.category === "custom_theme") ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => void act("unequip")}
                      style={s.close}
                    >
                      <Text style={s.sub}>Unequip</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  section: { marginTop: 26, paddingHorizontal: 20 },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
    color: "#BEA1D8",
  },
  title: { color: "#F9EFFF", fontSize: 22, fontWeight: "800", marginTop: 8 },
  sub: {
    fontSize: 13,
    lineHeight: 20,
    color: "#BEACCB",
    marginTop: 9,
    marginBottom: 14,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "47%",
    flexGrow: 1,
    minWidth: 125,
    borderRadius: 22,
    backgroundColor: "#241B30",
    borderWidth: 1,
    borderColor: "#46314F",
    padding: 12,
    overflow: "hidden",
  },
  tileHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  tier: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#DDC391",
  },
  mini: {
    height: 112,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ scale: 0.66 }],
    marginHorizontal: -25,
  },
  tileTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
    color: "#F1E4F8",
  },
  days: { fontSize: 12, lineHeight: 18, color: "#C8B69B", marginTop: 6 },
  open: { fontSize: 12, color: "#CEB0EE", marginTop: 12, minHeight: 24 },
  retry: { minHeight: 48, padding: 12 },
  error: { fontSize: 14, color: "#FDBBC8" },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "#000B" },
  modal: {
    maxHeight: "92%",
    backgroundColor: "#201729",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
  },
  modalHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  close: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  description: { fontSize: 15, lineHeight: 23, color: "#E7D7F0" },
  label: {
    color: "#C6ACDB",
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 18,
    marginBottom: 10,
  },
  input: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: "#9476AC",
    borderRadius: 14,
    color: "#FFF",
    fontSize: 20,
    padding: 14,
  },
  button: {
    minHeight: 56,
    borderRadius: 17,
    padding: 15,
    backgroundColor: "#714C98",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  buttonText: { fontSize: 15, color: "#FCF5FF", fontWeight: "700" },
  outline: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#9673AD",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: { width: 48, height: 48, borderWidth: 3, borderRadius: 24 },
  notice: { color: "#E7CBF4", fontSize: 14, lineHeight: 21, marginTop: 14 },
});
