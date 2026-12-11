import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LockKeyhole, Mic, MicOff } from 'lucide-react-native';

export type SeatControlAction = 'mute' | 'unmute' | 'lock' | 'unlock' | 'self_mute' | 'self_unmute' | 'leave_mic' | 'request';
export type MicSeat = {
  number: number; label?: string; userId?: string; name: string; own: boolean; host: boolean;
  locked: boolean; muted: boolean; restricted: boolean; canManage: boolean;
};
export function RoomMicControls({ seats, onAction, allowRequest = true }: {
  seats: MicSeat[];
  onAction: (seat: MicSeat, action: SeatControlAction) => Promise<void>;
  allowRequest?: boolean;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false), [feedback, setFeedback] = useState('');
  async function run(seat: MicSeat, action: SeatControlAction) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setFeedback('');
    try {
      await onAction(seat, action);
      setFeedback(action === 'unmute' ? `${seat.name} can now turn on their microphone.`
        : action === 'unlock' ? `${seat.label ?? `Mic ${seat.number}`} unlocked. The speaker can unmute when ready.`
        : action === 'request' ? 'Mic requested. A host or admin can accept you.' : 'Mic updated.');
    } catch (error: any) { setFeedback(error?.message || 'Could not update this mic. Try again.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <View>
    {seats.map(seat => <View key={seat.number} style={s.seat}>
      <View style={s.heading}>
        {seat.locked ? <LockKeyhole size={18} color="#FFDC83"/> : seat.muted ? <MicOff size={18} color="#F6A5C7"/> : <Mic size={18} color="#A1EEE1"/>}
        <View style={{flex:1}}><Text style={s.name}>{seat.label ?? `Mic ${seat.number}`} · {seat.name}{seat.own ? ' (you)' : ''}</Text>
          <Text style={s.status}>{seat.locked ? 'Locked' : !seat.userId ? 'Open seat' : seat.restricted ? 'Muted by host or admin' : seat.muted ? 'Microphone off' : 'Microphone on'}</Text></View>
      </View>
      <View style={s.actions}>
        {seat.own ? <>
          <Action label={seat.muted ? 'Unmute my mic' : 'Mute my mic'} disabled={busy || (seat.muted && (seat.locked || seat.restricted))} onPress={()=>run(seat,seat.muted?'self_unmute':'self_mute')}/>
          {!seat.host ? <Action label="Leave mic" disabled={busy} onPress={()=>run(seat,'leave_mic')}/> : null}
        </> : seat.canManage ? <>
          {seat.userId ? <><Action label="Mute" disabled={busy} onPress={()=>run(seat,'mute')}/><Action label="Unmute" disabled={busy || seat.locked || !seat.muted} onPress={()=>run(seat,'unmute')}/></> : null}
          {!seat.host && seat.number !== 1 ? <Action label={seat.locked?'Unlock mic':'Lock mic'} disabled={busy} onPress={()=>run(seat,seat.locked?'unlock':'lock')}/> : null}
        </> : !seat.userId && seat.number !== 1 && !seat.locked && allowRequest ? <Action label="Request this mic" disabled={busy} onPress={()=>run(seat,'request')}/> : null}
      </View>
    </View>)}
    {feedback ? <Text accessibilityLiveRegion="polite" style={s.feedback}>{feedback}</Text> : null}
  </View>;
}
function Action({label,disabled,onPress}:{label:string;disabled:boolean;onPress:()=>void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.button,disabled&&{opacity:.4}]}><Text style={s.buttonText}>{label}</Text></Pressable>;
}
const s=StyleSheet.create({
  seat:{backgroundColor:'#FFFFFF0D',borderRadius:16,padding:13,marginBottom:10},
  heading:{flexDirection:'row',alignItems:'center',gap:10},name:{color:'#FFF',fontSize:14,fontWeight:'700'},
  status:{color:'#C8BED9',fontSize:12,marginTop:4},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:10},
  button:{minHeight:44,paddingHorizontal:14,borderRadius:12,backgroundColor:'#FFFFFF16',justifyContent:'center'},buttonText:{color:'#FFF',fontWeight:'700',fontSize:13},
  feedback:{color:'#FFDC83',fontSize:13,marginVertical:10,lineHeight:19},
});
