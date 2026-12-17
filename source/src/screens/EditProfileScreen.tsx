import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Camera, Check, ImagePlus, UserRound, X } from "lucide-react-native";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { supabase } from "../services/supabase";
import { profileImageBytes } from "../services/profileImageBytes";
import { useAuth } from "../context/AuthContext";
import { Avatar } from "../components/Avatar";
import { ProfileCover } from "../components/ProfileCover";
import { radius, spacing } from "../theme/tokens";
import { safeRNChild } from "../components/SafeRNChild";
function cleanUsername(v: string) {
  return v
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "")
    .slice(0, 24);
}
const COUNTRIES = [
  ["DE", "Germany"],
  ["IN", "India"],
  ["PH", "Philippines"],
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["CA", "Canada"],
  ["AU", "Australia"],
  ["AE", "United Arab Emirates"],
  ["SA", "Saudi Arabia"],
  ["ID", "Indonesia"],
  ["PK", "Pakistan"],
  ["BD", "Bangladesh"],
  ["NP", "Nepal"],
  ["TR", "Türkiye"],
  ["FR", "France"],
  ["ES", "Spain"],
  ["IT", "Italy"],
  ["BR", "Brazil"],
  ["MX", "Mexico"],
  ["NG", "Nigeria"],
  ["ZA", "South Africa"],
];
const GENDERS = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["non_binary", "Non-binary"],
  ["self_described", "Self-described"],
  ["prefer_not_to_say", "Prefer not to say"],
];
export function EditProfileScreen() {
  const { tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);

  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { session, profile, refreshAccount, updateProfilePhotos } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [country, setCountry] = useState(profile?.country_code ?? "");
  const [languages, setLanguages] = useState(
    (profile?.languages ?? []).join(", "),
  );
  const [gender, setGender] = useState(profile?.gender ?? "prefer_not_to_say");
  const [showGender, setShowGender] = useState(
    profile?.show_gender !== false && profile?.gender !== "prefer_not_to_say",
  );
  const [picker, setPicker] = useState<"country" | "gender" | null>(null);
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? null);
  const [cover, setCover] = useState(profile?.cover_url ?? null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);
  const uploadLock = useRef(false);
  const [photoNotice, setPhotoNotice] = useState("");
  const [error, setError] = useState("");
  const usernameOk = useMemo(
    () => /^[a-z0-9_.]{3,24}$/.test(username),
    [username],
  );
  const upload = async (kind: "avatar" | "cover") => {
    if (uploadLock.current || saving) return;
    if (!session?.user) {
      Alert.alert("Sign in required", "Sign in again to change your photos.");
      return;
    }
    uploadLock.current = true;
    setUploading(kind);
    setPhotoNotice("");
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: kind === "avatar",
        aspect: [1, 1],
        quality: 0.75,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const { data, ext, contentType } = profileImageBytes(
        res.assets[0].base64,
        kind,
      );
      const bucket = kind === "avatar" ? "avatars" : "covers";
      const path = `${session.user.id}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      const { error: e } = await supabase.storage
        .from(bucket)
        .upload(path, data, {
          contentType,
          upsert: false,
          cacheControl: "3600",
        });
      if (e) throw e;
      const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
      const url = pub.publicUrl;
      // Verify the public object through the phone's actual image decoder.
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () =>
            reject(
              new Error(
                "The uploaded photo could not be opened. Your previous photo has been kept.",
              ),
            ),
          15000,
        );
        Image.getSize(
          url,
          (width, height) => {
            clearTimeout(timeout);
            if (width > 0 && height > 0) resolve();
            else
              reject(
                new Error(
                  "The uploaded image is empty. Your previous photo has been kept.",
                ),
              );
          },
          () => {
            clearTimeout(timeout);
            reject(
              new Error(
                "The uploaded photo is not readable. Your previous photo has been kept.",
              ),
            );
          },
        );
      });
      const field = kind === "avatar" ? "avatar_url" : "cover_url";
      const { data: saved, error: saveError } = await supabase
        .from("profiles")
        .update({ [field]: url })
        .eq("id", session.user.id)
        .select("id,avatar_url,cover_url")
        .single();
      if (saveError) throw saveError;
      if (!saved || saved[field] !== url)
        throw new Error(
          "The server did not save your photo. Please try again.",
        );
      updateProfilePhotos(session.user.id, saved);
      if (kind === "avatar") setAvatar(url);
      else setCover(url);
      setPhotoNotice("Photo saved.");
    } catch (e: any) {
      Alert.alert(
        "Photo could not be saved",
        e?.message || "Please try again.",
      );
    } finally {
      uploadLock.current = false;
      setUploading(null);
    }
  };
  const save = async () => {
    if (uploadLock.current || saving) return;
    if (!session?.user || !profile) return;
    if (name.trim().length < 2) {
      setError("Display name must contain at least 2 characters.");
      return;
    }
    if (!usernameOk) {
      setError(
        "Username must be 3–24 characters using letters, numbers, _ or .",
      );
      return;
    }
    setSaving(true);
    setError("");
    const payload = {
      display_name: name.trim().slice(0, 40),
      username: cleanUsername(username),
      bio: bio.trim().slice(0, 240) || null,
      country_code: country || null,
      languages: languages
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 8),
      gender,
      show_gender: gender === "prefer_not_to_say" ? false : showGender,
    };
    try {
      const { error: e } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", session.user.id)
        .select("id")
        .single();
      if (e) {
        setSaving(false);
        setError(
          e.code === "23505" ? "That username is already taken." : e.message,
        );
        return;
      }
      await refreshAccount();
      setSaving(false);
      nav.goBack();
    } catch (e: any) {
      setError(e?.message || "Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };
  if (!profile) return null;
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.top}>
          <Pressable
            onPress={() => nav.goBack()}
            disabled={saving || !!uploading}
            style={styles.iconBtn}
          >
            <X size={21} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>Edit profile</Text>
          <Pressable
            onPress={save}
            disabled={saving || !!uploading}
            style={styles.saveBtn}
          >
            {safeRNChild(
              saving ? (
                <ActivityIndicator size="small" color="#151515" />
              ) : (
                <>
                  <Check size={17} color="#151515" />
                  <Text style={styles.saveText}>Save</Text>
                </>
              ),
            )}
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change cover photo"
          disabled={saving || !!uploading}
          onPress={() => upload("cover")}
          style={styles.cover}
        >
          <ProfileCover uri={cover} />
          <View style={styles.coverShade} />
          <View style={styles.coverAction}>
            <ImagePlus size={16} color="#fff" />
            <Text style={styles.coverActionText}>
              {uploading === "cover" ? "Uploading…" : "Change cover"}
            </Text>
          </View>
        </Pressable>
        <View style={styles.avatarWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            disabled={saving || !!uploading}
            onPress={() => upload("avatar")}
          >
            <Avatar
              name={name || profile.display_name}
              uri={avatar}
              size={94}
              verified={false}
              role={profile.role}
            />
            <View style={styles.camera}>
              {uploading === "avatar" ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Camera size={15} color="#fff" />
              )}
            </View>
          </Pressable>
        </View>
        <Text style={styles.identity}>
          ID {profile.public_id} ·{" "}
          {profile.role.replace("_", " ").toUpperCase()}
        </Text>
        {photoNotice ? (
          <Text accessibilityLiveRegion="polite" style={styles.security}>
            {photoNotice}
          </Text>
        ) : null}
        <Section title="Public identity">
          <Label text="Display name" />
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={40}
            placeholder="Display name"
            placeholderTextColor={colors.text3}
            style={styles.input}
          />
          <View style={styles.rowLabel}>
            <Label text="Username" />
            <Text
              style={[styles.helper, usernameOk && { color: colors.green }]}
            >
              {username.length}/24
            </Text>
          </View>
          <View style={styles.usernameRow}>
            <Text style={styles.at}>@</Text>
            <TextInput
              value={username}
              onChangeText={(v) => setUsername(cleanUsername(v))}
              autoCapitalize="none"
              maxLength={24}
              placeholder="username"
              placeholderTextColor={colors.text3}
              style={styles.usernameInput}
            />
          </View>
          <View style={styles.rowLabel}>
            <Label text="Bio" />
            <Text style={styles.helper}>{bio.length}/240</Text>
          </View>
          <TextInput
            value={bio}
            onChangeText={setBio}
            multiline
            maxLength={240}
            textAlignVertical="top"
            placeholder="Tell people a little about you…"
            placeholderTextColor={colors.text3}
            style={[styles.input, styles.bio]}
          />
        </Section>
        <Section title="Global profile">
          <Label text="Country" />
          <SelectButton
            label={
              COUNTRIES.find((x) => x[0] === country)?.[1] || "Select country"
            }
            onPress={() => setPicker("country")}
          />
          <Label text="Gender" />
          <SelectButton
            label={GENDERS.find((x) => x[0] === gender)?.[1] || "Select gender"}
            onPress={() => setPicker("gender")}
          />
          {gender !== "prefer_not_to_say" ? (
            <Pressable
              onPress={() => setShowGender((v) => !v)}
              style={styles.visibility}
            >
              <View style={[styles.check, showGender && styles.checkOn]}>
                {showGender ? (
                  <Text style={{ color: "#fff", fontWeight: "900" }}>✓</Text>
                ) : null}
              </View>
              <Text style={styles.visibilityText}>
                Show gender on my public profile
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.note}>Your gender will not be displayed.</Text>
          )}
          <Label text="Languages" />
          <TextInput
            value={languages}
            onChangeText={setLanguages}
            placeholder="English, German, Hindi, Tagalog"
            placeholderTextColor={colors.text3}
            style={styles.input}
          />
          <Text style={styles.note}>
            Separate languages with commas. Tagalog and Filipino are supported.
          </Text>
        </Section>
        {safeRNChild(!!error && <Text style={styles.error}>{error}</Text>)}
        <Text style={styles.security}>
          Your role, verified status and Snugglee ID are protected by the server
          and cannot be edited here.
        </Text>
        <Modal
          visible={!!picker}
          transparent
          animationType="fade"
          onRequestClose={() => setPicker(null)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setPicker(null)}
          />
          <View style={styles.picker}>
            <Text style={styles.pickerTitle}>
              {picker === "country" ? "Select country" : "Select gender"}
            </Text>
            <ScrollView>
              {(picker === "country" ? COUNTRIES : GENDERS).map(
                ([value, label]) => (
                  <Pressable
                    key={value}
                    onPress={() => {
                      if (picker === "country") setCountry(value);
                      else setGender(value);
                      setPicker(null);
                    }}
                    style={styles.option}
                  >
                    <Text style={styles.optionText}>{label}</Text>
                    {(picker === "country" ? country : gender) === value ? (
                      <Text style={styles.selected}>✓</Text>
                    ) : null}
                  </Pressable>
                ),
              )}
            </ScrollView>
          </View>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
function Label({ text }: { text: string }) {
  const styles = useThemeStyles(buildStyles);

  return <Text style={styles.label}>{text}</Text>;
}
function SelectButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const styles = useThemeStyles(buildStyles);

  return (
    <Pressable onPress={onPress} style={styles.select}>
      <Text style={styles.selectText}>{label}</Text>
      <Text style={styles.selectArrow}>⌄</Text>
    </Pressable>
  );
}
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const styles = useThemeStyles(buildStyles);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {safeRNChild(children)}
    </View>
  );
}
const buildStyles = ({ tokens: colors }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.md },
  top: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: "900" },
  saveBtn: {
    height: 39,
    borderRadius: 20,
    paddingHorizontal: 13,
    backgroundColor: colors.goldSoft,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  saveText: { fontWeight: "900", color: "#151515" },
  cover: {
    height: 176,
    borderRadius: radius.xl,
    overflow: "hidden",
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  coverShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,.22)",
  },
  coverAction: {
    position: "absolute",
    right: 12,
    bottom: 12,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "rgba(10,11,14,.75)",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  coverActionText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  avatarWrap: { alignItems: "center", marginTop: -55 },
  camera: {
    position: "absolute",
    right: 0,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.bg,
  },
  identity: {
    color: colors.goldSoft,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.7,
    marginTop: 9,
  },
  section: {
    marginTop: 22,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 15,
    marginBottom: 14,
  },
  label: {
    color: colors.text2,
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 7,
  },
  rowLabel: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  helper: { color: colors.text3, fontSize: 10 },
  input: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: 14,
    fontSize: 14,
    marginBottom: 14,
  },
  bio: { height: 100, paddingTop: 13 },
  usernameRow: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  at: { color: colors.text3, fontSize: 16, fontWeight: "900" },
  usernameInput: { flex: 1, color: colors.text, fontSize: 14, marginLeft: 3 },
  note: { color: colors.text3, fontSize: 10, lineHeight: 15, marginTop: -5 },
  error: {
    color: colors.red,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 16,
  },
  security: {
    color: colors.text3,
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    paddingHorizontal: 20,
    marginTop: 18,
  },
  select: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  selectText: { flex: 1, color: colors.text, fontSize: 14 },
  selectArrow: { color: colors.text3, fontSize: 20 },
  visibility: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 18,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  visibilityText: { color: colors.text2, fontSize: 12 },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,.65)",
  },
  picker: {
    position: "absolute",
    left: 18,
    right: 18,
    top: "15%",
    bottom: "12%",
    borderRadius: 22,
    backgroundColor: colors.surface,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.text,
    marginBottom: 10,
  },
  option: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  optionText: { flex: 1, color: colors.text, fontSize: 14 },
  selected: { color: colors.primary2, fontSize: 18, fontWeight: "900" },
});
