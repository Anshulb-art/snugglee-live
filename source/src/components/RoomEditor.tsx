import React,{useEffect,useRef,useState} from 'react';
import {Image,Modal,Text,View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {Button,Field,Notice,Page,useScreenStyles} from './ScreenKit';
import {supabase} from '../services/supabase';
export function RoomEditor({visible,room,userId,onClose,onSaved}:{visible:boolean;room:any;userId:string;onClose:()=>void;onSaved:()=>Promise<void>}) {
  const ui = useScreenStyles();

 const [name,setName]=useState(''),[photo,setPhoto]=useState<ImagePicker.ImagePickerAsset|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef(false);
 useEffect(()=>{if(visible){setName(room?.name??'');setPhoto(null);setError('');}},[visible,room?.id]);
 const pick=async()=>{try{const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.85});if(!result.canceled)setPhoto(result.assets[0]);}catch(e:any){setError(e.message);}};
 const save=async()=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');try{
  let url:null|string=null;
  if(photo){const response=await fetch(photo.uri);const bytes=await response.arrayBuffer();if(bytes.byteLength>6*1024*1024)throw new Error('Choose a photo under 6 MB.');const type=photo.mimeType??'image/jpeg';if(!['image/jpeg','image/png','image/webp'].includes(type))throw new Error('Choose a JPG, PNG or WebP photo.');const ext=type==='image/png'?'png':type==='image/webp'?'webp':'jpg';const path=`${userId}/${room.id}/cover-${Date.now()}.${ext}`;const {error}=await supabase.storage.from('room-backgrounds').upload(path,bytes,{contentType:type,upsert:false});if(error)throw error;url=supabase.storage.from('room-backgrounds').getPublicUrl(path).data.publicUrl;}
  const {error}=await supabase.rpc('edit_room',{p_room:room.id,p_name:name.trim(),p_photo:url});if(error)throw error;await onSaved();onClose();
 // A failed response can follow a committed edit. Keep the uploaded photo so a
 // room never points at an object deleted by an ambiguous client-side failure.
 }catch(e:any){setError(e.message);}finally{pending.current=false;setBusy(false);}};
 return <Modal visible={visible} animationType="slide" onRequestClose={()=>{if(!busy)onClose();}}><Page title="Room name & photo" onBack={()=>{if(!busy)onClose();}}><Notice error text={error}/><Field label="Room name" value={name} onChangeText={setName} maxLength={60}/>{photo?.uri||room?.cover_url?<Image source={{uri:photo?.uri??room.cover_url}} style={{width:160,height:160,borderRadius:28,alignSelf:'center',marginVertical:20}}/>:null}<Button title="Choose room photo" disabled={busy} onPress={()=>void pick()}/><Text style={ui.text}>Your room photo appears here and on room cards in Home, Explore and Live. Your host profile photo stays on your microphone seat.</Text><Button title="Save room" busy={busy} disabled={name.trim().length<2} onPress={()=>void save()}/></Page></Modal>;
}
