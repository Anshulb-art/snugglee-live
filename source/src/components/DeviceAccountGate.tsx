import { BrandLogo } from './BrandLogo';
import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Linking,Pressable,StyleSheet,Text,View} from 'react-native';
import {registerDeviceAccount} from '../services/deviceAccounts';

export function DeviceAccountGate({userId,onSignOut,onAllowed,children}:{userId:string;onSignOut:()=>Promise<void>;onAllowed?:()=>Promise<void>;children:React.ReactNode}) {
  const [result,setResult]=useState<{user:string;allowed:boolean}|null>(null);
  const [error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;setResult(null);setError('');
    void registerDeviceAccount().then(async r=>{
      if(!active)return;
      // A deferred account receives its profile only after the successful claim.
      // Refresh it before mounting profile-dependent policy/setup screens.
      if(r.allowed&&onAllowed)await onAllowed();
      if(active)setResult({user:userId,allowed:r.allowed});
    }).catch(e=>{if(active)setError(e?.message||'Check your connection and try again.');});
    return()=>{active=false;};
  },[userId,attempt,onAllowed]);
  if(result?.user===userId&&result.allowed)return <>{children}</>;
  const blocked=result?.user===userId&&!result.allowed;
  return <View style={s.root}>
    <BrandLogo height={112} />
    <Text style={s.title}>{blocked?'Three accounts already use this device':error?'Unable to check this device':'Checking your account'}</Text>
    <Text style={s.body}>{blocked?'Choose one of your existing accounts. Signing out does not remove an account from the device limit. Contact support if you need help.':error||'One moment while we securely check your sign-in.'}</Text>
    {!blocked&&!error?<ActivityIndicator color="#E6C489"/>:null}
    {error?<Pressable accessibilityRole="button" onPress={()=>setAttempt(n=>n+1)} style={s.button}><Text style={s.buttonText}>Try again</Text></Pressable>:null}
    <Pressable accessibilityRole="button" onPress={()=>void onSignOut().catch(()=>setError('Could not sign out. Try again.'))} style={s.button}><Text style={s.buttonText}>Choose another Google account</Text></Pressable>
    {blocked?<Pressable accessibilityRole="link" onPress={()=>void Linking.openURL('mailto:support@snuggleeliveapp.com').catch(()=>setError('Email support@snuggleeliveapp.com for help.'))} style={s.button}><Text style={s.buttonText}>Contact support</Text></Pressable>:null}
  </View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#15111E',padding:28,justifyContent:'center',gap:20},brand:{fontSize:16,color:'#E6C489',fontWeight:'800'},title:{fontSize:26,color:'#FFF',fontWeight:'700'},body:{fontSize:15,lineHeight:23,color:'#C6BCD2'},button:{minHeight:50,borderRadius:16,backgroundColor:'#33283F',padding:14,alignItems:'center',justifyContent:'center'},buttonText:{color:'#FFF',fontSize:15,fontWeight:'600'}});
