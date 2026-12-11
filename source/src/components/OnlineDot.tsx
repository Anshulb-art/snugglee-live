import React from 'react';
import {StyleSheet,View} from 'react-native';

export function OnlineDot({online,size=13}:{online?:boolean;size?:number}){
 if(!online)return null;
 return <View accessibilityLabel="Online" style={[s.dot,{width:size,height:size,borderRadius:size/2}]}/>;
}
const s=StyleSheet.create({dot:{position:'absolute',right:0,bottom:1,backgroundColor:'#22C55E',borderWidth:2,borderColor:'#fff'}});
