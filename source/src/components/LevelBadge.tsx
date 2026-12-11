import React,{memo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
type Track='USER'|'HOST'|'GIFTER';
type Band={colors:[string,string];border:string;text:string;dot:string};
const bands:Band[]=[
 {colors:['#252832','#1B1D24'],border:'#4B5160',text:'#E7EAF1',dot:'#91A7C7'},
 {colors:['#31251F','#211A17'],border:'#74513B',text:'#F0D4BE',dot:'#C48155'},
 {colors:['#292D33','#1D2025'],border:'#65707C',text:'#EDF2F7',dot:'#B9C7D4'},
 {colors:['#332B1A','#211C12'],border:'#80682F',text:'#F5E2A6',dot:'#D4B258'},
 {colors:['#2C2436','#1D1924'],border:'#6B527F',text:'#E7D7F1',dot:'#A884C1'},
 {colors:['#35202A','#22171C'],border:'#7F455C',text:'#F3D2DF',dot:'#C66A8D'},
 {colors:['#17302A','#111F1C'],border:'#3D7464',text:'#D2EEE6',dot:'#5FB499'},
 {colors:['#19283B','#111B28'],border:'#42698E',text:'#D7E8F7',dot:'#659ED0'},
 {colors:['#29203A','#1B1725'],border:'#644C84',text:'#E9DCF8',dot:'#9B78C4'},
 {colors:['#20243A','#151827'],border:'#5F6794',text:'#EEE9C8',dot:'#D2BD70'},
];
const prefix:Record<Track,string>={USER:'LV.',HOST:'HLV.',GIFTER:'GLV.'};
export const LevelBadge=memo(function LevelBadge({track,level,compact=false}:{track:Track;level:number;compact?:boolean}){const safe=Math.max(1,Math.min(100,Math.floor(Number(level)||1))),band=bands[safe===100?9:Math.floor(safe/10)];return <LinearGradient accessible accessibilityLabel={`${track.toLowerCase()} level ${safe}`} colors={band.colors} start={{x:0,y:0}} end={{x:1,y:1}} style={[s.pill,compact&&s.compact,{borderColor:band.border}]}><View style={[s.dot,{backgroundColor:band.dot}]}/><Text numberOfLines={1} style={[s.label,compact&&s.compactLabel,{color:band.text}]}>{prefix[track]}{safe}</Text></LinearGradient>});
const s=StyleSheet.create({pill:{minHeight:23,minWidth:52,paddingHorizontal:8,borderRadius:7,borderWidth:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},compact:{minHeight:21,minWidth:44,paddingHorizontal:6,borderRadius:6},dot:{width:3,height:3,borderRadius:2},label:{fontSize:11,fontWeight:'700',fontVariant:['tabular-nums'],letterSpacing:.1},compactLabel:{fontSize:10}});
