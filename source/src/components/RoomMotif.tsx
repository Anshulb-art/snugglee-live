import React, { memo } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { LiveThemeKey } from "../room/roomThemes";

// A second, resolution-independent layer for scenes which share an interior.
// All coordinates live in a 360 × 172 strip behind the stage and conversation.
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const star = "M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7Z";
function Stars({ color }: { color: string }) {
  return (
    <>
      {[
        [95, 56, 0.5],
        [122, 91, 0.9],
        [146, 39, 0.8],
        [179, 68, 0.4],
        [207, 21, 0.55],
        [308, 102, 0.6],
        [324, 60, 1],
        [284, 20, 0.78],
        [286, 126, 0.38],
        [76, 108, 0.4],
      ].map(([x, y, k]) => (
        <Path key={x} d={star} fill={color} transform={`translate(${x} ${y}) scale(${k})`} />
      ))}
    </>
  );
}
function Sunset({ desert }: { desert: boolean }) {
  return (
    <>
      <Path fill={desert ? "#D8934A" : "#FF737C"} opacity={0.21} d={circle(239, 82, 72)} />
      <Path fill={desert ? "#F2AB50" : "#FF835B"} opacity={0.35} d={circle(239, 82, 60)} />
      <Path fill={desert ? "#FFD68F" : "#FFC188"} d={circle(239, 82, 46)} />
      {desert ? (
        <>
          <Path d="M37 134Q130 80 218 88T360 68V154H0Z" fill="#99512E" />
          <Path d="M0 119Q119 54 223 122Q297 99 360 109V172H0Z" fill="#CD8743" />
          <Path
            d="M0 119Q80 102 161 124Q61 117 79 172H0Z M94 172Q172 143 242 105T360 87Q280 92 213 172Z"
            fill="#71382B"
          />
          <Path
            d="M0 119 Q84 101 161 124 M93 172Q170 143 242 105T360 87"
            stroke="#FFD28A"
            strokeWidth="1.7"
          />
          <Path d="M0 152Q107 173 189 146T360 122V172H0Z" fill="#341D2C" />
          <Path
            d="M142 66Q151 64 155 71Q161 62 171 62 M161 47Q169 46 174 52Q178 46 184 45"
            stroke="#FFD988"
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <Path
            d="M0 120L62 102 96 115 148 89 161 95 175 84 193 97 215 78 231 96 251 102 277 68 314 87 360 66V126H0Z"
            fill="#7B4266"
          />
          <Path
            d="M0 130L73 111 97 121 144 99 167 105 205 89 224 106 258 115 302 86 323 93 360 78V135H0Z"
            fill="#3D2D52"
          />
          <Path d="M0 119H360V172H0Z" fill="#382444" />
          <Path
            d="M146 119H318M193 124H279 M214 129H258 M202 133H273 M225 138H247 M230 144H262 M223 151H236"
            stroke="#FEA575"
            strokeLinecap="round"
            strokeWidth="2"
          />
          <Path
            d="M59 120Q105 80 145 116T218 115 M146 115V71 M58 120V100 M56 106L146 77 218 115"
            stroke="#271D40"
            strokeWidth="2"
          />
        </>
      )}
    </>
  );
}
function Art({ theme }: { theme: LiveThemeKey }) {
  switch (theme) {
    case "jade":
      return (
        <>
          <Path d={circle(232, 87, 63)} stroke="#9DDEC1" opacity={0.59} strokeWidth="1.25" />
          <Path d={circle(232, 87, 55)} fill="#173E37" fillOpacity={0.6} stroke="#F0CC83" strokeWidth="2" />
          {[-65, -39, -18, 0, 18, 39, 65].map((angle) => (
            <Path
              key={angle}
              d="M232 122 Q193 82 232 44 Q271 82 232 122Z"
              transform={`rotate(${angle} 232 122)`}
              fill={Math.abs(angle) === 65 ? "#1C6349" : "#4BAC7F"}
              fillOpacity={0.54}
              stroke="#F8DBA2"
              strokeWidth="1.5"
            />
          ))}
          <Path
            d="M232 110 Q210 82 232 56 Q254 82 232 110Z"
            fill="#A2D8A5"
            fillOpacity={0.73}
            stroke="#FFE7AC"
            strokeWidth="1"
          />
          <Path d="M232 68 L238 84 232 97 226 84Z" fill="#FFEAC5" />
          <Stars color="#FFE0AA" />
        </>
      );
    case "rose":
      return (
        <>
          <Path d={circle(236, 80, 61)} fill="#F95373" opacity={0.1} stroke="#FDD8A5" strokeWidth="3" />
          <Path
            d="M187 170Q233 144 236 100 M214 149Q164 151 148 105Q205 104 214 149 M226 132Q258 96 312 103Q287 143 226 132 M164 117L211 147 M230 130L296 109"
            stroke="#E8B28D"
            strokeWidth="1.8"
          />
          <Path
            d="M235 116Q176 93 190 51Q188 41 211 44Q227 9 250 35Q285 24 281 55Q303 79 267 97Q261 111 235 116Z"
            fill="#953250"
            stroke="#FFBEAB"
            strokeWidth="2.2"
          />
          <Path
            d="M199 53 Q238 58 258 105 Q220 83 199 53 M214 44 Q229 30 242 46 Q228 31 204 82 M263 88 Q228 65 270 42 Q281 56 263 88"
            fill="#F47982"
          />
          <Path
            d="M190 51Q211 49 220 65Q247 111 267 97 M210 43Q228 42 247 64 Q263 45 280 56 M235 115Q219 102 258 73Q273 64 280 54 M220 64Q235 71 250 48Q259 35 276 39 M234 55Q259 30 245 37"
            stroke="#FFCEB6"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Stars color="#FFDFB1" />
        </>
      );
    case "desert":
    case "sunset":
      return <Sunset desert={theme === "desert"} />;
    case "cyber":
      return (
        <>
          <Path d={circle(220, 82, 52)} fill="#06253D" stroke="#33F6FD" strokeWidth="2" />
          <Path
            d="M170 58 A56 56 0 0 1 276 82 M165 89 A56 56 0 0 0 267 113"
            stroke="#DF88FA"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {[...Array(36)].map((_, i) => {
            const x = i * 9 + 59,
              y = [
                6, 8, 12, 17, 14, 9, 15, 32, 14, 7, 5, 11, 15, 12, 9, 19, 32, 22, 44, 24, 16, 30, 12, 18, 8,
                20, 11, 7, 14, 6, 9, 13, 7, 4, 8, 4,
              ][i];
            return (
              <Path
                key={i}
                d={`M${x} ${82 - y}v${2 * y}`}
                stroke={i % 8 < 3 ? "#E883FF" : "#43F6E2"}
                strokeWidth={4}
                strokeLinecap="round"
              />
            );
          })}
        </>
      );
    case "obsidian":
      return (
        <>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Path
              key={i}
              d={`M${22 + i * 15} 172L240 ${3 + i * 8}L${458 - i * 15} 172 M${180 - i * 12} 172L240 ${20 + i * 9}L${300 + i * 12} 172`}
              stroke="#F1C17C"
              opacity={1 - i * 0.11}
              strokeWidth={i === 2 ? 2 : 1}
            />
          ))}
          <Path d="M240 30L286 87 240 144 194 87Z" fill="#151317" stroke="#F6D6A9" strokeWidth="1.4" />
          <Path d="M240 45L249 77 272 87 249 97 240 129 231 97 208 87 231 77Z" fill="#B78651" />
          <Path
            d="M240 45L240 87 231 77ZM272 87H240L249 77ZM240 129V87L249 97ZM208 87H240L231 97Z"
            fill="#FFE6B8"
          />
        </>
      );
    case "ice":
      return (
        <>
          <Path d={circle(238, 84, 66)} fill="#4DE3F9" opacity={0.1} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <Path
              key={a}
              d="M238 23V84M223 31L238 45 253 31 M215 42L238 65 261 42 M234 27L238 20 242 27 238 33Z"
              stroke="#A3EDFF"
              strokeLinecap="round"
              fill="none"
              strokeWidth="2.4"
              transform={`rotate(${a} 238 84)`}
            />
          ))}
          <Path
            d="M238 59L259 72 259 96 238 109 217 96 217 72Z"
            stroke="#DFFFFF"
            strokeWidth="2"
            fill="#ADEBFF"
            fillOpacity={0.3}
          />
          <Stars color="#CEFAFF" />
        </>
      );
    case "forest":
      return (
        <>
          <Path d="M0 127Q95 76 189 133T360 110V172H0Z" fill="#0B312C" />
          {[0, 36, 64, 97, 135, 169, 252, 282, 312, 346].map((x, i) => (
            <Path
              key={i}
              d="M0 -135 L-14 -96 -7 -99 -21 -65 -12 -70 -31 -29 -20 -34 -35 0 H35L20 -34 31 -29 12 -70 21 -65 7 -99 14 -96Z"
              transform={`translate(${x} 172) scale(${[1, 0.76, 0.9, 0.57, 0.45, 0.4, 0.52, 0.79, 1.04, 0.83][i]})`}
              fill={i % 2 ? "#0B2029" : "#0E4743"}
            />
          ))}
          <Stars color="#FFD68F" />
        </>
      );
    case "moon":
      return (
        <>
          <Path d={circle(242, 81, 62)} fill="#CCD7FF" opacity={0.16} />
          <Path d="M255 26 A56 56 0 1 0 295 102 A51 51 0 0 1 255 26Z" fill="#E8EDFF" />
          <Path d={star} transform="translate(255 65) scale(2.7)" fill="#FEEAC2" />
          <Stars color="#F1F7FF" />
        </>
      );
    case "lavender":
      return (
        <>
          <Stars color="#FFDEFF" />
          {[0, 1, 2].map((i) => (
            <Path
              key={i}
              d="M0 4 C-29 -17 -72 -17 -48 12 Q-36 25 -17 22 Q-50 30 -31 45 Q-12 51 0 16 Q12 51 31 45 Q50 30 17 22 Q36 25 48 12 C72 -17 29 -17 0 4 Z"
              transform={
                [
                  "translate(228 58) rotate(-23)",
                  "translate(144 91) rotate(15) scale(.42)",
                  "translate(299 106) rotate(15) scale(.26)",
                ][i]
              }
              stroke="#F8CFFF"
              strokeWidth="1.6"
              fill={i ? "#DBBFFF" : "#BC8AE8"}
              fillOpacity={0.67}
            />
          ))}
          <Path
            d="M228 58 Q217 32 220 30 M228 58Q225 37 237 29 M228 60L239 82 M229 62L184 70 M229 62L269 32 M230 72L217 111 M235 72L274 84"
            stroke="#FFE4F9"
            strokeWidth="1.6"
          />
        </>
      );
    default:
      return null;
  }
}
export const RoomMotif = memo(function RoomMotif({ theme }: { theme: LiveThemeKey }) {
  const art = Art({ theme });
  if (!art) return null;
  const base =
    theme === "forest" ? "#0B2029" : theme === "sunset" ? "#382444" : theme === "desert" ? "#341D2C" : null;
  return (
    <View
      testID={"room-motif-" + theme}
      pointerEvents="none"
      accessible={false}
      style={{
        position: "absolute",
        width: "100%",
        maxWidth: base ? undefined : 500,
        aspectRatio: 360 / 172,
        top: "55%",
        alignSelf: "center",
        transform: [{ translateY: "-50%" }],
      }}
    >
      {base && (
        <View
          style={{ position: "absolute", backgroundColor: base, top: "99.5%", width: "100%", height: "330%" }}
        />
      )}
      <Svg width="100%" height="100%" viewBox="0 0 360 172" fill="none">
        {art}
      </Svg>
    </View>
  );
});
