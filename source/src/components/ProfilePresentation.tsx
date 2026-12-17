import React from "react";
import {
  Modal,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { X } from "lucide-react-native";
import { Avatar } from "./Avatar";
import { GiftArtwork, resolveGiftArt } from "./GiftArtwork";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const profilePalette = {
  background: "#13191E",
  bg: "#13191E",
  surface: "#1C252C",
  elevated: "#253139",
  surfaceRaised: "#253139",
  text: "#F1EEE7",
  secondary: "#B5C0C4",
  muted: "#B5C0C4",
  subtle: "#91A0A8",
  line: "#314047",
  border: "#314047",
  champagne: "#D6BC89",
  gold: "#D6BC89",
  teal: "#8ECABC",
  danger: "#E5A1A6",
};
// Shared profile components default to the public member screen's dark palette.
export const ProfileTheme = React.createContext({
  surface: profilePalette.surface,
  text: profilePalette.text,
  muted: profilePalette.muted,
  subtle: profilePalette.subtle,
  line: profilePalette.line,
  accent: profilePalette.teal,
});

export function ProfileSection({
  title,
  subtitle,
  accessory,
  children,
}: {
  title: string;
  subtitle?: string;
  accessory?: React.ReactNode;
  children: React.ReactNode;
}) {
  const theme = React.useContext(ProfileTheme);
  return (
    <View style={[s.section, { backgroundColor: theme.surface }]}>
      <View style={s.headingRow}>
        <View style={{ flexGrow: 1, flexBasis: 110 }}>
          <Text accessibilityRole="header" style={[s.heading, { color: theme.text }]}>
            {title}
          </Text>
          {subtitle ? <Text style={[s.subtitle, { color: theme.muted }]}>{subtitle}</Text> : null}
        </View>
        {accessory}
      </View>
      {children}
    </View>
  );
}
export function ProfileStats({
  items,
}: {
  items: { label: string; value: number | string; onPress?: () => void }[];
}) {
  const theme = React.useContext(ProfileTheme);
  return (
    <View style={[s.stats, { borderColor: theme.line }]}>
      {items.map((item) => {
        const body = (
          <>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.statValue, { color: theme.text }]}>
              {typeof item.value === "number"
                ? item.value.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 })
                : item.value}
            </Text>
            <Text style={[s.statLabel, { color: theme.muted }]}>{item.label}</Text>
          </>
        );
        return item.onPress ? (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={`${item.value} ${item.label}`}
            onPress={item.onPress}
            style={s.stat}
          >
            {body}
          </Pressable>
        ) : (
          <View key={item.label} accessible accessibilityLabel={`${item.value} ${item.label}`} style={s.stat}>
            {body}
          </View>
        );
      })}
    </View>
  );
}
export function ProfileCollection({
  title,
  items,
  empty,
  wide = false,
}: {
  title: string;
  items: {
    id: string;
    name: string;
    meta: string;
    art: React.ReactNode;
    onPress?: () => void;
  }[];
  empty: string;
  wide?: boolean;
}) {
  return (
    <View style={s.collection}>
      <View style={s.collectionHeading}>
        <Text style={s.collectionTitle}>{title}</Text>
        <Text style={s.collectionCount}>{items.length}</Text>
      </View>
      {items.length ? (
        <FlatList
          horizontal
          data={items}
          keyExtractor={(item) => item.id}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={3}
          getItemLayout={(_, index) => ({
            length: wide ? 174 : 126,
            offset: index * (wide ? 174 : 126),
            index,
          })}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.collectionRow}
          renderItem={({ item }) => {
            const body = (
              <>
                <View style={[s.collectionArt, wide && { height: 116 }]}>
                  {item.art}
                </View>
                <Text style={s.collectionName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={s.collectionMeta} numberOfLines={2}>
                  {item.meta}
                </Text>
              </>
            );
            return item.onPress ? (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`View ${item.name}`}
                onPress={item.onPress}
                style={[s.collectionItem, wide && { width: 164 }]}
              >
                {body}
              </Pressable>
            ) : (
              <View
                key={item.id}
                style={[s.collectionItem, wide && { width: 164 }]}
              >
                {body}
              </View>
            );
          }}
        />
      ) : (
        <Text style={s.empty}>{empty}</Text>
      )}
    </View>
  );
}
export function ProfileSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={s.modal}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${title}`}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[
            s.sheet,
            {
              paddingBottom: Math.max(insets.bottom, 16),
              marginTop: insets.top + 16,
            },
          ]}
        >
          <View style={s.handle} />
          <View style={s.sheetHeader}>
            <Text accessibilityRole="header" style={[s.heading, { color: profilePalette.text }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Close ${title}`}
              onPress={onClose}
              style={s.close}
            >
              <X size={21} color={profilePalette.secondary} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
export function ProfileGiftWall({
  gifts,
  onGift,
}: {
  gifts: { id: string; name: string; artwork: string; quantity: number }[];
  onGift?: (id: string) => void;
}) {
  const theme = React.useContext(ProfileTheme);
  return (
    <View style={s.giftGrid}>
      {gifts.map((gift) => {
        const content = (
          <>
            <GiftArtwork kind={resolveGiftArt(gift.artwork)} size={66} />
            <Text numberOfLines={1} style={[s.giftName, { color: theme.text }]}>
              {gift.name}
            </Text>
            <Text style={[s.giftQuantity, { color: theme.subtle }]}>
              ×{gift.quantity.toLocaleString()}
            </Text>
          </>
        );
        return onGift ? (
          <Pressable
            key={gift.id}
            accessibilityRole="button"
            accessibilityLabel={`${gift.name}, ${gift.quantity} received`}
            onPress={() => onGift(gift.id)}
            style={s.gift}
          >
            {content}
          </Pressable>
        ) : (
          <View key={gift.id} style={s.gift}>
            {content}
          </View>
        );
      })}
    </View>
  );
}
export function ProfileSupporters({
  people,
  onPerson,
}: {
  people: {
    id: string;
    name: string;
    avatar?: string | null;
    verified?: boolean;
    value: string | number;
  }[];
  onPerson: (id: string) => void;
}) {
  const theme = React.useContext(ProfileTheme);
  return (
    <View style={s.supporters}>
      {people.map((person, index) => (
        <Pressable
          key={person.id}
          accessibilityRole="button"
          accessibilityLabel={`View ${person.name}'s profile`}
          onPress={() => onPerson(person.id)}
          style={s.supporter}
        >
          <View style={s.supporterPortrait}>
            <Avatar
              name={person.name}
              uri={person.avatar}
              verified={person.verified}
              size={48}
            />
            <View style={[s.rank, { borderColor: theme.surface }]}>
              <Text style={s.rankText}>{index + 1}</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={[s.supporterName, { color: theme.text }]}>
            {person.name}
          </Text>
          <Text numberOfLines={1} style={[s.supporterValue, { color: theme.subtle }]}>
            {typeof person.value === "number"
              ? `${person.value.toLocaleString()} coins`
              : person.value}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  giftGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 18 },
  gift: { width: "25%", alignItems: "center", paddingHorizontal: 2 },
  giftName: {
    fontSize: 11,
    marginTop: 6,
    maxWidth: "100%",
  },
  giftQuantity: { fontSize: 12, marginTop: 4 },
  supporters: { flexDirection: "row", gap: 8 },
  supporter: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    paddingTop: 3,
    paddingBottom: 4,
  },
  supporterPortrait: { position: "relative", marginBottom: 9 },
  rank: {
    position: "absolute",
    right: -5,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: profilePalette.champagne,
    borderWidth: 2,
  },
  rankText: { color: "#302819", fontSize: 10, fontWeight: "800" },
  supporterName: {
    fontSize: 12,
    fontWeight: "600",
    maxWidth: "100%",
  },
  supporterValue: {
    fontSize: 11,
    marginTop: 4,
    maxWidth: "100%",
  },

  section: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 20,
    gap: 16,
  },
  headingRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  heading: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  stats: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 18,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  stat: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  statValue: { fontSize: 21, fontWeight: "700" },
  statLabel: { fontSize: 12, textAlign: "center", marginTop: 5 },
  collection: { gap: 10 },
  collectionHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  collectionTitle: {
    color: profilePalette.secondary,
    fontSize: 13,
    fontWeight: "600",
  },
  collectionCount: { color: profilePalette.muted, fontSize: 12 },
  collectionRow: { gap: 10, paddingBottom: 4 },
  collectionItem: {
    width: 116,
    padding: 8,
    borderRadius: 14,
    backgroundColor: "#162027",
  },
  collectionArt: {
    height: 104,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  collectionName: {
    color: profilePalette.text,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    fontWeight: "600",
  },
  collectionMeta: {
    color: profilePalette.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
    textTransform: "capitalize",
  },
  empty: {
    color: profilePalette.muted,
    fontSize: 13,
    lineHeight: 20,
    paddingVertical: 8,
  },
  modal: {
    flex: 1,
    backgroundColor: "rgba(4,8,12,.72)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "88%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: profilePalette.surface,
    borderWidth: 1,
    borderColor: profilePalette.line,
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#52616A",
    alignSelf: "center",
    marginTop: 10,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingLeft: 20,
    paddingRight: 8,
    minHeight: 62,
  },
  close: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
