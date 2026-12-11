import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {Avatar} from './Avatar';
import {RoomMessageBubble} from './RoomMessageBubble';
import {MembershipBadge} from './TierEmblem';
import {RoomIdentity} from '../hooks/useRoomSocial';
export function RoomChatIdentity({name,text,mine,bubbleSku,identity,sender,onProfile,onMention}:{name:string;text:string;mine?:boolean;index?:number;bubbleSku?:string;identity?:RoomIdentity;sender?:any;onProfile?:()=>void;onMention?:(username:string)=>void}) {
 const age=sender?.created_at?Date.now()-Date.parse(sender.created_at):Infinity;
 const label=sender?.role==='owner'?'OWNER':sender?.role==='super_admin'?'SUPER ADMIN':null;
 const pill=(text:string,color='#DEC2FC')=><Text key={text} style={{fontSize:9,fontWeight:'800',color,backgroundColor:'#FFFFFF12',paddingHorizontal:5,paddingVertical:3,borderRadius:5}}>{text}</Text>;
 return <View style={{flexDirection:'row',gap:9,paddingVertical:6}}><Pressable disabled={!onProfile} onPress={onProfile} accessibilityRole="button" accessibilityLabel={`View ${name}'s profile`} style={{paddingTop:2}}><Avatar name={name} uri={sender?.avatar_url} size={34}/></Pressable><View style={{flex:1}}><View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5,marginBottom:5}}><Pressable disabled={!onProfile} onPress={onProfile}><Text numberOfLines={1} style={{fontSize:13,fontWeight:'700',color:'#F5E7FA',maxWidth:180}}>{name}</Text></Pressable>{identity?.level!=null?pill(`LV ${identity.level}`):null}{label?pill(label,'#F1CD8B'):null}{age>=0&&age<7*86400000?pill('NEW','#A7EACE'):null}{identity?.vip?<MembershipBadge kind="vip" tier={identity.vip}/>:null}{identity?.aristocracy?<MembershipBadge kind="aristocracy" tier={identity.aristocracy} name={identity.aristocracyName}/>:null}{identity?.badges?.map(b=>pill(b))}</View><RoomMessageBubble text={text} sku={bubbleSku} mine={mine} onMention={onMention}/></View></View>;
}
