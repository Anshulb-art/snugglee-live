import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Linking,Pressable,ScrollView,Text} from 'react-native';
import {supabase} from '../services/supabase';
import {BrandLogo} from './BrandLogo';
import {Button,Notice,useScreenStyles} from './ScreenKit';
import policies from '../content/legalPolicies.json';
export function PolicyGate({userId,onSignOut,children}:{userId:string;onSignOut:()=>Promise<void>;children:React.ReactNode}) {
  const ui = useScreenStyles();

 const [checked,setChecked]=useState(false),[accepted,setAccepted]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const alive=useRef(true),inFlight=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{let active=true;setReady(false);setChecked(false);setAccepted(false);setError('');void supabase.from('policy_acceptances').select('policy_version').eq('user_id',userId).eq('policy_version',policies.version).maybeSingle().then(({data,error})=>{if(active){if(error)setError('Unable to check your policy acceptance. Please retry.');else {setAccepted(Boolean(data));setReady(true);}}});return()=>{active=false;};},[userId,attempt]);
 async function accept(){if(!checked||inFlight.current)return;inFlight.current=true;setBusy(true);setError('');try{const {error}=await supabase.rpc('accept_launch_policies',{p_version:policies.version,p_adult:true,p_accepted:true});if(error)throw error;if(alive.current)setAccepted(true);}catch{if(alive.current)setError('Could not save your acceptance. Please retry.');}finally{inFlight.current=false;if(alive.current)setBusy(false);}}
 if(ready&&accepted)return <>{children}</>;
 return <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:28,gap:16,backgroundColor:'#F7F6FA'}}>
  <BrandLogo height={130}/><Text style={ui.heading}>Before you join Snugglee</Text>
  <Text style={ui.text}>Read our rules for a respectful adult community. These apply to every member, including staff.</Text>
  <Text style={ui.text}>For account security, successful sign-ins record your connection IP, device model, operating system and app version for 30 days, along with confirmed sign-out times and counts of recorded sign-ins and sign-outs. These records are private and available to the platform owner through audited security tools. The Privacy Policy explains the details.</Text>
  {(['terms','privacy','community','child-safety'] as const).map(route => {
    const url = route === 'privacy' ? policies.privacy.publishedUrl : `${policies.domain}/${route}`;
    return <Pressable key={route} accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => setError(`Open ${url} in your browser.`))}>
      <Text style={{color:'#6240D5',paddingVertical:10}}>{policies[route].title}</Text>
    </Pressable>;
  })}
  {!ready&&!error?<ActivityIndicator color="#6240D5"/>:null}
  {ready?<><Pressable accessibilityRole="checkbox" accessibilityState={{checked}} onPress={()=>setChecked(v=>!v)}><Text style={ui.text}>{checked?'☑':'☐'} I am 18 or older, agree to the Terms and Community Guidelines, and have read the Privacy Policy and Child Safety Standards.</Text></Pressable><Button title="Accept & continue" disabled={!checked} busy={busy} onPress={()=>void accept()}/></>:null}
  <Notice error text={error}/>{error&&!ready?<Button title="Retry" onPress={()=>setAttempt(v=>v+1)}/>:null}
  <Button title="Sign out" onPress={()=>void onSignOut().catch(()=>setError('Could not sign out. Try again.'))}/>
 </ScrollView>;
}
