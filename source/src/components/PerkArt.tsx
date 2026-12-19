import React, { useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

// The silhouette, as well as the enamel, identifies each privilege in the small grid.
const enamel = {
  frame: ["#D8FCFF", "#44CFFF", "#1766E2", "#182379"],
  entrance: ["#FFF6CF", "#FF7D36", "#FC2841", "#860923"],
  entrance_banner: ["#FFD8FF", "#BD72FE", "#8624DA", "#460689"],
  profile_border: ["#DEFFF4", "#63FBDF", "#08A694", "#03596C"],
  profile_cover: ["#9048F3", "#FF6AA5", "#FFAF58", "#FFE6A5"],
  room_aura: ["#E1FBFF", "#5AE5FF", "#5572FF", "#3925AF"],
  chat_bubble: ["#FFF4FA", "#FF93C8", "#F62580", "#A0085C"],
  mic_skin: ["#FFE9CD", "#FF887A", "#CB1A47", "#750F49"],
  custom_id: ["#D5FBFF", "#70D8FF", "#2B80EA", "#262895"],
  custom_theme: ["#EEFFEF", "#96FFCF", "#00BEAE", "#00617A"],
  exclusive_banner: ["#FFCFFF", "#DA6EFD", "#7A2BDD", "#2D0A64"],
} as const;

const glint = (x: number, y: number, radius = 10) => (
  <Path
    d={`M${x} ${y - radius} q1 ${radius - 1} ${radius} ${radius} q${1 - radius} 1 ${-radius} ${radius} q-1 ${1 - radius} ${-radius} ${-radius} q${radius - 1} -1 ${radius} ${-radius}Z`}
    fill="#FFFCE7"
  />
);

/** Static vector illustrations. Status badges and actions belong to the parent tile. */
export function PerkArt({ type, size }: { type: string; size: number }) {
  const id = "perk" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const colors = Object.prototype.hasOwnProperty.call(enamel, type)
    ? enamel[type as keyof typeof enamel]
    : enamel.exclusive_banner;
  const gold = `url(#${id}gold)`, gem = `url(#${id}gem)`;
  const pale = "#FFF2C7", bronze = "#8E421B";
  const metal = { fill: gold, stroke: bronze, strokeWidth: 1.6, strokeLinejoin: "round" as const };
  const inlay = { fill: gem, stroke: gold, strokeWidth: 4, strokeLinejoin: "round" as const };

  // Each object has a material highlight and a contrasting edge for dark themes.
  function illustration() {
    switch (type) {
      case "frame":
        return <>
          <Circle cx={54} cy={57} r={38} fill="#0E2062" stroke={gold} strokeWidth={7} />
          <Circle cx={54} cy={57} r={34} stroke={gem} strokeWidth={7} fill="#121633" />
          <Circle cx={54} cy={57} r={30} fill="none" stroke={pale} strokeWidth={2} />
          {[0, 1].map(side => <G key={side} transform={side ? "translate(108 0) scale(-1 1)" : undefined}>
            <Path d="M37 89Q7 80 4 41L18 53Q22 75 37 89Z" {...metal} />
            <Path d="M6 62L20 72 31 88Q15 83 6 62Z" {...metal} />
            <Path d="M13 85Q30 84 47 93Q29 99 13 85Z" {...metal} />
            <Path d="M8 50L17 58 22 71Z" fill="#FFF4BE" />
          </G>)}
          <Path d="M33 29L27 10 43 18 54 3 65 18 81 10 75 29Q54 22 33 29Z" {...metal} />
          <Path d="M54 9L62 20 54 29 46 20Z" fill={gem} stroke={pale} strokeWidth={1.7} />
          <Path d="M42 92L54 81 66 92 54 104Z" fill={gem} stroke={gold} strokeWidth={3} />
          {glint(83, 34, 12)}{glint(22, 65, 7)}
        </>;
      case "entrance":
        return <>
          <Path d="M1 82L95 81 72 87ZM8 92L68 90 45 95Z" fill={gold} />
          <Path d="M4 35L19 37 15 44 5 41ZM104 35L89 37 93 44 103 41Z" {...inlay} />
          <Rect x={9} y={53} width={90} height={27} rx={6} fill="#120E26" stroke="#BC7725" strokeWidth={2} />
          <Path d="M7 68V51L18 40 29 22Q54 16 79 22L90 40 101 51V68L96 75H12Z" {...inlay} />
          <Path d="M23 41L32 25Q54 21 76 25L85 41Q54 37 23 41Z" fill="#141939" stroke="#FFB789" strokeWidth={2} />
          <Path d="M26 39L34 26 60 24 40 37ZM48 37L67 25H73L56 37Z" fill="#78BCFA" opacity={0.75} />
          <Path d="M16 45L33 48 46 58H64L75 48 93 45 77 41 28 42Z" fill="#FFB456" />
          <Path d="M28 43Q54 39 80 43L68 48 62 57H46L40 48Z" fill="#F63837" />
          <Path d="M24 64H84L77 73H31Z" fill="#1B102A" />
          <Path d="M30 66H78M39 70H69" stroke="#9D2940" strokeWidth={2} />
          {[0, 1].map(side => <G key={side} transform={side ? "translate(108 0) scale(-1 1)" : undefined}>
            <Path d="M10 47L33 52 41 61 14 57Z" fill="#2F1849" />
            <Path d="M12 48L31 53 36 58 16 55Z" fill="#EAFFFF" />
            <Path d="M12 61L22 63 27 72 14 71Z" fill="#290C2A" />
            <Path d="M10 71L32 75 54 74 54 78 8 77Z" fill={gold} />
          </G>)}
          <Path d="M48 51L54 49 60 51 54 57Z" fill={pale} />
          {glint(75, 21, 12)}{glint(22, 53, 8)}
        </>;
      case "entrance_banner":
        return <>
          <Path d="M3 43L31 48 34 84 3 78 13 62ZM105 43L77 48 74 84 105 78 95 62Z" {...inlay} />
          <Path d="M16 67L34 84 36 61ZM92 67L74 84 72 61Z" fill="#58105F" stroke={gold} strokeWidth={2} />
          <Path d="M16 35Q54 16 92 35L92 68Q54 52 16 68Z" {...inlay} />
          <Path d="M20 39Q54 22 88 39V48Q54 34 20 48Z" fill="#FFEBFF" opacity={0.35} />
          <Path d="M28 46L42 42M27 54L39 50M80 46L66 42M81 54L69 50" fill="none" stroke={pale} strokeWidth={2.2} />
          <Path d="M54 17L61 34 75 43 61 52 54 70 47 52 33 43 47 34Z" {...metal} />
          <Path d="M54 29L63 43 54 56 45 43Z" fill={gem} stroke={pale} strokeWidth={2} />
          {glint(79, 30, 10)}{glint(17, 69, 8)}
        </>;
      case "profile_border":
        return <>
          <Rect x={18} y={14} width={72} height={80} rx={15} {...inlay} />
          <Rect x={26} y={22} width={56} height={64} rx={11} fill="#123545" stroke={pale} strokeWidth={1.6} />
          <Path d="M29 33Q29 25 39 25H79Q51 38 29 64Z" fill="#2B7788" />
          <Circle cx={54} cy={44} r={12} fill={gold} />
          <Path d="M32 77Q35 59 54 59Q73 59 76 77Q54 82 32 77Z" fill={gold} />
          <Path d="M12 9L36 14 25 22 17 35ZM96 9L72 14 83 22 91 35ZM12 99L36 94 25 86 17 73ZM96 99L72 94 83 86 91 73Z" {...metal} />
          <Path d="M44 15L54 5 64 15 54 25ZM44 93L54 83 64 93 54 103Z" fill={gem} stroke={gold} strokeWidth={3} />
          {glint(88, 30, 10)}
        </>;
      case "profile_cover":
        return <>
          <G transform="rotate(-9 54 54)">
            <Rect x={9} y={22} width={90} height={67} rx={10} fill={gold} stroke={bronze} strokeWidth={2} />
            <Rect x={15} y={28} width={78} height={55} rx={5} fill={gem} stroke={pale} strokeWidth={1.6} />
            <Circle cx={68} cy={50} r={13} fill="#FFEE9B" />
            <Path d="M16 63L38 44 61 66 78 55 92 66V78Q92 82 88 82H20Q16 82 16 78Z" fill="#9E3F8C" />
            <Path d="M24 56L38 44 48 54 39 51 35 55 34 52Z" fill="#FFEBC6" />
            <Path d="M16 74L45 62 61 68 92 56V78Q92 82 88 82H20Q16 82 16 78Z" fill="#3C2377" />
            <Path d="M18 76L41 72 29 77 57 75 74 82H24Z" fill="#D27DDE" />
            <Path d="M21 31H55L21 48Z" fill="white" opacity={0.19} />
          </G>
          {glint(82, 19, 13)}{glint(21, 86, 7)}
        </>;
      case "room_aura":
        return <>
          <Ellipse cx={54} cy={79} rx={44} ry={15} fill="#25165E" stroke={gold} strokeWidth={4} />
          <Ellipse cx={54} cy={78} rx={33} ry={9} fill={gem} stroke="#8AF7FF" strokeWidth={2} />
          <Path d="M27 78L8 24 37 41 54 9 71 41 100 24 81 78Q54 88 27 78Z" fill={gem} opacity={0.56} />
          <Path d="M27 77L18 38 33 71 44 24 44 77ZM81 77L90 38 75 71 64 24 64 77Z" fill="#80EEFF" opacity={0.45} />
          <Path d="M54 13L62 39 81 46 62 54 54 75 46 54 27 46 46 39Z" {...metal} />
          <Path d="M54 30L63 46 54 58 45 46Z" fill="#FFFBDD" />
          <Path d="M12 62C-15 45 98 47 101 29 109 52 6 50 12 62Z" fill="#D0FEFF" />
          {glint(22, 23, 9)}{glint(83, 61, 8)}
        </>;
      case "chat_bubble":
        return <>
          <Path d="M19 54Q19 27 59 27Q102 27 102 58Q102 77 87 83L94 99 66 90Q19 90 19 54Z" fill="#A31767" stroke={gold} strokeWidth={3} />
          <Path d="M6 45Q6 12 49 12Q92 12 92 45Q92 79 42 79L16 92 21 73Q6 65 6 45Z" {...inlay} />
          <Path d="M12 46Q13 17 48 17Q69 17 79 27Q44 21 12 46Z" fill="#FFF4F6" opacity={0.55} />
          <Path d="M49 66C44 61 26 52 26 41C26 27 43 25 49 35C55 25 72 27 72 41C72 52 54 61 49 66Z" fill={gold} stroke="#A30C4C" strokeWidth={2} />
          <Path d="M49 59C26 46 28 34 38 34Q45 34 49 41Q53 34 60 34C70 34 72 46 49 59Z" fill="#FFF8E3" />
          {glint(80, 24, 10)}
        </>;
      case "mic_skin":
        return <G transform="rotate(13 54 54)">
          <Path d="M51 71H57V91L75 94V99H33V94L51 91Z" {...metal} />
          <Path d="M24 41V49A30 30 0 0 0 84 49V41" fill="none" stroke={gold} strokeWidth={7} strokeLinecap="round" />
          <Rect x={34} y={8} width={40} height={60} rx={20} {...inlay} />
          <Path d="M39 25H47M39 35H47M39 45H47M61 25H69M61 35H69M61 45H69" stroke={pale} strokeWidth={4} strokeLinecap="round" />
          <Rect x={51.5} y={10} width={5} height={43} fill={gold} />
          <Path d="M37 52H71Q68 65 54 65Q40 65 37 52Z" fill={gold} />
          <Circle cx={54} cy={58} r={4} fill="#F43878" />
          {glint(31, 16, 11)}{glint(87, 49, 7)}
        </G>;
      case "custom_id":
        return <G transform="rotate(-9 54 54)">
          <Rect x={8} y={24} width={92} height={65} rx={11} {...inlay} />
          <Path d="M14 34Q14 29 21 29H91L14 65Z" fill="#E4FDFF" opacity={0.24} />
          <Path d="M32 24L28 10 42 16 54 5 66 16 80 10 76 24Z" {...metal} />
          <Path d="M54 12L60 18 54 25 48 18Z" fill={gem} stroke={pale} strokeWidth={1} />
          <Path d="M27 39H47V46H41V66H47V73H27V66H33V46H27Z M53 39H65C88 39 88 73 65 73H53Z M61 46V66H65C77 66 77 46 65 46Z" fill={pale} fillRule="evenodd" />
          <Path d="M15 42V35Q15 31 20 31H26M93 70V77Q93 82 88 82H82" stroke={pale} strokeWidth={2.7} fill="none" />
          {glint(96, 29, 10)}
        </G>;
      case "custom_theme":
        return <>
          <Path d="M87 71C78 94 48 101 26 87C2 72 1 36 25 19C45 5 67 11 77 22Q84 31 73 42C65 51 69 60 81 59Q92 59 87 71Z" {...inlay} />
          <Path d="M19 35Q34 10 62 20Q35 22 19 54Z" fill="#E5FFFF" opacity={0.52} />
          {[[27, 47, "#FF5372"], [42, 29, "#8A3CEA"], [31, 69, "#246DDD"], [53, 80, "#F99028"]].map(([x, y, color]) =>
            <Circle key={x} cx={x} cy={y} r={8} fill={String(color)} stroke={pale} strokeWidth={2} />)}
          <Path d="M48 68Q47 52 62 53L68 61Q65 72 44 73Z" fill="#853ED8" stroke={pale} strokeWidth={2.5} />
          <Path d="M58 54L89 12Q96 4 101 10Q105 14 98 23L68 64Z" {...metal} />
          <Path d="M64 49L74 56 68 65 58 57Z" fill="#FFF0AD" />
          {glint(83, 26, 10)}
        </>;
      case "exclusive_banner":
        return <>
          <Path d="M17 25H91L97 85 73 75 54 94 35 75 11 85Z" fill="#5F219E" stroke={gold} strokeWidth={3} />
          <Path d="M23 19H85V78L54 102 23 78Z" {...inlay} />
          <Path d="M32 23H76V74L54 91 32 74Z" fill="#501483" stroke={pale} strokeWidth={1.6} />
          <Path d="M54 25H75V73L54 90Z" fill="#331175" />
          <Path d="M9 15H99V23H9Z M4 19L12 11 20 19 12 27ZM88 19L96 11 104 19 96 27Z" {...metal} />
          <Path d="M54 5L67 18 54 31 41 18Z" fill={gem} stroke={gold} strokeWidth={3} />
          <Path d="M38 61L34 41 45 48 54 34 63 48 74 41 70 61Z M38 64H70V69H38Z" {...metal} />
          <Path d="M54 44L60 52 54 60 48 52Z" fill={gem} stroke={pale} strokeWidth={1.5} />
          {glint(83, 20, 12)}{glint(24, 71, 8)}
        </>;
      default:
        return <>
          <Path d="M54 7L69 36 102 43 78 66 84 99 54 83 24 99 30 66 6 43 39 36Z" {...inlay} />
          <Path d="M54 26L61 49 81 56 61 63 54 85 47 63 27 56 47 49Z" {...metal} />
          {glint(80, 35, 10)}
        </>;
    }
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 108 108" accessible={false} pointerEvents="none">
      <Defs>
        <LinearGradient id={id + "gold"} x1="20%" y1="0%" x2="53%" y2="100%">
          <Stop offset="0" stopColor="#FFFED2" />
          <Stop offset=".25" stopColor="#F4B349" />
          <Stop offset=".42" stopColor="#FFF4B7" />
          <Stop offset=".60" stopColor="#FFCF72" />
          <Stop offset=".78" stopColor="#B76223" />
          <Stop offset="1" stopColor="#FFE68C" />
        </LinearGradient>
        <LinearGradient id={id + "gem"} x1="28%" y1="0%" x2="47%" y2="100%">
          <Stop offset="0" stopColor={colors[0]} />
          <Stop offset=".3" stopColor={colors[1]} />
          <Stop offset=".7" stopColor={colors[2]} />
          <Stop offset="1" stopColor={colors[3]} />
        </LinearGradient>
      </Defs>
      {illustration()}
    </Svg>
  );
}
