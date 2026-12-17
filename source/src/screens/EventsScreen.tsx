import React, { useCallback, useRef, useState } from 'react';
import { Alert, Modal, Platform, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../services/supabase';
import { Button, Field, Notice, Page, useScreenStyles } from '../components/ScreenKit';
type EventRow = { id: string; title: string; description: string | null; starts_at: string; ends_at: string | null; language_code: string; status: string; host_id: string; room_id: string | null; version: number };
const languages = [['en', 'English'], ['hi', 'Hindi'], ['ar', 'Arabic'], ['de', 'German'], ['id', 'Indonesian']];
async function eventAction(action: string, payload: Record<string, unknown>) {
  const { data, error } = await supabase.rpc('event_action', { p_action: action, p_payload: payload });
  if (error) throw new Error(error.code === 'PGRST202' ? 'Events are awaiting the server update. Please try later.' : error.message);
  return data;
}
export function EventsScreen({ navigation }: NativeStackScreenProps<RootStackParamList, 'Events'>) {
  const ui = useScreenStyles();

  const { session } = useAuth(), uid = session?.user.id;
  const [items, setItems] = useState<EventRow[]>([]), [reminders, setReminders] = useState<Set<string>>(new Set()), [rooms, setRooms] = useState<any[]>([]);
  const [editing, setEditing] = useState<EventRow | null>(null), [error, setError] = useState(''), [editorError, setEditorError] = useState(''), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [picker, setPicker] = useState<{ field: 'starts_at' | 'ends_at'; mode: 'date' | 'time' } | null>(null);
  const load = useCallback(async () => {
    if (!uid) return;
    const [a, b, c] = await Promise.all([
      supabase.from('scheduled_events').select('id,title,description,starts_at,ends_at,language_code,status,host_id,room_id,version').gte('starts_at', new Date(Date.now() - 86400000).toISOString()).order('starts_at').limit(100),
      supabase.from('event_reminders').select('event_id').eq('user_id', uid),
      supabase.from('rooms').select('id,name').eq('created_by', uid).limit(30),
    ]);
    if (a.error || b.error || c.error) throw new Error(a.error?.message || b.error?.message || c.error?.message);
    setItems(a.data || []); setReminders(new Set((b.data || []).map(r => r.event_id))); setRooms(c.data || []);
  }, [uid]);
  useFocusEffect(useCallback(() => { void load().catch(e => setError(e.message)); }, [load]));
  const mutate = async (action: string, payload: Record<string, unknown>, close = false) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(''); setEditorError('');
    try { await eventAction(action, payload); if (close) setEditing(null); await load(); }
    catch (e: any) { if (editing) setEditorError(e.message); else setError(e.message); }
    finally { lock.current = false; setBusy(false); }
  };
  const startEdit = (event?: EventRow) => {
    setEditorError(''); setPicker(null);
    setEditing(event || { id: Crypto.randomUUID(), version: 0, host_id: uid!, title: '', description: '', starts_at: new Date(Date.now() + 3600000).toISOString(), ends_at: new Date(Date.now() + 7200000).toISOString(), language_code: 'en', status: 'scheduled', room_id: null });
  };
  const save = () => {
    if (!editing) return;
    void mutate('save', { id: editing.id, version: editing.version, title: editing.title.trim(), description: editing.description, startsAt: editing.starts_at, endsAt: editing.ends_at, language: editing.language_code, roomId: editing.room_id }, true);
  };
  const cancel = (event: EventRow) => Alert.alert('Cancel event?', 'People who requested a reminder will be notified.', [{ text: 'Keep event', style: 'cancel' }, { text: 'Cancel event', style: 'destructive', onPress: () => void mutate('cancel', { id: event.id, version: event.version }) }]);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <Page title="Events" onBack={() => navigation.goBack()}><Button title="Schedule an event" onPress={() => startEdit()} disabled={busy}/><Notice error text={error}/>
    <Notice text={'Dates and times are shown in ' + zone + '. Reminders appear in Notifications about 15 minutes before the event; push alerts also require notification permission.'}/>
    {items.length ? items.map(event => <View key={event.id} style={ui.card}><Text style={ui.heading}>{event.title}</Text><Text style={ui.text}>{event.description}</Text><Text style={ui.label}>{new Date(event.starts_at).toLocaleString()} · {event.status}</Text>{event.ends_at ? <Text style={ui.text}>Until {new Date(event.ends_at).toLocaleString()}</Text> : null}
      {event.status === 'scheduled' && new Date(event.starts_at).getTime() > Date.now() ? <Button title={reminders.has(event.id) ? 'Remove reminder' : 'Remind me'} disabled={busy} onPress={() => void mutate('remind', { id: event.id, enabled: !reminders.has(event.id) })}/> : null}
      {event.host_id === uid && event.status === 'scheduled' ? <><Button title="Edit event" disabled={busy} onPress={() => startEdit(event)}/><Button title="Cancel event" danger disabled={busy} onPress={() => cancel(event)}/></> : null}
      {event.room_id && event.status !== 'cancelled' && event.status !== 'ended' ? <Button title="Open event room" onPress={() => navigation.navigate('Room', { roomId: event.room_id! })}/> : null}
    </View>) : <Notice text="No upcoming events yet. Create one to bring your community together."/>}
    <Modal visible={Boolean(editing)} animationType="slide" onRequestClose={() => { if (!busy) setEditing(null); }}><Page title={editing?.version ? 'Edit event' : 'Schedule event'} onBack={() => { if (!busy) setEditing(null); }}>
      {editing ? <><Field label="Title" value={editing.title} onChangeText={title => { if (!busy) setEditing(e => e && ({ ...e, title })); }} maxLength={80}/><Field label="Description" value={editing.description || ''} onChangeText={description => { if (!busy) setEditing(e => e && ({ ...e, description })); }} multiline maxLength={500}/>
        <Text style={ui.label}>Time zone: {zone}</Text>{(['starts_at', 'ends_at'] as const).map(field => <View key={field} style={ui.card}><Text style={ui.label}>{field === 'starts_at' ? 'Starts' : 'Ends'}: {new Date(editing[field] || editing.starts_at).toLocaleString()}</Text><View style={ui.row}><Button title="Choose date" disabled={busy} onPress={() => setPicker({ field, mode: 'date' })}/><Button title="Choose time" disabled={busy} onPress={() => setPicker({ field, mode: 'time' })}/></View></View>)}
        {picker && Platform.OS !== 'web' ? <><DateTimePicker value={new Date(editing[picker.field] || editing.starts_at)} mode={picker.mode} display={Platform.OS === 'ios' ? 'spinner' : 'default'} onValueChange={(_, selected) => { const field = picker.field; setEditing(e => e && ({ ...e, [field]: selected.toISOString() })); if (Platform.OS === 'android') setPicker(null); }} onDismiss={() => setPicker(null)} /><Button title="Done selecting" onPress={() => setPicker(null)}/></> : null}
        <Text style={ui.heading}>Event language</Text><View style={ui.row}>{languages.map(([code, name]) => <Button key={code} title={(editing.language_code === code ? '✓ ' : '') + name} disabled={busy} onPress={() => setEditing(e => e && ({ ...e, language_code: code }))}/>)}</View>
        <Text style={ui.heading}>Link your room</Text><Button title={editing.room_id === null ? '✓ No room linked yet' : 'No room linked yet'} disabled={busy} onPress={() => setEditing(e => e && ({ ...e, room_id: null }))}/>{rooms.map(room => <Button key={room.id} title={(editing.room_id === room.id ? '✓ ' : '') + room.name} disabled={busy} onPress={() => setEditing(e => e && ({ ...e, room_id: room.id }))}/>)}
        <Notice text="Choose a start at least 5 minutes ahead and an end within 24 hours. Linking a room does not start a broadcast or bypass private-room access."/><Notice error text={editorError}/><Button title="Save event" busy={busy} disabled={!editing.title.trim()} onPress={save}/>
      </> : null}
    </Page></Modal>
  </Page>;
}
