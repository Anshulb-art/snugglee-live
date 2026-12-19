import { useAppTheme, useAppearanceMode, useThemeStyles, type AppPalette } from "../theme/appearance";
import { AssistMembership } from "../components/AssistMembership";
import { publicError } from "../services/publicError";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  FileText,
  Globe2,
  Languages,
  LifeBuoy,
  MessageCircleMore,
  Palette,
  Shield,
  ShieldCheck,
  Sparkles,
  Type,
} from "lucide-react-native";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { radius, spacing } from "../theme/tokens";
import { safeRNChild } from "../components/SafeRNChild";
import { registerNotifications, unregisterNotifications } from "../services/notifications";
import { Button } from "../components/ScreenKit";
const langs = [
  ["en", "English"],
  ["de", "Deutsch"],
  ["hi", "हिन्दी"],
  ["es", "Español"],
  ["fr", "Français"],
  ["ar", "العربية"],
  ["pt", "Português"],
  ["tr", "Türkçe"],
  ["id", "Bahasa Indonesia"],
  ["ru", "Русский"],
] as const;
const fonts = [
  ["default", "Standard"],
  ["soft", "Soft"],
  ["modern", "Modern"],
  ["royal", "Royal"],
] as const;
const privacyLevels = [
  ["everyone", "Everyone"],
  ["followers", "Followers"],
  ["friends", "Friends"],
] as const;
export function SettingsScreen() {
  const { colors: palette, tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);

  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const [lang, setLang] = useState("en");
  const [font, setFont] = useState("default");
  const [translation, setTranslation] = useState("en");
  const [autoDm, setAutoDm] = useState(false);
  const [translateRooms, setTranslateRooms] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [messagesFrom, setMessagesFrom] = useState("friends");
  const [profileVisibility, setProfileVisibility] = useState("everyone");
  const [friendRequests, setFriendRequests] = useState(true);
  const [online, setOnline] = useState(true);
  const [giftActivity, setGiftActivity] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showCosmetics, setShowCosmetics] = useState(false);
  // Read the download manifest and check local files only when requested.
  const CosmeticSettings = showCosmetics
    ? (require("../cosmetics/CosmeticSettings") as typeof import("../cosmetics/CosmeticSettings")).CosmeticSettings
    : null;
  useEffect(() => {
    (async () => {
      if (!session?.user) return;
      const { data } = await supabase
        .from("user_preferences")
        .select(
          "language_code,name_font_key,translate_room_messages,translation_language_code,auto_translate_direct_messages,media_autoplay,allow_messages_from,allow_friend_requests,show_online_status,show_gift_activity,profile_visibility",
        )
        .eq("user_id", session.user.id)
        .single();
      if (data) {
        setLang(data.language_code);
        setFont(data.name_font_key);
        setTranslateRooms(Boolean(data.translate_room_messages));
        setTranslation(data.translation_language_code || "en");
        setAutoDm(Boolean(data.auto_translate_direct_messages));
        setAutoplay(Boolean(data.media_autoplay));
        setMessagesFrom(data.allow_messages_from || "friends");
        setFriendRequests(data.allow_friend_requests !== false);
        setOnline(data.show_online_status !== false);
        setGiftActivity(data.show_gift_activity !== false);
        setProfileVisibility(data.profile_visibility || "everyone");
      }
      setLoading(false);
    })();
  }, [session?.user?.id]);
  const save = async () => {
    if (!session?.user) return;
    setSaving(true);
    const { error } = await supabase
      .from("user_preferences")
      .update({
        language_code: lang,
        name_font_key: font,
        translate_room_messages: translateRooms,
        translation_language_code: translation,
        auto_translate_direct_messages: autoDm,
        media_autoplay: autoplay,
        allow_messages_from: messagesFrom,
        allow_friend_requests: friendRequests,
        show_online_status: online,
        show_gift_activity: giftActivity,
        profile_visibility: profileVisibility,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", session.user.id);
    setSaving(false);
    if (error) {
      Alert.alert("Settings not saved", publicError(error.message));
      return;
    }
    nav.goBack();
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{
        paddingTop: insets.top + 10,
        paddingBottom: insets.bottom + 40,
        paddingHorizontal: spacing.md,
      }}
    >
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => nav.goBack()}
          style={styles.back}
        >
          <ChevronLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Settings & privacy</Text>
        <Pressable
          accessibilityRole="button"
          disabled={saving || loading}
          onPress={save}
          style={[styles.save, (saving || loading) && { opacity: 0.55 }]}
        >
          {safeRNChild(
            saving ? (
              <ActivityIndicator size="small" color={palette.onAccent} />
            ) : (
              <Text style={styles.saveText}>Save</Text>
            ),
          )}
        </Pressable>
      </View>
      <Text style={styles.intro}>
        Appearance changes instantly on this phone. Tap Save for your account settings.
      </Text>
      <AppearanceSection />
      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Graphics & storage"
          accessibilityState={{ expanded: showCosmetics }}
          onPress={() => setShowCosmetics((open) => !open)}
          style={styles.storageHeader}
        >
          <HardDrive size={20} color={palette.accent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Graphics &amp; storage</Text>
            <Text style={styles.toggleSub}>Effects, data usage and downloads</Text>
          </View>
          {showCosmetics ? (
            <ChevronDown size={20} color={colors.text2} />
          ) : (
            <ChevronRight size={20} color={colors.text2} />
          )}
        </Pressable>
        {CosmeticSettings && <CosmeticSettings />}
      </View>
      {loading ? (
        <ActivityIndicator accessibilityLabel="Loading account settings" color={colors.primary2} />
      ) : (
        <>
          <Section icon={<MessageCircleMore size={18} color={colors.primary2} />} title="Messaging">
            {session?.user.id && <AssistMembership uid={session.user.id} />}
            <Toggle
              title="Autoplay message media"
              sub="Off is safer for data usage and privacy"
              value={autoplay}
              onChange={setAutoplay}
            />
            <Text style={styles.miniLabel}>WHO CAN MESSAGE ME</Text>
            <View style={styles.inline}>
              {safeRNChild(
                [
                  ["everyone", "Everyone"],
                  ["friends", "Friends"],
                  ["nobody", "Nobody"],
                ].map(([key, name]) => (
                  <SmallChoice
                    key={key}
                    selected={messagesFrom === key}
                    onPress={() => setMessagesFrom(key)}
                    label={name}
                  />
                )),
              )}
            </View>
          </Section>
          <Section icon={<Globe2 size={18} color={colors.cyan} />} title="Preferred language">
            <Text style={styles.noteTop}>
              This version uses English menus. Your language preference is saved for future localization.
            </Text>
            <View style={styles.options}>
              {safeRNChild(
                langs.map(([key, name]) => (
                  <Option key={key} selected={lang === key} onPress={() => setLang(key)} title={name} />
                )),
              )}
            </View>
          </Section>
          <Section icon={<Languages size={18} color={colors.gold} />} title="Translation">
            <Text style={styles.noteTop}>
              Choose a target language for room and direct-message translation. Arabic and Bahasa Indonesia
              are included for global accessibility.
            </Text>
            <View style={styles.options}>
              {safeRNChild(
                langs.map(([key, name]) => (
                  <Option
                    key={key}
                    selected={translation === key}
                    onPress={() => setTranslation(key)}
                    title={name}
                  />
                )),
              )}
            </View>
            <Toggle
              title="Auto-translate direct messages"
              sub="Use cached/server translations when available"
              value={autoDm}
              onChange={setAutoDm}
            />
            <Toggle
              title="Translate room messages"
              sub="Show translated room-chat text when available"
              value={translateRooms}
              onChange={setTranslateRooms}
            />
          </Section>
          <Section icon={<Shield size={18} color={colors.green} />} title="Privacy">
            <Text style={styles.miniLabel}>PROFILE VISIBILITY</Text>
            <View style={styles.inline}>
              {safeRNChild(
                privacyLevels.map(([key, name]) => (
                  <SmallChoice
                    key={key}
                    selected={profileVisibility === key}
                    onPress={() => setProfileVisibility(key)}
                    label={name}
                  />
                )),
              )}
            </View>
            <Toggle
              title="Allow friend requests"
              sub="Let other people send requests"
              value={friendRequests}
              onChange={setFriendRequests}
            />
            <Toggle
              title="Show online status"
              sub="People allowed by privacy rules can see when you are active"
              value={online}
              onChange={setOnline}
            />
            <Toggle
              title="Show gift activity"
              sub="Display eligible gift activity on your profile"
              value={giftActivity}
              onChange={setGiftActivity}
            />
          </Section>
          <Section icon={<Sparkles size={18} color={colors.gold} />} title="Notifications & account">
            <Button
              title="Enable phone notifications"
              onPress={() =>
                void registerNotifications(session!.user.id, true)
                  .then(() => Alert.alert("Notifications enabled"))
                  .catch((e) => Alert.alert("Notifications", e.message))
              }
            />
            <Button
              title="Disable notifications on this phone"
              onPress={() =>
                void unregisterNotifications(session!.user.id, true)
                  .then(() => Alert.alert("Notifications disabled"))
                  .catch((e) => Alert.alert("Notifications", e.message))
              }
            />
            <Button
              title="Switch Google account"
              onPress={() =>
                Alert.alert("Switch account?", "You can use up to three accounts on this device.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Sign out",
                    onPress: () => void signOut().catch((e) => Alert.alert("Sign out", e.message)),
                  },
                ])
              }
            />
            <Button title="Contact support" onPress={() => (nav as any).navigate("Support")} />
            <Button title="Delete account" danger onPress={() => (nav as any).navigate("DeleteAccount")} />
          </Section>
          <Section icon={<LifeBuoy size={18} color={colors.cyan} />} title="Help, safety & legal">
            <LegalLink
              icon={<LifeBuoy size={18} color={colors.primary2} />}
              title="Help & Support"
              sub="FAQs, room help, wallet help and contact support"
              onPress={() => (nav as any).navigate("HelpCenter")}
            />
            <LegalLink
              icon={<ShieldCheck size={18} color={colors.green} />}
              title="Community Guidelines"
              sub="Rules for rooms, messages, Moments and profiles"
              onPress={() => (nav as any).navigate("CommunityGuidelines")}
            />
            <LegalLink
              icon={<BookOpen size={18} color={colors.cyan} />}
              title="Privacy Policy"
              sub="Data, privacy controls and safety records"
              onPress={() => (nav as any).navigate("Privacy")}
            />
            <LegalLink
              icon={<FileText size={18} color={colors.gold} />}
              title="Terms of Service"
              sub="Accounts, digital items and platform rules"
              onPress={() => (nav as any).navigate("Terms")}
            />
          </Section>
          <Section icon={<Type size={18} color={colors.gold} />} title="Name style">
            <View style={styles.options}>
              {safeRNChild(
                fonts.map(([key, name]) => (
                  <Option key={key} selected={font === key} onPress={() => setFont(key)} title={name} />
                )),
              )}
            </View>
            <Text style={styles.note}>
              Premium name styles can be unlocked through VIP, levels and cosmetics while keeping usernames
              readable.
            </Text>
          </Section>
        </>
      )}
    </ScrollView>
  );
}
const choices = [
  ["system", "Follow phone"],
  ["dark", "Black"],
  ["light", "White"],
] as const;
function AppearanceSection() {
  const styles = useThemeStyles(buildStyles);

  const { mode, setMode, failed } = useAppearanceMode();
  const { colors: palette } = useAppTheme();
  return (
    <Section icon={<Palette size={20} color={palette.accent} />} title="Appearance">
      <View style={styles.appearance} accessibilityRole="radiogroup" accessibilityLabel="App appearance">
        {choices.map(([key, title]) => {
          const active = mode === key;
          const preview = key === "system" ? undefined : key === "dark";
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={title}
              aria-checked={active}
              accessibilityState={{ checked: active }}
              onPress={() => setMode(key)}
              style={({ pressed }) => [styles.choice, active && styles.choiceOn, pressed && { opacity: 0.7 }]}
            >
              <View
                style={styles.thumbnail}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
              >
                {[preview ?? false, preview ?? true].map((black, i) => (
                  <View
                    key={i}
                    style={[
                      styles.half,
                      {
                        paddingLeft: i === 0 ? 6 : 0,
                        paddingRight: i ? 6 : 0,
                        backgroundColor: black ? "#101116" : "#FFFFFF",
                      },
                    ]}
                  >
                    <View
                      style={{ width: "100%", height: 3, backgroundColor: black ? "#E8E7F5" : "#36333C" }}
                    />
                    <View
                      style={{
                        width: "100%",
                        height: 10,
                        marginVertical: 5,
                        backgroundColor: black ? "#434353" : "#E3E1EC",
                      }}
                    />
                    <View style={{ width: "100%", height: 4, backgroundColor: "#FF876F" }} />
                  </View>
                ))}
              </View>
              <Text style={styles.choiceName}>{title}</Text>
              <View style={[styles.radio, active && styles.radioOn]}>
                {active && <Check size={14} color={palette.onAccent} strokeWidth={3} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      {failed && (
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          Couldn’t save appearance on this phone. Tap a choice to try again.
        </Text>
      )}
    </Section>
  );
}
function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  const styles = useThemeStyles(buildStyles);
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        {safeRNChild(icon)}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {safeRNChild(children)}
    </View>
  );
}
function Option({
  selected,
  onPress,
  title,
  subtitle,
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  subtitle?: string;
}) {
  const { colors: palette, tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.optionOn]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionTitle, selected && { color: colors.text }]}>{title}</Text>
        {safeRNChild(subtitle ? <Text style={styles.optionSub}>{subtitle}</Text> : null)}
      </View>
      <View style={[styles.radio, selected && styles.radioOn]}>
        {safeRNChild(selected ? <Check size={12} color={palette.onAccent} strokeWidth={3} /> : null)}
      </View>
    </Pressable>
  );
}
function Toggle({
  title,
  sub,
  value,
  onChange,
}: {
  title: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const styles = useThemeStyles(buildStyles);
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleSub}>{sub}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: "#30343B", true: "#6B5B83" }}
        thumbColor={value ? "#E5DCF4" : "#AAA"}
      />
    </View>
  );
}
function SmallChoice({
  selected,
  onPress,
  label,
}: {
  selected: boolean;
  onPress: () => void;
  label: string;
}) {
  const { colors: palette } = useAppTheme();
  const styles = useThemeStyles(buildStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.small, selected && styles.smallOn]}
    >
      <Text style={[styles.smallText, selected && { color: palette.onAccent }]}>{label}</Text>
    </Pressable>
  );
}
function LegalLink({
  icon,
  title,
  sub,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  sub: string;
  onPress: () => void;
}) {
  const { tokens: colors } = useAppTheme();
  const styles = useThemeStyles(buildStyles);
  return (
    <Pressable onPress={onPress} style={styles.legalLink}>
      <View style={styles.legalIcon}>{safeRNChild(icon)}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.legalTitle}>{title}</Text>
        <Text style={styles.legalSub}>{sub}</Text>
      </View>
      <ChevronRight size={17} color={colors.text3} />
    </Pressable>
  );
}
const buildStyles = ({ colors: palette, tokens: colors }: AppPalette) =>
  StyleSheet.create({
    appearance: { flexDirection: "row", gap: 7 },
    choice: {
      flex: 1,
      minWidth: 0,
      gap: 8,
      borderRadius: 17,
      paddingHorizontal: 3,
      paddingVertical: 13,
      alignItems: "center",
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    choiceOn: { backgroundColor: palette.tint, borderColor: palette.accent },
    thumbnail: {
      width: 50,
      flexDirection: "row",
      borderRadius: 9,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.border,
    },
    half: { flex: 1, paddingVertical: 9 },
    choiceName: { fontWeight: "600", fontSize: 13, textAlign: "center", flexGrow: 1, color: colors.text },
    loader: { flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
    root: { flex: 1, backgroundColor: colors.bg },
    top: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    back: {
      width: 44,
      height: 44,
      borderRadius: 20,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: { flexShrink: 1, marginHorizontal: 5, color: colors.text, fontWeight: "700", fontSize: 18 },
    save: {
      height: 44,
      minWidth: 60,
      borderRadius: 19,
      backgroundColor: palette.accent,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 13,
    },
    saveText: { color: palette.onAccent, fontWeight: "700" },
    intro: { color: colors.text2, lineHeight: 19, fontSize: 12, marginTop: 12, marginBottom: 8 },
    section: {
      marginTop: 18,
      padding: 15,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
    storageHeader: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
    sectionTitle: { color: colors.text, fontWeight: "700", fontSize: 17 },
    options: { gap: 7 },
    option: {
      minHeight: 54,
      borderRadius: 14,
      backgroundColor: colors.bgElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 13,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
    },
    optionOn: { borderColor: palette.accent, backgroundColor: palette.tint },
    optionTitle: { color: colors.text2, fontWeight: "800", fontSize: 12 },
    optionSub: { color: colors.text3, fontSize: 12, marginTop: 2 },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    radioOn: { backgroundColor: palette.accent, borderColor: palette.accent },
    note: { color: colors.text3, fontSize: 13, lineHeight: 18, marginTop: 10 },
    noteTop: { color: colors.text3, fontSize: 13, lineHeight: 18, marginBottom: 10 },
    toggle: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: colors.borderSoft,
      marginTop: 9,
      paddingTop: 9,
    },
    toggleTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
    toggleSub: { color: colors.text3, fontSize: 12, lineHeight: 17, marginTop: 3 },
    miniLabel: {
      color: colors.text3,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 1,
      marginTop: 13,
      marginBottom: 8,
    },
    inline: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    small: {
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 11,
      backgroundColor: colors.bgElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    smallOn: { backgroundColor: palette.accent, borderColor: palette.accent },
    smallText: { color: colors.text2, fontSize: 13, fontWeight: "800" },
    legalLink: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderTopWidth: 1,
      borderTopColor: colors.borderSoft,
      paddingVertical: 9,
    },
    legalIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: colors.bgElevated,
      alignItems: "center",
      justifyContent: "center",
    },
    legalTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
    legalSub: { color: colors.text3, fontSize: 12, lineHeight: 17, marginTop: 3 },
  });
