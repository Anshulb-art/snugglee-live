import React, {useCallback, useRef, useState} from 'react';
import {Image, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {RootStackParamList} from '../navigation/RootNavigator';
import {useAuth} from '../context/AuthContext';
import {Button, Field, Notice, Page, useScreenStyles} from '../components/ScreenKit';
import {Avatar} from '../components/Avatar';
import {SharedDeviceSummary} from '../components/SupportDevicePanel';
import {ownerSecurity, SupportDetail} from '../services/accountSupport';
import {SecurityLoginRecord} from '../components/SecurityLoginRecord';

export function AdminAccountScreen({navigation,route}: NativeStackScreenProps<RootStackParamList,'AdminAccount'>) {
  const ui = useScreenStyles();

  const {profile,session}=useAuth();
  const allowed=profile?.role==='owner';
  const [reason,setReason]=useState(''),[detail,setDetail]=useState<SupportDetail|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[coverFailed,setCoverFailed]=useState(false);
  const generation=useRef(0),running=useRef(false);
  useFocusEffect(useCallback(()=>{
    ++generation.current;running.current=false;setBusy(false);setDetail(null);setReason('');setError('');setCoverFailed(false);
    return ()=>{++generation.current;running.current=false;};
  },[route.params.userId,session?.user.id,allowed]));
  const open=async()=>{
    if(!allowed || running.current || reason.trim().length<10)return;
    running.current=true;setBusy(true);setDetail(null);setError('');setCoverFailed(false);
    const current=++generation.current;
    try {
      const result=await ownerSecurity<SupportDetail>('detail',{userId:route.params.userId,reason:reason.trim()});
      if(current===generation.current)setDetail(result);
    }catch(e:any){if(current===generation.current)setError(e.message);}
    finally{if(current===generation.current){running.current=false;setBusy(false);}}
  };
  const p=detail?.account;
  return <Page title="Owner account security" onBack={()=>navigation.goBack()}>
    {!allowed ? <Notice error text="Owner access is required."/>:<>
      <Notice text="Use this view for a specific support or safety issue. Your account, access time and reason are recorded. Do not enter passwords, verification codes or private message content in the reason."/>
      <Field label="Support or safety reason" value={reason} onChangeText={setReason} maxLength={500} multiline/>
      <Button title="Record access and open account" busy={busy} disabled={reason.trim().length<10} onPress={()=>void open()}/>
      <Notice error text={error}/>
      {p ? <View style={ui.card}>
        <Avatar name={p.display_name} uri={p.avatar_url} size={80}/>
        <Text style={ui.heading}>{p.display_name}</Text>
        <Text style={ui.text}>@{p.username} · ID {p.public_id}</Text>
        <Text style={ui.text}>Registered: {new Date(p.created_at).toLocaleString()}</Text>
        <Text style={ui.text}>Account status: {p.status}</Text>
        <Text style={ui.text}>Role: {p.role}</Text>
        <Text style={ui.text}>Verified: {p.verified?'Yes':'No'}</Text>
        <Text style={ui.text}>Profile setup: {p.onboarding_completed?'Complete':'Incomplete'}</Text>
        <Text style={ui.heading}>Uploaded cover photo</Text>
        {p.cover_url && !coverFailed ? <Image source={{uri:p.cover_url}} accessibilityLabel="User-uploaded cover photo" onError={()=>setCoverFailed(true)} resizeMode="contain" style={{width:'100%',height:160,borderRadius:12}}/>
          : <Text style={ui.text}>{coverFailed?'Photo could not load.':'No cover photo uploaded.'}</Text>}
        <Text style={ui.heading}>Device details shared for support</Text>
        {detail.diagnostics ? <SharedDeviceSummary details={detail.diagnostics}/>:<Text style={ui.text}>No currently shared details.</Text>}
      <Text style={ui.heading}>Registered devices</Text>
        {(detail.devices??[]).map((d,i)=><Text key={i} style={ui.text}>Fingerprint: {d.fingerprint}{'\n'}First seen: {d.created_at}{'\n'}Last seen: {d.last_seen_at}</Text>)}
        <Text style={ui.heading}>Authentication activity · last 30 days</Text>
        {detail.login_summary ? <>
          <Text style={ui.text}>Recorded sign-ins: {detail.login_summary.recorded_sign_ins}</Text>
          <Text style={ui.text}>Recorded sign-outs: {detail.login_summary.recorded_sign_outs}</Text>
          <Text style={ui.text}>Latest sign-in: {detail.login_summary.last_sign_in_at ? new Date(detail.login_summary.last_sign_in_at).toLocaleString() : 'Not recorded'}</Text>
          <Text style={ui.text}>Latest sign-out: {detail.login_summary.last_sign_out_at ? new Date(detail.login_summary.last_sign_out_at).toLocaleString() : 'Not recorded'}</Text>
        </> : null}
        <Text style={ui.text}>Counts cover recorded events in the last 30 days. Earlier activity may be unavailable. A missing sign-out time does not mean the user is online.</Text>
        <Text style={ui.heading}>Recorded sign-ins</Text>
        {(detail.login_records??[]).map((record,i)=><SecurityLoginRecord key={`${record.logged_at}-${i}`} record={record}/>)}
        {!detail.login_records?.length ? <Text style={ui.text}>No device login records yet. These appear after the user signs in with the updated app.</Text> : null}
        {(detail.sign_outs??[]).length ? <Text style={ui.heading}>Recorded sign-outs</Text> : null}
        {(detail.sign_outs??[]).map((event,i)=><Text key={`${event.signed_out_at}-${i}`} selectable style={ui.text}>{new Date(event.signed_out_at).toLocaleString()} · All devices · {event.ended_sessions} session(s)</Text>)}
        {(detail.sessions??[]).length ? <Text style={ui.heading}>Authentication sessions</Text> : null}
        {(detail.sessions??[]).map((d,i)=><Text key={i} selectable style={ui.text}>IP: {d.ip_address||'Not recorded'}{'\n'}User agent: {d.user_agent||'Not recorded'}{'\n'}Created: {d.created_at}{'\n'}Updated: {d.updated_at||'Not recorded'}</Text>)}
        <Text style={ui.text}>Profile country (user-provided): {detail.profile_country||'Not provided'}</Text>
        <Text style={ui.text}>{detail.location_status}</Text>
        <Text style={ui.text}>Fingerprints identify app registrations, not hardware serial numbers. Records may be incomplete and do not prove a person's identity or physical location.</Text>
      </View>:null}
    </>}
  </Page>;
}
