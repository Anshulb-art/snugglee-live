import React,{useEffect,useRef,useState} from 'react';
import {Alert,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/RootNavigator';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {Button,Field,Notice,Page,useScreenStyles} from '../components/ScreenKit';
export function StaffHelpScreen({route,navigation}:NativeStackScreenProps<RootStackParamList,'StaffHelp'>){
  const ui = useScreenStyles();

 const {profile}=useAuth(),allowed=['owner','super_admin'].includes(profile?.role??'');
 const [message,setMessage]=useState(''),[name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false);
 const pending=useRef(false),generation=useRef(0),request=useRef<{key:string;id:string}|null>(null);
 useEffect(()=>{const current=++generation.current;setBusy(false);setName('');setMessage('');setSent(false);setError('');if(allowed)void supabase.from('profiles').select('display_name,public_id').eq('id',route.params.userId).single().then(({data,error})=>{if(current===generation.current){if(error)setError('Unable to load this member.');else setName(`${data.display_name} · ID ${data.public_id}`);}});return()=>{generation.current++;};},[allowed,profile?.id,route.params.userId]);
 const send=async()=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');const current=generation.current;
  const payload={userId:route.params.userId,reason:message.trim(),days:1};const key=JSON.stringify(payload);
  if(request.current?.key!==key)request.current={key,id:Crypto.randomUUID()};
  try{const {error}=await supabase.rpc('staff_award',{p_action:'help',p_payload:{...payload,requestId:request.current.id}});if(error)throw error;if(current===generation.current)setSent(true);}
  catch(e:any){if(current===generation.current)setError(e.message||'Guidance could not be sent. Retry safely.');}
  finally{pending.current=false;if(current===generation.current)setBusy(false);}
 };
 return <Page title="Help this member" onBack={()=>navigation.goBack()}>{!allowed?<Notice error text="Only the owner and super admins can send staff guidance."/>:sent?<View style={ui.card}><Text style={ui.heading}>Guidance delivered</Text><Text style={ui.text}>{name} can read your message in Notifications. This does not confirm they have read it.</Text><Button title="Done" onPress={()=>navigation.goBack()}/></View>:<>
 <Text style={ui.heading}>{name||'Loading member…'}</Text><Text style={ui.text}>Welcome a new host, explain a room control or help with an event. Your message is sent as an official in-app notification.</Text>
 <Field label="Helpful guidance" value={message} onChangeText={setMessage} multiline maxLength={500}/><Notice text="Never request passwords, verification codes or payments. Up to 50 guidance messages per staff account per day; staff access is recorded."/>
 <Notice error text={error}/><Button title="Send guidance" busy={busy} disabled={!name||message.trim().length<10||busy} onPress={()=>Alert.alert('Send staff guidance?',`${name}\n\n${message.trim()}`,[{text:'Cancel',style:'cancel'},{text:'Send',onPress:()=>void send()}])}/>
 <Button title="Review account for support" onPress={()=>navigation.navigate('AdminAccount',{userId:route.params.userId})}/>
 </>}</Page>;
}
