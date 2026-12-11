import React,{useId} from 'react';
import Svg,{Circle,Defs,Ellipse,G,LinearGradient,Path,Stop} from 'react-native-svg';

/** Vector ornaments stay sharp at every avatar size. The portrait opening is transparent. */
export function PremiumFrameArt({size,colors,crowned=false,petal=false,tier=5,dynamic=false}:{size:number;colors:readonly string[];crowned?:boolean;petal?:boolean;tier?:number;dynamic?:boolean}) {
 const id=useId().replace(/[^a-zA-Z0-9]/g,''),metal=`metal${id}`,gem=`gem${id}`;
 return <Svg width={size} height={size} viewBox="0 0 160 160" preserveAspectRatio="xMidYMid meet" pointerEvents="none" accessible={false}>
  <Defs><LinearGradient id={metal} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={colors[2]}/><Stop offset=".18" stopColor={colors[0]}/><Stop offset=".38" stopColor={colors[1]}/><Stop offset=".49" stopColor="#FFFFFF"/><Stop offset=".58" stopColor={colors[0]}/><Stop offset=".8" stopColor={colors[1]}/><Stop offset="1" stopColor={colors[2]}/></LinearGradient><LinearGradient id={gem} x1="0" y1="0" x2=".8" y2="1"><Stop offset="0" stopColor="#FFFFFF"/><Stop offset=".3" stopColor={colors[0]}/><Stop offset="1" stopColor={colors[1]}/></LinearGradient></Defs>
  <Circle cx="80" cy="80" r="64" fill="none" stroke="#08070E" strokeWidth="9"/>
  <Circle cx="80" cy="80" r="66" fill="none" stroke={`url(#${metal})`} strokeWidth="5"/>
  <Circle cx="80" cy="80" r="60.7" fill="none" stroke={colors[2]} strokeOpacity=".8" strokeWidth=".8"/>
  <Circle cx="80" cy="80" r="63" fill="none" stroke={colors[0]} strokeWidth="1.2" strokeDasharray="1 5"/>
  {[false,true].map(flip=><G key={String(flip)} transform={flip?'translate(160 0) scale(-1 1)':undefined}>
    {size>110&&tier>=3&&[0,1,2,3].slice(0,tier>=6?4:2).map(i=><G key={i} transform={`translate(${i*2} ${i*11})`}><Path d="M21 54 L3 27 L7 56 L17 71 L24 66 Z" fill={`url(#${metal})`} stroke={colors[2]} strokeWidth=".7"/><Path d="M5 34 L17 62 L22 64 L14 53 Z" fill={colors[1]} opacity=".8"/><Path d="M7 39 L18 63" stroke="#FFF" strokeWidth=".8" opacity=".85"/></G>)}
    {size>110&&tier>=5&&<Path d="M30 31 L11 16 L19 42 L26 48 Z" fill={`url(#${gem})`} stroke={colors[2]} strokeWidth="1"/>}
    {size>110&&<Path d="M24 109 C7 99 6 77 14 57 C13 80 22 88 30 94 L27 107 Z" fill={`url(#${metal})`} stroke={colors[2]} strokeWidth=".7"/>}
    {size>110&&<Path d="M26 115 C8 111 2 97 3 83 C10 99 21 99 31 105 Z M33 127 C19 132 8 124 5 113 C16 122 23 116 30 114 Z" fill={`url(#${metal})`} stroke={colors[2]} strokeWidth=".5"/>}
    <Path d="M22 84 L28 94 L23 104 L17 94 Z" fill={`url(#${gem})`} stroke="#FFF" strokeWidth=".7"/>
    <Path d="M20 93 L23 89 L24 98" fill="none" stroke="#FFFFFF" strokeOpacity=".8" strokeWidth=".8"/>
  </G>)}
  {crowned?<G><Path d="M56 24 L50 7 L67 17 L80 2 L93 17 L110 7 L104 24 L101 29 L59 29 Z" fill={`url(#${metal})`} stroke={colors[2]} strokeWidth="1"/><Path d="M61 23 L59 17 L70 23 L80 10 L90 23 L101 17 L99 23" fill="#231532"/><Path d="M80 12 L85 20 L80 26 L75 20 Z" fill={`url(#${gem})`} stroke="#FFF" strokeWidth=".7"/><Circle cx="50" cy="7" r="2.5" fill={colors[2]}/><Circle cx="110" cy="7" r="2.5" fill={colors[2]}/></G>:<G>{[0,72,144,216,288].map(angle=><G key={angle} rotation={angle} origin="80,80">{petal?<Ellipse cx="80" cy="15" rx="5" ry="9" fill={`url(#${gem})`} stroke={colors[2]} strokeWidth=".6"/>:<Path d="M80 5 L86 15 L80 25 L74 15 Z" fill={`url(#${gem})`} stroke={colors[2]} strokeWidth=".8"/>}</G>)}</G>}
  {[35,55,75,95,115,135,155,175,195,215,235,255,275,295,315,335].map(a=><G key={a} rotation={a} origin="80,80"><Circle cx="80" cy="16" r={tier>=6?1.8:1.1} fill={colors[2]}/></G>)}
  {dynamic&&[0,60,120,180,240,300].map(a=><G key={`o${a}`} rotation={a} origin="80,80"><Path d="M80 1 L83 7 L80 13 L77 7 Z" fill={`url(#${gem})`} stroke="#FFF" strokeWidth=".5"/></G>)}
  <Path d="M66 141 Q80 148 94 141 L80 157 Z" fill={`url(#${metal})`} stroke={colors[2]} strokeWidth=".7"/><Path d="M80 144 L85 149 L80 154 L75 149 Z" fill={`url(#${gem})`}/>
  <Path d="M126 28 L128 34 L134 36 L128 38 L126 44 L124 38 L118 36 L124 34 Z" fill="#FFF"/>
 </Svg>;
}
