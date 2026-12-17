import {useAuth} from '../context/AuthContext';
import React, { useEffect, useState } from 'react';
import { Modal, Switch, Text, View } from 'react-native';
import { DoorOpen, LockKeyhole, CloudOff } from 'lucide-react-native';
import { Button, Field, Notice, Page, useScreenStyles } from './ScreenKit';
import { roomAction } from '../services/roomSession';
export function RoomAdmission({ busy, error, code, onJoin, onBack }: { busy?: boolean; error?: string; code?: string; onJoin: (password: string) => void; onBack: () => void }) {
  const ui = useScreenStyles();

  const [password, setPassword] = useState('');
  useEffect(() => { if (code !== 'access') setPassword(''); }, [code]);
  const restricted = code === 'access', updating = code === 'server_update';
  const Icon = updating ? CloudOff : restricted || code === 'locked' ? LockKeyhole : DoorOpen;
  return <Page title={restricted ? 'Private room' : 'Join a room'} onBack={onBack}>
    <View style={{ alignItems: 'center', paddingVertical: 36, gap: 18 }}>
      <View style={{ width: 88, height: 88, borderRadius: 30, backgroundColor: '#EDE7FF', alignItems: 'center', justifyContent: 'center' }}><Icon size={34} color="#7651CF"/></View>
      <Text style={[ui.heading, { textAlign: 'center' }]}>{updating ? 'Rooms will be back soon' : restricted ? 'An invitation to connect' : code === 'locked' ? 'The host has paused entry' : busy ? 'Finding your place…' : 'Let’s get you connected'}</Text>
      <Text style={[ui.text, { textAlign: 'center', lineHeight: 25 }]}>{error || 'Connecting securely to this room.'}</Text>
    </View>
    {restricted ? <><Field label="Room password" value={password} onChangeText={setPassword} secureTextEntry maxLength={72}/><Text style={[ui.text, { marginBottom: 16 }]}>Ask the host for the password or an invitation to your Snugglee ID.</Text></> : null}
    {code !== 'blocked' ? <Button title={restricted ? 'Enter room' : 'Try again'} busy={busy} onPress={() => onJoin(restricted ? password : '')}/> : null}
    <Button title="Back to rooms" onPress={onBack}/>
  </Page>;
}
export function RoomAccessPanel({ roomId, visible, onClose }: { roomId: string; visible: boolean; onClose: () => void }) {
  const ui = useScreenStyles();

  const {profile}=useAuth();const owner=profile?.role==='owner';
  const [privateRoom, setPrivate] = useState(false), [password, setPassword] = useState(''), [publicId, setPublicId] = useState('');
  const [hasPassword, setHasPassword] = useState(false), [invitations, setInvitations] = useState<any[]>([]), [stats, setStats] = useState<any>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const load = async () => {
    const [access, invites, analytics] = await Promise.all([roomAction(roomId, 'access'), roomAction(roomId, 'invitations'), owner?roomAction(roomId, 'analytics'):Promise.resolve(null)]);
    setPrivate(access.private); setHasPassword(access.passwordRequired); setInvitations(invites as any); setStats(analytics);
  };
  useEffect(() => { if (visible) { setPassword(''); setNotice(''); void load().catch(e => setError(e.message)); } }, [visible, roomId, owner]);
  const act = async (action: string, payload: any, message: string) => {
    if (busy) return; setBusy(true); setError(''); setNotice('');
    try { await roomAction(roomId, action, payload); setPassword(''); await load(); setNotice(message); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return <Modal visible={visible} onRequestClose={onClose} animationType="slide"><Page title="Room access" onBack={onClose}>
    <View style={ui.row}><Text style={ui.heading}>Private room</Text><Switch value={privateRoom} onValueChange={setPrivate} disabled={busy} /></View>
    <Notice text="Private rooms are hidden from discovery. Admission requires an invitation or the room password. Lock room in Host controls to pause all new listener entry." />
    <Field label={hasPassword ? 'New password (leave empty to keep current)' : 'Password (optional; otherwise invitation only)'} value={password} onChangeText={setPassword} secureTextEntry maxLength={72} />
    <Button title="Save access settings" busy={busy} onPress={() => void act('configure', { private: privateRoom, ...(password ? { password } : {}) }, 'Room access saved.')} />
    {hasPassword ? <Button title="Remove password" disabled={busy} onPress={() => void act('configure', { password: '', private: privateRoom }, 'Password removed. Private rooms now require an invitation.')} /> : null}
    <Text style={ui.heading}>Invite a listener</Text><Field label="Snugglee ID" value={publicId} onChangeText={v => setPublicId(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={16} /><Button title="Send invitation" busy={busy} disabled={!publicId} onPress={() => void act('invite', { publicId }, 'Invitation sent. It expires in 24 hours.')} />
    <Notice error text={error} /><Notice text={notice} />
    {invitations.map(i => <View key={i.public_id} style={ui.card}><Text style={ui.label}>{i.display_name} · {i.public_id}</Text><Text style={ui.text}>Expires {new Date(i.expires_at).toLocaleString()}</Text><Button title="Revoke invitation" disabled={busy} onPress={() => void act('revoke', { publicId: String(i.public_id) }, 'Invitation revoked for future entry.')} /></View>)}
    {owner && stats ? <View style={ui.card}><Text style={ui.heading}>Last 30 days</Text><Text style={ui.text}>{stats.visits} visits · {stats.uniquePeople} people</Text><Text style={ui.text}>{Math.floor(Number(stats.activeSeconds) / 60)} confirmed listener minutes</Text><Text style={ui.text}>Time is counted from server-confirmed heartbeats. Disconnected time is excluded; this is not a reward calculation.</Text></View> : null}
  </Page></Modal>;
}
