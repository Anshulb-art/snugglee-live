import React, { memo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

type Props = {
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  decorative?: boolean;
};

/** Account verification is a simple identity mark, separate from earned premium artwork. */
export const VerificationBadge = memo(function VerificationBadge({
  size = 20,
  style,
  accessibilityLabel = 'Verified account',
  decorative = false,
}: Props) {
  return <View
    accessible={!decorative}
    accessibilityRole={decorative ? undefined : 'image'}
    accessibilityLabel={decorative ? undefined : accessibilityLabel}
    style={[{ width: size, height: size, flexShrink: 0, alignItems: 'center', justifyContent: 'center' }, style]}
  >
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Circle cx="12" cy="12" r="11" fill="#2298F0" />
      <Path d="m7 12 3.25 3.25L17 8.5" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  </View>;
});
