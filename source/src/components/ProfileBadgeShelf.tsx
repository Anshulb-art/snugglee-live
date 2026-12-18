import React, { useContext, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { BadgeCrest, BadgeExplanation } from './BadgeCrest';
import { ProfileSection, ProfileSheet, ProfileTheme } from './ProfilePresentation';

export type OwnedCrest = {
  id: string;
  name: string;
  artwork_key: string;
  description: string | null;
  equipped: boolean;
};

const limit = 3;
// Only a display preference is stored. The active, owned rows are always authoritative.
export function validPins(input: unknown, badges: OwnedCrest[]) {
  const allowed = new Set(badges.map(b => b.id));
  if (!Array.isArray(input)) return [];
  return [...new Set(input.filter((id): id is string => typeof id === 'string' && allowed.has(id)))].slice(0, limit);
}

export function ProfileBadgeShelf({ userId, badges }: { userId: string; badges: OwnedCrest[] }) {
  // Changing accounts also dismisses the details sheet and cancels in-flight reads.
  return <PrivateShelf key={userId} userId={userId} badges={badges}/>;
}

function PrivateShelf({ userId, badges }: { userId: string; badges: OwnedCrest[] }) {
  const p = useContext(ProfileTheme);
  const storageKey = 'snugglee:profile:badge-pins:v1:' + userId;
  const [stored, setStored] = useState<unknown>(undefined);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState('');
  const writing = useRef(false);
  const selected = badges.find(b => b.id === opened);
  const current = validPins(stored, badges);
  const pending = validPins(draft, badges);
  const rows = [...pending.map(id => badges.find(b => b.id === id)!), ...badges.filter(b => !pending.includes(b.id))];
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey).then(raw => {
      if (active) setStored(raw ? JSON.parse(raw) : []);
    }).catch(() => {
      if (active) { setStored([]); setError('Pins could not load. Save a new selection to try again.'); }
    });
    return () => { active = false; };
  }, [storageKey]);

  const move = (from: number, to: number) => {
    const next = [...pending];
    next.splice(to, 0, ...next.splice(from, 1));
    setDraft(next);
  };
  const save = async () => {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(pending));
      setStored(pending);
      setEditing(false);
      setError('');
    } catch { setError('Couldn’t save your pins. Try again.'); }
    finally { writing.current = false; setSaving(false); }
  };
  if (stored === undefined || !badges.length) return null;
  return <ProfileSection title="My badge shelf" subtitle={error || 'Private to this device'}
    accessory={<Pressable accessibilityRole="button" accessibilityLabel="Arrange my badges" style={s.button}
      onPress={() => { setDraft(current); setEditing(true); }}>
      <Text style={{ color:p.accent,fontWeight:'700' }}>{current.length ? 'Arrange' : 'Pin badges'}</Text>
    </Pressable>}>
    <View style={s.strip}>
      {current.length ? current.map(id => {
        const b = badges.find(item => item.id === id)!;
        return <Pressable key={id} accessibilityRole="button" accessibilityLabel={'About ' + b.name} style={s.tile} onPress={() => setOpened(id)}>
          <BadgeCrest artworkKey={b.artwork_key} name={b.name} size={72} />
          <Text style={[s.caption,{color:p.text}]} numberOfLines={2}>{b.name}</Text>
        </Pressable>;
      }) : <Text style={{color:p.muted, fontSize:13}}>Pin up to three favorites here. Equip a badge in Badges to feature it publicly.</Text>}
    </View>
    {selected ? <ProfileSheet title={selected.name} visible onClose={() => setOpened('')}>
      <View style={s.center}><BadgeCrest artworkKey={selected.artwork_key} name={selected.name} size={156} reveal />
        <BadgeExplanation artworkKey={selected.artwork_key} name={selected.name} description={selected.description}/>
      </View>
    </ProfileSheet> : null}
    {editing ? <ProfileSheet title="Arrange badges" visible onClose={() => { if (!writing.current) setEditing(false); }}>
      <Text style={s.body}>Choose up to three earned badges. The order only changes on this device. Your publicly equipped badge stays the same.</Text>
      {error ? <Text accessibilityRole="alert" style={s.failure}>{error}</Text> : null}
      <View style={s.actions}>
        <Pressable accessibilityRole="button" style={s.button} disabled={saving} onPress={() => setEditing(false)}><Text style={s.body}>Cancel</Text></Pressable>
        <Pressable accessibilityRole="button" style={s.save} disabled={saving} onPress={() => void save()}><Text style={s.saveText}>{saving ? 'Saving…' : 'Save pins'}</Text></Pressable>
      </View>
      {rows.map(b => {
        const index = pending.indexOf(b.id);
        const pinned = index >= 0;
        const disabled = saving || (!pinned && pending.length === limit);
        return <View style={s.row} key={b.id}>
          <BadgeCrest artworkKey={b.artwork_key} name={b.name} size={45}/>
          <View style={{flex:1,minWidth:78}}>
            <Text style={s.name}>{b.name}</Text>
            {pinned ? <Text style={s.muted}>Position {index+1}</Text> : null}
          </View>
          <View style={s.controls}>
            {index > 0 ? <Pressable accessibilityRole="button" disabled={saving} accessibilityLabel={'Move '+b.name+' earlier'} style={s.button} onPress={() => move(index,index-1)}><ChevronLeft color="#E5F8FC" size={20}/></Pressable> : null}
            {pinned && index < pending.length-1 ? <Pressable accessibilityRole="button" disabled={saving} accessibilityLabel={'Move '+b.name+' later'} style={s.button} onPress={() => move(index,index+1)}><ChevronRight color="#E5F8FC" size={20}/></Pressable> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={(pinned?'Unpin ':'Pin ')+b.name} accessibilityState={{disabled}} disabled={disabled}
              style={[s.button,disabled && {opacity:.45}]} onPress={() => setDraft(pinned ? pending.filter(id => id !== b.id) : [...pending,b.id])}>
              <Text style={s.action}>{pinned?'Unpin':'Pin'}</Text>
            </Pressable>
          </View>
        </View>;
      })}
    </ProfileSheet> : null}
  </ProfileSection>;
}

const s = StyleSheet.create({
  strip:{flexDirection:'row',flexWrap:'wrap',gap:6},
  tile:{alignItems:'center',flex:1,minWidth:74,gap:5},
  caption:{fontSize:12,textAlign:'center',fontWeight:'600'},
  center:{alignItems:'center',gap:15,paddingBottom:16},
  row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,paddingVertical:10,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#45515B'},
  controls:{flexDirection:'row',marginLeft:'auto'},
  actions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginVertical:12},
  button:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
  action:{color:'#9FECDA',fontWeight:'700'},
  save:{minHeight:44,borderRadius:22,justifyContent:'center',backgroundColor:'#9FECDA',paddingHorizontal:22},
  saveText:{fontWeight:'700',color:'#11292D'},
  name:{fontWeight:'600',color:'#F4F7FF',fontSize:14},
  muted:{fontSize:12,color:'#B3BECE',marginTop:4},
  body:{fontSize:14,color:'#D6E1E9',lineHeight:21},
  failure:{fontSize:14,color:'#FFBBAC',marginTop:10},
});
