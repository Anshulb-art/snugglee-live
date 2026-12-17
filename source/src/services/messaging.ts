import { supabase } from './supabase';
export {
  attachmentErrorMessage, createMessageMediaUrl, createMessageMediaUrls, uploadMessageAttachment,
} from './messageMedia';

export type InboxConversation = {
  id:string;
  isFriend:boolean;
  peer:{id:string;public_id:number;display_name:string;username:string;avatar_url:string|null;verified:boolean;role:string};
  lastMessage:string;
  lastMedia?:'image'|'video'|'audio'|'voice'|'gift';
  lastMessageAt:string|null;
  unread:boolean;
  unreadCount:number;
};

export type DirectMessage = {
  id:string;
  conversation_id:string;
  sender_id:string;
  message_type:'text'|'image'|'video'|'audio'|'gift'|'system';
  body:string|null;
  media_url:string|null;
  media_mime_type:string|null;
  media_name:string|null;
  media_size_bytes:number|null;
  voice_duration_ms?:number|null;
  voice_peaks?:string|null;
  created_at:string;
  reply_to:string|null;
};

export async function getOrCreateDirectConversation(peerId:string){
  const {data,error}=await supabase.rpc('get_or_create_direct_conversation',{p_peer_id:peerId});
  if(error) throw error;
  return data as string;
}

export async function listInbox(myUserId:string):Promise<InboxConversation[]>{
  const {data:mine,error:mineError}=await supabase.from('conversation_members').select('conversation_id,last_read_at').eq('user_id',myUserId);
  if(mineError) throw mineError;
  const ids=(mine??[]).map((x:any)=>x.conversation_id);
  if(!ids.length) return [];
  const {data:members,error:memberError}=await supabase.from('conversation_members')
    .select('conversation_id,user_id,profiles!conversation_members_user_id_fkey(id,public_id,display_name,username,avatar_url,verified,role)')
    .in('conversation_id',ids).neq('user_id',myUserId);
  if(memberError) throw memberError;
  const {data:messages,error:messageError}=await supabase.from('direct_messages').select('conversation_id,body,message_type,media_name,created_at,sender_id').in('conversation_id',ids).is('deleted_at',null).order('created_at',{ascending:false});
  if(messageError) throw messageError;
  const lastByConversation=new Map<string,any>();
  for(const m of messages??[]) if(!lastByConversation.has((m as any).conversation_id)) lastByConversation.set((m as any).conversation_id,m);
  const {data:friends,error:friendError}=await supabase.from('friendships').select('user_a,user_b').eq('status','accepted').or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`);
  if(friendError) throw friendError;
  const friendIds=new Set((friends??[]).map(f=>f.user_a===myUserId?f.user_b:f.user_a));
  const readMap=new Map((mine??[]).map((x:any)=>[x.conversation_id,x.last_read_at]));
  return (members??[]).map((row:any)=>{
    const peer=Array.isArray(row.profiles)?row.profiles[0]:row.profiles;
    const last=lastByConversation.get(row.conversation_id);
    const readAt=readMap.get(row.conversation_id) as string|null;
    const lastMedia: InboxConversation['lastMedia'] =
      last?.message_type === 'audio' && last.media_name?.startsWith('Voice note.') ? 'voice' :
      ['audio', 'image', 'video', 'gift'].includes(last?.message_type) ? last.message_type : undefined;
    const preview = !last ? 'Start the conversation' : lastMedia ?
      { image: 'Photo', video: 'Video', voice: 'Voice note', audio: 'Audio message', gift: 'Gift' }[lastMedia] :
      last.body ?? 'Message';
    const unreadCount=(messages??[]).filter((m:any)=>m.conversation_id===row.conversation_id&&m.sender_id!==myUserId&&(!readAt||new Date(m.created_at)>new Date(readAt))).length;
    return {id:row.conversation_id,isFriend:friendIds.has(peer?.id),peer,lastMessage:preview,lastMedia,lastMessageAt:last?.created_at??null,unread:unreadCount>0,unreadCount};
  }).filter((x:any)=>x.peer).sort((a:any,b:any)=>(b.lastMessageAt??'').localeCompare(a.lastMessageAt??''));
}

export async function listMessages(conversationId:string):Promise<DirectMessage[]>{
  const {data,error}=await supabase.from('direct_messages').select('id,conversation_id,sender_id,message_type,body,media_url,media_mime_type,media_name,media_size_bytes,voice_duration_ms,voice_peaks,created_at,reply_to').eq('conversation_id',conversationId).is('deleted_at',null).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(250);
  if(error) throw error;
  return (data??[]).reverse() as DirectMessage[];
}

export async function sendTextMessage(conversationId:string,senderId:string,body:string){
  const {error}=await supabase.from('direct_messages').insert({conversation_id:conversationId,sender_id:senderId,message_type:'text',body:body.trim()});
  if(error) throw error;
}

export async function markConversationRead(conversationId:string,userId:string){
  await supabase.from('conversation_members').update({last_read_at:new Date().toISOString()}).eq('conversation_id',conversationId).eq('user_id',userId);
}
