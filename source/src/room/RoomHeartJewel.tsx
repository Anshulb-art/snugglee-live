import React, { memo, useId } from "react";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

// A common silhouette for the control and for the hearts leaving it. Keep the
// gradient local to each SVG so different rooms / colours can coexist on web.
const outline =
  "M24 42.6C20 39.6 3.2 29.1 3.2 16.7C3.2 5.2 16.6 1.8 24 11.6C31.4 1.8 44.8 5.2 44.8 16.7C44.8 29.1 28 39.6 24 42.6Z";

export const RoomHeartJewel = memo(function RoomHeartJewel({
  size,
  colour = "#FF3976",
  rim,
  sparkle = false,
}: {
  size: number;
  colour?: string;
  rim: string;
  sparkle?: boolean;
}) {
  const gradient = "heart" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false}>
      <Defs>
        <RadialGradient id={gradient} cx="39%" cy="24%" r="80%">
          <Stop offset="0%" stopColor="#FFF3F4" />
          <Stop offset="26%" stopColor={colour} />
          <Stop offset="65%" stopColor={colour} />
          <Stop offset="100%" stopColor="#AF1255" />
        </RadialGradient>
      </Defs>
      <Path d={outline} stroke="#460832" strokeOpacity={0.45} strokeWidth={4} fill="none" />
      <Path d={outline} fill={`url(#${gradient})`} stroke={rim} strokeWidth={1.7} />
      <Path
        d="M7.8 17.3C7.2 11.1 13.9 7 18.3 10.1C19.5 11 19 12.2 17.4 12.5C13.7 13 12 14.4 10.6 17.8C9.9 19.5 8 19.1 7.8 17.3Z"
        fill="#FFFFFF"
        fillOpacity={0.93}
      />
      <Path d="M25 38Q39 28 40 20Q35 28 25 38Z" fill="#FFFFFF" fillOpacity={0.47} />
      {sparkle && (
        <>
          <Path d="M38 0Q39 7 46 8Q39 9 38 16Q37 9 30 8Q37 7 38 0Z" fill="#FFFFFF" />
          <Circle cx={43} cy={15} r={1.6} fill={rim} />
        </>
      )}
    </Svg>
  );
});
