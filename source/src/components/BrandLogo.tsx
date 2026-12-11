import React from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';

const artwork = require('../../assets/snugglee-logo.png');

// One shared, uncropped brand asset for every app surface.
export function BrandLogo({ height = 112, style, decorative = false }: {
  height?: number;
  style?: StyleProp<ImageStyle>;
  decorative?: boolean;
}) {
  return <Image
    source={artwork}
    resizeMode="contain"
    accessible={!decorative}
    accessibilityRole="image"
    accessibilityLabel={decorative ? undefined : 'Snugglee Live'}
    style={[{ width: height * 1146 / 1372, height, flexShrink: 0 }, style]}
  />;
}
