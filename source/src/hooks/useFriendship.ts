import {useCallback,useEffect,useState,useRef} from 'react';
import {supabase} from '../services/supabase';
export type Friendship = {status:string;requested_by:string}|null;
export function friendshipLabel(row:Friendship,uid:string){
 return row?.status==='accepted'?'Friends':row?.status==='pending'?(row.requested_by===uid?'Friend request sent':'Accept friend request'):'Become friends to chat';
}
export function useFriendship(uid:string,target?:string){
 const [row,setRow]=useState<Friendship>(null),[loading,setLoading]=useState(true),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const generation=useRef(0),key=useRef('');
 const nextKey=uid+':'+(target??'');if(key.current!==nextKey){key.current=nextKey;generation.current++;}
 const [loadedKey,setLoadedKey]=useState('');
 const reload=useCallback(async()=>{
  if(!uid||!target){setLoading(false);setError(true);return;}
  const epoch=generation.current;
  try {
   const [a,b]=[uid,target].sort();
   const {data,error}=await supabase.from('friendships').select('status,requested_by').eq('user_a',a).eq('user_b',b).maybeSingle();
   if(epoch!==generation.current)return;
   setRow(error?null:data);setError(!!error);setLoading(false);setLoadedKey(uid+':'+target);
  }catch{if(epoch===generation.current){setRow(null);setError(true);setLoading(false);setLoadedKey(uid+':'+target);}}

 },[uid,target]);
 useEffect(()=>{setLoading(true);setRow(null);void reload();const interval=setInterval(()=>void reload(),5000);return()=>{clearInterval(interval);generation.current++;};},[reload]);
 const act=async()=>{
  if(!uid||!target||uid===target||busy||loading||error)return;
  setBusy(true);
  try{
   const [a,b]=[uid,target].sort();
   const {data:current,error:readError}=await supabase.from('friendships').select('status,requested_by').eq('user_a',a).eq('user_b',b).maybeSingle();
   if(readError)throw readError;
   if(current?.status==='accepted'||(current?.status==='pending'&&current.requested_by===uid))return;
   const q=current?.status==='pending'
    ?supabase.from('friendships').update({status:'accepted',responded_at:new Date().toISOString()}).eq('user_a',a).eq('user_b',b).eq('status','pending').eq('requested_by',target)
    :current?supabase.from('friendships').update({status:'pending',requested_by:uid,responded_at:null}).eq('user_a',a).eq('user_b',b).eq('status',current.status)
    :supabase.from('friendships').insert({user_a:a,user_b:b,requested_by:uid,status:'pending'});
   const {error:writeError}=await q;if(writeError)throw writeError;
  }finally{setBusy(false);await reload();}
 };
 const remove=async()=>{if(!uid||!target||busy)return;setBusy(true);try{const [a,b]=[uid,target].sort();const {error}=await supabase.from('friendships').delete().eq('user_a',a).eq('user_b',b);if(error)throw error;}finally{setBusy(false);await reload();}};
 return {row,loading:loading||loadedKey!==nextKey,error,busy,reload,act,remove,accepted:loadedKey===nextKey&&!loading&&!error&&row?.status==='accepted',label:friendshipLabel(row,uid)};
}
