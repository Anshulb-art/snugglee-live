import { supabase } from './supabase';

export const DEVICE_NOTICE_VERSION = 'support-device-v1';
export const DEVICE_NOTICE = 'If you choose to share, support can see the phone model, operating system and app version shown below for 30 days to investigate your support request. Sharing is optional. You can remove these details here at any time. No IP address, device identifier, contacts, camera capture or chat history is included.';
export type DeviceDetails = {platform: string; model: string; osVersion: string; appVersion: string};
export type SharedDeviceDetails = {
  platform: string; model: string; os_version: string; app_version: string;
  notice_version: string; shared_at: string; expires_at: string;
};
export type SupportAccount = {
  id: string; public_id: number; username: string; display_name: string;
  avatar_url: string | null; cover_url: string | null; created_at: string;
  role: string; verified: boolean; onboarding_completed: boolean; status: string;
};
export type LoginRecord = {
  ip_address: string | null; ip_source?: string | null;
  user_agent: string | null; request_user_agent?: string | null;
  logged_at: string; updated_at: string | null;
  signed_out_at?: string | null; sign_out_scope?: string | null;
  platform: string | null; manufacturer: string | null; brand: string | null;
  model_name: string | null; model_id: string | null;
  os_name: string | null; os_version: string | null;
  app_version: string | null; app_build: string | null; application_id: string | null;
  device_type: string | null; is_physical: boolean | null;
};
export type LoginSummary = {
  window_days: number; recorded_sign_ins: number; recorded_sign_outs: number;
  last_sign_in_at: string | null; last_sign_out_at: string | null;
};
export type SupportDetail = {account: SupportAccount; diagnostics: SharedDeviceDetails | null; devices?: {fingerprint:string;created_at:string;last_seen_at:string}[]; sessions?: {ip_address:string|null;user_agent:string|null;created_at:string;updated_at:string|null}[]; login_records?: LoginRecord[]; login_summary?: LoginSummary; sign_outs?: {signed_out_at:string;scope:string;ended_sessions:number}[]; profile_country?: string|null; location_status?: string};

// Read only when the user opens the preview. Never use Device.deviceName (may contain a person's name).
export function previewDeviceDetails(): DeviceDetails {
  const {Platform} = require('react-native');
  const Device = require('expo-device');
  const Constants = require('expo-constants').default;
  return {
    platform: Platform.OS,
    model: String(Device.modelName || 'Unknown').slice(0,80),
    osVersion: String(Device.osVersion || 'Unknown').slice(0,80),
    appVersion: String(Constants.expoConfig?.version || 'Unknown').slice(0,40),
  };
}
export async function accountSupport<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const {data,error} = await supabase.rpc('account_support',{p_action:action,p_payload:payload});
  if (error) throw new Error(error.code==='PGRST202'
    ? 'Account support tools are awaiting the server update. You can still send a support request.' : error.message);
  return data as T;
}

export async function ownerSecurity<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
 const {data,error}=await supabase.rpc('owner_account_security',{p_action:action,p_payload:payload});
 if(error) throw new Error(error.code==='PGRST202'?'Owner security tools are awaiting the server update.':error.message);
 return data as T;
}
