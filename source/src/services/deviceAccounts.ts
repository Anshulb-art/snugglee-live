import {Platform} from 'react-native';
import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import {supabase} from './supabase';

export async function registerDeviceAccount() {
  const id=Platform.OS==='android'?Application.getAndroidId():Platform.OS==='ios'?await Application.getIosIdForVendorAsync():null;
  if(!id)throw new Error('Unlock your phone and try again in the installed Snugglee app.');
  // Never transmit the raw OS identifier. Not an advertising ID or hardware fingerprint.
  const hash=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,`snugglee.device.v1:${Platform.OS}:${id}`);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try {
    const {data,error}=await supabase.rpc('register_device_account',{p_device_hash:hash}).abortSignal(controller.signal);
    if(error)throw new Error('Could not check device accounts. Please try again.');
    if(typeof data?.allowed!=='boolean')throw new Error('Please update Snugglee to continue.');
    return data as {allowed:boolean;count:number;limit:3;code?:string};
  } finally {clearTimeout(timer);}
}
