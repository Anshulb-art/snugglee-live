import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export type RoomCoverKind='music'|'friends'|'talk'|'games'|'code'|'chill';
const palettes:Record<RoomCoverKind,[string,string,string]>={
  music:['#7666F6','#B27DFF','#F5A0D5'],
  friends:['#FF9D72','#FFCC83','#F7E9B8'],
  talk:['#2D7E93','#5CB6B5','#B8EEE4'],
  games:['#5F52B6','#806EE8','#FF8BC0'],
  code:['#33455D','#507A80','#8CC7B2'],
  chill:['#5A668E','#8795C7','#CDD6F3'],
};
export function RoomCoverArt({kind,size=94}:{kind:RoomCoverKind;size?:number}){
  const [a,b,c]=palettes[kind]; const id=`room-${kind}`;
  return <View style={[styles.wrap,{width:size,height:size,borderRadius:size*.22}]}> 
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={a}/><Stop offset="58%" stopColor={b}/><Stop offset="1" stopColor={c}/></LinearGradient></Defs>
      <Rect width="100" height="100" rx="22" fill={`url(#${id})`}/><Circle cx="22" cy="18" r="22" fill="rgba(255,255,255,.10)"/><Circle cx="84" cy="88" r="28" fill="rgba(0,0,0,.08)"/>
      {kind==='music'?<><Path d="M36 29 V66 C36 73 29 78 22 76 C15 74 14 65 20 61 C24 58 30 58 36 61 V39 L70 32 V59 C70 66 63 71 56 69 C49 67 48 58 54 54 C59 51 65 51 70 54 V25 Z" fill="rgba(255,255,255,.88)"/></>:
      kind==='friends'?<><Circle cx="36" cy="42" r="12" fill="rgba(255,255,255,.88)"/><Circle cx="65" cy="42" r="12" fill="rgba(255,255,255,.72)"/><Path d="M19 76 C21 59 31 54 42 55 C52 56 59 64 60 76 Z" fill="rgba(255,255,255,.88)"/><Path d="M48 76 C50 61 59 56 69 57 C79 58 85 65 85 76 Z" fill="rgba(255,255,255,.68)"/></>:
      kind==='talk'?<><Path d="M18 27 H82 V65 H50 L35 78 V65 H18 Z" fill="rgba(255,255,255,.88)"/><Circle cx="34" cy="46" r="4" fill={a}/><Circle cx="50" cy="46" r="4" fill={a}/><Circle cx="66" cy="46" r="4" fill={a}/></>:
      kind==='games'?<><Path d="M28 38 H72 C79 38 84 45 82 52 L76 71 C74 78 65 80 60 74 L53 66 H47 L39 74 C34 80 25 78 23 71 L18 52 C16 45 21 38 28 38 Z" fill="rgba(255,255,255,.88)"/><Path d="M33 49 V63 M26 56 H40" stroke={a} strokeWidth="5" strokeLinecap="round"/><Circle cx="67" cy="53" r="4" fill={a}/><Circle cx="73" cy="61" r="4" fill={a}/></>:
      kind==='code'?<><Path d="M38 30 L21 50 L38 70 M62 30 L79 50 L62 70" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/><Path d="M57 23 L43 77" stroke="rgba(255,255,255,.66)" strokeWidth="6" strokeLinecap="round"/></>:
      <><Circle cx="50" cy="50" r="27" fill="rgba(255,255,255,.18)"/><Path d="M31 58 C39 69 61 69 69 58" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="6" strokeLinecap="round"/><Circle cx="39" cy="43" r="4" fill="rgba(255,255,255,.9)"/><Circle cx="61" cy="43" r="4" fill="rgba(255,255,255,.9)"/></>}
    </Svg>
  </View>
}
const styles=StyleSheet.create({wrap:{overflow:'hidden',backgroundColor:'#EEE'}});
