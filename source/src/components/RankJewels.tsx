import { memo, useId } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

// Each stone has a reflection, a table, a pavilion and a deep internal shadow.
type Stone = readonly [string, string, string, string];
const VIP: Stone[] = [
  ['#D6FFF7', '#41EAD4', '#048979', '#042D48'],
  ['#DBFCFF', '#55CDFF', '#1A64ED', '#131C69'],
  ['#F8E3FF', '#D787FF', '#8A28E7', '#380866'],
  ['#FFE5FA', '#FF83D8', '#DF247F', '#730647'],
  ['#FFF2D0', '#FFB146', '#E44F12', '#790E22'],
  ['#FFFAD6', '#FFC94A', '#AF680A', '#4E2210'],
  ['#FFEEFF', '#C598FF', '#7535F3', '#24096C'],
  ['#FFFDDD', '#88FAFF', '#217EF6', '#342882'],
];
const ROYAL: Stone[] = [
  ['#FAFFFF', '#9CD5FF', '#347DCF', '#122B5F'],
  ['#DBFFF5', '#38E6AB', '#008767', '#062F34'],
  ['#FFF6FF', '#EE97FF', '#9C23DC', '#370760'],
  ['#F8FCFF', '#85C6FF', '#2C63FF', '#120E66'],
  ['#FFE7EB', '#FF7268', '#DC1435', '#720121'],
  ['#FFFFE7', '#FFCF44', '#D3620D', '#541425'],
  ['#FFECFF', '#BCA7FF', '#6545DE', '#23115A'],
  ['#FFF6FF', '#F288FF', '#AB32F3', '#350461'],
];
const gold = ['#FFF6B4','#FFFEEF','#E9AE50','#9B491D','#FFE789','#FFF9DD','#C3792E','#713217','#FFD06E'];
const silver = ['#F8FBFF','#FFFFFF','#94B8DA','#365476','#D2F6FF','#FFFFFF','#809CC7','#354464','#B9DBFF'];
const rose = ['#FFE4B7','#FFFBE8','#FFAA83','#94403A','#FFC689','#FFF1D6','#F5996D','#862D32','#FFB698'];

type Paint = {
  stone: Stone; metal: string; rim: string; jewel: string; shade: string;
  detail: boolean; fine: boolean;
};
type Drawing = { n: number; p: Paint };

function Finish({id, colors, across = false}: {id: string; colors: readonly string[]; across?: boolean}) {
  return (
    <LinearGradient id={id} x1="0%" y1="0%" x2={across ? '100%' : '18%'} y2={across ? '14%' : '100%'}>
      {colors.map((color, i) => <Stop key={i} offset={i / (colors.length - 1)} stopColor={color} />)}
    </LinearGradient>
  );
}

const mirror = ['translate(0 0)', 'translate(160 0) scale(-1 1)'];

// Draw as a single native path so the points stay sharp at avatar sizes.
function Glint({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <Path transform={`translate(${x} ${y}) scale(${scale})`} fill="#FFFEEF"
    d="M0 -12 C1 -3 2 -1 11 0 C2 1 1 3 0 12 C-1 3 -2 1 -11 0 C-2 -1 -1 -3 0 -12Z" />;
}

// Hand-cut outer silhouettes. The glass table is inset on the same axis as its mount.
const cuts = [
  'M80 34 L121 61 L110 103 L80 124 L50 103 L39 61Z',
  'M80 28 L120 46 L122 85 L103 111 L80 128 L57 111 L38 85 L40 46Z',
  'M80 22 L123 61 L108 102 L80 131 L52 102 L37 61Z',
  'M80 37 C99 14 128 35 125 64 Q124 92 80 128 Q36 92 35 64 C32 35 61 14 80 37Z',
  'M80 25 L105 31 L124 53 L116 91 L80 130 L44 91 L36 53 L55 31Z',
  'M80 24 L103 38 L125 41 L122 79 Q118 104 80 129 Q42 104 38 79 L35 41 L57 38Z',
  'M80 18 L100 35 L121 42 L123 75 L111 104 L80 133 L49 104 L37 75 L39 42 L60 35Z',
  'M80 22 L97 36 L120 38 L124 67 L115 98 L80 130 L45 98 L36 67 L40 38 L63 36Z',
];

// Left-side metalwork for the eight VIP brooches. All the inner edges sit underneath the stone.
const wings = [
  ['M55 108 Q29 100 23 72 L41 84 L31 62 L54 76Z', 'M26 78 L53 104 L38 96Z'],
  ['M56 115 Q20 106 18 82 L34 88 L17 55 L47 70 L50 83Z', 'M20 60 L33 86 L45 88Z M22 87 L34 100 L53 109Z'],
  ['M57 115 C36 115 19 105 13 87 L34 94 Q15 78 13 42 L48 64Z', 'M16 48 L41 73 L45 89Z M18 92 L42 106 L51 110Z'],
  ['M60 115 Q26 120 19 101 L35 103 Q12 90 12 67 L26 75 Q13 62 12 31 L51 61Z', 'M15 38 Q19 69 44 82 L28 59Z M15 71 L40 93 L26 90Z M24 105 L48 111 L35 111Z'],
  ['M63 122 C37 123 24 118 16 103 L36 104 Q10 88 8 64 L24 73 L7 28 L35 50 L32 28 L58 57Z', 'M10 34 L40 61 L47 84Z M12 70 L39 92 L25 88Z M22 107 L48 115 L37 116Z M35 35 L45 54 L48 47Z'],
  ['M66 125 Q25 123 14 103 L35 105 Q14 94 9 70 L23 76 Q9 59 6 22 L42 48 L36 21 L63 47Z', 'M9 29 L43 55 L48 79 L22 55Z M14 76 L44 98 L24 90Z M20 107 L46 116 L37 116Z M39 27 L55 44 L46 47Z'],
  ['M68 123 Q24 128 12 109 L35 106 Q11 98 7 70 L23 76 Q7 53 5 15 L31 42 L30 19 L54 45 L50 15 L68 39Z', 'M8 22 L39 54 L45 81 L22 59Z M11 75 L43 99 L24 92Z M18 111 L46 116 L34 119Z M33 26 L48 47 L37 44Z M52 22 L65 37 L57 38Z'],
  ['M66 123 Q30 134 14 113 L38 107 Q9 100 5 70 L18 76 Q3 51 3 15 L28 36 L27 11 L51 41 L53 14 L68 44Z', 'M7 23 L39 51 L50 85 L20 59Z M9 75 L39 97 L23 94Z M20 115 L51 117 L36 122Z M30 19 L50 48 L37 42Z M55 21 L65 40 L56 42Z'],
];

function VipBrooch({ n, p }: Drawing) {
  const { metal, rim, jewel, shade, stone, detail, fine } = p;
  const [light, color, deep, black] = stone;
  const [outline, facets] = wings[n - 1];
  const cut = cuts[n - 1];
  return (
    <>
      {n === 6 && <Path d="M37 14 L57 24 L56 7 L80 23 L104 7 L103 24 L123 14 L121 55 L39 55Z" fill={metal} stroke={shade} strokeWidth={2}/>}
      {n >= 6 && <>
        <Circle cx={80} cy={73} r={58} fill={black} stroke={rim} strokeWidth={3} />
        {detail && <Circle cx={80} cy={73} r={53} fill="none" stroke={color} strokeWidth={1.6} />}
      </>}
      {n >= 3 && <Path d={n < 6
        ? 'M48 98 L80 116 L112 98 L118 127 L98 121 L80 141 L62 121 L42 127Z'
        : 'M33 95 L80 110 L127 95 L126 136 L99 126 L80 151 L61 126 L34 136Z'}
        fill={jewel} stroke={rim} strokeWidth={3.5} />}
      {mirror.map(transform => (
        <G key={transform} transform={transform}>
          <Path d={outline} fill={metal} stroke={shade} strokeWidth={3} />
          <Path d={facets} fill={n >= 5 ? jewel : light} />
          {detail && <Path d={outline} fill="none" stroke="#FFF7D8" strokeWidth={1.1} />}
          {fine && n >= 5 && <Path d="M15 39 L37 64 L41 74Z M18 82 L40 97 L26 91Z" fill="#FFFDE5" opacity={0.75} />}
          {n === 6 && <Path d="M36 118 C16 118 9 107 7 97 L25 102 L12 79 C26 82 44 91 45 110Z" fill={rim} stroke={shade} strokeWidth={2} />}
          {n === 6 && detail && <Path d="M20 86 L37 104 L29 102Z M14 102 L33 111 L23 112Z" fill={black}/>}
          {n >= 7 && <Path d="M3 47 L17 59 L23 83 L9 68Z M21 123 L48 117 L49 126 L32 132Z" fill={jewel} stroke={rim} strokeWidth={2} />}
        </G>
      ))}
      <Path d={cut} fill={metal} stroke={shade} strokeWidth={6} />
      <Path d={cut} fill={metal} stroke={rim} strokeWidth={3} />
      <Path d={cut} transform="translate(9.6 9) scale(.88)" stroke={black} strokeWidth={4} fill={jewel} />
      {detail && <G>
        <Path d="M46 63 L80 74 L61 93Z M114 63 L99 93 L80 74Z M80 115 L64 97 L80 86 L96 97Z" fill={deep} />
        <Path d="M80 76 L47 62 L66 48Z M66 98 L81 114 L79 86Z M113 64 L87 74 L97 94Z" fill={light} opacity={0.4} />
        <Path d="M55 57 Q78 36 105 56 L80 75Z" fill="#FFFFFF" opacity={0.23} />
        <Path d={cut} fill="none" stroke={light} strokeWidth={1.7} transform="translate(10.4 9.75) scale(.87)" />
      </G>}
      {n === 8 && <>
        <Path d="M80 3 L89 21 L109 16 L100 37 L80 46 L60 37 L51 16 L71 21Z" fill={metal} stroke={shade} strokeWidth={2} />
        <Path d="M80 11 L88 25 L80 37 L72 25Z" fill={jewel} stroke="#FFF9D1" strokeWidth={1.5} />
        <Path d="M80 15 L81 24 L87 25 L80 27 L77 32 L78 27 L73 25 L78 23Z" fill="#FFFFFF" />
      </>}
      {n !== 8 && n !== 4 && <Path d={n < 3 ? 'M80 20 L91 34 L80 44 L69 34Z' : 'M80 8 L93 27 L80 41 L67 27Z'} fill={rim} stroke={shade} strokeWidth={1.5} />}
      {n >= 3 && n !== 4 && n !== 8 && <Path d="M80 15 L87 27 L80 34 L73 27Z" fill={jewel} />}
      {/* Beveled monogram. No font fallback, synthetic bold or clipping at large system text sizes. */}
      <Path d="M47 54 L72 54 L68 59 L80 84 L92 59 L88 54 L113 54 L106 61 L84 104 L76 104 L54 61Z"
        fill={black} stroke={black} strokeWidth={3} />
      <Path d="M47 52 L72 52 L68 57 L80 82 L92 57 L88 52 L113 52 L106 59 L80 104 L54 59Z"
        fill={rim} stroke="#FFF6C9" strokeWidth={1.4} />
      <Path d="M57 55 L61 56 L80 94 L99 55 L106 55 L80 101Z" fill="#FFFADA"/>
      {n >= 6 && <Path d="M80 114 L91 126 L80 144 L69 126Z" fill={rim} stroke={shade} strokeWidth={2}/>}
      {n >= 6 && detail && <Path d="M80 120 L86 127 L80 137 L74 127Z" fill={jewel}/>}
      {detail && <Glint x={n === 4 ? 108 : 56} y={n === 4 ? 38 : 54} scale={0.85}/>}
      {fine && n >= 4 && <Glint x={128} y={95} scale={0.65}/>}
    </>
  );
}

// Knight is a closed silver helm with an ice-blue plume. Higher ranks wear coronets.
function Helm({ p }: { p: Paint }) {
  const { metal, rim, shade, jewel, stone, detail } = p;
  return (
    <>
      <Path d="M75 57 C60 20 85 6 115 15 Q138 21 135 54 L120 42 L123 55 Q106 32 91 44 L86 58Z" stroke={shade} strokeWidth={4} fill={jewel} />
      {detail && <Path d="M77 46 C73 15 110 11 124 31 C105 22 86 31 82 49Z" fill={stone[0]} />}
      <Path d="M22 44 L56 61 L50 105 L80 129 L110 105 L104 61 L138 44 L126 97 Q116 127 80 144 Q44 127 34 97Z" fill={jewel} stroke={rim} strokeWidth={4}/>
      <Path d="M28 53 L52 70 L53 88Z M132 53 L108 70 L107 88Z" fill={stone[0]} />
      <Path d="M45 79 Q42 42 80 37 Q118 42 115 79 L110 110 L80 132 L50 110Z" fill={metal} stroke={shade} strokeWidth={4} />
      <Path d="M82 42 Q110 52 110 77 L83 94Z" fill={shade}/>
      <Path d="M78 42 Q52 50 51 77 L78 94Z" fill="#F5FCFF" />
      <Path d="M37 67 L80 81 L123 67 L112 96 L80 125 L48 96Z" fill={rim} stroke={shade} strokeWidth={3} />
      <Path d="M44 74 L78 85 L78 96 L50 86Z M116 74 L82 85 L82 96 L110 86Z" fill={stone[3]}/>
      <Path d="M80 99 L54 91 L80 122Z" fill={stone[1]} />
      <Path d="M80 99 L106 91 L80 122Z" fill={shade} />
      <Path d="M80 28 L91 46 L80 66 L69 46Z" fill={jewel} stroke={rim} strokeWidth={4} />
      {detail && <Glint x={57} y={57} />}
    </>
  );
}

// Embossed silhouettes and rim placement for Baron through Sovereign.
const coronets: readonly [string, number, number][] = [
  ['M36 108 L24 58 Q56 107 80 35 Q104 107 136 58 L124 108Z', 24, 58],
  ['M31 108 L18 51 L47 77 L52 42 L68 69 L80 26 L92 69 L108 42 L113 77 L142 51 L129 108Z', 18, 51],
  ['M29 108 L16 46 Q54 99 49 37 Q66 76 80 23 Q94 76 111 37 Q106 99 144 46 L131 108Z',16,46],
  ['M29 108 L13 48 L48 78 L42 31 L61 62 L80 17 L99 62 L118 31 L112 78 L147 48 L131 108Z',13,48],
  ['M28 108 L15 56 Q46 99 43 50 Q63 83 80 34 Q97 83 117 50 Q114 99 145 56 L132 108Z',15,56],
  ['M25 108 L13 50 L41 72 L42 37 L65 64 L80 24 L95 64 L118 37 L119 72 L147 50 L135 108Z',13,50],
  ['M23 108 L11 48 Q39 91 40 37 Q64 78 80 20 Q96 78 120 37 Q121 91 149 48 L137 108Z',11,48],
];
function Coronet({ n, p }: Drawing) {
  const { metal, rim, jewel, shade, stone, detail, fine } = p;
  if (n === 1) return <Helm p={p} />;
  const [cut, tipX, tipY] = coronets[n - 2];
  const [light, color, deep, black] = stone;
  const band = 'M26 94 Q80 78 134 94 L130 122 Q80 135 30 122Z';
  return (
    <>
      {n === 8 && <Path d="M8 80 L7 40 L32 53 L26 15 L52 32 L52 6 L80 30 L108 6 L108 32 L134 15 L128 53 L153 40 L152 80Z"
        fill={metal} stroke={shade} strokeWidth={2.2} />}
      {n >= 6 && <>
        <Path d="M20 88 C9 53 24 20 60 26 Q80 13 100 26 C136 20 151 53 140 88Z" fill={jewel} stroke={shade} strokeWidth={4} />
        <Path d="M24 79 Q7 19 65 29 M136 79 Q153 19 95 29 M39 75 Q26 27 80 22 Q134 27 121 75"
          fill="none" stroke={rim} strokeWidth={6} />
        <Path d="M57 69 Q56 30 80 21 Q104 30 103 69 L80 44Z" fill={black} opacity={0.75} />
        <Path d="M80 27 L80 48" stroke={rim} strokeWidth={6} />
        {n === 8 && <Path d="M80 3 L89 15 L80 29 L71 15Z" fill={jewel} stroke={rim} strokeWidth={3}/>}
        {n !== 8 && <Circle cx={80} cy={17} r={8} fill={metal} stroke={shade} strokeWidth={1.5} />}
      </>}
      <Path d={cut} fill={metal} stroke={shade} strokeWidth={5} />
      <Path d={cut} fill={metal} stroke="#FFF4BB" strokeWidth={1.25} />
      {mirror.map(transform => (
        <G key={transform} transform={transform}>
          {n <= 3 ? <Circle cx={tipX} cy={tipY} r={8} stroke={shade} strokeWidth={1.75} fill={rim} />
            : <Path d={`M${tipX} ${tipY - 13} l8 10 -6 15 -10 -10Z`} fill={jewel} stroke={rim} strokeWidth={3} />}
          {n >= 4 && <Path d="M17 61 L44 83 L31 89Z" fill={jewel} stroke={rim} strokeWidth={2} />}
          {n >= 3 && n < 6 && <Circle cx={n === 3 ? 52 : n === 4 ? 49 : 42} cy={n === 3 ? 42 : n === 4 ? 37 : 31} r={7.5} stroke={shade} strokeWidth={1.5} fill={rim} />}
          {n >= 5 && <Path d="M46 51 L63 76 L51 83Z" fill={deep} stroke={rim} strokeWidth={2} />}
          {n >= 4 && detail && <Path d="M50 94 C31 83 39 63 55 71 C61 74 62 81 57 84 Q61 77 52 76 C41 78 57 96 65 73 L66 99Z" fill={rim} stroke={shade} strokeWidth={1.4} />}
          {n >= 7 && <>
            <Path d="M28 99 Q4 99 7 76 L19 88 L11 66 L35 90 L34 112 L18 119 L15 107Z" fill={metal} stroke={shade} strokeWidth={2} />
            <Path d="M38 115 Q27 138 43 145 Q59 146 55 128" stroke={rim} strokeWidth={2.8} fill="none"/>
            <Path d="M33 115 L42 128 L34 142 L25 128Z" fill={jewel} stroke={rim} strokeWidth={2} />
          </>}
        </G>
      ))}
      {n < 6 && <Path d={n < 4
        ? 'M80 18 L93 38 L80 58 L67 38Z'
        : 'M80 8 L96 30 Q89 34 87 46 Q101 31 107 49 Q96 44 89 56 L80 77 L71 56 Q64 44 53 49 Q59 31 73 46 Q71 34 64 30Z'}
        fill={rim} stroke={shade} strokeWidth={1.8} />}
      {n < 6 && <Path d={n < 4 ? 'M80 26 L87 38 L80 50 L73 38Z' : 'M80 14 L89 30 L80 45 L71 30Z'} fill={jewel} />}
      {n >= 6 && <Path d="M80 30 L93 47 L80 64 L67 47Z" fill={jewel} stroke={rim} strokeWidth={3} />}
      <G transform={n === 2 ? 'translate(9.6 12.6) scale(.88)' : undefined}>
        <Path d={band} fill={rim} stroke={shade} strokeWidth={4}/>
        <Path d="M30 98 Q80 84 130 98 L127 115 Q80 125 33 115Z" fill={black} stroke={metal} strokeWidth={2}/>
        <Path d="M36 101 L58 95 L50 106 L60 113 L38 112Z M124 101 L102 95 L110 106 L100 113 L122 112Z" fill={jewel}/>
        <Path d="M32 120 Q80 131 128 120" stroke="#FFFBC8" strokeWidth={2} fill="none" />
        {detail && <>
          <Path d="M45 94 L54 105 L45 116 L36 105Z M115 94 L124 105 L115 116 L106 105Z" fill={rim} />
          <Path d="M45 99 L50 105 L45 111 L40 105Z M115 99 L120 105 L115 111 L110 105Z" fill={jewel}/>
        </>}
      </G>
      {n >= 4 && <Path d="M80 108 L92 128 L80 151 L68 128Z" fill={jewel} stroke={rim} strokeWidth={3} />}
      {n >= 4 && detail && <Path d="M74 130 L80 144 L79 130 L86 128 L80 127 L80 117Z" fill={light} />}
      {/* The central mount projects over both edges of the band. */}
      {n === 8 ? <G>
        <Path d="M80 68 C52 42 21 82 50 111 L80 140 L110 111 C139 82 108 42 80 68Z" fill={rim} stroke={shade} strokeWidth={3} />
        <Path d="M80 79 C57 52 33 83 56 105 L80 129 L104 105 C127 83 103 52 80 79Z" fill={jewel} stroke="#FFF5C1" strokeWidth={2}/>
        <Path d="M51 83 L64 69 L80 80 L62 94Z M99 69 L109 83 L95 98 L80 80Z" fill={light} opacity={0.78}/>
        <Path d="M51 86 L79 96 L80 126 L59 104Z" fill={black}/>
        <Path d="M108 86 L79 96 L80 126 L102 104Z" fill={deep}/>
        <Path d="M63 85 L80 81 L97 85 L94 98 L80 113 L65 98Z" fill={jewel}/>
        <Path d="M63 85 L79 94 L96 85 L80 81Z M79 114 L65 98 L78 105 L94 98Z" fill={light} opacity={0.8}/>
        {detail && <Glint x={60} y={71} scale={0.73}/>}
      </G> : <G transform={n <= 3 ? 'translate(17.6 27) scale(.78)' : n <= 6 ? 'translate(8 11) scale(.9)' : undefined}>
        <Path d="M80 51 L97 75 L111 91 L102 114 L80 139 L58 114 L49 91 L63 75Z" fill={rim} stroke={shade} strokeWidth={2} />
        <Path d="M80 60 L103 92 L80 129 L57 92Z" fill={jewel} stroke="#FFF6C0" strokeWidth={2} />
        <Path d="M80 64 L80 88 L60 92Z" fill={light} />
        <Path d="M100 92 L80 87 L80 126Z" fill={deep} />
        <Path d="M60 92 L80 89 L80 126Z" fill={black} />
        <Path d="M80 74 L91 92 L80 114 L69 92Z" fill={color}/>
        <Path d="M69 92 L80 100 L91 92 L80 109Z" fill={light} opacity={0.85}/>
        {fine && <Path d="M80 74 L69 92 L80 88 L91 92Z" fill="#FFFFFF" opacity={0.6} />}
      </G>}
      {detail && <Glint x={36} y={90} scale={0.86} />}
      {fine && <Glint x={n >= 6 ? 97 : 84} y={n >= 6 ? 24 : 30} scale={0.7} />}
    </>
  );
}

export type JewelProps = { tier: number; size: number; royal?: boolean };
export const RankJewel = memo(function RankJewel({ tier, size, royal }: JewelProps) {
  const id = 'rank' + useId().replace(/[^a-zA-Z0-9]/g, '');
  if (!Number.isInteger(tier) || tier < 1 || tier > 8 || !Number.isFinite(size) || size <= 0) return null;
  const stone = (royal ? ROYAL : VIP)[tier - 1];
  const colors = tier === 1 || (!royal && tier === 2) ? silver : !royal && tier === 4 ? rose : gold;
  const p: Paint = {
    stone, shade: colors[7], metal: `url(#${id}M)`, rim: `url(#${id}R)`, jewel: `url(#${id}J)`,
    detail: size >= 40, fine: size >= 72,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 160 160" accessible={false} pointerEvents="none">
      <Defs>
        <Finish id={id + 'M'} colors={colors} />
        <Finish id={id + 'R'} colors={colors} across />
        <Finish id={id + 'J'} colors={stone} />
      </Defs>
      <G strokeLinejoin="round" strokeLinecap="round">
        {royal ? <Coronet n={tier} p={p} /> : <VipBrooch n={tier} p={p} />}
      </G>
    </Svg>
  );
});
