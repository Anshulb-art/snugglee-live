import React, { memo, useState } from 'react';
import { ImageBackground, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getBuiltinThemeFromUrl, getRoomSceneSource, getRoomThemeKey, roomThemePalette } from '../room/roomThemes';
export { LIVE_THEMES, getRoomThemeKey } from '../room/roomThemes';
export type { LiveThemeKey } from '../room/roomThemes';

/** Static room art stays behind all controls; small picker previews use the same renderer. */
export const LiveRoomBackdrop = memo(function LiveRoomBackdrop({ themeKey = 'midnight', backgroundUrl, preview = false }: {
  themeKey?: string;
  backgroundUrl?: string | null;
  preview?: boolean;
}) {
  const key = getRoomThemeKey(themeKey, backgroundUrl), palette = roomThemePalette[key];
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Stored preset URLs also identify the selection on older builds. Prefer the
  // current bundled artwork so an old upload cannot override the app's theme.
  const customUrl = backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl) ? backgroundUrl : null;
  const remote = customUrl && failedUrl !== customUrl ? customUrl : null;
  // The center of several tall scenes is reserved for chat. Show the scenery
  // lower down in the wide Home card and leave its text contrast to the caller.
  if (preview) return (
    <ImageBackground accessible={false} source={getRoomSceneSource(key)}
      resizeMode="cover" resizeMethod="resize"
      style={{ position: 'absolute', top: '50%', width: '100%', aspectRatio: 0.5,
        transform: [{ translateY: '-68%' }] }} />
  );
  return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: palette.colors[0] }]}>
    <ImageBackground
      source={remote ? { uri: remote } : getRoomSceneSource(key)}
      resizeMode="cover"
      resizeMethod="resize"
      onError={remote ? () => setFailedUrl(remote) : undefined}
      style={StyleSheet.absoluteFill}
      accessible={false}
    >
      {!remote && key !== 'phoenix' ? <LinearGradient
        colors={[palette.colors[0] + '21', palette.glow1 + '0A', palette.colors[0] + '55']}
        locations={[0, .53, 1]}
        style={StyleSheet.absoluteFill}
      /> : null}
      {/* Uploaded photos can be pure white directly behind names and controls. */}
      <LinearGradient
        colors={remote ? ['#0C0920C2', '#0C0920AC', '#0C0920AF', '#0C0920ED'] : key === 'phoenix' ? ['#070A1D55', '#06091C58', '#080B1B24', '#07071BE6'] : ['#0C092080', '#0C09202B', '#0C092047', '#0C0920E0']}
        locations={[0, .24, .55, 1]}
        style={StyleSheet.absoluteFill}
      />
    </ImageBackground>
  </View>;
});
