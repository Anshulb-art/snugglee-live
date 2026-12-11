import { JewelCrest } from './JewelCrest';
import React from 'react';
import { Image, Text, View, StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgLinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme/tokens';
import { VerificationBadge } from './VerificationBadge';

export { GiftArtwork, resolveGiftArt } from './GiftArtwork';
export type { GiftArtKind } from './GiftArtwork';
export type FrameArtKind = 'orbit' | 'pulse' | 'crown' | 'rose';
export type EntranceArtKind = 'hypercar' | 'galaxy' | 'royal' | 'electric';
export type BadgeArtKind = 'verified' | 'vip' | 'champion' | 'gifter';

function Rose({ fill, dark }: { fill: string; dark: string }) {
  return <G>
    <Path d="M49 70 C48 61 49 54 52 47" stroke="#789273" strokeWidth="4" strokeLinecap="round" />
    <Path d="M49 62 C39 59 36 54 38 49 C45 49 50 52 52 57" fill="#5D775D" />
    <Path d="M53 48 C38 47 34 36 42 28 C48 22 59 24 62 31 C70 32 73 40 68 46 C64 52 57 52 53 48 Z" fill={fill} />
    <Path d="M50 45 C43 43 43 35 49 32 C55 29 62 34 60 40 C58 45 54 46 50 45 Z" fill={dark} opacity="0.52" />
  </G>;
}
function Heart({ fill }: { fill: string }) {
  return <G>
    <Path d="M50 72 C45 66 26 55 26 40 C26 30 34 24 43 27 C47 28 50 31 52 35 C55 30 60 27 66 27 C76 27 82 35 79 45 C76 56 61 66 50 72 Z" fill={fill} />
    <Path d="M36 35 C40 30 46 31 49 36" stroke="rgba(255,255,255,.55)" strokeWidth="3" strokeLinecap="round" />
  </G>;
}
function Crown({ fill, dark }: { fill: string; dark: string }) {
  return <G>
    <Path d="M24 38 L37 49 L49 29 L61 49 L77 36 L70 67 L30 67 Z" fill={fill} />
    <Rect x="31" y="65" width="38" height="8" rx="4" fill={dark} opacity="0.85" />
    <Circle cx="49" cy="31" r="4" fill="#F5E8C8" />
    <Circle cx="24" cy="38" r="3" fill="#F5E8C8" />
    <Circle cx="77" cy="36" r="3" fill="#F5E8C8" />
  </G>;
}
function Car({ fill, dark }: { fill: string; dark: string }) {
  return <G>
    <Path d="M22 59 L29 46 C31 42 36 39 42 39 L62 39 C68 39 72 43 76 48 L82 58 L78 68 L24 68 Z" fill={fill} />
    <Path d="M37 43 L62 43 C66 43 69 46 72 51 L30 51 C32 47 34 45 37 43 Z" fill="#C8D0D8" opacity="0.38" />
    <Rect x="27" y="56" width="50" height="5" rx="2.5" fill={dark} opacity="0.55" />
    <Circle cx="35" cy="68" r="8" fill="#17191D" /><Circle cx="35" cy="68" r="3" fill="#777C85" />
    <Circle cx="69" cy="68" r="8" fill="#17191D" /><Circle cx="69" cy="68" r="3" fill="#777C85" />
  </G>;
}
function Galaxy({ fill, light }: { fill: string; light: string }) {
  return <G>
    <Ellipse cx="50" cy="50" rx="31" ry="13" fill="none" stroke={light} strokeWidth="3" transform="rotate(-22 50 50)" />
    <Circle cx="50" cy="50" r="17" fill={fill} />
    <Circle cx="35" cy="31" r="3" fill="#F5F0FF" /><Circle cx="70" cy="37" r="2" fill="#F5F0FF" /><Circle cx="67" cy="67" r="2.5" fill="#F5F0FF" />
    <Path d="M24 55 C36 66 65 70 78 48" stroke="rgba(255,255,255,.2)" strokeWidth="1.5" fill="none" />
  </G>;
}
function Castle({ fill, dark }: { fill: string; dark: string }) {
  return <G>
    <Path d="M28 69 L28 42 L37 42 L37 34 L45 34 L45 42 L56 42 L56 31 L64 31 L64 42 L73 42 L73 69 Z" fill={fill} />
    <Rect x="44" y="55" width="13" height="14" rx="6" fill={dark} opacity="0.7" />
    <Rect x="32" y="48" width="6" height="8" rx="2" fill="#F4E5C6" opacity="0.5" /><Rect x="63" y="48" width="6" height="8" rx="2" fill="#F4E5C6" opacity="0.5" />
    <Path d="M27 42 L27 35 L39 35 L39 42 M55 42 L55 24 L66 24 L66 42 M62 24 L68 28" stroke={dark} strokeWidth="2" fill="none" />
  </G>;
}

export function FrameArtwork({ kind, size = 122, initials = 'SN' }: { kind: FrameArtKind; size?: number; initials?: string }) {
  const map: Record<FrameArtKind, [string,string,string]> = {
    orbit: ['#6E6187','#B299C7','#D7C7E5'], pulse: ['#4D7075','#76A0A5','#B6CED1'], crown: ['#715D38','#C4A165','#E8D3A4'], rose: ['#654451','#A76B79','#DFC0C8']
  };
  const [dark, mid, light] = map[kind];
  const id=`f-${kind}`;
  return <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={light}/><Stop offset="0.52" stopColor={mid}/><Stop offset="1" stopColor={dark}/></SvgLinearGradient>
      </Defs>
      <Circle cx="60" cy="60" r="47" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="5" />
      <Circle cx="60" cy="60" r="53" fill="none" stroke={mid} strokeOpacity="0.18" strokeWidth="2" />
      {kind==='orbit' && <><Ellipse cx="60" cy="60" rx="56" ry="24" fill="none" stroke={light} strokeOpacity="0.55" strokeWidth="2" transform="rotate(-28 60 60)"/><Circle cx="102" cy="39" r="5" fill={light}/><Circle cx="22" cy="78" r="3" fill={mid}/></>}
      {kind==='pulse' && <><Path d="M15 62 C28 47 35 77 48 58 C61 39 69 78 84 59 C94 47 101 55 107 62" fill="none" stroke={light} strokeWidth="2.5" strokeLinecap="round"/><Circle cx="60" cy="8" r="3" fill={light}/><Circle cx="60" cy="112" r="3" fill={mid}/></>}
      {kind==='crown' && <><Path d="M42 16 L50 26 L60 12 L70 26 L79 16 L75 34 L45 34 Z" fill={`url(#${id}-ring)`}/><Circle cx="60" cy="13" r="2.5" fill="#F6EBD2"/></>}
      {kind==='rose' && <><Circle cx="29" cy="32" r="9" fill={mid}/><Circle cx="91" cy="88" r="8" fill={dark}/><Path d="M29 40 C34 45 35 49 34 54 M88 81 C82 76 81 72 83 67" stroke="#64735F" strokeWidth="2"/></>}
    </Svg>
    <View style={[styles.frameAvatar,{width:size*.65,height:size*.65,borderRadius:size*.33}]}><Text style={[styles.frameInitials,{fontSize:size*.19}]}>{initials}</Text></View>
  </View>;
}

export function BadgeArtwork({ kind, size=64, artworkKey }: { kind: BadgeArtKind; size?: number; artworkKey?:string }) {
  if (kind === 'verified' || artworkKey === 'verified') return <VerificationBadge size={size} />;
  const match=/^level_(?:user|host|gifter)_(10|20|30|40|50|60|70|80|90|100)$/.exec(artworkKey||'');
  if(match){const decade=Number(match[1])/10-1;const col=decade%5,row=Math.floor(decade/5);return <View style={{width:size,height:size,overflow:'hidden'}}><Image source={require('../../assets/badges/snugglee-level-crests-v1.png')} resizeMode="stretch" style={{width:size*5,height:size*2,transform:[{translateX:-col*size},{translateY:-row*size}]}}/></View>}
  const identity:Record<string,number>={founder:0,gifter:1,champion:3,spark:3};
  if(artworkKey&&identity[artworkKey]!==undefined){const col=identity[artworkKey],cellWidth=size*.75;return <View style={{width:size,height:size,alignItems:'center'}}><View style={{width:cellWidth,height:size,overflow:'hidden'}}><Image accessible={false} fadeDuration={0} source={require('../../assets/badges/snugglee-identity-crests-v1.png')} resizeMode="stretch" style={{width:size*3,height:size,transform:[{translateX:-col*cellWidth}]}}/></View></View>}
  return <JewelCrest size={size} tier={{vip:6,champion:5,gifter:4}[kind]} label={{vip:'VIP',champion:'★',gifter:'♥'}[kind]}/>;


}

export function EntranceArtwork({ kind, width=164, height=106 }: { kind: EntranceArtKind; width?: number; height?: number }) {
  const map: Record<EntranceArtKind,[string,string,string]>={hypercar:['#292A2E','#77524E','#D0A08D'],galaxy:['#242638','#5F5578','#B8ADD7'],royal:['#332C25','#816B4C','#D7BB86'],electric:['#223136','#557A82','#A7C9CE']};
  const [dark,mid,light]=map[kind]; const id=`e-${kind}`;
  return <Svg width={width} height={height} viewBox="0 0 180 112">
    <Defs><SvgLinearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={dark}/><Stop offset="1" stopColor="#111317"/></SvgLinearGradient><RadialGradient id={`${id}-glow`} cx="50%" cy="55%" rx="50%" ry="50%"><Stop offset="0" stopColor={mid} stopOpacity="0.55"/><Stop offset="1" stopColor={mid} stopOpacity="0"/></RadialGradient></Defs>
    <Rect x="0" y="0" width="180" height="112" rx="16" fill={`url(#${id}-bg)`}/><Ellipse cx="90" cy="65" rx="65" ry="35" fill={`url(#${id}-glow)`}/>
    {kind==='hypercar' && <><Path d="M41 72 L55 56 C59 51 66 49 74 49 L116 49 C124 49 130 54 136 62 L145 72 L139 82 L46 82 Z" fill={mid}/><Path d="M67 53 L115 53 C121 53 125 57 129 63 L57 63 C61 58 64 55 67 53 Z" fill={light} opacity="0.45"/><Circle cx="64" cy="82" r="10" fill="#101216"/><Circle cx="126" cy="82" r="10" fill="#101216"/><Path d="M25 85 L155 85" stroke={light} strokeOpacity="0.18" strokeWidth="2"/></>}
    {kind==='galaxy' && <><Ellipse cx="90" cy="59" rx="52" ry="18" fill="none" stroke={light} strokeWidth="2.4" transform="rotate(-18 90 59)"/><Circle cx="90" cy="59" r="24" fill={mid}/><Circle cx="47" cy="34" r="3" fill="#F3F0FF"/><Circle cx="138" cy="43" r="2" fill="#F3F0FF"/><Circle cx="130" cy="82" r="2.5" fill="#F3F0FF"/></>}
    {kind==='royal' && <><Path d="M53 84 L53 44 L67 44 L67 34 L78 34 L78 44 L102 44 L102 31 L114 31 L114 44 L128 44 L128 84 Z" fill={mid}/><Path d="M44 88 C62 73 118 73 136 88" fill="none" stroke={light} strokeWidth="3"/><Rect x="82" y="60" width="18" height="24" rx="9" fill={dark} opacity="0.7"/></>}
    {kind==='electric' && <><Path d="M96 15 L71 55 L88 55 L73 96 L118 45 L99 45 Z" fill={light}/><Circle cx="91" cy="57" r="36" fill="none" stroke={mid} strokeWidth="2" strokeDasharray="5 6"/><Circle cx="91" cy="57" r="45" fill="none" stroke={light} strokeOpacity="0.25" strokeWidth="1.5"/></>}
  </Svg>;
}

export function RarityPip({ label }: { label: string }) {
  const tone = label === 'MYTHIC' ? colors.goldSoft : label === 'LEGENDARY' ? colors.gold : label === 'EPIC' ? colors.primary2 : colors.text3;
  return <View style={styles.rarity}><View style={[styles.rarityDot,{backgroundColor:tone}]}/><Text style={[styles.rarityText,{color:tone}]}>{label}</Text></View>;
}

const styles=StyleSheet.create({
  frameAvatar:{alignItems:'center',justifyContent:'center',backgroundColor:'#23262D',borderWidth:1,borderColor:'rgba(255,255,255,.14)'},
  frameInitials:{color:'#F0EEE9',fontWeight:'800',letterSpacing:.5},
  rarity:{flexDirection:'row',alignItems:'center',gap:5},rarityDot:{width:5,height:5,borderRadius:3},rarityText:{fontSize:8.5,fontWeight:'900',letterSpacing:.9}
});
