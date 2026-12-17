import React,{useEffect,useRef,useState} from 'react';
import {Alert,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/RootNavigator';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {Button,Field,Notice,Page,useScreenStyles} from '../components/ScreenKit';
import {Avatar} from '../components/Avatar';
export function OwnerIdentityScreen({route,navigation}:NativeStackScreenProps<RootStackParamList,'OwnerIdentity'>){
  const ui = useScreenStyles();

 const {profile}=useAuth();const [person,setPerson]=useState<any>(null),[publicId,setPublicId]=useState(''),[reason,setReason]=useState('Owner identity update'),[busy,setBusy]=useState(false),[error,setError]=useState('');const requestId=useRef(Crypto.randomUUID());
 const load=async()=>{const {data,error:e}=await supabase.from('profiles').select('id,display_name,username,public_id,avatar_url,role,verified').eq('id',route.params.userId).single();if(e)setError(e.message);else{setPerson(data);setPublicId(String(data.public_id));}};
 useEffect(()=>{if(profile?.role==='owner')void load();},[profile?.role,route.params.userId]);
 const act=async(action:'set_id'|'make_official'|'remove_official')=>{if(busy)return;setBusy(true);setError('');try{const {error:e}=await supabase.rpc('owner_identity',{p_action:action,p_payload:{userId:route.params.userId,requestId:requestId.current,publicId,reason:reason.trim()}});if(e)throw e;requestId.current=Crypto.randomUUID();await load();Alert.alert('Identity updated','The account was updated and a personal Snugglee Team message was sent.');}catch(e:any){setError(e.message||'Identity could not be updated.');}finally{setBusy(false);}};
 const confirm=(action:'set_id'|'make_official'|'remove_official',title:string)=>Alert.alert(title,'This Owner-only action is audited and immediately changes the account.',[{text:'Cancel',style:'cancel'},{text:'Confirm',style:action==='remove_official'?'destructive':'default',onPress:()=>void act(action)}]);
 if(profile?.role!=='owner')return <Page title="Identity controls" onBack={()=>navigation.goBack()}><Notice error text="Only the Owner can change protected identity fields."/></Page>;
 return <Page title="Identity controls" onBack={()=>navigation.goBack()}><Notice error text={error}/>{person?<View style={ui.card}><Avatar name={person.display_name} uri={person.avatar_url} verified={person.verified} role={person.role} size={76}/><Text style={ui.heading}>{person.display_name}</Text><Text style={ui.text}>@{person.username} · ID {person.public_id}</Text><Text style={ui.text}>Role: {String(person.role).replace(/_/g,' ')} · Verified: {person.verified?'Yes':'No'}</Text></View>:null}
 <Field label="New ID number" value={publicId} onChangeText={setPublicId} keyboardType="number-pad" maxLength={9}/><Field label="Reason shown to the user" value={reason} onChangeText={setReason} multiline maxLength={500}/>
 <Button title="Change ID number" busy={busy} disabled={!person||reason.trim().length<3} onPress={()=>confirm('set_id','Change this ID?')}/>
 <Notice text="Official IDs use the protected range 1002–9999. Making someone Official also verifies the account and equips the Official badge."/>
 <Button title="Make Official + verified badge" busy={busy} disabled={!person||person?.role==='official'||reason.trim().length<3} onPress={()=>confirm('make_official','Make this account Official?')}/>
 {person?.role==='official'?<Button title="Remove Official status" danger busy={busy} onPress={()=>confirm('remove_official','Remove Official status?')}/>:null}</Page>;
}
