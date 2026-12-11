import { RoomShareSheet } from '../components/RoomShareSheet';
import { RoomEditor } from '../components/RoomEditor';
import { StaffVisibility } from '../components/StaffVisibility';
import { RoomChatIdentity as RoomChat } from '../components/RoomChatIdentity';
import { useMemberDecorations, decorationImage } from '../services/memberDecorations';
import { ProfileDecoration, IdentityRibbon } from '../components/MemberDecorationArt';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BlurView } from 'expo-blur';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { LogOut,Trophy,UserRoundPlus,Coins,Crown,Gamepad2,Gift,Grid2X2,Hand,LockKeyhole,LockOpen,MessageCircle,Mic,MicOff,MoreHorizontal,Music2,Pause,Play,Send,Settings2,Share2,Shield,SmilePlus,Sparkles,Trash2,Users,Volume2,X } from 'lucide-react-native';
import React,{ useCallback,useEffect,useMemo,useRef,useState } from 'react';
import { Alert,Keyboard,KeyboardAvoidingView,Platform,useWindowDimensions,Modal,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { CatalogGift,GiftAnimation,GiftTray } from '../components/GiftTray';
import { LIVE_THEMES,LiveRoomBackdrop } from '../components/LiveRoomBackdrop';
import { AnimatedSeatFrame,EntranceEffectPreview,EntranceVariant,MIC_REACTIONS,MicReactionEffect,micReactionLabel,resolveFrameVariant } from '../components/PremiumMotion';
import { RoomAccessPanel,RoomAdmission } from '../components/RoomAccessPanel';
import { RoomGamePanel } from '../components/RoomGamePanel';
import { SnuggleeCoin } from '../components/SnuggleeCoin';
import { RoomHeartButton } from '../components/RoomHeartButton';
import { RoomBlocks } from '../components/RoomBlocks';
import { RoomMemberActions,ModerationAction,ProfileActionsButton } from '../components/RoomMemberActions';
import { memberPermissions,moderationRank } from '../services/roomModeration';
import { applyRoomModeration,setPersonalBlock } from '../services/moderation';
import { RoomMessageBubble } from '../components/RoomMessageBubble';
import { safeRNChild } from '../components/SafeRNChild';
import { MembershipBadge,TIER_COLORS } from '../components/TierEmblem';
import { resolveEntrance } from '../components/entranceCatalog';
import { createEntranceQueue } from '../components/entranceQueue';
import { createRoomEntranceGate } from '../components/roomEntranceGate';
import { useAuth } from '../context/AuthContext';
import { seats as mockSeats,rooms } from '../data/mock';
import { useAgoraVoice } from '../hooks/useAgoraVoice';
import { useRoomSession } from '../hooks/useRoomSession';
import { RoomIdentity,useRoomSocial } from '../hooks/useRoomSocial';
import { useRoomTranslation } from '../hooks/useRoomTranslation';
import { RootStackParamList } from '../navigation/RootNavigator';
import { sendRoomGift } from '../services/gifting';
import { RoomMicControls, MicSeat, SeatControlAction } from '../components/RoomMicControls';
import { controlRoomSeat,setRoomAdmin } from '../services/mic';
import { controlRoomMic } from '../services/mic';
import { supabase } from '../services/supabase';
import { live } from '../theme/clean';
type Props = NativeStackScreenProps<RootStackParamList, 'Room'>;
type LiveSettings = {
    is_locked: boolean;
    allow_raise_hand: boolean;
    allow_reactions: boolean;
    chat_enabled: boolean;
    slow_mode_seconds: number;
    music_enabled: boolean;
    music_volume: number;
    mute_all: boolean;
    announcement: string | null;
};
type Member = {
    user_id: string;
    room_role: string;
    seat_number: number | null;
    mic_muted: boolean;
    moderation_muted?: boolean;
    moderation_muted_until?: string|null;
    profiles?: any;
};
type MemberStyle = {
    frame?: string;
    entrance?: string;
    entranceName?: string;
    mic?: string;
    bubble?: string;
};
type MicRequest = {
    id: string;
    user_id: string;
    preferred_seat: number | null;
    status: string;
    created_at: string;
    profiles?: any;
};
type Chat = {
    id: string;
    user_id: string;
    body: string;
    created_at: string;
    profiles?: any;
};
type Music = {
    id: string;
    title: string;
    artist: string | null;
    status: string;
    storage_path: string | null;
};
type SeatState = {
    seat_number: number;
    locked: boolean;
    muted_by_host: boolean;
    reserved_for: string | null;
};
const defaults: LiveSettings = { is_locked: false, allow_raise_hand: true, allow_reactions: true, chat_enabled: true, slow_mode_seconds: 0, music_enabled: true, music_volume: 70, mute_all: false, announcement: null };
const uuidRx = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function RoomScreen({ route, navigation }: Props) {
    const insets = useSafeAreaInsets();
    const bottomOffset = Math.max(insets.bottom, 12);
    const {height:screenHeight}=useWindowDimensions();
    const compact=useRef(screenHeight<780).current;
    const [keyboardOpen,setKeyboardOpen]=useState(false);
    useEffect(()=>{
      const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboardOpen(true));
      const hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboardOpen(false));
      return()=>{show.remove();hide.remove();};
    },[]);
    const chatScroll=useRef<ScrollView>(null),nearChatBottom=useRef(true);
    const micPending=useRef(false),adminPending=useRef(false);
    const [memberTimer,setMemberTimer]=useState<"kick"|"mute"|null>(null);
    const [audienceOpen,setAudienceOpen]=useState(false);
    const { session, profile, wallet, vip, aristocracy, refreshAccount } = useAuth();
    const uid = session?.user.id ?? '';
    const real = uuidRx.test(route.params.roomId);
    const roomSession = useRoomSession(route.params.roomId, real ? uid : '', route.params.shareOpenKey);
    const social = useRoomSocial(route.params.roomId, real ? uid : '', roomSession.admitted);
    const [catalogLoading,setCatalogLoading]=useState(false),[catalogError,setCatalogError]=useState('');
    const [accessOpen, setAccessOpen] = useState(false);
    const [shareOpen, setShareOpen] = useState(false);
    const mockRoom = useMemo(() => rooms.find(r => r.id === route.params.roomId) ?? rooms[0], [route.params.roomId]);
    const [room, setRoom] = useState<any>(null);
    const [catalogGifts, setCatalogGifts] = useState<CatalogGift[]>([]);
    const [giftRecipientId, setGiftRecipientId] = useState<string | null>(null);
    const [settings, setSettings] = useState<LiveSettings>(defaults);
    const [members, setMembers] = useState<Member[]>([]);
    const [micRequests, setMicRequests] = useState<MicRequest[]>([]);
    const [chat, setChat] = useState<Chat[]>([]);
    const roomTranslation=useRoomTranslation(route.params.roomId,uid,chat);
    const [music, setMusic] = useState<Music[]>([]);
    const [seatStates, setSeatStates] = useState<SeatState[]>([]);
    const [muted, setMuted] = useState(false);
    const [giftOpen, setGiftOpen] = useState(false);
    const [memberOpen, setMemberOpen] = useState<Member | null>(null);
    const [memberMenu,setMemberMenu]=useState(false),[personBlocked,setPersonBlocked]=useState<boolean|null>(null);
    useEffect(()=>{setMemberTimer(null);setMemberMenu(false);setPersonBlocked(null);let current=true;
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
      if(memberOpen&&memberOpen.user_id!==uid&&real)void supabase.from('user_blocks').select('blocked_id').eq('blocker_id',uid).eq('blocked_id',memberOpen.user_id).abortSignal(controller.signal).maybeSingle().then(({data,error})=>{if(current&&!error)setPersonBlocked(Boolean(data));});
      return()=>{current=false;clearTimeout(timer);controller.abort();};
    },[memberOpen?.user_id,uid,real]);
    const [message, setMessage] = useState('');
    const [roomBlocksOpen,setRoomBlocksOpen]=useState(false);
    const [hostOpen, setHostOpen] = useState(false);
    const [micOpen, setMicOpen] = useState(false);
    const [focusedSeat, setFocusedSeat] = useState<number | null>(null);
    const [themeOpen, setThemeOpen] = useState(false);
    const [localTheme, setLocalTheme] = useState('midnight');
    const [musicOpen, setMusicOpen] = useState(false);
    const [reactionOpen, setReactionOpen] = useState(false);
    const [gameOpen,setGameOpen]=useState(Boolean(route.params.game));
    useEffect(()=>{ if(route.params.game)setGameOpen(true); },[route.params.roomId,route.params.game]);
    const [roomEditorOpen,setRoomEditorOpen]=useState(false),[invisible,setInvisible]=useState(false);
    const protectedStaff=['owner','super_admin'].includes(profile?.role??'');

    const [floating, setFloating] = useState<{
        id: number;
        e: string;
    }[]>([]);
    const [seatEmotes, setSeatEmotes] = useState<Record<string, string>>({});
    const [memberStyles, setMemberStyles] = useState<Record<string, MemberStyle>>({});
    const [entranceSnapshot, setEntranceSnapshot] = useState<{
        ticket: number;
        roomId: string;
        viewerId: string;
        members: Member[];
        styles: Record<string, MemberStyle>;
        admitted: boolean;
    } | null>(null);
    const [busy, setBusy] = useState(false);
    const [entranceActive, setEntranceActive] = useState(false);
    const [entranceError, setEntranceError] = useState('');
    const [entranceActor, setEntranceActor] = useState<{
        userId: string;
        name: string;
        variant: EntranceVariant;
        label: string;
    } | null>(null);
    const [entranceSequence, setEntranceSequence] = useState(0);
    const activeEntranceSequence=useRef(0);
    const entranceGate = useRef(createRoomEntranceGate());
    const entranceQueue = useRef(createEntranceQueue<{userId:string;name:string;variant:EntranceVariant;label:string}>());
    const advanceEntrance = useRef<() => void>(() => {});
    const entranceTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const entrancePlayedAt = useRef<Map<string, number>>(new Map());
    const knownMembers = useRef<Set<string>>(new Set());
    const membersInitialized = useRef(false);
    const canEditCreator=room?.created_by===uid || moderationRank({id:uid,platformRole:profile?.role},room?.created_by)>moderationRank({id:room?.created_by,platformRole:members.find(m=>m.user_id===room?.created_by)?.profiles?.role},room?.created_by);
    const isHost = Boolean(canEditCreator && profile && moderationRank({id:uid,platformRole:profile.role,roomRole:members.find(m=>m.user_id===uid)?.room_role},room?.created_by)>=3);
    const canModerate = Boolean(profile && (['owner', 'super_admin', 'admin', 'moderator'].includes(profile.role) || room?.created_by === uid || members.some(m => m.user_id === uid && ['host', 'cohost', 'moderator'].includes(m.room_role))));
    const decorations=useMemberDecorations([room?.created_by,memberOpen?.user_id,entranceActor?.userId]);
    const hostDecor=decorations.forUser(room?.created_by);
    const memberDecor=decorations.forUser(memberOpen?.user_id);
    const arrivalRibbon=decorations.forUser(entranceActor?.userId).find(r=>r.membership_decorations.category==='entrance_banner');
    const customTheme=hostDecor.find(r=>r.membership_decorations.category==='custom_theme');
    const roomAura=hostDecor.find(r=>r.membership_decorations.category==='room_aura');
    const hostBanner=hostDecor.find(r=>r.membership_decorations.category==='exclusive_banner');
    const selectedMember=members.find(m=>m.user_id===memberOpen?.user_id)??memberOpen;
    const permissions=memberOpen?memberPermissions({id:uid,platformRole:profile?.role,roomRole:members.find(m=>m.user_id===uid)?.room_role},{id:memberOpen.user_id,platformRole:selectedMember?.profiles?.role,roomRole:selectedMember?.room_role},room?.created_by):{moderate:false,blockRoom:false,manageAdmin:false,personalBlock:false};
    const ownMember = members.find(m => m.user_id === uid);
    const ownSeatState = seatStates.find(x => x.seat_number === ownMember?.seat_number);
    const serverRoomRole = room?.created_by === uid ? 'host' : (ownMember?.room_role ?? 'listener');
    const desiredMicMuted = invisible || Boolean(ownMember?.mic_muted ?? true) || Boolean(!protectedStaff && settings.mute_all && room?.created_by!==uid) || Boolean(!protectedStaff && ownSeatState?.muted_by_host);
    const voiceReady = Boolean(roomSession.admitted && real && room?.id && room?.is_live && uid && (room.created_by === uid || ownMember));
    const voice = useAgoraVoice(real ? route.params.roomId : undefined, voiceReady, desiredMicMuted);
    const roomLoadPending=useRef(false);
    const loadReal = useCallback(async () => { if (!real || !uid || roomLoadPending.current)
        return;
        const ticket = entranceGate.current.ticket;
        if (!entranceGate.current.isCurrent(ticket)) return;
        roomLoadPending.current=true;
        const timeoutController=new AbortController(),requestTimer=setTimeout(()=>timeoutController.abort(),15000);
        try {
        const { data: r, error } = await supabase.from('rooms').select('*').eq('id', route.params.roomId).abortSignal(timeoutController.signal).single();
        if (!entranceGate.current.isCurrent(ticket)) return;
        if (error) {
        setEntranceError('Connection interrupted. Room details will retry automatically.');
        return;
    } setRoom(r); if(r.is_live===false){setMembers([]);navigation.goBack();return;} if (!await roomSession.ensureJoined()) return;
        if (!entranceGate.current.isCurrent(ticket)) return;
        // Auxiliary panels load independently; music/chat must never hold up an entrance.
        void Promise.all([supabase.from('room_live_settings').select('*').eq('room_id', r.id).maybeSingle(), supabase.from('room_messages').select('id,user_id,body,created_at,profiles!room_messages_user_id_fkey(id,display_name,username,verified,avatar_url,role,public_id,created_at)').eq('room_id', r.id).order('created_at', { ascending: false }).limit(150), supabase.from('room_music_queue').select('id,title,artist,status,storage_path').eq('room_id', r.id).neq('status', 'removed').order('sort_order', { ascending: true }).order('created_at', { ascending: true }), supabase.from('room_seat_states').select('seat_number,locked,muted_by_host,reserved_for').eq('room_id', r.id)])
          .then(([st, msg, mq, seats]) => {
            if (!entranceGate.current.isCurrent(ticket)) return;
            if (st.data) setSettings(st.data as LiveSettings);
            if (!msg.error) setChat([...(msg.data ?? [])].reverse() as any);
            if (!mq.error) setMusic((mq.data ?? []) as any);
            if (!seats.error) setSeatStates((seats.data ?? []) as any);
          }).catch(e => console.warn('Room panels could not be loaded:', e?.message));
        const mem = await supabase.from('room_members').select('user_id,room_role,seat_number,mic_muted,moderation_muted,moderation_muted_until,profiles!room_members_user_id_fkey(id,display_name,username,avatar_url,verified,public_id,role,created_at)').eq('room_id', r.id).order('joined_at', { ascending: true }).abortSignal(timeoutController.signal);
        if (!entranceGate.current.isCurrent(ticket)) return;
        if (mem.error) { setEntranceError(mem.error.message); return; }
        const memberRows = (mem.data ?? []) as any[]; setMembers(memberRows as any); const memberIds = Array.from(new Set([...memberRows.map((x: any) => x.user_id).filter(Boolean), r.created_by].filter(Boolean))); if (memberIds.length) {
        if (!entranceGate.current.isCurrent(ticket) || mem.error) return;
        const { data: styleRows, error: styleError } = await supabase.from('user_cosmetics').select('user_id,cosmetics(type,sku,name)').eq('equipped', true).or('expires_at.is.null,expires_at.gt.' + new Date().toISOString()).in('user_id', Array.from(new Set([...memberIds, uid]))).abortSignal(timeoutController.signal);
        if (!entranceGate.current.isCurrent(ticket)) return;
        if (styleError) { setEntranceError(styleError.message); return; }
        setEntranceError('');
        const nextStyles: Record<string, MemberStyle> = {};
        for (const row of (styleRows ?? []) as any[]) {
            const c = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
            if (!c)
                continue;
            const bucket = nextStyles[row.user_id] ?? {};
            if (c.type === 'frame')
                bucket.frame = c.sku;
            if (c.type === 'entrance') {
                bucket.entrance = c.sku;
                bucket.entranceName = c.name;
            }
            if (c.type === 'mic_skin')
                bucket.mic = c.sku;
            if (c.type === 'chat_bubble')
                bucket.bubble = c.sku;
            nextStyles[row.user_id] = bucket;
        }
        setMemberStyles(nextStyles);
        // Publish membership and equipped visuals together, never in two trigger renders.
        setEntranceSnapshot({ ticket, roomId: r.id, viewerId: uid, members: memberRows as Member[], styles: nextStyles, admitted: r.created_by === uid || memberRows.some(m => m.user_id === uid) });
    }
    else
        setMemberStyles({});
        } catch (e: any) { if (entranceGate.current.isCurrent(ticket)) setEntranceError(e?.message || 'Please try again.'); } finally {clearTimeout(requestTimer);roomLoadPending.current=false;}
    }, [real, uid, route.params.roomId, roomSession.ensureJoined]);
    useEffect(() => { if (roomSession.admitted) void loadReal(); }, [roomSession.admitted, loadReal]);
    useFocusEffect(useCallback(() => { if (real) {
        entranceGate.current.reset();
        setEntranceSnapshot(null);
        setEntranceError('');
        entrancePlayedAt.current.clear();
        entranceQueue.current.clear();
        knownMembers.current = new Set();
        membersInitialized.current = false;
        if (entranceTimeout.current) clearTimeout(entranceTimeout.current);
        setEntranceActive(false);
        void loadReal();
    } return () => {
        entranceGate.current.pause();
        entranceQueue.current.clear();
        if (entranceTimeout.current) clearTimeout(entranceTimeout.current);
        entranceTimeout.current = null;
        setEntranceActive(false);
    }; }, [real, loadReal]));
    const showEntrance = useCallback((actor: { userId: string; name: string; variant: EntranceVariant; label: string }) => {
        if (!entranceGate.current.isCurrent(entranceGate.current.ticket)) return false;
        const now = Date.now();
        for(const [id,stamp] of entrancePlayedAt.current)if(now-stamp>=12000)entrancePlayedAt.current.delete(id);
        const last = entrancePlayedAt.current.get(actor.userId) ?? 0;
        if (now - last < 12000) return false;
        entrancePlayedAt.current.set(actor.userId, now);
        const added = entranceQueue.current.enqueue(actor.userId + ':' + now, actor);
        if (added) advanceEntrance.current();
        return added;
    }, []);
    const finishEntrance = useCallback((expectedSequence?:number) => {
        if(expectedSequence!==undefined&&expectedSequence!==activeEntranceSequence.current)return;
        const active = entranceQueue.current.active;
        if (!active) return;
        entranceQueue.current.finish(active.id);
        if (entranceTimeout.current) clearTimeout(entranceTimeout.current);
        entranceTimeout.current = null;
        setEntranceActive(false);
        advanceEntrance.current();
    }, []);
    advanceEntrance.current = () => {
        const next = entranceQueue.current.next();
        if (!next) return;
        setEntranceActor(next.actor);
        const sequence=++activeEntranceSequence.current;
        setEntranceSequence(sequence);
        setEntranceActive(true);
        entranceTimeout.current = setTimeout(() => {
            if (entranceQueue.current.active?.id === next.id) finishEntrance(sequence);
        }, 15000);
    };
    const loadGiftCatalog=useCallback(async()=>{
        if(!real)return;setCatalogLoading(true);setCatalogError('');
        try{const {data,error}=await supabase.from('gift_catalog').select('id,sku,name,artwork_key,rarity,coin_price,crystal_price,diamond_yield').eq('active',true).order('coin_price');if(error)throw error;setCatalogGifts((data??[]) as CatalogGift[]);}
        catch(e:any){setCatalogError(e.message||'Gifts could not load.');}finally{setCatalogLoading(false);}
    },[real]);
    useEffect(()=>{void loadGiftCatalog();},[loadGiftCatalog]);
    const micPollPending=useRef(false),emotePollPending=useRef(false);
    const loadMicRequests=useCallback(async()=>{
      if(!real||!uid||micPollPending.current)return;
      const ticket=entranceGate.current.ticket;if(!entranceGate.current.isCurrent(ticket))return;
      micPollPending.current=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
      try{const {data,error}=await supabase.from('room_mic_requests').select('id,user_id,preferred_seat,status,created_at,profiles!room_mic_requests_user_id_fkey(display_name,username,avatar_url,public_id)').eq('room_id',route.params.roomId).eq('status','pending').order('created_at',{ascending:true}).abortSignal(controller.signal);if(!error&&entranceGate.current.isCurrent(ticket))setMicRequests((data??[]) as any);}
      catch{}finally{clearTimeout(timer);micPollPending.current=false;}
    },[real,uid,route.params.roomId]);
    useEffect(()=>{if(!real)return;void loadMicRequests();const timer=setInterval(()=>{void loadReal();void loadMicRequests();},4000);return()=>clearInterval(timer);},[real,loadReal,loadMicRequests]);
    const loadSeatEmotes=useCallback(async()=>{
      if(!real||emotePollPending.current)return;const ticket=entranceGate.current.ticket;if(!entranceGate.current.isCurrent(ticket))return;
      emotePollPending.current=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
      try{const since=new Date(Date.now()-7000).toISOString();const {data,error}=await supabase.from('room_reactions').select('user_id,emoji,created_at').eq('room_id',route.params.roomId).gte('created_at',since).order('created_at',{ascending:false}).limit(40).abortSignal(controller.signal);
       if(error||!entranceGate.current.isCurrent(ticket))return;const next:Record<string,string>={};for(const row of data??[])if(!next[row.user_id])next[row.user_id]=row.emoji;setSeatEmotes(next);
      }catch{}finally{clearTimeout(timer);emotePollPending.current=false;}
    },[real,route.params.roomId]);
    useEffect(()=>{if(!real)return;void loadSeatEmotes();const timer=setInterval(()=>void loadSeatEmotes(),1500);return()=>clearInterval(timer);},[real,loadSeatEmotes]);
    useEffect(() => { if (!real || !voice.joined)
        return; if (voice.roomRole !== serverRoomRole || ownMember?.moderation_muted || desiredMicMuted)
        void voice.refreshRole().catch(()=>{}); }, [real, serverRoomRole, voice.joined, voice.roomRole, voice.refreshRole,ownMember?.moderation_muted,desiredMicMuted]);
    useEffect(() => {
        if (!real || !entranceSnapshot || entranceSnapshot.roomId !== route.params.roomId || entranceSnapshot.viewerId !== uid || !entranceSnapshot.admitted || !entranceGate.current.isCurrent(entranceSnapshot.ticket)) return;
        const equippedEntrance = entranceSnapshot.styles[uid]?.entrance;
        const prestigeTier = Number(aristocracy?.tier ?? 0);
        const vipTier = Number(vip?.tier ?? 0);
        const variant: EntranceVariant | undefined = entranceFromSku(equippedEntrance, entranceSnapshot.styles[uid]?.entranceName)
            ?? (profile?.role === 'owner' ? 'royal_limo' : prestigeTier >= 7 ? 'royal_limo' : prestigeTier >= 5 ? 'private_jet' : prestigeTier >= 3 ? 'star_cruiser' : vipTier >= 8 ? 'royal_limo' : vipTier >= 6 ? 'private_jet' : vipTier >= 4 ? 'hypercar' : undefined);
        if (!variant) return;
        const label = profile?.role === 'owner' ? 'FOUNDER SOVEREIGN' : aristocracy?.name ? `${aristocracy.name.toUpperCase()} ARRIVAL` : vip?.name ? `${vip.name.toUpperCase()} SIGNATURE` : 'SIGNATURE ARRIVAL';
        entranceGate.current.tryStart(entranceSnapshot.ticket, true, variant, () => showEntrance({ userId: uid, name: profile?.display_name ?? 'You', variant, label }));
    }, [real, route.params.roomId, entranceSnapshot, uid, profile?.role, profile?.display_name, vip?.tier, vip?.name, aristocracy?.tier, aristocracy?.name, showEntrance]);
    useEffect(() => { if (!real || !entranceSnapshot || !entranceSnapshot.admitted || entranceSnapshot.roomId !== route.params.roomId || entranceSnapshot.viewerId !== uid || !entranceGate.current.isCurrent(entranceSnapshot.ticket))
        return;
        const ids = new Set(entranceSnapshot.members.map(m => m.user_id));
        if (!membersInitialized.current) { knownMembers.current = ids; membersInitialized.current = true; return; }
        const newcomers = entranceSnapshot.members.filter(m => !knownMembers.current.has(m.user_id) && m.user_id !== uid);
        knownMembers.current = ids;
        for (const newcomer of newcomers) {
        const equippedEntrance = entranceFromSku(entranceSnapshot.styles[newcomer.user_id]?.entrance, entranceSnapshot.styles[newcomer.user_id]?.entranceName);
        if (!equippedEntrance) continue;
        const role = String(newcomer.profiles?.role ?? '');
        showEntrance({
            userId: newcomer.user_id,
            name: newcomer.profiles?.display_name ?? 'Guest',
            variant: equippedEntrance,
            label: role === 'owner' ? 'FOUNDER SOVEREIGN' : `${(newcomer.room_role ?? 'guest').toUpperCase()} SIGNATURE`,
        });
        }
    }, [real, route.params.roomId, entranceSnapshot, uid, showEntrance]);
    const title = real ? (room?.name ?? 'Loading room…') : mockRoom.title;
    const language = real ? (room?.language_code ?? 'en') : mockRoom.language;
    const listeners = real ? Math.max(members.length, 1) : mockRoom.listenerCount;
    const send = async () => { if(invisible){Alert.alert('Invisible listener','Become visible before chatting.');return;} const body = message.trim(); if (!body)
        return; if (real && uid) {
        if (!settings.chat_enabled) {
            Alert.alert('Chat is paused', 'The host has temporarily paused room chat.');
            return;
        }
        const { error } = await supabase.from('room_messages').insert({ room_id: route.params.roomId, user_id: uid, body });
        if (error) {
            Alert.alert('Message not sent', error.message);
            return;
        }
        setMessage('');
        void loadReal();
    }
    else {
        setChat(v => [...v, { id: `local-${Date.now()}`, user_id: 'me', body, created_at: new Date().toISOString(), profiles: { display_name: 'You' } }]);
        setMessage('');
    } };
    const patchSettings = async (patch: Partial<LiveSettings>) => { setSettings(v => ({ ...v, ...patch })); if (!real || !isHost)
        return; const { error } = await supabase.from('room_live_settings').update({ ...patch, updated_by: uid, updated_at: new Date().toISOString() }).eq('room_id', route.params.roomId); if (error) {
        Alert.alert('Host control failed', error.message);
        void loadReal();
    } };
    const patchRoom = async (patch: any) => { if (!real || !isHost)
        return; setRoom((v: any) => ({ ...v, ...patch })); const { error } = await supabase.from('rooms').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', route.params.roomId); if (error) {
        Alert.alert('Room update failed', error.message);
        void loadReal();
    } };
    const sendReaction = async (e: string) => { setReactionOpen(false); if(e==='❤️'&&real){await social.sendHeart();return;} const item = { id: Date.now(), e }; setFloating(v => [...v.slice(-5), item]); setTimeout(() => setFloating(v => v.filter(x => x.id !== item.id)), 2700); if (voice.isPublisher && uid) {
        setSeatEmotes(v => ({ ...v, [uid]: e }));
        setTimeout(() => setSeatEmotes(v => { const n = { ...v }; if (n[uid] === e)
            delete n[uid]; return n; }), 5200);
    } if (real && uid && settings.allow_reactions)
        await supabase.from('room_reactions').insert({ room_id: route.params.roomId, user_id: uid, emoji: e }); };
    const giveGift = async (g: CatalogGift, recipient: string, quantity: number) => {
        if(!real||!roomSession.admitted)throw Error('Join a live room before sending gifts.');
        if(!recipient||recipient===uid)throw Error('Choose someone else in the room.');
        if(room?.gifts_enabled===false)throw Error('Gifting is paused in this room.');
        const ticket=entranceGate.current.ticket;
        const result=await sendRoomGift({roomId:route.params.roomId,recipientId:recipient,giftId:g.id,quantity});
        if(!entranceGate.current.isCurrent(ticket))return;
        setGiftOpen(false);
        social.rememberGift({id:result.receipt_id,giftName:g.name,artwork:g.artwork_key,sender:profile?.display_name??'You',recipient:members.find(m=>m.user_id===recipient)?.profiles?.display_name??'Room member',quantity,system:result.system_spend});
        void refreshAccount().catch(()=>{});
    };
    const pickMusic = async () => { if (!real || !uid || !isHost)
        return; const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false }); if (res.canceled || !res.assets[0])
        return; const a = res.assets[0]; try {
        setBusy(true);
        if (!settings.music_enabled)
            throw new Error('Room music is disabled. Enable Music in Host Controls first.');
        if (!voice.isPublisher)
            throw new Error('The host must be on a live mic before room music can be broadcast.');
        const safe = a.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-100);
        const path = `${uid}/${route.params.roomId}/${Date.now()}-${safe}`;
        const response = await fetch(a.uri);
        const body = await response.arrayBuffer();
        const { error: u } = await supabase.storage.from('room-music').upload(path, body, { contentType: a.mimeType ?? 'audio/mpeg' });
        if (u)
            throw u;
        const { data: row, error: i } = await supabase.from('room_music_queue').insert({ room_id: route.params.roomId, requested_by: uid, title: a.name, storage_path: path, sort_order: music.length, status: 'playing' }).select('id,title,artist,status,storage_path').single();
        if (i)
            throw i;
        await supabase.from('room_music_queue').update({ status: 'paused' }).eq('room_id', route.params.roomId).eq('status', 'playing').neq('id', row.id);
        await supabase.from('room_music_queue').update({ status: 'playing' }).eq('id', row.id);
        await voice.startMusic(a.uri, settings.music_volume);
        await loadReal();
        Alert.alert('Room music started', 'The selected file is now mixed with your microphone and published to listeners.');
    }
    catch (e: any) {
        Alert.alert('Music could not start', e?.message ?? 'Try an MP3 or M4A file.');
    }
    finally {
        setBusy(false);
    } };
    const pickCustomBackground = async () => { if (!real || !uid || !isHost)
        return; const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: .88, allowsEditing: true, aspect: [9, 16] }); if (res.canceled || !res.assets[0])
        return; try {
        setBusy(true);
        const a = res.assets[0];
        const ext = (a.fileName?.split('.').pop() || 'jpg').replace(/[^A-Za-z0-9]/g, '').slice(0, 5) || 'jpg';
        const path = `${uid}/${route.params.roomId}/${Date.now()}.${ext}`;
        const response = await fetch(a.uri);
        const body = await response.arrayBuffer();
        const { error: u } = await supabase.storage.from('room-backgrounds').upload(path, body, { contentType: a.mimeType ?? 'image/jpeg', upsert: true });
        if (u)
            throw u;
        const { data } = supabase.storage.from('room-backgrounds').getPublicUrl(path);
        await patchRoom({ background_url: data.publicUrl });
        setThemeOpen(false);
    }
    catch (e: any) {
        Alert.alert('Background upload failed', e?.message ?? 'Try another image.');
    }
    finally {
        setBusy(false);
    } };
    const playTrack = async (t: Music) => { if (!real || !isHost || !voice.isPublisher)
        return; try {
        setBusy(true);
        let url = '';
        if (t.storage_path) {
            const { data, error } = await supabase.storage.from('room-music').createSignedUrl(t.storage_path, 3600);
            if (error)
                throw error;
            url = data.signedUrl;
        }
        if (!url)
            throw new Error('This track has no playable audio file.');
        await voice.startMusic(url, settings.music_volume);
        await supabase.from('room_music_queue').update({ status: 'paused' }).eq('room_id', route.params.roomId).eq('status', 'playing');
        await supabase.from('room_music_queue').update({ status: 'playing' }).eq('id', t.id);
        await loadReal();
    }
    catch (e: any) {
        Alert.alert('Music could not start', e?.message ?? 'Try another MP3 or M4A file.');
    }
    finally {
        setBusy(false);
    } };
    const pauseTrack = async (t: Music) => { try {
        await voice.pauseMusic();
        await supabase.from('room_music_queue').update({ status: 'paused' }).eq('id', t.id);
        await loadReal();
    }
    catch (e: any) {
        Alert.alert('Music control failed', e?.message ?? 'Try again.');
    } };
    const resumeTrack = async (t: Music) => { try {
        if (voice.musicMixing === 'paused') {
            await voice.resumeMusic();
            await supabase.from('room_music_queue').update({ status: 'playing' }).eq('id', t.id);
            await loadReal();
        }
        else
            await playTrack(t);
    }
    catch (e: any) {
        Alert.alert('Music control failed', e?.message ?? 'Try again.');
    } };
    const changeMusicVolume = async (v: number) => { await patchSettings({ music_volume: v }); await voice.setMusicVolume(v); };
    const lockEmptySeats = async (locked: boolean) => {
      if (!real || !canModerate) return;
      try { await controlRoomSeat({roomId:route.params.roomId,action:locked?'lock_empty':'unlock_empty'}); await loadReal(); }
      catch(e:any) { Alert.alert('Seat control failed',e.message); }
    };
    const moderateMember = async (action:ModerationAction,minutes?:number) => {
      if(!real||!memberOpen)throw new Error('Join a live room to use moderation.');
      await applyRoomModeration(route.params.roomId,memberOpen.user_id,action,minutes);await loadReal();
    };
    const blockPerson=async(blocked:boolean)=>{if(!memberOpen)return;await setPersonalBlock(memberOpen.user_id,blocked);setPersonBlocked(blocked);};
    const setOwnMute = async (next: boolean) => {
      if(micPending.current)return;
      if (!real || !ownMember?.seat_number) throw Error('Take a mic seat first.');
      micPending.current=true;
      try {
      // Muting stops local capture immediately, even during a network interruption.
      if (next) await voice.setMuted(true);
      if (!next && !voice.joined) throw Error(voice.error || 'Voice is still connecting. Try again shortly.');
      await controlRoomMic({roomId:route.params.roomId,action:'self_mute',muted:next});
      await voice.refreshAfterMicChange();
      await voice.setMuted(next);
      await loadReal();
      } finally {micPending.current=false;}
    };
    const toggleOwnMute = async () => {
      try { await setOwnMute(!voice.muted); }
      catch(e:any) { Alert.alert('Microphone',e.message); }
    };
    const requestMic = async (preferredSeat?:number) => {
      if (!real) { Alert.alert('Mic request','Join a live room to request a mic.'); return; }
      try {
        await controlRoomMic({roomId:route.params.roomId,action:'request',preferredSeat});
        await loadMicRequests();
        Alert.alert('Mic requested','A host or admin can now accept your request.');
      } catch(e:any) { Alert.alert('Mic request failed',e.message); }
    };
    const actOnSeat = async (seat:MicSeat,action:SeatControlAction) => {
      if(!real) throw Error('Join a live room to use mic controls.');
      if(action==='self_mute'||action==='self_unmute') await setOwnMute(action==='self_mute');
      else if(action==='leave_mic'||action==='request') {
        await controlRoomMic({roomId:route.params.roomId,action,preferredSeat:seat.number});
        await Promise.all([loadReal(),loadMicRequests()]); await voice.refreshRole();
      } else {
        await controlRoomSeat({roomId:route.params.roomId,action,seatNumber:seat.number,targetUserId:seat.userId??null});
        await loadReal();
      }
    };
    const decideMic = async (req: MicRequest, accept: boolean) => { try {
        await controlRoomMic({ roomId: route.params.roomId, action: accept ? 'accept' : 'reject', targetUserId: req.user_id, preferredSeat: req.preferred_seat ?? undefined });
        await Promise.all([loadReal(), loadMicRequests()]);
    }
    catch (e: any) {
        Alert.alert('Mic request failed', e?.message ?? 'Try again.');
    } };
    const followMember = async () => { if (!uid || !memberOpen || memberOpen.user_id === uid)
        return; const { error } = await supabase.from('follows').insert({ follower_id: uid, following_id: memberOpen.user_id }); if (error && error.code !== '23505')
        Alert.alert('Could not follow', error.message);
    else
        Alert.alert('Following', 'You are now following this person.'); };
    const friendMember = async () => { if (!uid || !memberOpen || memberOpen.user_id === uid)
        return; const [user_a, user_b] = [uid, memberOpen.user_id].sort(); const { error } = await supabase.from('friendships').insert({ user_a, user_b, requested_by: uid, status: 'pending' }); if (error && error.code !== '23505')
        Alert.alert('Request failed', error.message);
    else
        Alert.alert('Friend request sent'); };
    const mentionMember = () => { if (!memberOpen)
        return; setMessage(`@${memberOpen.profiles?.username ?? memberOpen.profiles?.display_name ?? 'member'} `); setMemberOpen(null); };
    const endRoom = () => Alert.alert('End room?', 'This will close the live room for everyone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'End room', style: 'destructive', onPress: async () => { await patchRoom({ is_live: false }); navigation.goBack(); } }]);
    const displayMembers: Member[] = real ? members : mockSeats.filter(x => x.user).map((x: any) => ({ user_id: x.user.id, room_role: x.index === 0 ? 'host' : 'speaker', seat_number: x.index + 1, mic_muted: Boolean(x.muted), profiles: { display_name: x.user.displayName, verified: x.user.isVerified, public_id: x.user.publicId } }));
    const seatCount = real ? (room?.seat_count ?? 9) : 9;
    const seatMap = new Map<number, Member>();
    displayMembers.forEach(m => { if (m.seat_number != null) seatMap.set(m.seat_number, m); });
    const micSeats: MicSeat[] = Array.from({length:seatCount},(_,i)=>{
      const m=seatMap.get(i+1), state=seatStates.find(x=>x.seat_number===i+1);
      return {number:i+1,label:i===0?'Host mic':`Mic ${i}`,userId:m?.user_id,name:m?.profiles?.display_name??'Empty seat',own:m?.user_id===uid,host:m?.user_id===room?.created_by,
        locked:Boolean(state?.locked),muted:m?.user_id===uid?voice.muted:Boolean(m?.mic_muted||m?.moderation_muted||state?.muted_by_host||(settings.mute_all&&m?.user_id!==room?.created_by)),
        restricted:Boolean(m?.moderation_muted||state?.muted_by_host||(settings.mute_all&&m?.user_id!==room?.created_by)),
        canManage:real&&canModerate&&(!m||memberPermissions({id:uid,platformRole:profile?.role,roomRole:ownMember?.room_role},{id:m.user_id,platformRole:m.profiles?.role,roomRole:m.room_role},room?.created_by).moderate)};
    });
    const openMicControls=(seat:number|null=null)=>{setFocusedSeat(seat);setMicOpen(true);};
    const host = displayMembers.find(m => m.user_id===room?.created_by) ?? displayMembers.find(m => m.room_role === 'host');
    const feed=[...chat.map(message=>({id:message.id,time:message.created_at,message,notice:null})),...(social.notices??[]).map(notice=>({id:notice.id,time:notice.created_at,message:null,notice}))].sort((a,b)=>a.time.localeCompare(b.time)).slice(-100);
    const selectedSeat=micSeats.find(x=>x.userId===selectedMember?.user_id);
    const quickMic=async()=>{if(!selectedSeat)return;await actOnSeat(selectedSeat,selectedSeat.own?(selectedSeat.muted?'self_unmute':'self_mute'):(selectedSeat.restricted?'unmute':'mute'));};
    const changeAdmin=()=>{if(!selectedMember||!permissions.manageAdmin)return;const target=selectedMember.user_id;const enabled=!['cohost','moderator'].includes(selectedMember.room_role);Alert.alert(enabled?'Make room admin?':'Remove room admin?',`${selectedMember.profiles?.display_name??'Member'} ${enabled?'will be able to manage guest microphones and remove guests.':'will become a regular room member.'}`,[{text:'Cancel',style:'cancel'},{text:enabled?'Make admin':'Remove admin',onPress:()=>{if(adminPending.current)return;adminPending.current=true;void setRoomAdmin(route.params.roomId,target,enabled).then(()=>Promise.all([loadReal(),social.reload()])).catch(e=>Alert.alert('Room admin',e.message)).finally(()=>{adminPending.current=false;});}}]);};
    const roomTheme = real ? (room?.theme_key ?? 'midnight') : localTheme;
    if (real && !roomSession.admitted) return <RoomAdmission code={roomSession.code} busy={roomSession.busy} error={roomSession.error || entranceError} onBack={() => navigation.goBack()} onJoin={password => { void roomSession.retry(password).then(ok => { if(ok) void loadReal(); }); }}/>;
    return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={s.root}><RoomShareSheet roomId={route.params.roomId} visible={shareOpen} onClose={()=>setShareOpen(false)}/><RoomAccessPanel roomId={route.params.roomId} visible={accessOpen} onClose={() => setAccessOpen(false)}/><StatusBar style="light"/>{real?<RoomGamePanel initialGame={route.params.game} roomId={route.params.roomId} canManage={canModerate && !invisible && (canEditCreator || !['owner','super_admin'].includes(members.find(m=>m.user_id===room?.created_by)?.profiles?.role))} visible={gameOpen} onClose={()=>setGameOpen(false)}/>:null}<LiveRoomBackdrop themeKey={roomTheme} backgroundUrl={real ? decorationImage(customTheme) || room?.background_url : null}/>{customTheme?<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:(customTheme.settings.accent||'#C4AEFF')+'20'}]}/>:null}{safeRNChild(entranceActive && entranceActor ? <View pointerEvents="none" style={[s.entranceTakeover, { elevation: 100 }]}><EntranceEffectPreview key={`${entranceActor.userId}-${entranceSequence}`} variant={entranceActor.variant} onComplete={()=>finishEntrance(entranceSequence)} onError={setEntranceError}/><View style={s.entranceIdentity}>{arrivalRibbon?<IdentityRibbon item={arrivalRibbon.membership_decorations} name={entranceActor.name} caption="Has entered the room"/>:null}<Text style={s.entranceName}>{entranceActor.label}</Text><Text style={s.entranceHint}>{entranceActor.name}</Text></View></View> : null)}
  {entranceError ? <Pressable accessibilityRole="button" accessibilityLabel="Entrance could not load. Show details and retry" onPress={() => Alert.alert('Entrance could not load', entranceError, [{ text: 'Close' }, { text: 'Retry', onPress: () => void loadReal() }])} style={{ position: 'absolute', top: insets.top + 150, left: 20, right: 20, zIndex: 90, borderRadius: 16, backgroundColor: '#81394E', padding: 12 }}><Text style={{ color: '#fff', textAlign: 'center', fontSize: 12 }}>Entrance could not load · Tap for details / retry</Text></Pressable> : null}
  <View style={[s.top, { paddingTop: insets.top + 8 }]}><View style={s.hostTop}><Avatar name={host?.profiles?.display_name ?? mockRoom.host.displayName} uri={room?.cover_url??host?.profiles?.avatar_url} size={48} verified={Boolean(host?.profiles?.verified)}/><View style={{ flex: 1 }}><Text style={s.roomTitle} numberOfLines={1}>{title}</Text><View style={s.roomMeta}><Users size={14} color={live.text2}/><Text style={s.roomMetaText}>{listeners}</Text><Text style={s.roomMetaText}>· {language}</Text>{safeRNChild(real && room?.room_id ? <Text style={s.roomMetaText}>· ID {room.room_id}</Text> : null)}{safeRNChild(real ? <Text style={[s.roomMetaText, { color: voice.joined ? live.cyan : voice.error ? live.pink : live.gold }]}>· {voice.joined ? `VOICE ${voice.network.toUpperCase()}` : voice.joining ? 'VOICE CONNECTING' : 'VOICE OFFLINE'}</Text> : null)}</View></View></View><View style={s.topActions}><Pressable accessibilityRole="button" accessibilityLabel="Share Room" onPress={() => setShareOpen(true)} style={s.round}><Share2 size={18} color="#fff"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={isHost?'Host controls':canModerate?'Admin mic controls':'Room options'} onPress={() => isHost ? setHostOpen(true) : canModerate ? openMicControls() : navigation.navigate('Safety',{roomId:route.params.roomId})} style={s.round}>{safeRNChild(canModerate ? <Settings2 size={19} color={live.gold}/> : <MoreHorizontal size={20} color="#fff"/>)}</Pressable><Pressable onPress={() => navigation.goBack()} style={s.round}><X size={21} color="#fff"/></Pressable></View></View>
  <View style={s.supportRow}><RoomHeartButton key={route.params.roomId} total={social.total} busy={social.busy} enabled={Boolean(real&&roomSession.admitted&&settings.allow_reactions&&!invisible)} onHeart={social.sendHeart} onInfo={()=>Alert.alert('Room hearts','Show your support for free. Hearts stay with the room and never spend coins or create earnings.')}/><Pressable accessibilityRole="button" accessibilityLabel={`Your coins: ${wallet?.coins??0}. Open wallet`} onPress={()=>navigation.navigate('Wallet')} style={s.coinPill}><SnuggleeCoin size={25}/><View><Text style={s.coinCount}>{wallet ? Number(wallet.coins).toLocaleString() : '—'}</Text><Text style={s.coinLabel}>SNUGGLEE COINS</Text></View></Pressable><Pressable accessibilityRole="button" accessibilityLabel="View room members" onPress={()=>setAudienceOpen(true)} style={s.audiencePill}><Users size={18} color="#E9DEF8"/><Text style={s.audienceCount}>{displayMembers.length}</Text></Pressable></View>

  {safeRNChild(settings.announcement ? <BlurView intensity={30} tint="dark" style={s.announcement}><Shield size={13} color={live.gold}/><Text style={s.announcementText}>{settings.announcement}</Text></BlurView> : null)}
  {social.error?<Pressable onPress={()=>void social.reload()} style={{paddingHorizontal:20,paddingVertical:4}}><Text style={{color:'#FFD0D9',fontSize:12}}>{social.error} · Retry</Text></Pressable>:null}
  <View style={s.premiumStage}>
    <View style={s.stageHeading}><View style={s.roomGiftScore}><Trophy size={15} color="#EBC88B"/><Text style={s.roomGiftText}>{social.giftCoins==null?'—':Number(social.giftCoins).toLocaleString()} <Text style={s.roomGiftLabel}>room gifts</Text></Text></View><Pressable accessibilityRole="button" accessibilityLabel={canModerate?'Manage microphones':'My microphone options'} onPress={()=>openMicControls()} style={s.manageMics}><Settings2 size={16} color="#EAD9FA"/><Text style={s.manageMicsText}>{canModerate?'Manage mics':'Mic options'}</Text>{canModerate&&micRequests.length?<Text style={s.requestCount}>{micRequests.length}</Text>:null}</Pressable></View>
    <View style={s.hostStage}>
      <LiveSeat index={0} hostSeat compact={compact} member={host} locked={false} muted={host?.user_id===uid?voice.muted:Boolean(host?.mic_muted||host?.moderation_muted)} speaking={Boolean(host&&voice.activeSpeakerUids.includes(Number(host.profiles?.public_id)))} emote={host?seatEmotes[host.user_id]:undefined} identity={host?social.identities[host.user_id]:undefined} frameSku={host?memberStyles[host.user_id]?.frame:undefined} onPress={()=>{if(host)setMemberOpen(host);}}/>
      {host?.user_id===uid?<Pressable accessibilityRole="button" accessibilityLabel={voice.muted?'Unmute host microphone':'Mute host microphone'} onPress={()=>void toggleOwnMute()} style={[s.hostMic,voice.muted&&s.hostMicMuted]}>{voice.muted?<MicOff size={16} color="#FFD4DA"/>:<Mic size={16} color="#A6EFCE"/>}<Text style={s.hostMicText}>{voice.muted?'Mic off':'Mic on'}</Text></Pressable>:null}
    </View>
    <View style={[s.stage,roomAura?{borderWidth:1,borderRadius:24,borderColor:TIER_COLORS[roomAura.membership_decorations.tier-1]+'90'}:null]}>{Array.from({length:seatCount-1},(_,i)=>{
      const number=i+2,m=seatMap.get(number),st=seatStates.find(x=>x.seat_number===number);
      return <LiveSeat key={number} index={i} compact={compact} member={m} locked={Boolean(st?.locked)} muted={m?.user_id===uid?voice.muted:Boolean(m?.mic_muted||m?.moderation_muted||settings.mute_all||st?.muted_by_host)} speaking={Boolean(m&&voice.activeSpeakerUids.includes(Number(m.profiles?.public_id)))} emote={m?seatEmotes[m.user_id]:undefined} identity={m?social.identities[m.user_id]:undefined} frameSku={m?memberStyles[m.user_id]?.frame:undefined} micSku={m?memberStyles[m.user_id]?.mic:undefined} onPress={()=>{if(m)setMemberOpen(m);else openMicControls(number);}} onLongPress={()=>openMicControls(number)}/>;
    })}</View>
    {hostBanner&&!compact?<IdentityRibbon item={hostBanner.membership_decorations} name={title}/>:null}
  </View>
  <ScrollView ref={chatScroll} testID="room-chat-feed" style={s.chatViewport} contentContainerStyle={s.chatSpace} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} onScroll={e=>{const {layoutMeasurement,contentOffset,contentSize}=e.nativeEvent;nearChatBottom.current=contentOffset.y+layoutMeasurement.height>=contentSize.height-70;}} scrollEventThrottle={100} onContentSizeChange={()=>{if(nearChatBottom.current)chatScroll.current?.scrollToEnd({animated:false});}}>
    {real?feed.map((entry,i)=>entry.notice?<View key={entry.id} style={s.systemNotice}><Shield size={12} color={entry.notice.kind==='joined'?'#C8B4D9':'#EAC888'}/><Text style={s.systemNoticeText}>{entry.notice.user_id===uid?'You':entry.notice.display_name}{entry.notice.kind==='joined'?' joined the room.':entry.notice.kind==='admin_added'?(entry.notice.user_id===uid?' are now a room admin.':' is now a room admin.'):(entry.notice.user_id===uid?' are no longer a room admin.':' is no longer a room admin.')}</Text></View>:entry.message?<Pressable key={entry.id} onLongPress={()=>Alert.alert('Message actions',undefined,[{text:'Translate',onPress:()=>void roomTranslation.translate(entry.message!.id).catch(e=>Alert.alert('Translation',e.message))},...(entry.message!.user_id!==uid?[{text:'Report message',onPress:()=>navigation.navigate('Safety',{userId:entry.message!.user_id,roomId:route.params.roomId,messageId:entry.message!.id})}]:[]),{text:'Cancel',style:'cancel'}])}><RoomChat sender={entry.message.profiles} onProfile={()=>{const c=entry.message!;setMemberOpen(members.find(m=>m.user_id===c.user_id)??{user_id:c.user_id,room_role:'listener',seat_number:null,mic_muted:true,profiles:c.profiles});}} onMention={username=>{const m=members.find(m=>m.profiles?.username?.toLowerCase()===username.toLowerCase());if(m)setMemberOpen(m);}} name={entry.message.profiles?.display_name??'Member'} text={entry.message.body+(roomTranslation.text(entry.id)?'\n'+roomTranslation.text(entry.id):'')} mine={entry.message.user_id===uid} index={i} identity={social.identities[entry.message.user_id]} bubbleSku={memberStyles[entry.message.user_id]?.bubble}/></Pressable>:null):<RoomChat name="Snugglee" text="Your people. Your place." index={0}/>}
    {real&&!feed.length?<Text style={s.chatWelcome}>Welcome to {title}. Say hello to the room.</Text>:null}
  </ScrollView>
  {safeRNChild(real && voice.error ? <View style={s.voiceError}><Text style={s.voiceErrorText}>{voice.error}</Text>{!voice.joined&&!voice.joining?<Pressable accessibilityRole="button" onPress={voice.reconnect} style={{padding:12}}><Text style={{color:'#FFF',fontWeight:'700'}}>Retry voice</Text></Pressable>:null}</View> : null)}
  {!entranceActive&&social.giftEvents[0]?<View pointerEvents="none" style={{position:'absolute',top:insets.top+180,left:20,right:20,alignItems:'center',zIndex:95}}><GiftAnimation key={social.giftEvents[0].id} event={social.giftEvents[0]} onComplete={social.finishGift}/></View>:null}
  <View pointerEvents="none" style={StyleSheet.absoluteFill}>{safeRNChild(floating.map((x, i) => <Text key={x.id} style={[s.floatEmoji, { right: 22 + (i % 3) * 52, bottom: bottomOffset + 112 + i * 34 }]}>{x.e}</Text>))}</View>
  {protectedStaff&&real?<StaffVisibility roomId={route.params.roomId} admitted={roomSession.admitted} hosting={room?.created_by===uid} onChange={hidden=>{setInvisible(hidden);void loadReal();}}/>:null}
  <View style={[s.roomFooter,{paddingBottom:bottomOffset}]}>
    {!keyboardOpen?<View style={s.footerTools}>
      <Pressable accessibilityRole="button" accessibilityLabel="Toggle room speaker" onPress={()=>void voice.setSpeakerphone(!voice.speakerphone)} style={s.toolButton}><Volume2 size={21} color={voice.speakerphone?'#BAEEDD':'#A697B4'}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={ownMember?.seat_number?(voice.muted?'Unmute my microphone':'Mute my microphone'):'Request microphone'} onPress={()=>ownMember?.seat_number?void toggleOwnMute():void requestMic()} style={s.toolButton}>{ownMember?.seat_number?(voice.muted?<MicOff size={21} color="#FFBDCA"/>:<Mic size={21} color="#BAEEDD"/>):<Hand size={21} color="#E9CF96"/>}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Room reactions" disabled={!settings.allow_reactions||invisible} onPress={()=>setReactionOpen(true)} style={s.toolButton}><SmilePlus size={21} color="#DCC4EE"/></Pressable>
      {settings.music_enabled&&isHost?<Pressable accessibilityRole="button" accessibilityLabel="Open room music" onPress={()=>setMusicOpen(true)} style={s.toolButton}><Music2 size={21} color="#BDE8E9"/></Pressable>:null}
      <View style={{flex:1}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Room games" onPress={()=>setGameOpen(true)} style={s.toolButton}><Gamepad2 size={22} color="#DCC4EE"/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Send a gift" disabled={invisible} onPress={()=>{setGiftRecipientId(host?.user_id??null);setGiftOpen(true);}} style={s.giftMain}><Gift size={24} color="#301D35"/></Pressable>
    </View>:null}
    {/(?:^|\s)@[a-zA-Z0-9_.]*$/.test(message)&&!invisible?<View style={{backgroundColor:'#251A32',borderRadius:14,padding:6}}>{members.filter(m=>m.profiles?.username?.toLowerCase().startsWith((message.match(/@([a-zA-Z0-9_.]*)$/)?.[1]??'').toLowerCase())).slice(0,3).map(m=><Pressable key={m.user_id} accessibilityRole="button" onPress={()=>setMessage(v=>v.replace(/@[a-zA-Z0-9_.]*$/,`@${m.profiles.username} `))} style={{minHeight:40,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8}}><Avatar name={m.profiles.display_name} uri={m.profiles.avatar_url} size={26}/><Text style={{color:'#EFDCF9'}}>@{m.profiles.username}</Text></Pressable>)}</View>:null}
    <View style={s.composer}><MessageCircle size={19} color="#C6B6D4"/><TextInput value={message} onChangeText={setMessage} maxLength={1000} editable={settings.chat_enabled&&!invisible} placeholder={invisible?'Become visible to chat':settings.chat_enabled?'Say something…':'Chat paused'} placeholderTextColor="#BCACC9" style={s.input} onSubmitEditing={()=>void send()} returnKeyType="send"/><Pressable accessibilityRole="button" accessibilityLabel="Send message" onPress={()=>void send()} style={s.toolButton}><Send size={18} color="#EAC888"/></Pressable></View>
  </View>
  <GiftTray visible={giftOpen} catalog={catalogGifts} loading={catalogLoading} error={catalogError} recipients={members.filter(m=>m.user_id!==uid).map(m=>({id:m.user_id,name:m.profiles?.display_name??'Member',host:m.user_id===room?.created_by}))} initialRecipient={giftRecipientId} balance={Number(wallet?.coins??0)} crystalBalance={Number(wallet?.crystals??0)} official={Boolean(profile?.unlimited_system_spend)} enabled={Boolean(real&&roomSession.admitted&&room?.gifts_enabled!==false)} onClose={()=>setGiftOpen(false)} onRetry={()=>void loadGiftCatalog()} onRecharge={()=>{setGiftOpen(false);navigation.navigate('Recharge');}} onSend={giveGift}/>
  <Modal visible={reactionOpen} transparent animationType="fade" onRequestClose={() => setReactionOpen(false)}><Pressable style={s.overlay} onPress={() => setReactionOpen(false)}/><BlurView intensity={70} tint="dark" style={[s.reactions, { bottom: bottomOffset + 76 }]}><Text style={s.sheetTitle}>{voice.isPublisher ? 'Mic emoticon' : 'Live reaction'}</Text><Text style={s.sheetSub}>{voice.isPublisher ? 'Show an emoticon above your mic seat' : 'Everyone in the room can react'}</Text><View style={s.reactionRow}>{safeRNChild(MIC_REACTIONS.map(e => <Pressable key={e} onPress={() => sendReaction(e)} style={s.reactionButton}><Text style={s.reactionEmoji}>{e}</Text><Text style={s.reactionLabel}>{micReactionLabel(e).split(' ')[0]}</Text></Pressable>))}</View></BlurView></Modal>
  <Modal visible={Boolean(memberOpen)} transparent animationType="slide" onRequestClose={() => setMemberOpen(null)}><Pressable style={s.overlay} onPress={() => setMemberOpen(null)}/>{memberOpen ? <BlurView intensity={80} tint="dark" style={[s.sheet, { bottom: bottomOffset + 4,maxHeight:'86%',backgroundColor:'#21172DEB',borderColor:'#CEABD73A' }]}><View style={s.sheetHandle}/><SheetHead title={memberOpen.profiles?.display_name ?? 'Room member'} sub={`ID ${memberOpen.profiles?.public_id ?? '—'} · ${(selectedMember?.room_role ?? 'listener').toUpperCase()}`} onClose={() => setMemberOpen(null)}/><ScrollView keyboardShouldPersistTaps="handled">{memberMenu?<RoomMemberActions key={`${memberOpen.user_id}-${memberTimer??"menu"}`} initialTimer={memberTimer} name={memberOpen.profiles?.display_name??'Member'} canModerate={permissions.moderate} canBlockRoom={permissions.blockRoom} canPersonalSafety={permissions.personalBlock} forcedMuted={Boolean(selectedMember?.moderation_muted)} mutedUntil={selectedMember?.moderation_muted_until} blocked={personBlocked} onModerate={moderateMember} onBlock={blockPerson} onBack={()=>{setMemberTimer(null);setMemberMenu(false);}} onReport={()=>{const userId=memberOpen.user_id;setMemberOpen(null);navigation.navigate('Safety',{userId,roomId:route.params.roomId});}}/>:<>{memberDecor.some(r=>['profile_cover','profile_border','custom_theme'].includes(r.membership_decorations.category))?<View style={{height:170,marginBottom:18,borderRadius:20,overflow:'hidden'}}><ProfileDecoration rows={memberDecor} name={memberOpen.profiles?.display_name||'Member'}/></View>:null}{memberDecor.find(r=>r.membership_decorations.category==='custom_id')?.settings.alias?<Text style={{color:'#DBC3FF',fontSize:18,fontWeight:'800',marginBottom:12}}>#{memberDecor.find(r=>r.membership_decorations.category==='custom_id')?.settings.alias}</Text>:null}<View style={s.memberHero}>{memberStyles[memberOpen.user_id]?.frame ? <AnimatedSeatFrame variant={resolveFrameVariant(memberStyles[memberOpen.user_id]?.frame || '')} size={72}><Avatar zoomable name={memberOpen.profiles?.display_name ?? 'Member'} uri={memberOpen.profiles?.avatar_url} size={62} verified={memberOpen.profiles?.verified}/></AnimatedSeatFrame> : <Avatar zoomable name={memberOpen.profiles?.display_name ?? 'Member'} uri={memberOpen.profiles?.avatar_url} size={62} verified={memberOpen.profiles?.verified}/>}<View style={{ flex: 1 }}><Text style={s.memberName}>@{memberOpen.profiles?.username ?? 'member'}</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:4,marginTop:6}}>{social.identities[memberOpen.user_id]?.vip?<MembershipBadge kind="vip" tier={social.identities[memberOpen.user_id].vip}/>:null}{social.identities[memberOpen.user_id]?.aristocracy?<MembershipBadge kind="aristocracy" tier={social.identities[memberOpen.user_id].aristocracy} name={social.identities[memberOpen.user_id].aristocracyName}/>:null}</View><Text style={s.memberSub}>{memberOpen.mic_muted ? 'Mic muted' : 'Mic available'}</Text></View>{(permissions.personalBlock||permissions.moderate)?<ProfileActionsButton onPress={()=>{setMemberTimer(null);setMemberMenu(true);}}/>:null}</View>{real&&selectedMember?.seat_number&&(selectedMember.user_id===uid||permissions.moderate)?<RoomMicControls seats={micSeats.filter(x=>x.userId===selectedMember.user_id)} onAction={actOnSeat}/>:null}{safeRNChild(memberOpen.user_id !== uid ? <><View style={s.memberBtns}><SmallButton title="Follow" onPress={followMember}/><SmallButton title="Add friend" onPress={friendMember}/><SmallButton title="@ Mention" onPress={mentionMember}/>{permissions.personalBlock?<SmallButton title="Report / block" onPress={()=>{const userId=memberOpen.user_id;setMemberOpen(null);navigation.navigate("Safety",{userId,roomId:route.params.roomId});}}/>:null}<SmallButton title="Gift" onPress={() => { setGiftRecipientId(memberOpen.user_id); setMemberOpen(null); setGiftOpen(true); }} accent/></View></> : null)}</>}</ScrollView>{!memberMenu?<View style={s.profileQuickBar}>
      {selectedSeat&&(selectedSeat.own||permissions.moderate)?<Pressable accessibilityRole="button" accessibilityLabel={selectedSeat.own?(selectedSeat.muted?'Unmute my mic':'Mute my mic'):(selectedSeat.restricted?'Unmute member':'Mute member')} onPress={()=>void quickMic().catch(e=>Alert.alert('Microphone',e.message))} style={s.profileQuick}><MicOff size={21} color="#E7C2D7"/><Text style={s.profileQuickLabel}>{selectedSeat.own?(selectedSeat.muted?'Unmute':'Mute'):(selectedSeat.restricted?'Unmute':'Mute')}</Text></Pressable>:null}
      {selectedSeat&&(selectedSeat.own||permissions.moderate)?<Pressable accessibilityRole="button" accessibilityLabel="Manage this mic seat" onPress={()=>{setMemberOpen(null);openMicControls(selectedSeat.number);}} style={s.profileQuick}><LockKeyhole size={21} color="#D7C5EC"/><Text style={s.profileQuickLabel}>Mic seat</Text></Pressable>:null}
      {permissions.moderate?<Pressable accessibilityRole="button" accessibilityLabel="Kick member with timer" onPress={()=>{setMemberTimer('kick');setMemberMenu(true);}} style={s.profileQuick}><LogOut size={21} color="#FFB7C1"/><Text style={s.profileQuickLabel}>Kick</Text></Pressable>:null}
      {['owner','super_admin'].includes(profile?.role??'')&&selectedMember?.user_id!==profile?.id?<Pressable accessibilityRole="button" onPress={()=>{if(!selectedMember)return;const userId=selectedMember.user_id;setMemberOpen(null);navigation.navigate('StaffHelp',{userId});}} style={s.profileQuick}><Shield size={21} color="#D6C2F4"/><Text style={s.profileQuickLabel}>Help</Text></Pressable>:null}
      {['owner','super_admin'].includes(profile?.role??'')&&selectedMember?.profiles?.role==='user'?<Pressable accessibilityRole="button" onPress={()=>{const userId=selectedMember.user_id;setMemberOpen(null);navigation.navigate('StaffAward',{userId});}} style={s.profileQuick}><Gift size={21} color="#EAC888"/><Text style={s.profileQuickLabel}>Award</Text></Pressable>:null}
      {permissions.manageAdmin?<Pressable accessibilityRole="button" accessibilityLabel={['cohost','moderator'].includes(selectedMember?.room_role??'')?'Remove room admin':'Make room admin'} onPress={changeAdmin} style={s.profileQuick}><Shield size={21} color="#EAC888"/><Text style={s.profileQuickLabel}>{['cohost','moderator'].includes(selectedMember?.room_role??'')?'Remove admin':'Make admin'}</Text></Pressable>:null}
    </View>:null}</BlurView> : null}</Modal>
  <RoomEditor visible={roomEditorOpen} room={room} userId={uid} onClose={()=>setRoomEditorOpen(false)} onSaved={loadReal}/>
  <Modal visible={audienceOpen} transparent animationType="slide" onRequestClose={()=>setAudienceOpen(false)}><Pressable style={s.overlay} onPress={()=>setAudienceOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet,{bottom:bottomOffset+4,maxHeight:'78%'}]}><SheetHead title="In this room" sub={`${displayMembers.length} people`} onClose={()=>setAudienceOpen(false)}/><ScrollView>{displayMembers.map(m=><Pressable key={m.user_id} accessibilityRole="button" onPress={()=>{setAudienceOpen(false);setMemberOpen(m);}} style={s.audienceMember}><Avatar name={m.profiles?.display_name??'Member'} uri={m.profiles?.avatar_url} size={42}/><View style={{flex:1}}><Text style={s.memberName}>{m.profiles?.display_name??'Member'}</Text><Text style={s.memberSub}>{m.user_id===room?.created_by?'HOST':['cohost','moderator'].includes(m.room_role)?'ADMIN':'MEMBER'}</Text></View><MoreHorizontal size={22} color="#DDD0EB"/></Pressable>)}</ScrollView></BlurView></Modal>
  <Modal visible={themeOpen} transparent animationType="slide" onRequestClose={() => setThemeOpen(false)}><Pressable style={s.overlay} onPress={() => setThemeOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet, { bottom: bottomOffset + 4, maxHeight: '84%' }]}><SheetHead title="Room background" sub={`${LIVE_THEMES.length} built-in atmospheres + your own room artwork`} onClose={() => setThemeOpen(false)}/><ScrollView showsVerticalScrollIndicator={false}><Pressable disabled={busy || !real} onPress={pickCustomBackground} style={[s.customTheme, (!real || busy) && { opacity: .45 }]}><Sparkles size={19} color={live.gold}/><View style={{ flex: 1 }}><Text style={s.themeName}>{busy ? 'Uploading…' : 'Upload custom background'}</Text><Text style={s.themeSub}>Use your own portrait room artwork · JPG, PNG or WebP</Text></View>{safeRNChild(room?.background_url ? <Text style={s.customActive}>ACTIVE</Text> : null)}</Pressable>{safeRNChild(room?.background_url ? <Pressable onPress={() => patchRoom({ background_url: null })} style={s.removeCustom}><Text style={s.removeCustomText}>Remove custom image</Text></Pressable> : null)}<View style={s.themeGrid}>{safeRNChild(LIVE_THEMES.map(t => <Pressable key={t.key} onPress={async () => { if (real)
        await patchRoom({ theme_key: t.key, background_url: null });
    else
        setLocalTheme(t.key); setThemeOpen(false); }} style={[s.themeCard, !room?.background_url && roomTheme === t.key && s.themeSelected]}><View style={s.themeSwatches}>{safeRNChild(t.swatches.map((c, i) => <View key={i} style={[s.themeSwatch, { backgroundColor: c }]}/>))}</View><View style={{ flex: 1 }}><Text style={s.themeName}>{t.name}</Text><Text style={s.themeSub}>{t.subtitle}</Text></View>{safeRNChild(!room?.background_url && roomTheme === t.key ? <View style={s.themeCheck}><Text style={s.themeCheckText}>✓</Text></View> : null)}</Pressable>))}</View></ScrollView></BlurView></Modal>
  <Modal visible={roomBlocksOpen} transparent animationType="slide" onRequestClose={()=>setRoomBlocksOpen(false)}><Pressable style={s.overlay} onPress={()=>setRoomBlocksOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet,{bottom:bottomOffset+4,maxHeight:'84%'}]}><SheetHead title="Room blocks" sub="Manage access to this live room" onClose={()=>setRoomBlocksOpen(false)}/><ScrollView>{roomBlocksOpen?<RoomBlocks roomId={route.params.roomId}/>:null}</ScrollView></BlurView></Modal>
  <Modal visible={micOpen} transparent animationType="slide" onRequestClose={()=>setMicOpen(false)}>
    <Pressable style={s.overlay} onPress={()=>setMicOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet,{bottom:bottomOffset+4,maxHeight:'84%'}]}>
      <SheetHead title={canModerate?'Manage microphones':'Microphone options'} sub="Tap a seat to control its microphone" onClose={()=>setMicOpen(false)}/>
      <ScrollView keyboardShouldPersistTaps="handled">
        {settings.mute_all?<Text style={s.sheetSub}>Guest microphones are paused. The host can still speak.</Text>:null}
        <RoomMicControls seats={focusedSeat?micSeats.filter(x=>x.number===focusedSeat):micSeats} allowRequest={settings.allow_raise_hand&&!ownMember?.seat_number} onAction={actOnSeat}/>
        {canModerate?<><HostAction title="Lock empty mic seats" sub="Keep occupied seats as they are" icon={<LockKeyhole size={18} color={live.gold}/>} onPress={()=>void lockEmptySeats(true)}/><HostAction title="Unlock empty mic seats" sub="Allow mic requests for open seats" icon={<LockOpen size={18} color={live.cyan}/>} onPress={()=>void lockEmptySeats(false)}/>
        <Text style={s.modTitle}>MIC REQUESTS · {micRequests.length}</Text>{micRequests.map(req=><View key={req.id} style={s.requestRow}><Text style={[s.requestName,{flex:1}]}>{req.profiles?.display_name??'Listener'}</Text><SmallButton title="Decline" onPress={()=>void decideMic(req,false)}/><SmallButton title="Accept" onPress={()=>void decideMic(req,true)} accent/></View>)}</>:null}
      </ScrollView>
    </BlurView>
  </Modal>
  <Modal visible={hostOpen} transparent animationType="slide" onRequestClose={() => setHostOpen(false)}><Pressable style={s.overlay} onPress={() => setHostOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet, { bottom: bottomOffset + 4, maxHeight: '84%' }]}><SheetHead title="Host controls" sub="Everything important in one place" onClose={() => setHostOpen(false)}/><ScrollView>{safeRNChild(micRequests.length ? <View style={s.requestBox}><Text style={s.modTitle}>MIC REQUESTS · {micRequests.length}</Text>{safeRNChild(micRequests.slice(0, 8).map(req => <View key={req.id} style={s.requestRow}><Avatar name={req.profiles?.display_name ?? 'Listener'} uri={req.profiles?.avatar_url} size={38}/><View style={{ flex: 1 }}><Text style={s.requestName}>{req.profiles?.display_name ?? 'Listener'}</Text><Text style={s.requestSub}>ID {req.profiles?.public_id ?? '—'}{req.preferred_seat ? ` · prefers seat ${req.preferred_seat}` : ''}</Text></View><SmallButton title="Decline" onPress={() => void decideMic(req, false)}/><SmallButton title="Accept" onPress={() => void decideMic(req, true)} accent/></View>))}</View> : null)}<HostAction title="Share & Invite" sub="Your room link, invitations and QR code" icon={<Share2 size={20} color={live.gold}/>} onPress={()=>{setHostOpen(false);setShareOpen(true);}}/><HostAction title="Room name & photo" sub="Update this room’s identity" icon={<Settings2 size={20} color={live.gold}/>} onPress={()=>{setHostOpen(false);setRoomEditorOpen(true);}}/><HostAction title="Individual mic controls" sub="Mute, unmute, lock or unlock each mic" icon={<Mic size={18} color={live.cyan}/>} onPress={()=>{setHostOpen(false);openMicControls();}}/><HostToggle title="Lock room" sub="Prevent new listeners from joining" value={settings.is_locked} onChange={v => patchSettings({ is_locked: v })} icon={settings.is_locked ? <LockKeyhole size={18} color={live.gold}/> : <LockOpen size={18} color={live.cyan}/>}/><HostToggle title="Mute guest microphones" sub="Your host microphone stays under your control" value={settings.mute_all} onChange={v => patchSettings({ mute_all: v })} icon={<MicOff size={18} color={live.pink}/>}/><HostToggle title="Raise hand" sub="Listeners can request a mic" value={settings.allow_raise_hand} onChange={v => patchSettings({ allow_raise_hand: v })} icon={<Hand size={18} color={live.purple}/>}/><HostToggle title="Room chat" sub="Pause or resume messages" value={settings.chat_enabled} onChange={v => patchSettings({ chat_enabled: v })} icon={<MessageCircle size={18} color="#fff"/>}/><HostToggle title="Reactions" sub="Floating emoji reactions" value={settings.allow_reactions} onChange={v => patchSettings({ allow_reactions: v })} icon={<SmilePlus size={18} color={live.pink}/>}/><HostToggle title="Gifts" sub="Allow virtual gifting" value={room?.gifts_enabled ?? true} onChange={v => patchRoom({ gifts_enabled: v })} icon={<Gift size={18} color={live.gold}/>}/><HostToggle title="Games" sub="Allow room games" value={room?.games_enabled ?? true} onChange={v => patchRoom({ games_enabled: v })} icon={<Gamepad2 size={18} color={live.cyan}/>}/><HostToggle title="Music" sub="Enable the room music deck" value={settings.music_enabled} onChange={v => patchSettings({ music_enabled: v })} icon={<Music2 size={18} color={live.cyan}/>}/><HostAction title="Room background" sub={`${LIVE_THEMES.find(t => t.key === roomTheme)?.name ?? 'Snugglee Night'} · tap to change`} icon={<Sparkles size={19} color={live.purple}/>} onPress={() => { setHostOpen(false); setThemeOpen(true); }}/><HostAction title="Music deck" sub={`Queue audio · volume ${settings.music_volume}%`} icon={<Music2 size={19} color={live.cyan}/>} onPress={() => { setHostOpen(false); setMusicOpen(true); }}/><HostAction title="Lock empty mic seats" sub="Keep empty seats reserved" icon={<LockKeyhole size={19} color={live.gold}/>} onPress={() => lockEmptySeats(true)}/><HostAction title="Open mic seats" sub="Make seats available again" icon={<LockOpen size={19} color={live.cyan}/>} onPress={() => lockEmptySeats(false)}/><HostAction title="Room access & activity" sub="Passwords, invitations and confirmed listener time" icon={<LockKeyhole size={19} color={live.gold}/>} onPress={() => { setHostOpen(false); setAccessOpen(true); }}/><HostAction title="Room blocks" sub="Review timed kicks and unblock members" icon={<Shield size={19} color={live.gold}/>} onPress={()=>{setHostOpen(false);setRoomBlocksOpen(true);}}/><HostAction title="End live room" sub="Close the room for everyone" icon={<Trash2 size={19} color={live.pink}/>} onPress={endRoom}/></ScrollView></BlurView></Modal>
  <Modal visible={musicOpen} transparent animationType="slide" onRequestClose={() => setMusicOpen(false)}><Pressable style={s.overlay} onPress={() => setMusicOpen(false)}/><BlurView intensity={86} tint="dark" style={[s.sheet, { bottom: bottomOffset + 4, maxHeight: '80%' }]}><SheetHead title="Host music" sub="Agora mixes the selected track into the live room" onClose={() => setMusicOpen(false)}/><View style={s.musicStatus}><Volume2 size={18} color={live.cyan}/><View style={{ flex: 1 }}><Text style={s.musicTitle}>Room mix · {voice.musicMixing.toUpperCase()}</Text><Text style={s.musicSub}>{settings.music_volume}% · remote listeners hear the music together with your microphone</Text></View></View><View style={s.volumeRow}>{safeRNChild([20, 40, 60, 80, 100].map(v => <Pressable key={v} onPress={() => void changeMusicVolume(v)} style={[s.volumeChip, settings.music_volume === v && s.volumeChipOn]}><Text style={s.volumeText}>{v}%</Text></Pressable>))}</View><Pressable disabled={!real || busy || !voice.isPublisher} onPress={pickMusic} style={[s.addMusic, (!real || busy || !voice.isPublisher) && { opacity: .45 }]}><Music2 size={17} color="#17151D"/><Text style={s.addMusicText}>{busy ? 'Working…' : voice.isPublisher ? 'Add audio file' : 'Take the host mic to play music'}</Text></Pressable><ScrollView style={{ maxHeight: 300 }}>{safeRNChild(music.length === 0 ? <Text style={s.musicEmpty}>No tracks queued yet. Add an MP3, M4A or other supported audio file you have rights to broadcast.</Text> : music.map(t => <View key={t.id} style={s.track}><Music2 size={17} color={t.status === 'playing' ? live.gold : live.cyan}/><View style={{ flex: 1 }}><Text style={s.trackTitle}>{t.title}</Text><Text style={s.trackSub}>{t.status.toUpperCase()}{t.status === 'playing' ? ` · ${settings.music_volume}%` : ''}</Text></View><Pressable disabled={busy} onPress={() => void (t.status === 'playing' ? pauseTrack(t) : resumeTrack(t))} style={s.trackBtn}>{safeRNChild(t.status === 'playing' ? <Pause size={16} color="#fff"/> : <Play size={16} color="#fff"/>)}</Pressable></View>))}</ScrollView>{safeRNChild(voice.musicMixing !== 'idle' ? <Pressable onPress={() => void voice.stopMusic()} style={s.stopMusic}><Text style={s.stopMusicText}>STOP ROOM MUSIC</Text></Pressable> : null)}</BlurView></Modal>
 </KeyboardAvoidingView>;
}
function frameFromSku(sku?: string) { return sku ? resolveFrameVariant(sku) : undefined; }
function entranceFromSku(sku?: string, name?: string): EntranceVariant | undefined { return resolveEntrance(sku, name); }
function LiveSeat({index,member,locked,muted,speaking,emote,frameSku,micSku,identity,onPress,onLongPress,hostSeat=false,compact=false}: {
  index:number;member?:Member;locked:boolean;muted:boolean;speaking:boolean;emote?:string;frameSku?:string;micSku?:string;identity?:RoomIdentity;onPress:()=>void;onLongPress?:()=>void;hostSeat?:boolean;compact?:boolean;
}) {
  const frame=frameFromSku(frameSku)??(micSku?'royal':undefined),size=hostSeat?(compact?66:78):(compact?44:52),ring=size+12;
  return <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={`${hostSeat?'Host':`Mic ${index+1}`}: ${member?.profiles?.display_name??(locked?'locked':'open seat')}`} style={[s.seat,hostSeat&&{width:150},compact&&{minHeight:83}]}>
    <View style={[s.seatRing,{width:ring,height:ring,borderRadius:ring/2},hostSeat&&s.hostRing]}>
      {member?(frame?<AnimatedSeatFrame variant={frame} size={ring} speaking={speaking}><Avatar name={member.profiles?.display_name??'Member'} uri={member.profiles?.avatar_url} size={size} verified={member.profiles?.verified}/></AnimatedSeatFrame>:<Avatar name={member.profiles?.display_name??'Member'} uri={member.profiles?.avatar_url} size={size} speaking={speaking} verified={member.profiles?.verified}/>):<View style={[s.emptySeat,{width:size,height:size,borderRadius:size/2}]}>{locked?<LockKeyhole size={20} color="#D1B7D3"/>:<Mic size={21} color="#DAC7DF"/>}</View>}
      {member&&(muted||locked)?<View style={s.muteDot}>{locked?<LockKeyhole size={10} color="#FFF"/>:<MicOff size={11} color="#FFF"/>}</View>:null}
      {!hostSeat?<View style={s.seatNumber}><Text style={s.seatNumberText}>{index+1}</Text></View>:null}
      {member&&emote?<MicReactionEffect emoji={emote}/>:null}
    </View>
    <Text numberOfLines={1} style={[s.seatName,hostSeat&&{maxWidth:145},identity&&Math.max(identity.vip,identity.aristocracy)>0?{color:TIER_COLORS[Math.max(identity.vip,identity.aristocracy)-1]}:null]}>{member?.profiles?.display_name??(locked?'Locked':'Open mic')}</Text>
    {hostSeat?<View style={s.hostBadge}><Crown size={10} color="#EAC888"/><Text style={s.hostBadgeText}>HOST</Text></View>:member?<Text style={[s.seatRole,['cohost','moderator'].includes(member.room_role)&&{color:'#EDC989'}]}>{speaking?'SPEAKING':['cohost','moderator'].includes(member.room_role)?'ADMIN':muted?'MIC OFF':'ON MIC'}</Text>:null}
  </Pressable>;
}
function SheetHead({ title, sub, onClose }: {
    title: string;
    sub: string;
    onClose: () => void;
}) { return <View style={s.sheetHead}><View style={{ flex: 1 }}><Text style={s.sheetTitle}>{title}</Text><Text style={s.sheetSub}>{sub}</Text></View><Pressable onPress={onClose} style={s.sheetClose}><X size={18} color="#fff"/></Pressable></View>; }
function SmallButton({ title, onPress, accent }: {
    title: string;
    onPress: () => void;
    accent?: boolean;
}) { return <Pressable onPress={onPress} style={[s.smallBtn, accent && s.smallBtnAccent]}><Text style={[s.smallBtnText, accent && { color: '#17151D' }]}>{title}</Text></Pressable>; }
function HostToggle({ title, sub, value, onChange, icon }: {
    title: string;
    sub: string;
    value: boolean;
    onChange: (v: boolean) => void;
    icon: React.ReactNode;
}) { return <View style={s.hostRow}><View style={s.hostIcon}>{safeRNChild(icon)}</View><View style={{ flex: 1 }}><Text style={s.hostTitle}>{title}</Text><Text style={s.hostSub}>{sub}</Text></View><Switch value={value} onValueChange={onChange} trackColor={{ false: 'rgba(255,255,255,.18)', true: '#8069D5' }} thumbColor="#fff"/></View>; }
function HostAction({ title, sub, icon, onPress }: {
    title: string;
    sub: string;
    icon: React.ReactNode;
    onPress: () => void;
}) { return <Pressable onPress={onPress} style={s.hostRow}><View style={s.hostIcon}>{safeRNChild(icon)}</View><View style={{ flex: 1 }}><Text style={s.hostTitle}>{title}</Text><Text style={s.hostSub}>{sub}</Text></View></Pressable>; }
const s = StyleSheet.create({
    premiumStage:{flexShrink:0,paddingHorizontal:12,paddingBottom:7},hostStage:{alignItems:'center',position:'relative',paddingBottom:6},hostRing:{borderWidth:1,borderColor:'#EAC88870',backgroundColor:'#EAC8880C'},hostBadge:{flexDirection:'row',gap:4,alignItems:'center',paddingHorizontal:9,paddingVertical:3,borderRadius:10,backgroundColor:'#AD77442B',marginTop:4},hostBadgeText:{fontSize:9,letterSpacing:1.4,color:'#EAC888',fontWeight:'800'},hostMic:{position:'absolute',right:6,top:28,borderRadius:20,minHeight:44,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#22463A90',borderWidth:1,borderColor:'#95E6B938'},hostMicMuted:{backgroundColor:'#542D3C90',borderColor:'#F2ABBA38'},hostMicText:{fontSize:12,fontWeight:'700',color:'#FFF'},seatNumber:{position:'absolute',left:-3,top:-2,width:18,height:18,borderRadius:9,backgroundColor:'#362840',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#E7C5DA40'},seatNumberText:{fontSize:10,color:'#DDCBEC',fontWeight:'700'},roomGiftScore:{flexDirection:'row',gap:6,alignItems:'center'},roomGiftText:{fontSize:12,color:'#F0D6A8',fontWeight:'700'},roomGiftLabel:{fontSize:10,color:'#C9B3D3',fontWeight:'400'},audiencePill:{minHeight:44,flexDirection:'row',gap:6,alignItems:'center',paddingHorizontal:10,borderRadius:24,backgroundColor:'#FFFFFF0C'},audienceCount:{color:'#F8EFFD',fontSize:13,fontWeight:'700'},audienceMember:{minHeight:70,flexDirection:'row',gap:12,alignItems:'center',borderBottomWidth:1,borderBottomColor:'#FFFFFF12'},requestCount:{fontSize:10,color:'#251A2C',backgroundColor:'#EAC888',borderRadius:10,paddingHorizontal:5},chatViewport:{flex:1,minHeight:30,marginHorizontal:15},systemNotice:{flexDirection:'row',alignItems:'center',gap:7,borderLeftWidth:2,borderLeftColor:'#D4B68065',paddingLeft:8,paddingVertical:5},systemNoticeText:{flex:1,fontSize:12,lineHeight:18,color:'#D4BDD9'},chatWelcome:{color:'#D4BDD9',fontSize:13,lineHeight:20,padding:12},roomFooter:{flexShrink:0,paddingHorizontal:14,paddingTop:4,backgroundColor:'#140D1F82'},footerTools:{flexDirection:'row',alignItems:'center',gap:7,marginBottom:5},toolButton:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'},profileQuickBar:{borderTopWidth:1,borderTopColor:'#FFFFFF17',flexDirection:'row',marginTop:14,paddingTop:10,gap:4},profileQuick:{flex:1,minHeight:58,alignItems:'center',justifyContent:'center',gap:7},profileQuickLabel:{fontSize:11,color:'#F2E6FA',fontWeight:'600',textAlign:'center'},sheetHandle:{width:32,height:4,borderRadius:2,backgroundColor:'#FFFFFF40',alignSelf:'center',marginBottom:15},

    coinPill:{flexDirection:'row',alignItems:'center',gap:8,minHeight:47,paddingHorizontal:13,paddingVertical:5,borderRadius:16,backgroundColor:'#1B160DCC',borderWidth:1,borderColor:'#E4BC6255',shadowColor:'#E3B34E',shadowOpacity:.14,shadowRadius:10,elevation:3},
    coinCount:{color:'#FFF0B7',fontSize:14,fontWeight:'900',letterSpacing:.2},coinLabel:{color:'#B6975C',fontSize:7,marginTop:1,fontWeight:'900',letterSpacing:1},
    stageHeading:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:18,marginBottom:10},stageHeadingText:{color:'#FFF',fontSize:14,fontWeight:'700'},
    manageMics:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:12,borderRadius:14,backgroundColor:'#FFFFFF12'},manageMicsText:{color:'#EAD9FA',fontSize:12,fontWeight:'700'}, root: { flex: 1, backgroundColor: '#2B2638' }, top: { paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, hostTop: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }, roomTitle: { color: '#fff', fontSize: 18, fontWeight: '900', maxWidth: 185 }, roomMeta: { flexDirection: 'row', flexWrap:'wrap', alignItems: 'center', gap: 5, marginTop: 4 }, roomMetaText: { color: live.text2, fontSize: 10 }, topActions: { flexDirection: 'row', gap: 6 }, round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(20,20,32,.26)', borderWidth: 1, borderColor: live.line, alignItems: 'center', justifyContent: 'center' }, supportRow: { flexWrap:'wrap', gap:8, minHeight:58, paddingVertical:6, paddingHorizontal: 15, marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, score: { height: 38, borderRadius: 19, backgroundColor: 'rgba(18,17,28,.24)', borderWidth: 1, borderColor: live.line, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7 }, scoreIcon: { fontSize: 14 }, scoreText: { color: '#fff', fontSize: 11, fontWeight: '800' }, supporters: { flexDirection: 'row', alignItems: 'center', gap: 5 }, supporter: { position: 'relative' }, rankDot: { position: 'absolute', right: -1, bottom: -1, width: 15, height: 15, borderRadius: 8, backgroundColor: '#FFD84D', alignItems: 'center', justifyContent: 'center' }, rankDotText: { fontSize: 7, fontWeight: '900', color: '#594100' }, moreBubble: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(18,17,28,.30)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: live.line }, announcement: { marginHorizontal: 15, minHeight: 40, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7, overflow: 'hidden' }, announcementText: { flex: 1, color: live.text2, fontSize: 10 }, scroll: { paddingHorizontal: 12, paddingTop: 12 }, stage: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, paddingTop: 4 }, seat: { width: '25%', alignItems: 'center', minHeight: 94 }, seatRing: { width: 82, height: 82, borderRadius: 41, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }, seatSpeaking: { backgroundColor: 'rgba(116,246,219,.12)' }, emptySeat: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(20,20,31,.19)', borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', alignItems: 'center', justifyContent: 'center' }, plus: { fontSize: 35, fontWeight: '200', color: 'rgba(255,255,255,.84)', marginTop: -4 }, muteDot: { position: 'absolute', right: 0, bottom: 3, width: 19, height: 19, borderRadius: 10, backgroundColor: '#EA6472', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,.8)' }, micSkinDot: { position: 'absolute', left: 0, bottom: 3, width: 19, height: 19, borderRadius: 10, backgroundColor: '#E3C477', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,.8)' }, seatName: { color: '#fff', fontSize: 11, fontWeight: '800', maxWidth: 74, marginTop: 5 }, seatRole: { color: live.text3, fontSize: 8, fontWeight: '700', marginTop: 3, letterSpacing: .5 }, nowPlaying: { height: 54, borderRadius: 17, backgroundColor: 'rgba(12,14,22,.30)', borderWidth: 1, borderColor: live.line, marginTop: 9, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }, nowPlayingTitle: { color: '#fff', fontSize: 10.5, fontWeight: '900' }, nowPlayingSub: { color: live.text3, fontSize: 8, marginTop: 2 }, nowPlayingAction: { color: live.cyan, fontSize: 8, fontWeight: '900' }, chatSpace: { paddingTop: 10, paddingBottom: 14, gap: 9 }, chatRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, chatBadge: { minWidth: 33, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 17 }, chatBadgeText: { color: '#fff', fontSize: 6.5, fontWeight: '900' }, chatName: { color: 'rgba(255,255,255,.83)', fontSize: 10, fontWeight: '900', marginBottom: 4 }, chatBubble: { alignSelf: 'flex-start', maxWidth: '88%', minHeight: 40, borderRadius: 12, backgroundColor: 'rgba(14,14,20,.62)', paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: 'rgba(255,255,255,.08)' }, chatMine: { backgroundColor: 'rgba(83,67,141,.68)' }, chatPremium: { backgroundColor: 'rgba(87,61,23,.72)', borderColor: 'rgba(239,207,135,.72)', borderWidth: 1.2 }, chatPremiumMark: { color: '#F2D994', fontSize: 6.5, fontWeight: '900', letterSpacing: .8, marginTop: 4 }, chatText: { color: '#fff', fontSize: 13, lineHeight: 18 }, bottom: { position: 'absolute', left: 12, right: 12, bottom: 14, height: 58, flexDirection: 'row', alignItems: 'center', gap: 8 }, composer: { height: 46, borderRadius: 25, backgroundColor: 'rgba(14,15,22,.53)', borderWidth: 1, borderColor: live.line, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 8 }, input: { flex: 1, color: '#fff', fontSize: 12.5 }, bottomIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(14,15,22,.50)', borderWidth: 1, borderColor: live.line, alignItems: 'center', justifyContent: 'center' }, giftMain: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#EDCA92', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,.3)' }, microTools: { position: 'absolute', right: 17, bottom: 80, width:132, height:44, borderRadius:22, backgroundColor: 'rgba(13,14,21,.38)', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderWidth: 1, borderColor: live.line }, floatEmoji: { position: 'absolute', fontSize: 31 }, overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4,5,10,.58)' }, sheet: { position: 'absolute', left: 10, right: 10, bottom: 10, maxHeight: '72%', borderRadius: 26, overflow: 'hidden', padding: 16, borderWidth: 1, borderColor: live.line }, sheetHead: { flexDirection: 'row', alignItems: 'center' }, sheetTitle: { color: '#fff', fontSize: 18, fontWeight: '900' }, sheetSub: { color: live.text3, fontSize: 9, marginTop: 3 }, sheetClose: { width: 37, height: 37, borderRadius: 19, backgroundColor: 'rgba(255,255,255,.09)', alignItems: 'center', justifyContent: 'center' }, giftRail: { gap: 9, paddingTop: 14, paddingBottom: 5 }, giftCard: { width: 122, borderRadius: 18, padding: 10, backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 1, borderColor: live.line, alignItems: 'center' }, giftName: { color: '#fff', fontSize: 10.5, fontWeight: '900', marginTop: 2, alignSelf: 'flex-start' }, giftPrice: { color: live.gold, fontSize: 9, fontWeight: '900', alignSelf: 'flex-start', marginTop: 6 }, reactions: { position: 'absolute', left: 16, right: 16, bottom: 85, borderRadius: 22, padding: 15, overflow: 'hidden', borderWidth: 1, borderColor: live.line }, reactionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 13 }, reactionButton: { width: '23%', height: 58, borderRadius: 15, backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center' }, reactionEmoji: { fontSize: 22 }, reactionLabel: { color: 'rgba(255,255,255,.55)', fontSize: 6.5, fontWeight: '800', marginTop: 2 }, memberHero: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 15 }, memberName: { color: '#fff', fontSize: 12, fontWeight: '900' }, memberSub: { color: live.text3, fontSize: 9, marginTop: 4 }, memberBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 13 }, smallBtn: { height: 38, borderRadius: 19, paddingHorizontal: 13, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: live.line, alignItems: 'center', justifyContent: 'center' }, smallBtnAccent: { backgroundColor: live.gold, borderColor: live.gold }, smallBtnText: { color: '#fff', fontSize: 9.5, fontWeight: '900' }, modBox: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: live.line }, modTitle: { color: live.text3, fontSize: 7.5, fontWeight: '900', letterSpacing: 1.1 }, hostRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 11, borderTopWidth: 1, borderTopColor: live.line }, hostIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' }, hostTitle: { color: '#fff', fontSize: 11.5, fontWeight: '900' }, hostSub: { color: live.text3, fontSize: 8.5, marginTop: 3 }, musicStatus: { minHeight: 62, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.07)', padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 13 }, musicTitle: { color: '#fff', fontSize: 11, fontWeight: '900' }, musicSub: { color: live.text3, fontSize: 8.5, marginTop: 3 }, volumeRow: { flexDirection: 'row', gap: 7, marginTop: 10 }, volumeChip: { height: 34, borderRadius: 17, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' }, volumeChipOn: { backgroundColor: '#8069D5' }, volumeText: { color: '#fff', fontSize: 9, fontWeight: '900' }, addMusic: { height: 43, borderRadius: 22, backgroundColor: live.gold, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, marginTop: 12 }, addMusicText: { color: '#17151D', fontSize: 10, fontWeight: '900' }, musicEmpty: { color: live.text3, fontSize: 10, textAlign: 'center', marginVertical: 25 }, track: { height: 58, borderTopWidth: 1, borderTopColor: live.line, flexDirection: 'row', alignItems: 'center', gap: 9 }, trackTitle: { color: '#fff', fontSize: 10.5, fontWeight: '800' }, trackSub: { color: live.text3, fontSize: 7.5, marginTop: 2 }, trackBtn: { width: 35, height: 35, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center' }, stopMusic: { height: 40, borderRadius: 20, backgroundColor: 'rgba(234,100,114,.15)', borderWidth: 1, borderColor: 'rgba(234,100,114,.32)', alignItems: 'center', justifyContent: 'center', marginTop: 8 }, stopMusicText: { color: '#FF9AA6', fontSize: 8.5, fontWeight: '900', letterSpacing: .8 }, themeGrid: { marginTop: 12, gap: 9 }, customTheme: { minHeight: 64, borderRadius: 17, padding: 12, backgroundColor: 'rgba(255,210,122,.08)', borderWidth: 1, borderColor: 'rgba(255,210,122,.28)', flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12 }, customActive: { color: live.gold, fontSize: 7, fontWeight: '900' }, removeCustom: { alignSelf: 'flex-start', marginTop: 7, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(255,255,255,.07)' }, removeCustomText: { color: live.text2, fontSize: 8, fontWeight: '800' }, themeCard: { minHeight: 72, borderRadius: 17, backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 1, borderColor: live.line, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 11 }, themeSelected: { borderColor: 'rgba(255,210,122,.75)', backgroundColor: 'rgba(255,210,122,.09)' }, themeSwatches: { width: 72, height: 50, borderRadius: 13, overflow: 'hidden', flexDirection: 'row' }, themeSwatch: { flex: 1 }, themeName: { color: '#fff', fontSize: 11.5, fontWeight: '900' }, themeSub: { color: live.text3, fontSize: 8.5, marginTop: 3 }, themeCheck: { width: 27, height: 27, borderRadius: 14, backgroundColor: live.gold, alignItems: 'center', justifyContent: 'center' }, themeCheckText: { color: '#17151D', fontWeight: '900' }, requestBox: { marginTop: 10, marginBottom: 8, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.06)', borderWidth: 1, borderColor: live.line }, requestRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: live.line }, requestName: { color: '#fff', fontSize: 10.5, fontWeight: '900' }, requestSub: { color: live.text3, fontSize: 7.5, marginTop: 2 }, voiceError: { position: 'absolute', top: 118, left: 18, right: 18, zIndex: 20, minHeight: 34, borderRadius: 17, backgroundColor: 'rgba(156,45,70,.88)', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, voiceErrorText: { color: '#fff', fontSize: 9, fontWeight: '800', textAlign: 'center' }, entranceTakeover: { ...StyleSheet.absoluteFill, zIndex: 80, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' }, entranceIdentity: { position: 'absolute', left: 34, right: 34, bottom: 68, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: 'rgba(7,9,15,.58)', borderWidth: 1, borderColor: 'rgba(255,255,255,.12)' }, entranceName: { color: '#fff', fontSize: 15, fontWeight: '900', marginTop: 12, textAlign: 'center' }, entranceHint: { color: 'rgba(255,255,255,.58)', fontSize: 8.5, fontWeight: '700', marginTop: 5, textAlign: 'center' }, });
