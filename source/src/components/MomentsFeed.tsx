import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowUpRight, Gift, Heart, ImagePlus, MessageCircle, MoreHorizontal, Plus, Images, X } from 'lucide-react-native';
import { Avatar } from './Avatar';
import { PhotoViewer } from './MediaPlayer';
import { Button, Notice } from './ScreenKit';
export type Moment = { id: string; user_id: string; body: string | null; media_url: string | null; media_type: string | null; likes_count: number; comments_count: number; created_at: string; profiles: any };
type Props = {
  rows: Moment[]; uid: string; name: string; avatar?: string | null; urls: Record<string, string>; likes: Set<string>;
  loading: boolean; busy: boolean; error: string; notice: string; filter: string; onFilter: (value: string) => void;
  body: string; onBody: (value: string) => void; picked: { uri: string; type?: string | null; fileName?: string | null } | null;
  onChoose: () => void; onRemoveAttachment: () => void; onPost: () => Promise<boolean>; onRefresh: () => void;
  onBack: () => void; onLike: (m: Moment) => void; onComments: (m: Moment) => void; onGift: (m: Moment) => void;
  onDelete: (m: Moment) => void; onSafety: (m: Moment) => void; onMore?: () => void; video: (uri: string) => React.ReactNode; children?: React.ReactNode;
};
export function MomentsFeed(p: Props) {
  const insets = useSafeAreaInsets(), [compose, setCompose] = useState(false);
  function closeComposer() { if (!p.busy) setCompose(false); }
  function menu(m: Moment) {
    Alert.alert('Moment options', undefined, m.user_id === p.uid
      ? [{ text: 'Delete moment', style: 'destructive', onPress: () => p.onDelete(m) }, { text: 'Cancel', style: 'cancel' }]
      : [{ text: 'Report or block', onPress: () => p.onSafety(m) }, { text: 'Cancel', style: 'cancel' }]);
  }
  return <View style={[s.root, { paddingTop: insets.top }]}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" style={s.iconButton} onPress={p.onBack}><ArrowLeft color="#322539" size={23}/></Pressable><View style={{ flex: 1 }}><Text style={s.eyebrow}>SNUGGLEE COMMUNITY</Text><Text style={s.title}>Moments</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Create moment" onPress={() => setCompose(true)} style={s.create}><Plus color="#fff" size={24}/></Pressable></View>
    <FlatList data={p.rows} keyExtractor={m => m.id} initialNumToRender={5} maxToRenderPerBatch={5} windowSize={5}
      keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={p.loading && p.rows.length > 0} onRefresh={p.onRefresh} tintColor="#8158BB"/>}
      ListHeaderComponent={<>
        <View style={s.intro}><View style={s.row}><Images color="#986ABB" size={16} strokeWidth={1.8}/><Text style={s.kicker}>PHOTOS, VIDEOS & UPDATES</Text></View><Text style={s.tagline}>From the people you meet.</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Share a moment" onPress={() => setCompose(true)} style={s.composer}>
          <Avatar name={p.name} uri={p.avatar} size={34}/><View style={{ flex: 1 }}><Text style={s.prompt}>Share something with your friends</Text><Text style={s.sub}>Photos, videos or a few words.</Text></View><ImagePlus color="#9061B2" size={23}/>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{[['all', 'Discover'], ['image', 'Photos'], ['video', 'Videos'], ['mine', 'My moments']].map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: p.filter === key }} onPress={() => p.onFilter(key)} style={[s.tab, p.filter === key && s.activeTab]}><Text style={[s.tabText, p.filter === key && { color: '#72449E' }]}>{label}</Text></Pressable>)}</ScrollView>
        {p.error || p.notice ? <View style={{ marginHorizontal: 20 }}><Notice error text={p.error}/><Notice text={p.notice}/>{p.error ? <Button title="Try again" onPress={p.onRefresh} disabled={p.loading}/> : null}</View> : null}
      </>}
      ListEmptyComponent={<View style={s.empty}>{p.loading ? <ActivityIndicator size="large" color="#8860AE"/> : <><View style={s.emptyIcon}><ImagePlus color="#9C72BD" size={32}/></View><Text style={s.emptyTitle}>{p.error ? 'Your feed couldn’t load' : p.filter === 'mine' ? 'Your story starts here' : 'Share the first moment'}</Text><Text style={s.emptyBody}>{p.error ? 'Try again when your connection is ready.' : 'Share a photo or a few words. The people behind the voices make this place special.'}</Text>{!p.error ? <Pressable onPress={() => setCompose(true)} style={s.emptyAction}><Text style={s.actionText}>Share a moment</Text><ArrowUpRight size={16} color="#754B9C"/></Pressable> : null}</>}</View>}
      renderItem={({ item: m }) => {
        const author = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles, liked = p.likes.has(m.id);
        return <View style={s.card}>
          <View style={s.author}><Avatar zoomable name={author?.display_name || 'Member'} uri={author?.avatar_url} size={36}/><View style={{ flex: 1 }}><Text style={s.name}>{author?.display_name || 'Member'}</Text><Text style={s.sub}>{new Date(m.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {new Date(m.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Moment options" onPress={() => menu(m)} style={s.iconButton}><MoreHorizontal size={22} color="#9D8BA5"/></Pressable></View>
          {m.body ? <Text selectable style={s.body}>{m.body}</Text> : null}
          {m.media_url ? <View style={s.media}>{p.urls[m.id] ? m.media_type === 'video' ? p.video(p.urls[m.id]) : <PhotoViewer uri={p.urls[m.id]}/> : <Notice error text="Media couldn't load. Pull down to refresh."/>}</View> : null}
          <View style={s.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={(liked ? 'Unlike' : 'Like') + ' moment'} accessibilityState={{ selected: liked }} disabled={p.busy} onPress={() => p.onLike(m)} style={s.reaction}><Heart color={liked ? '#CC5487' : '#8C7B96'} fill={liked ? '#CC5487' : 'transparent'} size={21}/><Text style={[s.count, liked && { color: '#CC5487' }]}>{m.likes_count || 'Like'}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Open comments" disabled={p.busy} onPress={() => p.onComments(m)} style={s.reaction}><MessageCircle color="#8C7B96" size={21}/><Text style={s.count}>{m.comments_count || 'Comment'}</Text></Pressable>
            {m.user_id !== p.uid ? <Pressable accessibilityRole="button" accessibilityLabel="Send a moment gift" disabled={p.busy} onPress={() => p.onGift(m)} style={[s.reaction, { marginLeft: 'auto' }]}><Gift color="#AA749E" size={21}/><Text style={s.count}>Gift</Text></Pressable> : null}
          </View>
        </View>;
      }}
      ListFooterComponent={p.onMore ? <View style={{ padding: 20 }}><Button title="More moments" onPress={p.onMore} disabled={p.loading}/></View> : null}/>
    <Modal visible={compose} animationType="slide" onRequestClose={closeComposer}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Close composer" disabled={p.busy} onPress={closeComposer} style={s.iconButton}><X color="#392840" size={23}/></Pressable><Text style={[s.name, { flex: 1 }]}>New moment</Text><Pressable accessibilityRole="button" accessibilityLabel="Post moment" disabled={p.busy || (!p.body.trim() && !p.picked)} onPress={async () => { if (await p.onPost()) setCompose(false); }} style={[s.post, (p.busy || (!p.body.trim() && !p.picked)) && { opacity: .4 }]}>{p.busy ? <ActivityIndicator color="#fff"/> : <Text style={{ color: '#fff', fontWeight: '800' }}>Post</Text>}</Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, paddingBottom: insets.bottom + 28 }}>
          <View style={s.row}><Avatar name={p.name} uri={p.avatar} size={40}/><View><Text style={s.name}>{p.name}</Text><Text style={s.sub}>Public · Visible to the community</Text></View></View>
          <TextInput accessibilityLabel="Write your moment" placeholder="What would you like to share?" placeholderTextColor="#A793B0" multiline maxLength={1200} value={p.body} onChangeText={p.onBody} editable={!p.busy} style={s.input} textAlignVertical="top"/>
          <Text style={[s.sub, { textAlign: 'right' }]}>{p.body.length}/1200</Text>
          {p.picked ? <View style={s.attachment}>{p.picked.type === 'video' ? <Text style={s.name}>{p.picked.fileName || 'Video selected'}</Text> : <Image source={{ uri: p.picked.uri }} style={{ width: '100%', height: 220, borderRadius: 16 }} resizeMode="contain"/>}<Pressable accessibilityRole="button" disabled={p.busy} onPress={p.onRemoveAttachment} style={s.emptyAction}><X color="#966B92" size={16}/><Text style={s.actionText}>Remove attachment</Text></Pressable></View> : null}
          <Pressable accessibilityRole="button" disabled={p.busy} onPress={p.onChoose} style={s.attachButton}><ImagePlus color="#8655A9" size={23}/><View><Text style={s.name}>{p.picked ? 'Change photo or video' : 'Add a photo or video'}</Text><Text style={s.sub}>One attachment · up to 20 MB</Text></View></Pressable>
          <Notice error text={p.error}/><Text style={s.draft}>Closing keeps your draft until you leave Moments.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
    {p.children}
  </View>;
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FAF7FC' }, header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, eyebrow: { color: '#A88BAA', fontSize: 8, fontWeight: '800', letterSpacing: 1.8 }, title: { fontSize: 29, color: '#33253C', fontWeight: '800', letterSpacing: -.7, marginTop: 3 },
  create: { width: 44, height: 44, borderRadius: 16, backgroundColor: '#8554AE', justifyContent: 'center', alignItems: 'center' }, intro: { paddingHorizontal: 23, paddingTop: 10, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, kicker: { color: '#A186AF', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }, tagline: { color: '#55405F', fontSize: 20, fontWeight: '600', letterSpacing: -.4, marginTop: 9 },
  composer: { marginHorizontal: 18, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: '#EADFED', backgroundColor: '#fff', flexDirection: 'row', gap: 8, alignItems: 'center' }, prompt: { color: '#796584', fontSize: 12, fontWeight: '600', lineHeight: 19 }, sub: { color: '#AA96B1', fontSize: 10, lineHeight: 17 },
  filters: { flexDirection: 'row', paddingHorizontal: 18, gap: 6, paddingVertical: 19 }, tab: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18 }, activeTab: { backgroundColor: '#EDE2F4' }, tabText: { color: '#A18EAA', fontSize: 11, fontWeight: '700' },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#EFE6F1', borderRadius: 24, marginHorizontal: 18, marginBottom: 16, overflow: 'hidden' }, author: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 12, paddingBottom: 4 }, name: { color: '#4B3658', fontSize: 13, fontWeight: '800', lineHeight: 20 },
  body: { color: '#65536F', fontSize: 14, lineHeight: 23, paddingHorizontal: 19, paddingBottom: 14, paddingTop: 5 }, media: { paddingHorizontal: 10, paddingBottom: 5 }, actions: { flexDirection: 'row', paddingHorizontal: 16, gap: 18 }, reaction: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 52 }, count: { fontSize: 11, color: '#95819F', fontWeight: '600' },
  empty: { alignItems: 'center', padding: 28, paddingTop: 36, gap: 14 }, emptyIcon: { width: 86, height: 86, backgroundColor: '#EDE1F4', borderRadius: 32, alignItems: 'center', justifyContent: 'center' }, emptyTitle: { color: '#60476F', fontSize: 19, fontWeight: '700', textAlign: 'center' }, emptyBody: { color: '#A18AAD', lineHeight: 22, fontSize: 13, textAlign: 'center' },
  emptyAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }, actionText: { color: '#885AAB', fontSize: 12, fontWeight: '700' },
  post: { paddingHorizontal: 22, minHeight: 44, borderRadius: 16, backgroundColor: '#8958B1', alignItems: 'center', justifyContent: 'center' }, input: { minHeight: 150, fontSize: 18, lineHeight: 28, color: '#54395F', paddingTop: 24 },
  attachment: { paddingVertical: 14 }, attachButton: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, backgroundColor: '#F0E7F5', borderRadius: 20, marginVertical: 16 }, draft: { fontSize: 11, lineHeight: 18, color: '#A48AAF', textAlign: 'center', marginTop: 16 },
});
