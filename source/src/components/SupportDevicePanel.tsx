import React, {useCallback, useRef, useState} from 'react';
import {Switch, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {Button, Notice, useScreenStyles} from './ScreenKit';
import {accountSupport, DEVICE_NOTICE, DEVICE_NOTICE_VERSION, DeviceDetails, previewDeviceDetails, SharedDeviceDetails} from '../services/accountSupport';

export function SharedDeviceSummary({details}: {details: SharedDeviceDetails}) {
  const ui = useScreenStyles();

  return <View>
    <Text style={ui.text}>Phone model: {details.model}</Text>
    <Text style={ui.text}>System: {details.platform} {details.os_version}</Text>
    <Text style={ui.text}>App version: {details.app_version}</Text>
    <Text style={ui.text}>Shared: {new Date(details.shared_at).toLocaleString()}</Text>
    <Text style={ui.text}>Available until: {new Date(details.expires_at).toLocaleString()}</Text>
  </View>;
}
export function SupportDevicePanel({userId, hasOpenRequest}: {userId: string; hasOpenRequest: boolean}) {
  const ui = useScreenStyles();

  const [shared,setShared] = useState<SharedDeviceDetails|null>(null);
  const [loaded,setLoaded] = useState(false);
  const [preview,setPreview] = useState<DeviceDetails|null>(null);
  const [accepted,setAccepted] = useState(false), [busy,setBusy] = useState(false), [error,setError] = useState('');
  const generation = useRef(0), running = useRef(false);
  useFocusEffect(useCallback(()=>{
    const current=++generation.current;
    setShared(null); setLoaded(false); setPreview(null); setAccepted(false); setError(''); setBusy(true); running.current=true;
    void accountSupport<SharedDeviceDetails|null>('mine').then(result=>{
      if(current===generation.current) {setShared(result);setLoaded(true);}
    }).catch(e=>{if(current===generation.current)setError(e.message);}).finally(()=>{
      if(current===generation.current){setBusy(false);running.current=false;}
    });
    return ()=>{++generation.current; running.current=false;};
  },[userId]));
  const perform = async (action: 'share'|'remove')=>{
    if(running.current || (action==='share' && (!accepted || !preview || !hasOpenRequest))) return;
    running.current=true; setBusy(true);setError('');
    const current=++generation.current;
    try {
      const result=await accountSupport<SharedDeviceDetails|null>(action,action==='share'
        ? {...preview,accepted:true,noticeVersion:DEVICE_NOTICE_VERSION}:{});
      if(current!==generation.current)return;
      setShared(action==='share'?result:null);setLoaded(true);setPreview(null);setAccepted(false);
    } catch(e:any){if(current===generation.current)setError(e.message);}
    finally {if(current===generation.current){running.current=false;setBusy(false);}}
  };
  return <View style={ui.card}>
    <Text style={ui.heading}>Optional device details</Text>
    <Text style={ui.text}>{DEVICE_NOTICE}</Text>
    {shared ? <><SharedDeviceSummary details={shared}/><Button title="Remove shared device details" busy={busy} onPress={()=>void perform('remove')}/></>
      : <Notice text={loaded?'No device details are currently shared with support.':busy?'Checking shared details…':'Shared details could not be loaded.'}/>}
    <Button title="Preview this device’s details" disabled={busy} onPress={()=>{
      setError('');setAccepted(false);
      try {setPreview(previewDeviceDetails());}catch {setError('Device details are unavailable. You can still send a support request.');}
    }}/>
    {preview ? <View>
      <Text style={ui.text}>Phone model: {preview.model}</Text>
      <Text style={ui.text}>System: {preview.platform} {preview.osVersion}</Text>
      <Text style={ui.text}>App version: {preview.appVersion}</Text>
      <View style={ui.row}><Text style={[ui.text,{flex:1}]}>I choose to share these details with support for 30 days.</Text>
        <Switch accessibilityLabel="Share device details for support" value={accepted} disabled={busy} onValueChange={setAccepted}/></View>
      {!hasOpenRequest ? <Notice text="Send a support request above before sharing these details."/>:null}
      <Button title="Share these details for 30 days" disabled={!accepted || !hasOpenRequest} busy={busy} onPress={()=>void perform('share')}/>
    </View>:null}
    <Notice error text={error}/>
  </View>;
}
