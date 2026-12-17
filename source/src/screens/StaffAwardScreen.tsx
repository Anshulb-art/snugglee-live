import React,{useEffect,useRef,useState} from 'react';
import {Alert,Pressable,Text,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/RootNavigator';
import {useAuth} from '../context/AuthContext';
import {supabase} from '../services/supabase';
import {Button,Field,Notice,Page,useScreenStyles} from '../components/ScreenKit';
import {CosmeticPreview} from '../components/CosmeticPreview';
import {BadgeArtwork} from '../components/PremiumArt';
type Item={id:string;name:string;sku:string;kind:'cosmetic'|'badge';type:string};
export function StaffAwardScreen({route,navigation}:NativeStackScreenProps<RootStackParamList,'StaffAward'>){
  const ui = useScreenStyles();

 const {profile}=useAuth();const allowed=['owner','super_admin'].includes(profile?.role??'');
 const [items,setItems]=useState<Item[]>([]),[selected,setSelected]=useState<Item|null>(null),[reason,setReason]=useState(''),[days,setDays]=useState('7'),[name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState<any>(null),[ready,setReady]=useState(false),[retry,setRetry]=useState(0),[search,setSearch]=useState('');
 const pending=useRef(false),request=useRef<{key:string;id:string}|null>(null),alive=useRef(true),generation=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let live=true;generation.current++;setReceipt(null);setSelected(null);setItems([]);setName('');setReady(false);setError('');if(!allowed)return;void (async()=>{try{
  const [catalog,person]=await Promise.all([supabase.rpc('staff_award',{p_action:'catalog'}),supabase.from('profiles').select('display_name,public_id').eq('id',route.params.userId).single()]);
  if(catalog.error)throw new Error('Staff awards need the server update. Please contact the owner.');if(person.error)throw person.error;
  if(live){setItems(catalog.data.items);setName(`${person.data.display_name} · ID ${person.data.public_id}`);setReady(true);}
 }catch(e:any){if(live)setError(e.message);}})();return()=>{live=false;generation.current++;};},[allowed,profile?.id,route.params.userId,retry]);
 const grant=async()=>{if(pending.current||!selected)return;pending.current=true;const current=generation.current;setBusy(true);setError('');
  const payload={userId:route.params.userId,itemId:selected.id,kind:selected.kind,reason:reason.trim(),days:selected.kind==='badge'?1:Number(days)};
  const key=JSON.stringify(payload);if(request.current?.key!==key)request.current={key,id:Crypto.randomUUID()};
  try{const {data,error}=await supabase.rpc('staff_award',{p_action:'grant',p_payload:{...payload,requestId:request.current.id}});if(error)throw error;if(alive.current&&current===generation.current)setReceipt(data);}
  catch(e:any){if(alive.current&&current===generation.current)setError(e.message||'Award could not be confirmed. Retry to check the same award.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 };
 const valid=selected&&reason.trim().length>=10&&(selected.kind==='badge'||(/^\d+$/.test(days)&&Number(days)>=1&&Number(days)<=(profile?.role==='owner'?30:7)));
 return <Page title="Recognise & reward" onBack={()=>navigation.goBack()}>
 {!allowed?<Notice error text="Only the owner and super admins can award members."/>:receipt?<View style={ui.card}><BadgeArtwork kind="champion" size={100}/><Text style={ui.heading}>Award delivered</Text><Text style={ui.text}>{name} received the reward and an in-app notification.</Text><Text style={ui.text}>Available in {selected?.kind==='badge'?'Badges':'My Bag'} to equip.</Text><Text style={ui.text}>{receipt.expires_at?`Available until ${new Date(receipt.expires_at).toLocaleString()}`:'Permanent ownership'}</Text><Button title="Done" onPress={()=>navigation.goBack()}/></View>:<>
 <Text style={ui.heading}>{name||'Loading recipient…'}</Text><Text style={ui.text}>Recognise an event win or welcome a successful new host. Awards do not grant coins, cash or staff powers.</Text>
 <Notice error text={error}/>{!ready?<Button title="Retry loading rewards" onPress={()=>setRetry(x=>x+1)}/>:null}
 <Field label="Find a reward" value={search} onChangeText={setSearch}/>
 {items.filter(item=>(item.name+' '+item.type).toLowerCase().includes(search.toLowerCase())).map(item=><Pressable key={item.kind+item.id} accessibilityRole="radio" accessibilityState={{checked:selected?.id===item.id}} disabled={busy} onPress={()=>setSelected(item)} style={[ui.card,{borderColor:selected?.id===item.id?'#A47BF5':'#D9D2E4',borderWidth:2}]}><View style={{flexDirection:'row',alignItems:'center',gap:14}}>{item.kind==='badge'?<BadgeArtwork kind={item.sku==='staff_event_champion'?'champion':'verified'} size={58}/>:<CosmeticPreview item={item} thumbnail/>}<Text style={[ui.label,{flex:1}]}>{item.name}</Text></View><Text style={ui.text}>{item.type.replace(/_/g,' ')}{item.kind==='badge'?' · permanent recognition':''}</Text></Pressable>)}
 {selected?.kind==='cosmetic'?<Field label={`Days (1–${profile?.role==='owner'?30:7})`} value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={2}/>:null}
 <Field label="Event / reason (shown to the recipient)" value={reason} onChangeText={setReason} multiline maxLength={500}/>
 <Text style={ui.text}>Super admins can give up to 20 awards per day. Existing longer or permanent ownership is preserved. The recipient chooses whether to equip it.</Text>
 <Button title="Review award" disabled={!valid||!ready||busy} busy={busy} onPress={()=>Alert.alert('Deliver this award?',`${name}\n${selected?.name}\n${selected?.kind==='badge'?'Permanent badge':days+' days'}\n${reason.trim()}`,[{text:'Cancel',style:'cancel'},{text:'Award now',onPress:()=>void grant()}])}/>
 </>}
 </Page>;
}
