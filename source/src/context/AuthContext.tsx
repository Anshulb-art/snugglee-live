import { Alert } from 'react-native';
import { listenForAuthCallbacks } from '../services/signIn';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { startLoginRecording } from '../services/loginRecording';
import { signOutWithRecording } from '../services/logoutRecording';

export type Profile = {
  id: string; public_id: number; role: 'owner'|'super_admin'|'admin'|'moderator'|'official'|'user'; display_name: string; username: string;
  avatar_url: string|null; cover_url: string|null; bio: string|null; country_code: string|null; languages: string[]; verified: boolean;
  unlimited_system_spend: boolean; onboarding_completed: boolean; age_confirmed: boolean; gender:string|null; show_gender:boolean;
};
export type Wallet={coins:number;diamonds:number;crystals:number};
export type Levels={user_points:number;host_points:number;gifter_points:number;user_level:number;host_level:number;gifter_level:number;user_next_points:number;host_next_points:number;gifter_next_points:number};
export type SocialStats={followers_count:number;following_count:number;friends_count:number;visitors_count:number;moments_count:number;gifts_received_count:number;gift_value_received:number};
export type PrestigeStatus={tier:number|null;lifetime_points:number;status_source:string;expires_at?:string|null;name?:string|null;accent?:string|null;summary?:string|null};

type AccountRefreshOptions={requireProfile?:boolean;expectedUserId?:string};
type AuthContextValue={session:Session|null;profile:Profile|null;wallet:Wallet|null;levels:Levels|null;socialStats:SocialStats|null;vip:PrestigeStatus|null;aristocracy:PrestigeStatus|null;loading:boolean;refreshAccount:(options?:AccountRefreshOptions)=>Promise<void>;updateProfilePhotos:(userId:string,photos:Pick<Profile,'avatar_url'|'cover_url'>)=>void;signOut:()=>Promise<void>};
const AuthContext=createContext<AuthContextValue|undefined>(undefined);

export function AuthProvider({children}:{children:React.ReactNode}){
  const [session,setSession]=useState<Session|null>(null); const [profile,setProfile]=useState<Profile|null>(null); const [wallet,setWallet]=useState<Wallet|null>(null); const [levels,setLevels]=useState<Levels|null>(null); const [socialStats,setSocialStats]=useState<SocialStats|null>(null); const [vip,setVip]=useState<PrestigeStatus|null>(null); const [aristocracy,setAristocracy]=useState<PrestigeStatus|null>(null); const [loading,setLoading]=useState(true);
  const accountRequest=useRef(0);
  const accountIdentity=useRef<string|null>(null);
  const selectAccount=useCallback((uid:string|null)=>{
    if(accountIdentity.current===uid)return;
    accountIdentity.current=uid;
    setProfile(null);setWallet(null);setLevels(null);setSocialStats(null);setVip(null);setAristocracy(null);
  },[]);
  const updateProfilePhotos=useCallback((userId:string,photos:Pick<Profile,'avatar_url'|'cover_url'>)=>{
    accountRequest.current++;
    setProfile(previous=>previous?.id===userId?{...previous,avatar_url:photos.avatar_url,cover_url:photos.cover_url}:previous);
  },[]);
  const refreshAccount=useCallback(async(options:AccountRefreshOptions={})=>{const request=++accountRequest.current;const {data:{session:current}}=await supabase.auth.getSession();if(request!==accountRequest.current){if(options.requireProfile)throw new Error('Account check changed. Please retry.');return;}setSession(current);selectAccount(current?.user.id??null);if(!current?.user){if(options.requireProfile)throw new Error('Sign in again to finish checking this account.');return;}const uid=current.user.id;
    if(options.expectedUserId&&options.expectedUserId!==uid)throw new Error('Account changed. Please retry.');
    const [pr,wa,lv,ss,vi,ar]=await Promise.all([
      supabase.from('profiles').select('*').eq('id',uid).single(),
      supabase.from('wallets').select('coins,diamonds,crystals').eq('user_id',uid).single(),
      supabase.from('profile_levels').select('*').eq('user_id',uid).single(),
      supabase.from('profile_social_stats').select('*').eq('user_id',uid).maybeSingle(),
      supabase.from('vip_memberships').select('tier,lifetime_points,status_source,expires_at,vip_tiers(name,accent,benefit_summary)').eq('user_id',uid).maybeSingle(),
      supabase.from('aristocracy_status').select('tier,lifetime_points,status_source,aristocracy_tiers(name,accent,privilege_summary)').eq('user_id',uid).maybeSingle(),
    ]);
    if(request!==accountRequest.current){if(options.requireProfile)throw new Error('Account check changed. Please retry.');return;}
    // Record presence as soon as an authenticated account is refreshed. This
    // also covers screens outside the main tab navigator.
    if(!pr.error&&pr.data?.id===uid)void supabase.rpc('touch_user_presence').then(({error})=>{if(error)console.warn('Presence update failed:',error.message);});
    if(pr.error) console.warn('Profile load failed:',pr.error.message);
    // A transient refresh error must not erase the signed-in profile or unmount its screen.
    if (!pr.error && pr.data?.id===uid) setProfile(pr.data as Profile);
    else setProfile(previous => previous?.id === uid ? previous : null);
    if (!wa.error) setWallet((wa.data as Wallet|null)??null);
    if (!lv.error) setLevels((lv.data as Levels|null)??null);
    if (!ss.error) setSocialStats((ss.data as SocialStats|null)??null);
    const v:any=vi.data?.expires_at && new Date(vi.data.expires_at).getTime() <= Date.now() ? null : vi.data; const a:any=ar.data; setVip(v?{tier:v.tier,lifetime_points:Number(v.lifetime_points??0),status_source:v.status_source,expires_at:v.expires_at,name:v.vip_tiers?.name??null,accent:v.vip_tiers?.accent??null,summary:v.vip_tiers?.benefit_summary??null}:null); setAristocracy(a?{tier:a.tier,lifetime_points:Number(a.lifetime_points??0),status_source:a.status_source,name:a.aristocracy_tiers?.name??null,accent:a.aristocracy_tiers?.accent??null,summary:a.aristocracy_tiers?.privilege_summary??null}:null);
    if(options.requireProfile&&(pr.error||pr.data?.id!==uid))throw new Error('Your account could not finish loading. Please retry.');
  },[selectAccount]);
  useEffect(() => listenForAuthCallbacks(message => Alert.alert('Sign-in', message)), []);
  useEffect(() => startLoginRecording(), []);
  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => { void refreshAccount().catch(e => console.warn('Account refresh failed:', e?.message)).finally(() => { if (mounted) setLoading(false); }); };
    reload();
    // Supabase holds its auth lock while invoking this callback. Return first.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      if((next?.user?.id??null)!==accountIdentity.current){accountRequest.current++;selectAccount(next?.user?.id??null);}
      setSession(next);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { if (mounted) reload(); }, 0);
    });
    return () => { mounted = false; if (timer) clearTimeout(timer); listener.subscription.unsubscribe(); };
  }, [refreshAccount,selectAccount]);
  const signOut=useCallback(async()=>{
    accountRequest.current++;
    try {
      const {data:{session:current}}=await supabase.auth.getSession();
      if(current?.user.id){try{const {unregisterNotifications}=await import('../services/notifications');await unregisterNotifications(current.user.id);}catch{}}
      await signOutWithRecording(current);
    } finally {setProfile(null);setWallet(null);setLevels(null);setSession(null);setSocialStats(null);setVip(null);setAristocracy(null);}
  },[]);
  const value=useMemo(()=>({session,profile,wallet,levels,socialStats,vip,aristocracy,loading,refreshAccount,updateProfilePhotos,signOut}),[session,profile,wallet,levels,socialStats,vip,aristocracy,loading,refreshAccount,updateProfilePhotos,signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const ctx=useContext(AuthContext);if(!ctx)throw new Error('useAuth must be used inside AuthProvider');return ctx;}
