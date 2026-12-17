import { RoomShareMetrics } from '../components/RoomShareSheet';
import React,{useCallback,useState} from 'react';
import {Text,View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/RootNavigator';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {Button,Notice,Page,useScreenStyles} from '../components/ScreenKit';
export function AnalyticsScreen({navigation}:NativeStackScreenProps<RootStackParamList,'Analytics'>){
  const ui = useScreenStyles();

 const {profile}=useAuth(),allowed=['owner','super_admin'].includes(profile?.role??''),owner=profile?.role==='owner';
 const [data,setData]=useState<Record<string,number>|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useFocusEffect(useCallback(()=>{let active=true;setData(null);setError('');if(allowed)void supabase.rpc(owner?'owner_analytics':'super_admin_analytics').then(({data,error})=>{if(active){setData(error?null:data);setError(error?'Analytics could not load. Install the 3.8.20 backend update first.':'');}});return()=>{active=false;};},[allowed,owner,profile?.id,retry]));
 const ownerMetrics:[string,string][]=[['users','Active registered accounts'],['onlineNow','Online now (last 3 minutes)'],['newUsersToday','New users today (UTC)'],['liveRooms','Live rooms now'],['friendships','Active friendships'],['roomsJoined','Room joins'],['roomMessages','Room messages'],['directMessages','Direct messages'],['giftsSent','Eligible coin gifts sent'],['giftCoins','Eligible gift coin value']];
 const adminMetrics:[string,string][]=[['users','Active registered accounts'],['onlineNow','Online now (last 3 minutes)'],['newUsersToday','New users today (UTC)'],['liveRooms','Live rooms now'],['friendships','Active friendships'],['roomMessages','Room messages'],['directMessages','Direct messages']];
 return <Page title={owner?'Owner analytics':'Super-admin analytics'} onBack={()=>navigation.goBack()}>{!allowed?<Notice error text="Only the owner or super-admin can access analytics."/>:<><Notice error text={error}/><Text style={ui.text}>Live operational totals. Sensitive financial and ownership-only controls remain owner restricted.</Text>{data?<>{owner?<View style={ui.card}><Text style={ui.heading}>{Math.floor((data.roomSeconds??0)/3600).toLocaleString()} hours</Text><Text style={ui.text}>Tracked room time across all accounts</Text></View>:null}{(owner?ownerMetrics:adminMetrics).map(([key,label])=><View key={key} style={ui.card}><Text style={ui.heading}>{Number(data[key]??0).toLocaleString()}</Text><Text style={ui.text}>{label}</Text></View>)}</>:null}<RoomShareMetrics roomId={null}/><Button title="Refresh" onPress={()=>setRetry(x=>x+1)}/></>}</Page>;
}
