import React from "react";
import Svg, { Path } from "react-native-svg";

// A 28-unit optical grid. Solid silhouettes, recessed planes and rounded
// highlights keep the small controls recognizable against a busy live room.
type IconProps = {
  color?: string;
  size?: number;
  strokeWidth?: number;
  accessible?: boolean;
  fill?: string;
  accent?: string;
};
type Drawing = {
  solid?: string;
  shade?: string;
  wash?: string;
  line?: string;
  detail?: string;
};
function icon(name: string, drawing: Drawing) {
  function VoiceIcon({ size = 24, color = "#FAF8FF", accent = color, strokeWidth = 2, fill }: IconProps) {
    const { solid, shade, wash, line, detail } = drawing;
    return (
      <Svg width={size} height={size} viewBox="0 0 28 28" fill="none" accessible={false} pointerEvents="none">
        {wash && (
          <Path
            d={wash}
            fill={color}
            fillOpacity={fill && fill !== "none" ? 0.42 : 0.16}
            fillRule="evenodd"
          />
        )}
        {shade && (
          <Path d={shade} fill={accent} fillOpacity={accent === color ? 0.57 : 0.88} fillRule="evenodd" />
        )}
        {solid && <Path d={solid} fill={color} fillRule="evenodd" />}
        {line && (
          <Path
            d={line}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {detail && (
          <Path
            d={detail}
            stroke={accent}
            strokeWidth={Math.max(1.7, strokeWidth * 0.9)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
    );
  }
  VoiceIcon.displayName = name;
  return React.memo(VoiceIcon);
}

const head = "M10.8 3.2a5.25 5.25 0 1 1 0 10.5 5.25 5.25 0 0 1 0-10.5Z";
const shoulders =
  "M1.5 22.1c.45-4.05 4.65-6.55 9.3-6.55s8.85 2.5 9.3 6.55c.17 1.53-.96 2.45-2.52 2.45H4.02c-1.56 0-2.69-.92-2.52-2.45Z";
export const Users = icon("Audience", {
  solid: head + shoulders,
  shade:
    "M16.4 4.7A4.55 4.55 0 1 1 16.3 12.4a7.06 7.06 0 0 0 .1-7.7ZM18.3 15.3c4.1-.1 8 2.6 8.2 6.1.1 1.6-.84 2.42-2.35 2.42h-2.7c.8-3.1-.82-6.5-3.15-8.52Z",
});
export const UserRound = icon("Profile", {
  wash: "M14 3a5.3 5.3 0 1 1 0 10.6A5.3 5.3 0 1 1 14 3M4.6 22.3c.9-3.8 4.9-6 9.4-6s8.5 2.2 9.4 6q.4 2.2-2 2.2H6.6q-2.4 0-2-2.2Z",
  line: "M14 3a5.1 5.1 0 1 1 0 10.2A5.1 5.1 0 1 1 14 3ZM4.6 22.3c.9-3.8 4.9-6 9.4-6s8.5 2.2 9.4 6q.4 2.2-2 2.2H6.6q-2.4 0-2-2.2Z",
});
export const JoinSeat = icon("JoinSeat", {
  shade: shoulders,
  solid: head,
  line: "M22 8v7M18.5 11.5h7",
});
export const Mic = icon("Microphone", {
  solid:
    "M14 1.6a5.1 5.1 0 0 0-5.1 5.1v5.6a5.1 5.1 0 0 0 10.2 0V6.7A5.1 5.1 0 0 0 14 1.6Zm-3.4 5h3.8v1.6h-3.8Zm0 3.4h3.8v1.6h-3.8Z",
  line: "M5 11.8a9 9 0 0 0 18 0M14 21v4.4m-3.4 0h6.8",
});
export const Mic2 = Mic;
export const MicOff = icon("MutedMic", {
  shade: "M9.3 5.7a5 5 0 0 1 9.8 1V13a4.8 4.8 0 0 1-.2 1.4ZM9 10.1v2.5a5 5 0 0 0 7.2 4.5Z",
  line: "M5 12q.5 9 9 9 3.5 0 6-2M23 12q0 2-.8 3.5M14 21v4m-3 0h6M3.3 3.5l21 20",
});
export const AudioLines = icon("Equalizer", { line: "M3 12v4M8.5 7v14M14 3v22M19.5 9v10M25 12v4" });
export const Radio = icon("Live", {
  line: "M5.2 6.7a11.5 11.5 0 0 0 0 14.6M22.8 6.7a11.5 11.5 0 0 1 0 14.6M9 10a6.4 6.4 0 0 0 0 8M19 10a6.4 6.4 0 0 1 0 8",
  solid: "M14 10.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z",
});
export const Headphones = icon("Listen", {
  line: "M3.4 17v-2.6a10.6 10.6 0 1 1 21.2 0V17",
  solid:
    "M3 16.5Q3 14 6 14h1.7Q10 14 10 16.3V22q0 2-2.3 2H7a4 4 0 0 1-4-4ZM25 16.5Q25 14 22 14h-1.7Q18 14 18 16.3V22q0 2 2.3 2h.7a4 4 0 0 0 4-4Z",
});
export const Hand = icon("RaiseHand", {
  wash: "M5.9 18 3 14Q1 10 5 11l3.2 3V6q0-3.8 3.4-2v-1q2-3 4 0l1 1q3-1 3 2l1 2q3-2 3 2v7q-1 9-9 9-5 0-8.7-8Z",
  line: "M8 16V6.3a1.9 1.9 0 0 1 3.8 0V12m0-5.7V4a2 2 0 0 1 4 0v8m0-6a1.95 1.95 0 1 1 3.9 0v7m0-4a1.9 1.9 0 0 1 3.8 0v7.5c0 6.1-3.8 9.2-8.7 9.2-4.1 0-6.4-2.1-8.3-5.3L2.4 14q-1.2-3 1.7-3L8 15m5.7 1.4q-3 .2-3.6 3.2",
});
export const Gift = icon("RibbonGift", {
  solid: "M2 10.8Q2 9 4 9h8.6v5.1H2ZM15.4 9H24q2 0 2 1.8v3.3H15.4ZM4 15.9h8.6v9.3H7q-3 0-3-3Z",
  shade: "M15.4 15.9H24v6.3q0 3-3 3h-5.6Z",
  line: "M14 9C10-2 2 3.3 7 7.1Q9.1 9 14 9Zm0 0c4-11 12-5.7 7-1.9Q18.9 9 14 9Z",
  detail: "M14 9v16",
});
export const Gamepad2 = icon("Gamepad", {
  wash: "M2 19 4 10Q5 4 12 6h4q7-2 8 4l2 9q-.6 8-7 1L17 18H11L9 20q-6.4 7-7-1Z",
  line: "M12 6.5C7 4.7 4.9 6.3 3.7 11L2 19q-.3 5.9 4.6 3.2l4.3-4h6.2l4.3 4q4.9 2.7 4.6-3.2l-1.7-8C23 6.3 21 4.7 16 6.5Z",
  detail: "M7 12.2h4.8M9.4 9.8v4.8",
  solid: "M19.9 9.3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM17.1 12.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z",
});
export const Heart = icon("Heart", {
  solid:
    "M14 24.9C11 22 2 17.3 2 10.1 2 3.2 10.4 1 14 7 17.6 1 26 3.2 26 10.1c0 7.2-9 11.9-12 14.8ZM5.2 10h1.7q.4-2.2 2.6-2.5V6Q6 6.2 5.2 10Z",
});
export const Crown = icon("Crown", {
  solid: "M2 6.1 9.3 11 14 3l4.7 8L26 6.1 22.8 20H5.2ZM14 12l-2 2.6 2 2.5 2-2.5Z",
  detail: "M6 23.2h16",
});
export const Shield = icon("Shield", {
  solid:
    "M14 2 3.5 6v6.3c0 6.5 4.8 10.9 10.5 13.5 5.7-2.6 10.5-7 10.5-13.5V6ZM8 13.5l4.1 4.1 8-8-1.5-1.5-6.5 6.5L9.5 12Z",
});
export const LockKeyhole = icon("Locked", {
  line: "M8 12V8a6 6 0 1 1 12 0v4",
  solid: "M5 14q0-3 3-3h12q3 0 3 3v8q0 3-3 3H8q-3 0-3-3Zm9 1a2 2 0 0 0-1 3.73V21h2v-2.27A2 2 0 0 0 14 15Z",
});
export const Lock = LockKeyhole;
export const Hourglass = icon("Waiting", {
  line: "M6 3h16M6 25h16M8 3v5c0 2 2.2 4.6 6 6 3.8 1.4 6 4 6 6v5M20 3v5c0 2-2.2 4.6-6 6-3.8 1.4-6 4-6 6v5",
  shade: "M9 23l5-4 5 4ZM10 8l4 4 4-4Z",
});
export const Home = icon("Home", {
  wash: "M3 11 14 2l11 9v10q0 4-4 4H7q-4 0-4-4Z",
  line: "M3 12q0-1.6 1.5-2.7l7-5.7q2.5-2 5 0l7 5.7Q25 10.4 25 12v8q0 5-5 5H8q-5 0-5-5Z",
  detail: "M10.5 19q3.5 3 7 0",
});
export const Search = icon("Search", {
  line: "M21.3 12.2a9.1 9.1 0 1 1-18.2 0 9.1 9.1 0 1 1 18.2 0ZM19 19l6 6",
  detail: "M7.6 11.6q.4-3 3.8-4",
});
export const MessageCircle = icon("Chat", {
  wash: "M14 3C7 3 2 7.3 2 13.5Q2 18 6 21L5 25l6-1.6Q26 25 26 13.5C26 7.3 21 3 14 3Z",
  line: "M14 3C7.2 3 2.4 7.2 2.4 13.5q0 4.7 3.7 7.3L5 25.3l6.3-1.9Q25.6 25 25.6 13.5C25.6 7.2 20.8 3 14 3Z",
  detail: "M9.6 14v-2m4.4 5V9.5m4.4 5.5v-3.5",
});
export const MessagesSquare = MessageCircle;
export const Dice = icon("Die", {
  wash: "M5.2 6.8 17.9 3q3.3-.9 4.3 2.4L25 17.9q.9 3.3-2.4 4.3L10.1 25q-3.3.9-4.3-2.4L3 10.1q-.65-2.6 2.2-3.3Z",
  line: "M5.2 6.8 17.9 3q3.3-.9 4.3 2.4L25 17.9q.9 3.3-2.4 4.3L10.1 25q-3.3.9-4.3-2.4L3 10.1q-.65-2.6 2.2-3.3Z",
  solid:
    "M8.2 9a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2M17.5 6.7a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2M14 12.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2M10.5 18.1a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2M19.8 15.8a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2",
});
export const Ludo = icon("Ludo", {
  solid:
    "M3 7q0-4 4-4h5.2v9.2H3ZM7.6 6a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2ZM25 21q0 4-4 4h-5.2v-9.2H25Zm-4.6-2.2a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2Z",
  shade:
    "M25 7q0-4-4-4h-5.2v9.2H25ZM20.4 6a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2ZM3 21q0 4 4 4h5.2v-9.2H3Zm4.6-2.2a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 1 1 0-3.2Z",
});
export const Bell = icon("Notifications", {
  wash: "M6 14v-3a8 8 0 1 1 16 0v3l3 5q-11 5-22 0Z",
  line: "M6 14v-3a8 8 0 1 1 16 0v3q0 1.2 2.2 4.4 1 2.6-10.2 2.6T3.8 18.4Q6 15.2 6 14ZM11 24q3 2.8 6 0",
});
export const Send = icon("Send", {
  solid: "M2 5.5Q1.5 2 5 3.7L25 12q3.5 2 0 4L5 24.3Q1.5 26 2 22.5L5.5 15l13-1-13-1Z",
});
export const Image = icon("Photo", {
  line: "M9 3.5h10q5.5 0 5.5 5.5v10q0 5.5-5.5 5.5H9q-5.5 0-5.5-5.5V9q0-5.5 5.5-5.5Z",
  shade: "M4.2 19.5 10 14l4.3 4 4-3.8q1.5-1.4 3 0l3.1 3.1v2.2q0 5-5 5H9q-4.8 0-4.8-5Z",
  solid: "M11 7a2.8 2.8 0 1 1 0 5.6A2.8 2.8 0 0 1 11 7Z",
});
export const Video = icon("Video", {
  solid: "M2 10q0-5 5-5h7q5 0 5 5v8q0 5-5 5H7q-5 0-5-5Zm4-1v1.7h5V9Z",
  shade: "M21 11l3.5-3q1.8-1 1.8 1.6v8.8q0 2.6-1.8 1.6L21 17Z",
});
export const FileAudio = icon("AudioFile", {
  solid:
    "M10 6q0-1.2 1.4-1.4L23 2q2-.3 2 1.3v14q0 3-4.3 4c-6 1.4-6.9-5.6 0-6.5l2-.1V8L12 10.5V21q0 3.2-4.5 4c-6.5 1-6-5.5 0-6.4l2.5-.3Z",
});
export const Play = icon("Play", { solid: "M7 5.4Q7 1.8 10.5 4l14 8q3.1 2 0 4l-14 8Q7 26.2 7 22.6Z" });
export const Pause = icon("Pause", {
  solid: "M6 5q0-1 1-1h4q1 0 1 1v18q0 1-1 1H7q-1 0-1-1ZM16 5q0-1 1-1h4q1 0 1 1v18q0 1-1 1h-4q-1 0-1-1Z",
});
export const Sparkles = icon("Assist", {
  solid:
    "M11.5 5.3C13.6 12.9 14.6 14 22 16c-7.4 2-8.4 3.1-10.5 10.7C9.4 19.1 8.4 18 1 16 8.4 14 9.4 12.9 11.5 5.3Z",
  shade: "M21 1Q22.2 6 27 7q-4.8 1-6 6-1.2-5-6-6 4.8-1 6-6Z",
});
export const Languages = icon("Translate", {
  line: "M2 6h15M9.5 2v4M14.4 6q-2.6 10-11.9 14M6 10q2.7 5 6 6.7M13 25l6-14h.6L25.7 25M15.5 20.1H23",
});
export const Share2 = icon("Share", {
  shade: "M3 21Q2 9 15 8V2l11 10-11 10v-6Q7 16 3 21Z",
  line: "M3 21Q2 9 15 8V2l11 10-11 10v-6Q7 16 3 21Z",
});
export const MoreHorizontal = icon("Options", {
  solid:
    "M5 11.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM14 11.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM23 11.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z",
});
export const Swords = icon("Battle", {
  shade: "M3 3l6 1 14 18-2 2L4 9Z",
  solid: "M25 3l-6 1L4 22l2 2L24 9Z",
  line: "M3.3 16.8l8 7.9m5.4 0 8-7.9",
});
export const RefreshCw = icon("Refresh", { line: "M24.6 4.5V12h-7.5m7.5 0A10.7 10.7 0 1 0 24 18" });
export const ArrowLeft = icon("Back", { line: "M13 5l-9 9 9 9M5 14h19" });
export const ChevronDown = icon("Minimize", { line: "M5.2 10.3 14 19l8.8-8.7" });
export const ChevronRight = icon("Next", { line: "m10.5 6 8 8-8 8" });
export const X = icon("Close", { line: "m6.3 6.3 15.4 15.4M21.7 6.3 6.3 21.7" });
export const Plus = icon("Add", { line: "M14 4.5v19M4.5 14h19" });
export const Square = icon("Stop", {
  solid: "M4.5 9Q4.5 4.5 9 4.5H19Q23.5 4.5 23.5 9V19Q23.5 23.5 19 23.5H9Q4.5 23.5 4.5 19Z",
});
export const Trash2 = icon("Trash", {
  line: "M3 7h22M10 7V5q0-2 2-2h4q2 0 2 2v2M6 7l1.2 15q.2 3 3.3 3h7q3.1 0 3.3-3L22 7M11 12l.4 8M17 12l-.4 8",
});
