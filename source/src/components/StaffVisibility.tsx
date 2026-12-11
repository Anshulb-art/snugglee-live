import React,{useEffect,useRef,useState} from 'react';
import {Alert,Pressable,Text} from 'react-native';
import {Eye,EyeOff} from 'lucide-react-native';
import {supabase} from '../services/supabase';
export function StaffVisibility({roomId,admitted,hosting,onChange}:{roomId:string;admitted:boolean;hosting:boolean;onChange:(hidden:boolean)=>void}) {
 const [hidden,setHidden]=useState(false),[busy,setBusy]=useState(false);const pending=useRef(false),change=useRef(onChange);change.current=onChange;
 useEffect(()=>{let active=true;if(admitted)void supabase.rpc('room_visibility',{p_room:roomId}).then(({data,error})=>{if(active&&!error){setHidden(Boolean(data?.invisible));change.current(Boolean(data?.invisible));}});return()=>{active=false;};},[roomId,admitted]);
 const toggle=async()=>{if(pending.current)return;if(hosting){Alert.alert('Visible host','Your host seat stays visible. You can use invisible listener mode in another room.');return;}pending.current=true;setBusy(true);try{const {data,error}=await supabase.rpc('room_visibility',{p_room:roomId,p_invisible:!hidden});if(error)throw error;setHidden(Boolean(data.invisible));change.current(Boolean(data.invisible));}catch(e:any){Alert.alert('Room visibility',e.message);}finally{pending.current=false;setBusy(false);}};
 return <Pressable accessibilityRole="button" accessibilityLabel={hidden?'Become visible in this room':'Become an invisible listener'} disabled={busy||!admitted} onPress={()=>void toggle()} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:16,opacity:busy?0.5:1}}>{hidden?<EyeOff size={16} color="#DFC28B"/>:<Eye size={16} color="#CDBBDE"/>}<Text style={{color:hidden?'#DFC28B':'#CDBBDE',fontSize:12}}>{hidden?'Invisible listener · Tap to appear':'Staff visibility · Visible'}</Text></Pressable>;
}
