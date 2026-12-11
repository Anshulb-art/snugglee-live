import {useEffect,useState} from 'react';
import {supabase} from '../services/supabase';

export function useOnlineUsers(ids:(string|undefined)[]){
 const key=[...new Set(ids.filter(Boolean) as string[])].sort().join(',');
 const [online,setOnline]=useState<Set<string>>(new Set());
 useEffect(()=>{let active=true;const users=key?key.split(','):[];if(!users.length){setOnline(new Set());return;}
  const load=async()=>{const cutoff=new Date(Date.now()-120000).toISOString();const {data}=await supabase.from('visible_user_presence').select('user_id').in('user_id',users).gt('last_seen_at',cutoff);if(active)setOnline(new Set((data??[]).map(x=>x.user_id)));};
  void load();const timer=setInterval(()=>void load(),30000);return()=>{active=false;clearInterval(timer);};
 },[key]);
 return online;
}
