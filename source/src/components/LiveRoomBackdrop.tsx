import React, { memo, useState } from "react";
import { ImageBackground, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { RoomMotif } from "./RoomMotif";
import { useCosmeticPack } from "../cosmetics/useCosmeticPack";
import {
  getBuiltinThemeFromUrl,
  getRoomScenePack,
  getRoomSceneSource,
  getRoomThemeKey,
  isRoomPhoto,
  roomThemePalette,
} from "../room/roomThemes";
export { LIVE_THEMES, getRoomThemeKey, getRoomStyle, isRoomPhoto } from "../room/roomThemes";
export type { LiveThemeKey } from "../room/roomThemes";

/** Static room art stays behind all controls; small picker previews use the same renderer. */
export const LiveRoomBackdrop = memo(function LiveRoomBackdrop({
  themeKey = "midnight",
  backgroundUrl,
  preview = false,
  loadFullScene = false,
  hostId,
  roomId,
}: {
  themeKey?: string;
  backgroundUrl?: string | null;
  preview?: boolean;
  /** Only the foreground room opts in. Some pickers also have a room ID. */
  loadFullScene?: boolean;
  roomId?: string;
  hostId?: string;
}) {
  const key = getRoomThemeKey(themeKey, backgroundUrl),
    palette = roomThemePalette[key];
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Stored preset URLs also identify the selection on older builds. Prefer the
  // current bundled artwork so an old upload cannot override the app's theme.
  const customUrl = backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl) ? backgroundUrl : null;
  // A host can provide a URL through old clients. For a live room only request
  // images in its own project and owner folder, never a tracking URL.
  const remote =
    customUrl && failedUrl !== customUrl && (roomId === undefined || isRoomPhoto(customUrl, roomId, hostId))
      ? customUrl
      : null;
  const illustrated = ["pavilion", "peachfm", "slipstream", "lantern", "skyloft", "phoenix", "library", "coast", "arcade"].includes(key);
  const loft = !remote && (key === "skyloft" || key === "lantern");
  const gradient = key === "starlight" || key === "nebula" || key === "aurora";
  const landscape = key === "desert" || key === "sunset" || key === "forest";
  const pack = loadFullScene && roomId && !customUrl && !preview && !gradient && !landscape
    ? getRoomScenePack(key)
    : null;
  const { uris, invalidate } = useCosmeticPack(pack);
  const fullScene = pack && uris?.[0] && failedUrl !== uris[0] ? uris[0] : null;
  // Let hosts choose a completely unillustrated backdrop. Keep uploaded
  // photos intact, and use the exact same gradients in the preview.
  if (!remote && gradient) {
    return (
      <LinearGradient
        pointerEvents="none"
        accessible={false}
        testID={"room-gradient-" + key}
        colors={palette.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.72, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    );
  }
  if (!remote && landscape) {
    const sky =
      key === "desert"
        ? (["#111732", "#8F4845", "#33192B"] as const)
        : key === "sunset"
          ? (["#1B1637", "#B05567", "#241533"] as const)
          : (["#061622", "#246056", "#051823"] as const);
    return (
      <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
        <LinearGradient colors={sky} locations={[0, 0.58, 1]} style={StyleSheet.absoluteFill} />
        <RoomMotif theme={key} />
        <LinearGradient
          colors={["#090F2933", "#090F2900", "#050718D9"]}
          locations={[0, 0.57, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    );
  }
  // The center of several tall scenes is reserved for chat. Show the scenery
  // lower down in the wide Home card and leave its text contrast to the caller.
  if (preview)
    return (
      <ImageBackground
        accessible={false}
        source={getRoomSceneSource(key)}
        resizeMode="cover"
        resizeMethod="resize"
        style={{
          position: "absolute",
          top: "50%",
          width: "100%",
          aspectRatio: 0.5,
          transform: [{ translateY: loft ? "-62%" : illustrated ? "-52%" : "-68%" }],
        }}
      />
    );
  const fallback = getRoomSceneSource(key);
  const uri = remote ?? fullScene;
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.colors[0] }]}
    >
      <ImageBackground
        source={uri ? { uri } : fallback}
        defaultSource={fullScene ? fallback : undefined}
        resizeMode="cover"
        resizeMethod="resize"
        onError={uri ? () => {
          setFailedUrl(uri);
          if (fullScene) invalidate();
        } : undefined}
        style={StyleSheet.absoluteFill}
        accessible={false}
      >
        {!remote && !illustrated ? (
          <LinearGradient
            colors={[palette.colors[0] + "68", palette.glow1 + "36", palette.colors[0] + "66"]}
            locations={[0, 0.53, 1]}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {!remote && !illustrated && <RoomMotif theme={key} />}
        {/* Uploaded photos can be pure white directly behind names and controls. */}
        <LinearGradient
          colors={
            remote
              ? ["#0C0920C2", "#0C0920AC", "#0C0920AF", "#0C0920ED"]
              : loft
                ? ["#120A2347", "#160B2421", "#220F261F", "#260A1B40", "#140A1EBF"]
                : key === "peachfm"
                  ? ["#4E211233", "#48251415", "#6F2F1006", "#32140876"]
                  : key === "pavilion" || key === "slipstream"
                    ? ["#07152E35", "#06091C24", "#080B1B04", "#07071B7A"]
                : illustrated
                  ? ["#070A1D67", "#06091C6E", "#080B1B1A", "#07071BED"]
                  : ["#0C092080", "#0C09202B", "#0C092047", "#0C0920E0"]
          }
          locations={loft ? [0, 0.24, 0.54, 0.77, 1] : [0, 0.24, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />
      </ImageBackground>
    </View>
  );
});
