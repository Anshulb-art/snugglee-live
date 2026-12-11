import React, { useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { Button, Field, Notice, Page } from '../components/ScreenKit';
import { supabase } from '../services/supabase';
export function JoinRoomScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'JoinRoom'>) {
  const [id, setId] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const join = async () => {
    if (busy) return; setBusy(true); setError('');
    try {
      const { data, error: failure } = await supabase.from('rooms').select('id').eq('room_id', id).eq('is_live', true).maybeSingle();
      if (failure) throw failure;
      if (!data) throw new Error('No live room has that ID. Check with the host.');
      navigation.replace('Room', { roomId: data.id });
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return <Page title="Join by room ID" onBack={() => navigation.goBack()}><Notice text="Enter the room ID shared by the host. Private rooms require a password or an invitation to your Snugglee ID." /><Field label="Room ID" value={id} onChangeText={v => setId(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={16}/><Button title="Find room" onPress={() => void join()} busy={busy} disabled={!id}/><Notice error text={error}/></Page>;
}
