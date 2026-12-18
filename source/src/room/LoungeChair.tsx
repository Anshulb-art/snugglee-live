import React, { memo, useId } from "react";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

/**
 * A front-facing channel-tufted chair. Keep the legs and rolled arms in the
 * silhouette so an empty mic still reads at 36dp. The seat owns all input.
 */
export const LoungeChair = memo(function LoungeChair({
  size,
  accent,
  locked = false,
}: {
  size: number;
  accent: string;
  locked?: boolean;
}) {
  // URLs must be local to this instance even when two rooms briefly coexist.
  const key = "chair" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const brass = "url(#" + key + "Gold)";
  const fabric = "url(#" + key + "Silk)";
  const velvet = "url(#" + key + "Velvet)";
  const light = locked ? "#9C99AB" : "#DB7B9E";
  const middle = locked ? "#54546C" : "#873967";
  const depth = locked ? "#282A41" : "#361433";
  const edge = locked ? "#C9CCDA" : "#FFE8AA";
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" accessible={false} pointerEvents="none" fill="none">
      <Defs>
        <LinearGradient id={key + "Gold"} x1="0%" y1="0%" x2="95%" y2="30%">
          <Stop offset="0" stopColor={edge} />
          <Stop offset=".22" stopColor={locked ? "#6A6879" : "#CA7C38"} />
          <Stop offset=".46" stopColor="#FFF6CF" />
          <Stop offset=".69" stopColor={locked ? "#9E9DAC" : "#E8A858"} />
          <Stop offset="1" stopColor={edge} />
        </LinearGradient>
        <LinearGradient id={key + "Silk"} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0" stopColor={accent} />
          <Stop offset=".14" stopColor={light} />
          <Stop offset=".46" stopColor={middle} />
          <Stop offset="1" stopColor={depth} />
        </LinearGradient>
        <LinearGradient id={key + "Velvet"} x1="0%" y1="0%" x2="80%" y2="100%">
          <Stop offset="0" stopColor={accent} />
          <Stop offset=".18" stopColor={light} />
          <Stop offset=".64" stopColor={middle} />
          <Stop offset="1" stopColor={depth} />
        </LinearGradient>
      </Defs>
      <Path d="M5 69a35 5 0 1 0 70 0a35 5 0 1 0-70 0" fill="#130A19" fillOpacity=".53" />
      <Path d="M14 56h11l-5 14h-5zm52 0H55l5 14h5z" fill={brass} />
      <Path d="M10 39 9 23Q8 10 20 9Q29 5 40 5Q51 5 60 9Q72 10 71 23L70 39 66 59Q63 64 40 64Q17 64 14 59Z"
        fill={depth} stroke="#201025" strokeWidth="4" />
      <Path d="M12 43 10 22Q9 11 20 10Q30 6 40 6Q50 6 60 10Q71 11 70 22L68 43Z"
        fill={fabric} stroke={brass} strokeWidth="2.6" />
      <Path d="M15 37 14 22Q14 14 21 14Q27 14 27 21L29 37ZM65 37 66 22Q66 14 59 14Q53 14 53 21L51 37Z"
        fill={velvet} />
      <Path d="M27 37 25 19Q25 10 32 10Q40 10 40 19Q40 10 48 10Q55 10 55 19L53 37Z"
        fill={fabric} />
      <Path d="M26 17 28 34M40 15v20M54 17 52 34" stroke={depth} strokeWidth="1.8" strokeLinecap="round" strokeOpacity=".52" />
      <Path d="M14 44Q14 37 20 36Q40 34 60 36Q66 37 66 44V55Q65 62 57 62H23Q15 62 14 55Z"
        fill={fabric} stroke={brass} strokeWidth="2" />
      <Path d="M19 48Q40 45 61 48V54Q43 58 19 54Z" fill={depth} />
      <Path d="M18 45Q18 38 24 38Q40 36 56 38Q62 38 62 45L61 51Q41 55 19 51Z"
        fill={velvet} stroke={depth} strokeWidth="1.2" />
      <Path d="M19 46Q40 44 61 46" stroke={accent} strokeOpacity=".76" strokeWidth="1.7" />
      <Path d="M12 60Q8 60 8 53V43Q3 41 3 35Q3 27 11 27Q20 27 20 36L22 53Q22 60 16 60ZM68 60Q72 60 72 53V43Q77 41 77 35Q77 27 69 27Q60 27 60 36L58 53Q58 60 64 60Z"
        stroke="#211228" strokeWidth="4" fill={fabric} />
      <Path d="M12 60Q8 60 8 53V43Q3 41 3 35Q3 27 11 27Q20 27 20 36L22 53Q22 60 16 60ZM68 60Q72 60 72 53V43Q77 41 77 35Q77 27 69 27Q60 27 60 36L58 53Q58 60 64 60Z"
        stroke={brass} strokeWidth="2.5" />
      <Path d="M6 35a6 6 0 1 0 12 0a6 6 0 1 0-12 0M62 35a6 6 0 1 0 12 0a6 6 0 1 0-12 0"
        fill={velvet} />
      <Path d="M7 34Q8 29 14 31M63 34Q64 29 70 31" stroke="#FFF6E9" strokeWidth="1.8" strokeLinecap="round" strokeOpacity=".9" />
      <Path d="M9 43Q14 45 18 42M71 43Q66 45 62 42M21 57Q40 60 59 57" stroke={brass} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
});
