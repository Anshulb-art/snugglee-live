import React, { memo, useState } from 'react';
import { ImageBackground, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getBuiltinThemeFromUrl, getRoomSceneSource, getRoomThemeKey, roomThemePalette } from '../room/roomThemes';
export { LIVE_THEMES, getRoomThemeKey } from '../room/roomThemes';
export type { LiveThemeKey } from '../room/roomThemes';

/** Static room art stays behind all controls; small picker previews use the same renderer. */
export const LiveRoomBackdrop = memo(function LiveRoomBackdrop({ themeKey = 'midnight', backgroundUrl }: {
  themeKey?: string;
  backgroundUrl?: string | null;
}) {
  const key = getRoomThemeKey(themeKey, backgroundUrl), palette = roomThemePalette[key];
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  // Stored preset URLs also identify the selection on older builds. Prefer the
  // current bundled artwork so an old upload cannot override the app's theme.
  const customUrl = backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl) ? backgroundUrl : null;
  const remote = customUrl && failedUrl !== customUrl ? customUrl : null;
  return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { backgroundColor: palette.colors[0] }]}>
    <ImageBackground
      source={remote ? { uri: remote } : getRoomSceneSource(key)}
      resizeMode="cover"
      resizeMethod="resize"
      onError={remote ? () => setFailedUrl(remote) : undefined}
      style={StyleSheet.absoluteFill}
      accessible={false}
    >
      {!remote ? <LinearGradient
        colors={[palette.colors[0] + '21', palette.glow1 + '0A', palette.colors[0] + '55']}
        locations={[0, .53, 1]}
        style={StyleSheet.absoluteFill}
      /> : null}
      <LinearGradient
        colors={remote ? ['#060810A6', '#06081042', '#06081085', '#060810ED'] : ['#0608104D', '#06081006', '#06081037', '#060810E0']}
        locations={[0, .24, .55, 1]}
        style={StyleSheet.absoluteFill}
      />
    </ImageBackground>
  </View>;
});
