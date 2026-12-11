import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, ChevronRight, ImagePlus, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LIVE_THEMES, getRoomThemeKey } from './LiveRoomBackdrop';
import { getBuiltinThemeFromUrl } from '../room/roomThemes';
import { RoomThemePreview } from './RoomThemePreview';

export function RoomThemePicker({ value, onChange, backgroundUrl, disabled = false, onCustom }: {
  value: string;
  onChange: (key: string) => void | Promise<void>;
  backgroundUrl?: string | null;
  disabled?: boolean;
  onCustom?: () => void | Promise<void>;
}) {
  const insets = useSafeAreaInsets(), committed = getRoomThemeKey(value, backgroundUrl);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(committed);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pending = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const selected = LIVE_THEMES.find(theme => theme.key === committed)!;
  const close = () => { if (!pending.current) { setOpen(false); setError(''); } };
  const show = () => { if (!disabled && !pending.current) { setDraft(committed); setError(''); setOpen(true); } };
  const apply = async (custom = false) => {
    if (pending.current || disabled || (custom && !onCustom)) return;
    pending.current = true; setBusy(true); setError('');
    try {
      if (custom) await onCustom!(); else await onChange(draft);
      if (mounted.current) setOpen(false);
    } catch (e: any) {
      if (mounted.current) setError(e?.message || 'The background could not be saved. Try again.');
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel="Choose room background" accessibilityState={{ disabled }} disabled={disabled} onPress={show} style={({ pressed }) => [s.preview, { opacity: disabled ? .5 : pressed ? .82 : 1 }]}>
      <RoomThemePreview themeKey={committed} backgroundUrl={backgroundUrl} />
      <View style={s.selection}><View style={{ flex: 1 }}><Text style={s.name}>{backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl) ? 'Your room photo' : selected.name}</Text><Text style={s.muted}>Preview your room · Change background</Text></View><ChevronRight size={19} color="#E2C793" /></View>
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <View style={s.overlay}>
        <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Cancel background selection" onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(12, insets.bottom), maxHeight: '92%', marginTop: insets.top + 12 }]}>
          <View style={s.handle} />
          <View style={s.header}><View style={{ flex: 1 }}><Text accessibilityRole="header" style={s.title}>Your room, your mood</Text><Text style={s.muted}>20 moods · Original room artwork</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close background picker" accessibilityState={{ disabled: busy }} disabled={busy} onPress={close} style={s.icon}><X color="#F5EFE4" size={22} /></Pressable></View>
          <FlatList
            data={LIVE_THEMES} numColumns={2} keyExtractor={item => item.key} extraData={`${draft}:${busy}`}
            style={{ flexGrow: 0, flexShrink: 1 }}
            initialNumToRender={6} maxToRenderPerBatch={4} windowSize={3}
            showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8, gap: 12 }} columnWrapperStyle={{ gap: 12 }}
            renderItem={({ item }) => <Pressable accessibilityRole="radio" accessibilityLabel={item.name} accessibilityState={{ checked: item.key === draft, disabled: busy }} disabled={busy} onPress={() => { if (!pending.current) setDraft(item.key); }} style={[s.card, draft === item.key && s.cardOn]}>
              <RoomThemePreview themeKey={item.key} compact />
              {draft === item.key ? <View style={s.check}><Check size={14} color="#151C22" /></View> : null}
              <Text style={s.cardName}>{item.name}</Text><Text style={[s.muted, { paddingHorizontal: 9, paddingBottom: 10 }]}>{item.subtitle}</Text>
            </Pressable>}
          />
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          {onCustom ? <Pressable accessibilityRole="button" accessibilityLabel="Choose your own room photo" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void apply(true)} style={s.custom}><ImagePlus size={19} color="#C7D5DA" /><Text style={s.name}>Use your own photo</Text></Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Apply room background" accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled} onPress={() => void apply()} style={[s.apply, (busy || disabled) && { opacity: .55 }]}>{busy ? <ActivityIndicator color="#18212A" /> : <Text style={s.applyText}>Use {LIVE_THEMES.find(theme => theme.key === draft)!.name}</Text>}</Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}
const s = StyleSheet.create({
  preview: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: '#D2C3A830', backgroundColor: '#17222C' },
  selection: { padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: '#F5EFE4', fontSize: 14, fontWeight: '600' }, muted: { color: '#C0C8CD', fontSize: 11, lineHeight: 17, marginTop: 3 },
  overlay: { flex: 1, backgroundColor: '#030711B0', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#14202A', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: '#D5DEEA20', paddingHorizontal: 16 },
  handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF30', alignSelf: 'center', marginVertical: 10 },
  header: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingBottom: 16 },
  title: { color: '#F5EFE4', fontSize: 19, fontWeight: '700' }, icon: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { flex: 1, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFF1F', backgroundColor: '#1A2935' },
  cardOn: { borderWidth: 2, borderColor: '#E1C897' }, cardName: { color: '#F5EFE4', fontSize: 13, fontWeight: '600', paddingHorizontal: 9, paddingTop: 9 },
  check: { position: 'absolute', right: 8, top: 8, width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E1C897' },
  apply: { minHeight: 50, borderRadius: 15, backgroundColor: '#E1C897', alignItems: 'center', justifyContent: 'center', marginTop: 10 }, applyText: { color: '#18212A', fontWeight: '700', fontSize: 14 },
  custom: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: '#FFFFFF2D', marginTop: 8 },
  error: { color: '#FFC4BA', fontSize: 13, lineHeight: 19, marginTop: 10 },
});
