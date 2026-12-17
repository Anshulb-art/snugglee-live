import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, Text, View} from 'react-native';
import {Button, Field, Notice, useScreenStyles} from './ScreenKit';
import {supabase} from '../services/supabase';
import {releaseAction} from '../services/release';

type Slot = {slot:number;userId:string|null;displayName:string|null;publicId:number|null};
export function SuperAdminSlots() {
  const ui = useScreenStyles();

  const [slots,setSlots]=useState<Slot[]>([]),[query,setQuery]=useState(''),[people,setPeople]=useState<any[]>([]);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(false),mounted=useRef(true);
  const load=useCallback(async()=>{const {data,error}=await supabase.rpc('platform_staff',{p_action:'list'});if(error)throw error;if(mounted.current)setSlots(data??[]);},[]);
  useEffect(()=>{mounted.current=true;void load().catch(e=>setError(e.message));return()=>{mounted.current=false;};},[load]);
  const run=async(task:()=>Promise<void>)=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await task();}catch(e:any){if(mounted.current)setError(e.message);}finally{pending.current=false;if(mounted.current)setBusy(false);}};
  const change=(slot:Slot,person?:any)=>Alert.alert(person?'Assign super admin?':'Remove super admin?',person?`${person.display_name} (ID ${person.public_id}) will fill position ${slot.slot}. They can moderate accounts and rooms. Only you can appoint staff or authorize payouts. ${slot.userId?'The current person will return to a regular account.':''}`:`${slot.displayName} will return to a regular account immediately.`,[{text:'Cancel',style:'cancel'},{text:person?'Assign':'Remove',style:person?'default':'destructive',onPress:()=>void run(async()=>{const {error}=await supabase.rpc('platform_staff',{p_action:person?'assign':'revoke',p_slot:slot.slot,p_user:person?.id??null});if(error)throw error;await load();setPeople([]);})}]);
  return <View style={ui.card}><Text style={ui.heading}>Your two super-admin positions</Text><Text style={ui.text}>Assign trusted people after they create their own accounts. You can replace or remove either person at any time. Every change is recorded.</Text><Notice error text={error}/>
    {slots.map(slot=><View key={slot.slot} style={{paddingVertical:12}}><Text style={ui.label}>Position {slot.slot} · {slot.displayName??'Vacant'}{slot.publicId?` · ID ${slot.publicId}`:''}</Text>{slot.userId?<Button title="Remove super admin" danger disabled={busy} onPress={()=>change(slot)}/>:null}</View>)}
    <Field label="Find a friend by public ID or exact username" value={query} onChangeText={setQuery} maxLength={60}/><Button title="Find account" busy={busy} onPress={()=>void run(async()=>{const result=await releaseAction('admin_lookup',{query:query.trim()});setPeople(result.filter((p:any)=>p.role==='user'));if(!result.some((p:any)=>p.role==='user'))setError('No regular account found. Ask your friend to register first.');})}/>
    {people.map(person=><View key={person.id}><Text style={ui.label}>{person.display_name} · ID {person.public_id}</Text>{slots.map(slot=><Button key={slot.slot} title={`Assign position ${slot.slot}`} disabled={busy} onPress={()=>change(slot,person)}/>)}</View>)}
  </View>;
}
