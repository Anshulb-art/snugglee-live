import React, { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { VerificationBadge } from './VerificationBadge';

export type LevelTrack = 'user' | 'host' | 'gifter';
type Track = LevelTrack | 'founder' | 'verified';
type Jewel = {
  rim: string; jewel: string;
  metal: string; enamel: string; beam: string; well: string;
};

// Left-hand cuts, reflected around x=80. Each order has its own outline,
// polished bevel, inset gemstone and two reflected highlights.
const cuts = [
  { // Hammered bronze, bifurcated silk ribbon
    alloy: ['#FFF4D1', '#ED995E', '#83391B'], stone: '#EB9544',
    shape: 'M80 80L55 149L42 131L19 135L45 74Z',
    face: 'M68 89L54 141L43 126L25 130L47 82Z',
    glint: 'M28 128L48 89L37 124Z M43 126L60 99L53 139Z',
    cap: 'M36 58L43 27L80 15L117 27L124 58Z',
  },
  { // Silver kites
    alloy: ['#F8FFFF', '#ADD7FF', '#395777'], stone: '#93C6FE',
    shape: 'M56 48L12 42L23 72L12 102L56 97Z',
    face: 'M43 52L18 47L29 72L18 97L43 91Z',
    glint: 'M18 47L29 72L38 68Z M18 97L29 72L36 80Z',
    cap: 'M80 8L107 27L117 79L80 130L43 79L53 27Z',
  },
  { // Rose-gold swallowtail
    alloy: ['#FFF6ED', '#FFA894', '#842750'], stone: '#FF8DA8',
    shape: 'M54 33Q26 37 11 22Q9 63 29 73L16 71Q18 89 36 96L12 122L34 119L44 138L68 86Z',
    face: 'M49 40Q29 41 16 31Q15 62 47 76L22 77Q26 88 47 93L22 116L39 113L43 129L59 83Z',
    glint: 'M17 33Q19 53 44 66L41 49Z M26 113L48 94L38 112Z M42 114L44 126L54 95Z',
    cap: 'M29 70L39 24Q61 28 80 10Q99 28 121 24L131 70L80 145Z',
  },
  { // Eight-point order of the compass
    alloy: ['#FCF7FF', '#CDA8FF', '#523485'], stone: '#BC78FF',
    shape: 'M76 45L31 19L31 52L4 73L31 94L24 127L76 102Z',
    face: 'M64 49L36 27L37 56L12 73L37 90L31 119L64 102Z',
    glint: 'M36 27L48 62L37 56Z M12 73L37 56L40 72Z M31 119L37 90L56 93Z',
    cap: 'M80 4L126 73L80 150L34 73Z',
  },
  { // Laurel branch
    alloy: ['#FFFACF', '#FFCE62', '#A25112'], stone: '#FFCC58',
    shape: 'M71 119Q39 133 20 104L32 104Q12 94 9 73L20 78Q4 57 16 31L30 49Q30 28 49 18L40 65L56 97Z',
    face: 'M25 86Q14 71 17 43Q29 58 25 86Z M38 101Q21 99 15 82Q27 85 38 101Z M57 119Q36 118 29 108Z',
    glint: 'M18 45Q18 65 25 85L26 64Z M17 83Q25 95 35 99L28 89Z M30 108L40 115L53 118Z',
    cap: 'M34 59Q37 30 55 31L45 14L67 25L80 4L93 25L115 14L105 31Q123 30 126 59L80 143Z',
  },
  { // Enamel butterfly
    alloy: ['#FFF2F7', '#FFB578', '#B13535'], stone: '#FF578A',
    shape: 'M50 54Q31 26 5 20Q4 65 28 76Q7 80 14 114L26 104Q29 122 45 131L57 91Z',
    face: 'M45 58Q27 32 10 28Q10 63 42 79Q18 76 18 105L29 98L41 123Z',
    glint: 'M11 30Q17 60 41 76L32 53Z M19 102Q19 84 39 83L27 97Z M30 99L39 118L40 95Z',
    cap: 'M38 43L46 11L67 29L80 5L93 29L114 11L122 43L80 148Z',
  },
  { // Cluster of blue ice
    alloy: ['#ECFFFF', '#7EE6FC', '#4851B2'], stone: '#72E8FF',
    shape: 'M60 38L41 7L34 41L12 24L20 65L3 57L19 100L12 110L47 126L63 97Z',
    face: 'M55 41L43 16L37 53L18 33L26 73L10 65L26 102L20 108L44 119Z',
    glint: 'M18 33L26 73L38 78Z M43 16L37 53L45 61Z M10 65L26 102L36 99Z M22 108L41 105L43 118Z',
    cap: 'M80 3L101 28L122 42L80 151L38 42L59 28Z',
  },
  { // Platinum flight
    alloy: ['#FFFFF6', '#FDDEA0', '#A96A35'], stone: '#63F7EA',
    shape: 'M51 47Q21 31 4 9Q2 40 14 55L4 49Q7 79 21 86L11 85Q16 110 54 116L61 81Z',
    face: 'M48 53Q22 38 9 22Q12 54 41 73L11 58Q18 84 47 94L19 92Q31 109 55 111Z',
    glint: 'M10 24Q17 52 41 72L31 54Z M12 60Q20 78 46 93L39 81Z M21 94Q36 107 52 110L37 100Z',
    cap: 'M36 46L47 23L67 21L80 3L93 21L113 23L124 46L80 148Z',
  },
  { // Amethyst spears
    alloy: ['#FFFAF8', '#DBADFF', '#963EAD'], stone: '#E078FF',
    shape: 'M64 52L34 4L31 52L14 12L9 63L20 91L4 105Q13 129 40 122L58 112Z',
    face: 'M53 51L38 17L34 69L17 30L15 63L27 94L10 106Q19 122 42 116L53 106Z',
    glint: 'M17 30L15 63L27 94Z M38 17L34 69L48 71Z M10 106Q24 115 44 108L29 98Z',
    cap: 'M41 54L52 9L69 25L80 3L91 25L108 9L119 54L80 150Z',
  },
  { // The sunbird
    alloy: ['#FFFFD6', '#FFCD53', '#AD4114'], stone: '#FF7656',
    shape: 'M55 52Q26 20 45 4Q13 13 24 48Q13 41 5 23Q0 68 23 76L4 72Q10 98 32 103Q21 121 36 137L47 116L59 124Z',
    face: 'M47 54Q23 19 36 13Q21 23 31 59L10 39Q13 68 43 81L12 79Q24 105 44 97Q28 111 35 128L48 105Z',
    glint: 'M11 40Q18 67 42 80L29 60Z M14 81Q24 96 42 95L30 86Z M35 126Q36 112 44 101L44 113Z',
    cap: 'M32 64L52 8L67 23L80 2L93 23L108 8L128 64L80 154Z',
  },
] as const;

const stones = {
  gifter: ['#420C33', '#A61465', '#FF467A', '#FFCCBA'],
  host: ['#041B37', '#06598A', '#02D6C1', '#B0FFF8'],
  user: ['#22105B', '#4222A0', '#8783FF', '#BDEAFF'],
  founder: ['#360924', '#890628', '#F33942', '#FFCCA7'],
  verified: ['#032E6A', '#0F6DC4', '#3BAFFF', '#CBF6FF'],
};

function Stone({ x, y, radius, color, jewel }: { x: number; y: number; radius: number; color: string; jewel: Jewel }) {
  return <G transform={`translate(${x} ${y}) scale(${radius / 10})`}>
    <Path d="M0 -12L10 0L0 12L-10 0Z" fill={color} stroke={jewel.metal} strokeWidth={3} />
    <Path d="M0 -10L-8 0L0 2Z" fill="white" opacity={.88} />
    <Path d="M8 0L0 10V2Z" fill={jewel.rim} opacity={.6} />
    <Path d="M0 -10L8 0L0 2Z" fill="white" opacity={.26} />
  </G>;
}

function Heart({ jewel: p }: { jewel: Jewel }) {
  return <>
    <Path d="M80 103C63 90 45 77 45 62C45 42 67 36 80 50C93 36 115 42 115 62C115 77 97 90 80 103Z" stroke={p.rim} strokeWidth={3} fill={p.metal}/>
    <Path d="M80 96L52 68L51 58L57 50L68 49L80 58L92 49L103 50L109 58L108 68Z" fill="#FD325B" stroke="#812144" strokeWidth={1.6}/>
    <Path d="M51 58L65 67L52 68L80 96L57 68L80 58L68 49L57 50Z M80 58L92 49L103 50L97 67Z" fill="#FF8C9C"/>
    <Path d="M56 56L65 51L75 58L64 63Z M80 58L87 67L80 94L73 67Z" fill="#FFD4B9"/>
    <Path d="M52 68L73 67L80 96Z M87 67L108 68L80 96Z M80 58L97 67L87 67Z" fill="#C30449"/>
    <Path d="M108 68L97 67L80 96Z M103 50L109 58L97 67Z" fill="#750639"/>
    <Path d="M54 58L58 51L68 50L64 56Z M70 67L79 59L75 67Z M94 50L90 57L83 58Z" fill="white"/>
  </>;
}

function Mic({ jewel: p }: { jewel: Jewel }) {
  return <>
    <Path d="M47 59V78M53 54V72M107 54V72M113 59V78" stroke={p.jewel} strokeLinecap="round" strokeWidth={3}/>
    <Path d="M77 88H83V96L94 99V102H66V99L77 96Z" fill={p.metal} stroke="#FFF5C9"/>
    <Path d="M59 66Q59 89 80 89T101 66" fill="none" stroke={p.metal} strokeWidth={6} strokeLinecap="round"/>
    <Path d="M65 55a15 15 0 0 1 30 0V66a15 15 0 0 1-30 0Z" fill={p.metal} stroke="#FFF5CF" strokeWidth={1.6}/>
    <Path d="M66 54H75M66 61H75M67 68H75M85 54H94M85 61H94M85 68H93" fill="none" stroke={p.rim} strokeWidth={3.5} strokeLinecap="round"/>
    <Path d="M70 50Q74 42 82 44L78 48Z" fill="#FFF"/>
    <Circle cx={80} cy={73} r={3.3} fill={p.jewel} stroke="#FFF8D4"/>
  </>;
}

function Star({ jewel: p }: { jewel: Jewel }) {
  return <>
    <Path d="M80 35L90 57L115 60L97 77L102 102L80 90L58 102L63 77L45 60L70 57Z" stroke={p.rim} strokeWidth={4} strokeLinejoin="round" fill={p.metal}/>
    <Path d="M80 35L90 57L115 60L97 77L102 102L80 90L58 102L63 77L45 60L70 57Z" fill={p.metal} stroke="#FFFAE3" strokeWidth={1.4}/>
    <Path d="M80 35V71L70 57Z M115 60L80 71L90 57Z M102 102L80 71L97 77Z M58 102L80 71L80 90Z M45 60L80 71L63 77Z" fill="#FFFBE5"/>
    <Path d="M80 35L89 57L80 71Z M115 60L97 77L80 71Z M102 102L80 90L80 71Z M58 102L63 77L80 71Z" fill="#923959" opacity={.36}/>
    <Stone x={80} y={71} radius={9} color={p.jewel} jewel={p}/>
  </>;
}

function Diadem({ jewel: p }: { jewel: Jewel }) {
  return <>
    <Path d="M31 54L56 67L53 43L68 59L80 31L92 59L107 43L104 67L129 54L115 100Q80 111 45 100Z" stroke={p.rim} strokeWidth={4} fill={p.metal}/>
    <Path d="M44 69L59 79L60 60L68 75L80 50L92 75L100 60L101 79L116 69L110 89Q80 96 50 89Z" fill={p.enamel} stroke="#FFF2BC" strokeWidth={1.5}/>
    {([0,1] as const).map(i=><G key={i} transform={i ? 'translate(160 0) scale(-1 1)' : undefined}>
      <Path d="M42 70Q62 71 64 94M55 56Q72 81 70 95" stroke={p.metal} strokeWidth={4} fill="none"/>
      <Circle cx={31} cy={53} r={5} fill={p.metal} stroke="#FFF5CD"/>
      <Circle cx={53} cy={43} r={3.5} fill={p.metal} stroke="#FFF5CD"/>
      <Path d="M51 94L55 91L59 95L55 98ZM61 96L65 93L69 97L65 100Z" fill="#FFFAE3"/>
    </G>)}
    <Path d="M44 99Q80 108 116 99L114 106Q80 117 46 106Z" fill={p.metal} stroke="#FFF5B8" strokeWidth={1.5}/>
    <Stone x={80} y={77} radius={16} color="#FF3436" jewel={p}/>
    <Stone x={80} y={33} radius={7} color="#F93F3E" jewel={p}/>
  </>;
}

type CrestProps = { size: number } & (
  | { track: LevelTrack; level: number }
  | { track: 'founder' | 'verified'; level?: never }
);
export function AchievementCrest({ track, level, size }: CrestProps) {
  const id = 'order' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const founder = track === 'founder', verified = track === 'verified';
  const compact = size < 44;
  const rank = founder ? 10 : verified ? 5 : Number(level) / 10;
  const cut = cuts[rank - 1];
  const [pearl, shine, bronze] = (verified ? cuts[1] : cut).alloy;
  const [rim, body, jewel, light] = stones[track];
  const p = {
    rim, jewel, metal: `url(#${id}metal)`, enamel: `url(#${id}enamel)`,
    beam: `url(#${id}beam)`, well: `url(#${id}well)`,
  };
  const accent = founder || verified ? jewel : cut.stone;
  const badgeSize = size*.47;
  return <View style={{ width:size, height:size, alignItems:'center' }} accessible={false}>
    <Svg width={size} height={size} viewBox="0 0 160 160" accessible={false}>
      <Defs>
        <LinearGradient id={id+'metal'} x1="20%" x2="65%" y1="0%" y2="100%">
          {[pearl,shine,pearl,bronze,shine,'#FFFEF6',shine,bronze,shine,pearl].map((c,i) =>
            <Stop key={i} offset={i/9} stopColor={c}/>)}
        </LinearGradient>
        <LinearGradient id={id+'enamel'} x1="20%" x2="55%" y1="0%" y2="100%">
          {[light,jewel,body,rim,jewel].map((c,i) => <Stop key={i} offset={i/4} stopColor={c}/>)}
        </LinearGradient>
        <RadialGradient id={id+'well'} cx="50%" cy="28%" r="80%">
          <Stop offset="0" stopColor={jewel}/><Stop offset=".54" stopColor={body}/>
          <Stop offset=".83" stopColor={rim}/><Stop offset="1" stopColor={jewel}/>
        </RadialGradient>
        <RadialGradient id={id+'beam'} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={accent} stopOpacity={.6}/><Stop offset="1" stopColor={jewel} stopOpacity={0}/>
        </RadialGradient>
      </Defs>
      {!compact && <Circle cx={80} cy={77} r={77} fill={p.beam}/>}
      <Path d={cut.cap} fill={p.metal} stroke={bronze} strokeWidth={1.8} strokeLinejoin="round"/>
      {[0,1].map(side=><G key={side} transform={side ? 'translate(160 0) scale(-1 1)' : undefined}>
        <Path d={cut.shape} fill={p.metal} stroke={bronze} strokeWidth={2} strokeLinejoin="round"/>
        <Path d={cut.face} fill={p.enamel} stroke={pearl} strokeWidth={1.1} strokeLinejoin="round"/>
        {!compact && <Path d={cut.glint} fill={light} opacity={.8}/>}
      </G>)}
      <Circle cx={80} cy={74} r={49} fill={bronze} stroke={rim} strokeWidth={2}/>
      <Circle cx={80} cy={72} r={49} fill={p.metal} stroke={pearl} strokeWidth={1.4}/>
      <Circle cx={80} cy={72} r={43} fill={p.well} stroke={bronze} strokeWidth={2}/>
      {!compact && <>
        <Circle cx={80} cy={72} r={40} stroke={pearl} opacity={.82} strokeWidth={1.1} fill="none"/>
        <Path d="M42 69Q51 26 95 37L74 44L59 66Z M108 96L100 91L87 108Z" fill={light} opacity={.2}/>
        <Path d="M43 40A48 48 0 0 1 82 24M127 79A48 48 0 0 1 115 104" stroke="white" strokeWidth={1.8} strokeLinecap="round" fill="none"/>
        {rank >= 5 && [30,130].map(x=><Stone key={x} x={x} y={75} radius={6.6} color={accent} jewel={p}/>)}
      </>}
      {rank >= 2 && <Stone x={80} y={rank > 5 ? 19 : 21} radius={rank > 5 ? 12 : 9} color={accent} jewel={p}/>}
      {track === 'host' && <Mic jewel={p}/>}
      {track === 'user' && <Star jewel={p}/>}
      {track === 'gifter' && <Heart jewel={p}/>}
      {founder && <Diadem jewel={p}/>}
      {level && !compact ? <>
        {rank >= 6 ? <>
          <Path d="M35 111L14 108L22 121L17 135L54 131L106 131L143 135L138 121L146 108L125 111Z" fill={p.enamel} stroke={p.metal} strokeWidth={2} strokeLinejoin="round"/>
          <Path d="M35 112L47 137L31 128ZM125 112L113 137L129 128Z" fill={rim}/>
        </> : rank >= 3 ? <Path d="M37 118L18 112L27 124L20 132L37 130M123 118L142 112L133 124L140 132L123 130" fill={p.metal} stroke={bronze} strokeWidth={2}/> : null}
        {rank <= 2 ? <>
          <Path d="M54 105H106L119 122L106 139H54L41 122Z" fill={p.metal} stroke={bronze} strokeWidth={1.8}/>
          <Path d="M56 109H104L114 122L104 135H56L46 122Z" fill={rim} stroke={pearl}/>
        </> : <>
          <Path d="M30 109Q80 103 130 109L125 136Q80 144 35 136Z" fill={p.metal} stroke={bronze} strokeWidth={1.8} strokeLinejoin="round"/>
          <Path d="M35 112Q80 106 125 112L121 133Q80 140 39 133Z" fill={rim} stroke={pearl} strokeWidth={1.2}/>
          {rank < 8 ? <Path d="M42 121L50 118L55 121L50 124Z M118 121L110 118L105 121L110 124Z" fill={shine}/>
            : [48,112].map(x=><Stone key={x} x={x} y={122} radius={5.5} color={accent} jewel={p}/>)}
        </>}
      </> : <Stone x={80} y={123} radius={13} color={accent} jewel={p}/>}
      {!compact && <Path d="M111 20Q112 31 123 32Q112 33 111 44Q110 33 99 32Q110 31 111 20Z M34 78Q35 86 43 87Q35 88 34 96Q33 88 25 87Q33 86 34 78Z" fill="white"/>}
    </Svg>
    {verified && <View style={{ position:'absolute',top:(size*.45)-(badgeSize/2) }}>
      <VerificationBadge size={badgeSize} decorative/>
    </View>}
    {level && !compact ? <Text accessible={false} allowFontScaling={false} style={{
      position:'absolute',top:size*.676,width:size,textAlign:'center',
      fontSize:size*(level === 100 ? .134 : .151),lineHeight:size*.18,
      color:'#FFFBEA',fontWeight:'900',includeFontPadding:false,
    }}>{level}</Text> : null}
  </View>;
}
