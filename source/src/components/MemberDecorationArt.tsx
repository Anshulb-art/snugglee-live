import React, { useId, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from "react-native-svg";
import {
  Decoration,
  DecorationOwnership,
  decorationImage,
} from "../services/memberDecorations";
import { TierEmblem, TIER_COLORS } from "./TierEmblem";

export function DecorationBorder({ tier = 1 }: { tier?: number }) {
  const id = useId().replace(/:/g, ""),
    tone = TIER_COLORS[Math.max(0, Math.min(7, tier - 1))];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 320 180"
        preserveAspectRatio="none"
      >
        <Defs>
          <SvgGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFF0B9" />
            <Stop offset=".35" stopColor={tone} />
            <Stop offset=".7" stopColor="#957338" />
            <Stop offset="1" stopColor="#FFF6CE" />
          </SvgGradient>
        </Defs>
        <Path
          d="M42 8H278Q312 8 312 42V138Q312 172 278 172H42Q8 172 8 138V42Q8 8 42 8Z"
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={tier >= 6 ? 3 : 2}
        />
        <Path
          d="M12 58Q32 45 22 22Q45 32 58 12M262 12Q275 32 298 22Q288 45 308 58M12 122Q32 135 22 158Q45 148 58 168M262 168Q275 148 298 158Q288 135 308 122M138 8L150 18L160 9L170 18L182 8M138 172L150 162L160 171L170 162L182 172"
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="2"
        />
        {tier >= 4 ? (
          <Path
            d="M18 75L25 90L18 105L12 90ZM302 75L295 90L302 105L308 90Z"
            fill={tone}
            opacity=".8"
          />
        ) : null}
      </Svg>
    </View>
  );
}
export function IdentityRibbon({
  item,
  name,
  caption,
}: {
  item: Decoration;
  name: string;
  caption?: string;
}) {
  const tone = TIER_COLORS[item.tier - 1];
  return (
    <LinearGradient
      colors={["#3E2E4E", "#21182E", "#493646"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[s.ribbon, { borderColor: tone + "A0" }]}
    >
      <TierEmblem kind={item.kind} tier={item.tier} size={48} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[s.ribbonName, { color: tone }]}>
          {name}
        </Text>
        <Text style={s.caption}>
          {caption ||
            `${item.kind === "vip" ? "VIP" : "Aristocracy"} ${item.tier}`}
        </Text>
      </View>
      <Text style={{ color: tone, fontSize: 22 }}>✧</Text>
    </LinearGradient>
  );
}
export function ProfileDecoration({
  rows,
  name,
}: {
  rows: DecorationOwnership[];
  name: string;
}) {
  const cover = rows.find(
    (r) => r.membership_decorations.category === "profile_cover",
  );
  const theme = rows.find(
    (r) => r.membership_decorations.category === "custom_theme",
  );
  const border = rows.find(
    (r) => r.membership_decorations.category === "profile_border",
  );
  const url = decorationImage(theme),
    [failed, setFailed] = useState<string | null>(null);
  const visual = cover || theme;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {visual ? (
        <LinearGradient
          colors={["#423050", "#191523", "#60415B"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {url && failed !== url ? (
        <Image
          source={{ uri: url }}
          onError={() => setFailed(url)}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : null}
      {theme ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: (theme.settings.accent || "#BCA0EE") + "25" },
          ]}
        />
      ) : null}
      {cover ? (
        <View style={s.coverIdentity}>
          <TierEmblem
            kind={cover.membership_decorations.kind}
            tier={cover.membership_decorations.tier}
            size={76}
          />
          <Text numberOfLines={1} style={s.coverName}>
            {name}
          </Text>
        </View>
      ) : null}
      {border ? (
        <DecorationBorder tier={border.membership_decorations.tier} />
      ) : null}
    </View>
  );
}
export function DecorationPreview({
  item,
  name = "Your signature",
  settings = {},
}: {
  item: Decoration;
  name?: string;
  settings?: DecorationOwnership["settings"];
}) {
  const tone = TIER_COLORS[item.tier - 1];
  if (
    item.category === "entrance_banner" ||
    item.category === "exclusive_banner"
  )
    return (
      <View style={s.previewRibbon}>
        <IdentityRibbon
          item={item}
          name={name}
          caption={
            item.category === "entrance_banner"
              ? "Has entered the room"
              : "EXCLUSIVE COLLECTION"
          }
        />
      </View>
    );
  if (item.category === "custom_id")
    return (
      <View style={s.idPreview}>
        <TierEmblem kind={item.kind} tier={item.tier} size={64} />
        <Text style={[s.customId, { color: tone }]}>
          #{settings.alias || "yourname"}
        </Text>
        <Text style={s.caption}>Your personal custom ID</Text>
      </View>
    );
  if (item.category === "room_aura")
    return (
      <View
        style={[
          s.stage,
          { borderColor: tone + "88", backgroundColor: tone + "14" },
        ]}
      >
        <Text style={[s.stageTitle, { color: tone }]}>YOUR LIVE ROOM</Text>
        <View style={s.seats}>
          {[0, 1, 2].map((n) => (
            <View
              key={n}
              style={[
                s.seat,
                { borderColor: tone, backgroundColor: tone + "18" },
              ]}
            >
              <Text style={{ fontSize: 20, color: tone }}>♧</Text>
            </View>
          ))}
        </View>
      </View>
    );
  const fake: DecorationOwnership = {
    user_id: "preview",
    decoration_id: item.id,
    equipped: true,
    expires_at: "2099-01-01",
    settings,
    membership_decorations: item,
  };
  return (
    <View style={s.profilePreview}>
      <LinearGradient
        colors={["#41324E", "#21192A"]}
        style={StyleSheet.absoluteFill}
      />
      <ProfileDecoration rows={[fake]} name={name} />
      {item.category === "profile_border" ? (
        <View style={s.coverIdentity}>
          <TierEmblem kind={item.kind} tier={item.tier} size={66} />
          <Text style={s.coverName}>{name}</Text>
        </View>
      ) : null}
      {item.category === "custom_theme" && !settings.image_path ? (
        <Text style={s.uploadHint}>Your photo. Your colours.</Text>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  ribbon: {
    width: "100%",
    minHeight: 70,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  ribbonName: { fontSize: 17, fontWeight: "800" },
  caption: { fontSize: 12, lineHeight: 18, color: "#C8B6D5", marginTop: 3 },
  previewRibbon: {
    width: "100%",
    minHeight: 165,
    justifyContent: "center",
    padding: 12,
  },
  coverIdentity: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 24,
  },
  coverName: {
    fontSize: 19,
    fontWeight: "800",
    color: "#F9EFCF",
    maxWidth: "90%",
  },
  profilePreview: {
    width: "100%",
    height: 190,
    borderRadius: 20,
    overflow: "hidden",
  },
  idPreview: { alignItems: "center", justifyContent: "center", minHeight: 170 },
  customId: { fontSize: 26, fontWeight: "800", marginTop: 8 },
  stage: {
    width: "100%",
    minHeight: 180,
    borderWidth: 1,
    borderRadius: 26,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  stageTitle: { fontSize: 11, letterSpacing: 2, fontWeight: "800" },
  seats: { flexDirection: "row", gap: 15, marginTop: 26 },
  seat: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadHint: {
    alignSelf: "center",
    marginTop: 76,
    fontSize: 16,
    color: "#F7E9FF",
  },
});
