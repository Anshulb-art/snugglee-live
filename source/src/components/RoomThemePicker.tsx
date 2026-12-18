import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Check, ChevronRight, ImagePlus, X, Eye, LayoutGrid } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROOM_THEME_CHOICES, getBuiltinThemeFromUrl, getRoomThemeKey, getRoomStyle, roomStyles, type RoomStyle } from "../room/roomThemes";
import { RoomThemePreview } from "./RoomThemePreview";

const categories = ["All", ...roomStyles] as const;
export function RoomThemePicker({
  value,
  onChange,
  backgroundUrl,
  disabled = false,
  savedPhoto = false,
  onCustom,
  roomId,
  hostId,
}: {
  roomId?: string;
  hostId?: string;
  value: string;
  onChange: (key: string) => void | Promise<void>;
  backgroundUrl?: string | null;
  disabled?: boolean;
  savedPhoto?: boolean;
  onCustom?: () => void | boolean | Promise<void | boolean>;
}) {
  const insets = useSafeAreaInsets(),
    { width, height, fontScale } = useWindowDimensions();
  const committed = getRoomThemeKey(value, backgroundUrl);
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState(committed);
  const [picked, setPicked] = useState(false);
  const [filter, setFilter] = useState<RoomStyle | "All">("All"),
    [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const current = ROOM_THEME_CHOICES.find((t) => t.key === committed)!;
  const selected = ROOM_THEME_CHOICES.find((t) => t.key === draft)!;
  const custom = savedPhoto || (!!backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl));
  const themes = filter === "All" ? ROOM_THEME_CHOICES : ROOM_THEME_CHOICES.filter((t) => getRoomStyle(t.key) === filter);
  const columns = width >= 640 && fontScale < 1.4 ? 3 : fontScale >= 1.55 || width < 310 ? 1 : 2;
  const small = height < 580 || fontScale >= 1.5;
  const close = () => {
    if (!pending.current) {
      setOpen(false);
      setError("");
    }
  };
  const show = () => {
    if (!disabled && !pending.current) {
      setFilter("All");
      setDraft(committed);
      setPicked(false);
      setPreview(false);
      setError("");
      setOpen(true);
    }
  };
  const apply = async (photo = false) => {
    if (pending.current || disabled || (photo && !onCustom)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (photo) {
        if ((await onCustom!()) === false) return;
      } else await onChange(draft);
      if (mounted.current) setOpen(false);
    } catch (e: any) {
      if (mounted.current) setError(e?.message || "The background could not be saved. Try again.");
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  // The key underneath a custom photo is not an active theme. Require a
  // deliberate selection before replacing that photo, even if the key matches.
  const visible = (!custom || picked) && themes.some((t) => t.key === draft);
  const isLoft = visible && (draft === "skyloft" || draft === "lantern");
  const activeLoft = isLoft && !custom && committed === draft;
  const sharesLoft = !!roomId && isLoft && !activeLoft;
  const locked = busy || disabled || !visible || activeLoft;
  const applyTitle = !visible ? "Choose a background"
    : activeLoft ? selected.name + " is active"
    : sharesLoft ? "Apply " + selected.name
    : "Use " + selected.name;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose room background"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={({ pressed }) => [s.preview, { opacity: disabled ? 0.5 : pressed ? 0.82 : 1 }]}
      >
        {!savedPhoto && <RoomThemePreview
          themeKey={committed}
          backgroundUrl={backgroundUrl}
          roomId={roomId}
          hostId={hostId}
        />}
        <View style={s.selection}>
          {savedPhoto && <ImagePlus size={22} color="#FFCC9E" />}
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{savedPhoto ? "Keep your saved room photo" : custom ? "Your room photo" : current.name}</Text>
            <Text style={s.muted}>Browse {ROOM_THEME_CHOICES.length} backgrounds</Text>
          </View>
          <ChevronRight size={20} color="#FFCC9E" />
        </View>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (preview && !pending.current) setPreview(false);
          else close();
        }}
      >
        <View style={s.overlay}>
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Cancel background selection"
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityViewIsModal
            style={[
              s.sheet,
              {
                paddingBottom: Math.max(12, insets.bottom),
                height: Math.min(height * 0.95, height - insets.top - 6, 925),
              },
            ]}
          >
            <View style={s.handle} />
            <View style={s.header}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={s.title}>
                  {preview ? selected.name : "Room backgrounds"}
                </Text>
                {!small && (
                  <Text style={s.muted}>
                    {preview
                      ? "Only you can see this preview."
                      : ROOM_THEME_CHOICES.length + " backgrounds · " + roomStyles.length + " collections"}
                  </Text>
                )}
              </View>
              {onCustom && !preview ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose your own room photo"
                  disabled={busy || disabled}
                  onPress={() => void apply(true)}
                  style={s.photo}
                >
                  <ImagePlus size={19} color="#FAE5D9" />
                  {!small && <Text style={s.photoText}>Photo</Text>}
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close background picker"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={close}
                style={s.icon}
              >
                <X color="#F6F1F4" size={22} />
              </Pressable>
            </View>
            {preview ? (
              <View
                testID="room-theme-preview"
                style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8 }}
              >
                <View
                  style={{
                    aspectRatio: 0.49,
                    height: "100%",
                    maxWidth: "100%",
                    borderRadius: 24,
                    overflow: "hidden",
                  }}
                >
                  <RoomThemePreview themeKey={draft} portrait />
                </View>
              </View>
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, flexShrink: 0 }}
                  contentContainerStyle={s.filters}
                >
                  {categories.map((group) => (
                    <Pressable
                      key={group}
                      accessibilityRole="button"
                      accessibilityLabel={group === "All" ? "All themes" : group + " collection"}
                      accessibilityState={{ selected: filter === group, disabled: busy }}
                      disabled={busy}
                      style={s.hit}
                      onPress={() => {
                        if (pending.current) return;
                        setFilter(group);
                        setError("");
                      }}
                    >
                      <View style={[s.tab, filter === group && s.activeTab]}>
                        <Text style={[s.tabLabel, filter === group && s.activeLabel]}>{group}</Text>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
                <FlatList
                  key={filter + "-" + columns}
                  data={open ? themes : []}
                  numColumns={columns}
                  keyExtractor={(item) => item.key}
                  extraData={draft + ":" + busy + ":" + visible}
                  style={{ flex: 1 }}
                  initialNumToRender={6}
                  maxToRenderPerBatch={4}
                  windowSize={3}
                  showsVerticalScrollIndicator={false}
                  columnWrapperStyle={columns > 1 ? { gap: 12 } : undefined}
                  contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
                  renderItem={({ item }) => (
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityLabel={item.name}
                      accessibilityState={{ checked: visible && item.key === draft, disabled: busy }}
                      disabled={busy}
                      onPress={() => {
                        if (!pending.current) {
                          setDraft(item.key);
                          setPicked(true);
                          setError("");
                        }
                      }}
                      style={[s.card, visible && draft === item.key && s.selected]}
                    >
                      <RoomThemePreview themeKey={item.key} compact />
                      {visible && draft === item.key ? (
                        <View style={s.check}>
                          <Check size={16} color="#321F1B" strokeWidth={3} />
                        </View>
                      ) : null}
                      {!custom && item.key === committed ? (
                        <View style={s.current}>
                          <Text style={s.currentInk}>Current</Text>
                        </View>
                      ) : null}
                      <View style={s.legend}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.name}>{item.name}</Text>
                          <Text style={s.muted}>{getRoomStyle(item.key)}</Text>
                        </View>
                        {fontScale < 1.3 ? (
                          <View style={{ flexDirection: "row", marginLeft: 5 }}>
                            {item.swatches.map((color) => (
                              <View key={color} style={[s.swatch, { backgroundColor: color }]} />
                            ))}
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  )}
                />
              </>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            {sharesLoft && (
              <Text style={s.notice}>
                {custom
                  ? "Applying " + selected.name + " uploads the artwork and replaces the room photo for everyone."
                  : "Applying " + selected.name + " uploads the artwork so everyone in the room can see it."}
              </Text>
            )}
            <View style={s.footer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={preview ? "Back to themes" : "Preview room theme"}
                disabled={busy || !visible}
                style={[s.secondary, (!visible || busy) && s.dim]}
                onPress={() => setPreview(!preview)}
              >
                {preview ? <LayoutGrid size={18} color="#FFDEC4" /> : <Eye size={19} color="#FFDEC4" />}
                {width >= 370 && !small && <Text style={s.photoText}>{preview ? "Browse" : "Preview"}</Text>}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Apply room background"
                accessibilityHint={sharesLoft ? "Uploads " + selected.name + " and changes the background for everyone." : undefined}
                accessibilityState={{ disabled: locked }}
                disabled={locked}
                onPress={() => {
                  if (!locked) void apply();
                }}
                style={[s.apply, locked && s.dim]}
              >
                {busy ? (
                  <ActivityIndicator color="#201718" />
                ) : (
                  <Text style={s.applyText}>{applyTitle}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  preview: {
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#FFE7D532",
    backgroundColor: "#1C1C29",
  },
  selection: { padding: 14, flexDirection: "row", alignItems: "center", gap: 10 },
  name: { color: "#FCFAFC", fontSize: 14, fontWeight: "700" },
  muted: { color: "#BBB9CE", fontSize: 12, lineHeight: 17, marginTop: 3 },
  overlay: { flex: 1, backgroundColor: "#020515A6", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    backgroundColor: "#131320",
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    borderWidth: 1,
    borderColor: "#FFFFFF20",
    paddingHorizontal: 15,
    width: "100%",
    maxWidth: 720,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#FFFFFF35",
    alignSelf: "center",
    marginVertical: 10,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 4, paddingBottom: 5 },
  title: { color: "#FFF9F2", fontSize: 22, fontWeight: "700", letterSpacing: -0.6 },
  icon: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  photo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
    minHeight: 44,
    gap: 6,
    paddingHorizontal: 7,
  },
  photoText: { fontSize: 13, fontWeight: "600", color: "#FFDEC4" },
  filters: { gap: 8, alignItems: "center", paddingTop: 3, paddingBottom: 12 },
  hit: { minHeight: 44, justifyContent: "center" },
  tab: { borderRadius: 22, paddingHorizontal: 15, paddingVertical: 9, backgroundColor: "#252535" },
  activeTab: { backgroundColor: "#FFE0C6" },
  tabLabel: { fontSize: 13, color: "#DFDCEF", fontWeight: "600" },
  activeLabel: { color: "#281B1F" },
  card: {
    flex: 1,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#2C2B3C",
    backgroundColor: "#212130",
  },
  selected: { borderColor: "#FFD1A5", backgroundColor: "#38292D" },
  legend: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 11 },
  swatch: {
    height: 12,
    width: 12,
    borderRadius: 6,
    borderColor: "#FFFFFF5C",
    borderWidth: 1,
    marginLeft: -3,
  },
  check: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 25,
    height: 25,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFD1A5",
  },
  current: {
    position: "absolute",
    top: 9,
    left: 8,
    borderRadius: 10,
    backgroundColor: "#0D0D1DDC",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  currentInk: { fontSize: 10, fontWeight: "600", color: "white" },
  footer: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#FFFFFF22",
    paddingTop: 12,
    paddingBottom: 4,
  },
  apply: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: "#FFD1A5",
    alignItems: "center",
    justifyContent: "center",
  },
  applyText: { textAlign: "center", color: "#22141B", fontWeight: "700", fontSize: 15 },
  dim: { opacity: 0.5 },
  secondary: {
    minWidth: 54,
    minHeight: 50,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "#FFE5DC52",
    borderRadius: 16,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { color: "#FFC4BA", fontSize: 13, lineHeight: 19, marginTop: 10 },
  notice: { color: "#EFDBC9", fontSize: 13, lineHeight: 18, marginVertical: 8 },
});
