import {useEffect} from 'react';
import {AppState} from 'react-native';
import * as Updates from 'expo-updates';
// Native ON_LOAD checks remain active. Returning to the app also downloads a
// compatible published update; never reload an ongoing voice session or chat.
export function AutomaticUpdates(){
 useEffect(()=>{
  if(__DEV__||!Updates.isEnabled)return;
  let busy=false,lastCheck=0,disposed=false;
  const check=async()=>{if(disposed||busy||Date.now()-lastCheck<60*60*1000)return;busy=true;lastCheck=Date.now();try{const result=await Updates.checkForUpdateAsync();if(result.isAvailable&&!disposed)await Updates.fetchUpdateAsync();}catch{/* Offline use continues with the installed bundle. */}finally{busy=false;}};
  const sub=AppState.addEventListener('change',state=>{if(state==='active')void check();});
  return()=>{disposed=true;sub.remove();};
 },[]);return null;
}
