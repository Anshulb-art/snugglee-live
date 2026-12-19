import React, { useState } from "react";
import { supabase } from "../services/supabase";
import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { TierEmblem, membershipTitle, membershipTone } from "../components/TierEmblem";
import { DecorationBorder } from "../components/MemberDecorationArt";
import { decorationImage, type DecorationOwnership } from "../services/memberDecorations";
import type { RoomNotice } from "../hooks/useRoomSocial";
import type { RoomSnapshot } from "./api";

// Match the bounded join queue. Never request every listener's inventory.
export function roomDecorationIds(
  snapshot: RoomSnapshot | null, notices: RoomNotice[], startedAt: string | null, entrances: boolean,
) {
  if (!snapshot) return [];
  const host = snapshot.room.created_by;
  const ids = new Set<string>([host]);
  if (entrances && startedAt) {
    const boundary = Date.parse(startedAt);
    const members = new Set(snapshot.members.map(person => person.user_id));
    for (const n of notices.filter(n => n.kind === "joined" && Date.parse(n.created_at) >= boundary).slice(-8)) {
      if (members.has(n.user_id)) ids.add(n.user_id);
    }
  }
  return [...ids];
}

type Rows = DecorationOwnership[];
function accentOf(theme?: DecorationOwnership) {
  const color = theme?.settings?.accent;
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
}

// A member can equip an alternate cover without changing the saved room.
// A room-specific photo or selected illustrated scene always takes precedence.
export function HostThemeLayer({ rows, useImage }: { rows: Rows; useImage: boolean }) {
  const theme = rows.find(row => row.membership_decorations.category === "custom_theme");
  const accent = accentOf(theme);
  const image = useImage ? decorationImage(theme) : null;
  const [failed, setFailed] = useState<string | null>(null);
  if (!theme || !accent) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID="room-host-theme">
      {image && failed !== image ? (
        <Image accessible={false} style={StyleSheet.absoluteFill} source={{uri: image}}
          resizeMode="cover" resizeMethod="resize" onError={() => setFailed(image)} />
      ) : null}
      <LinearGradient style={StyleSheet.absoluteFill}
        colors={image && failed !== image
          ? ["#07081ABF", "#07081A97", accent + "22", "#07081ACC"]
          : [accent + "42", accent + "00", accent + "00", accent + "32"]} />
    </View>
  );
}

export function StageAura({rows}: {rows: Rows}) {
  const item = rows.find(r => r.membership_decorations.category === "room_aura")?.membership_decorations;
  if (!item) return null;
  const hue = membershipTone(item.kind, item.tier);
  return (
    <View testID="room-host-aura" pointerEvents="none" style={[StyleSheet.absoluteFill, {
      marginHorizontal: 5, borderColor: hue + "60", borderWidth: 1, borderRadius: 24, overflow: "hidden",
    }]}>
      <LinearGradient style={StyleSheet.absoluteFill} colors={[hue + "36", hue + "00", hue + "00", hue + "36"]}
        locations={[0, .18, .82, 1]} start={{x:0,y:.5}} end={{x:1,y:.5}} />
    </View>
  );
}

// The existing announcement lane yields to every real room event and to Skip.
export function PrestigeRibbon({row, name, arrival=false}: {row: DecorationOwnership; name: string; arrival?: boolean}) {
  const {kind, tier} = row.membership_decorations;
  const tone = membershipTone(kind, tier);
  return (
    <LinearGradient testID={arrival ? "equipped-arrival-ribbon" : "equipped-host-banner"}
      colors={["#24183E", "#130F24", "#42263A"]} start={{x:0,y:.3}} end={{x:1,y:.7}}
      style={{borderRadius: 14, flexDirection:"row", alignItems:"center", flexShrink:1,
        height:26, paddingLeft: 4, paddingRight: 10, gap: 5, borderColor:tone+"88", borderWidth:1}}>
      <TierEmblem kind={kind} tier={tier} size={22} />
      <Text maxFontSizeMultiplier={1.2} style={{color: tone,fontWeight:"800",fontSize:11}}>{membershipTitle(kind,tier)}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{color:"#FFF7E9",fontWeight:"600",fontSize:12,flexShrink:1}}>
        {arrival ? name + " joined" : name}
      </Text>
      <Text maxFontSizeMultiplier={1} style={{color:tone,fontSize:12}}>✦</Text>
    </LinearGradient>
  );
}

// Limit the decoration to the portrait header so moderation actions never
// inherit the member's theme or get covered by a custom image.
export function ProfileCardTrim({rows}: {rows: Rows}) {
  const theme = rows.find(row => row.membership_decorations.category === "custom_theme");
  const border = rows.find(row => row.membership_decorations.category === "profile_border")?.membership_decorations;
  const cover = rows.find(row => row.membership_decorations.category === "profile_cover")?.membership_decorations;
  const image = decorationImage(theme);
  const accent = accentOf(theme) ?? (cover && membershipTone(cover.kind, cover.tier));
  if (!border && !accent) return null;
  return (
    <View testID="room-card-decoration" pointerEvents="none" style={{
      position:"absolute",left:0,right:0,top:52,height:66,overflow:"hidden",borderTopLeftRadius:28,borderTopRightRadius:28,
    }}>
      {image && <Image accessible={false} source={{uri:image}} style={[StyleSheet.absoluteFill, {opacity:.25}]} resizeMode="cover" resizeMethod="resize" />}
      {accent && <LinearGradient style={StyleSheet.absoluteFill} colors={[accent + "50", accent + "00"]} />}
      {border && <DecorationBorder tier={border.tier} />}
    </View>
  );
}

// A single, focused read of the viewer's own public showcase keeps the
// viewer's seat and chat consistent on servers with an older room catalog.
// Never use this for a different participant or infer equipment from rank.
export type MyAppearance = {
  viewer: string;
  frame?: string;
  royalMic: boolean;
  glass: boolean;
};
export function myAppearance(viewer: string, items: unknown, now: number) {
  const look: MyAppearance = { viewer, royalMic: false, glass: false };
  let expires = Infinity;
  for (const item of Array.isArray(items) ? items : []) {
    if (!viewer || item?.equipped !== true || item.active === false ||
        (item.user_id && item.user_id !== viewer) || !item.sku || typeof item.sku !== "string") continue;
    const until = item.expires_at === null ? Infinity : Date.parse(item.expires_at);
    if (!(until > now)) continue;
    if (item.type === "frame" && item.sku.trim()) look.frame = item.sku;
    else if (item.type === "mic_skin" && item.sku === "mic_royal_throne") look.royalMic = true;
    else if (item.type === "chat_bubble" && item.sku === "bubble_royal_glass") look.glass = true;
    else continue;
    expires = Math.min(expires, until);
  }
  return { look, expires };
}
export function useMyAppearance(viewer: string, room: string, visit?: string) {
  const scope = viewer && room && visit ? [viewer,room,visit].join(":") : "";
  const [result,setResult] = useState<{ scope: string; value: MyAppearance }>();
  React.useEffect(() => {
    setResult(undefined);
    if (!scope) return;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(), 9000);
    let timer: ReturnType<typeof setTimeout> | undefined;
    function publish(items:unknown) {
      if (controller.signal.aborted) return;
      const { look, expires } = myAppearance(viewer, items, Date.now());
      setResult({scope,value:look});
      if (Number.isFinite(expires)) timer = setTimeout(()=>publish(items),Math.min(86400000,Math.max(1,expires-Date.now()+1)));
    }
    void (async()=>{
      try {
        const {data,error} = await supabase.rpc("public_profile_showcase",{p_user:viewer}).abortSignal(controller.signal);
        if (!error) publish(data?.cosmetics);
      } catch {
        // An unavailable personal showcase must never delay joining the call.
      } finally { clearTimeout(timeout); }
    })();
    return ()=>{controller.abort();clearTimeout(timeout);clearTimeout(timer)};
  },[scope,viewer]);
  return scope && result?.scope===scope ? result.value : undefined;
}
