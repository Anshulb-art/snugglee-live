const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
function runtime(role){
 const micCalls=[],keyboardListeners={};
 const host='10000000-0000-4000-8000-000000000001',admin='10000000-0000-4000-8000-000000000002',listener='10000000-0000-4000-8000-000000000003',room='10000000-0000-4000-8000-000000000004';
 const uid=role==='host'?host:role==='admin'?admin:listener;
 const member=(id,name,roomRole,seat)=>({user_id:id,room_role:roomRole,seat_number:seat,mic_muted:true,profiles:{display_name:name,public_id:11,role:'user'}});
 const fixtures={rooms:{id:room,name:'Live room',created_by:host,is_live:true,seat_count:9},room_members:[member(host,'Host','host',1),member(admin,'Admin','cohost',2),member(listener,'Listener','listener',null)],room_live_settings:{allow_raise_hand:true,allow_reactions:true,music_enabled:false,chat_enabled:true},room_mic_requests:[],room_seat_states:[],room_messages:[],room_music_queue:[],user_cosmetics:[],gift_catalog:[],room_reactions:[]};
 const db={from:table=>{const q=new Proxy({then:(resolve,reject)=>Promise.resolve({data:fixtures[table]??[],error:null}).then(resolve,reject)},{get:(o,k)=>k in o?o[k]:(...args)=>q});return q;}};
 const session={admitted:true,ensureJoined:async()=>true};
 const voice={musicMixing:'idle',muted:true,joined:true,activeSpeakerUids:[],network:'good',roomRole:role==='host'?'host':role==='admin'?'cohost':'listener',isPublisher:role!=='listener',refreshRole:async()=>{},refreshAfterMicChange:async()=>{},setMuted:async value=>{micCalls.push({nativeMuted:value});}};
 const auth={session:{user:{id:uid}},profile:{role:'user',display_name:role},wallet:{coins:1234},refreshAccount:async()=>{}};
 const stubs=new Proxy({},{get:(o,k)=>k in o?o[k]:String(k)});
 const modules={
 '../services/memberDecorations':{useMemberDecorations:()=>({forUser:()=>[]}),decorationImage:()=>null},
 '@react-navigation/native':{useFocusEffect:fn=>React.useEffect(fn,[fn])},
 'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:0})},
 '../context/AuthContext':{useAuth:()=>auth},'../services/supabase':{supabase:db},
 '../hooks/useRoomSession':{useRoomSession:()=>session},'../hooks/useAgoraVoice':{useAgoraVoice:()=>voice},
 '../hooks/useRoomSocial':{useRoomSocial:()=>({total:8,identities:{},giftEvents:[]})},
 '../hooks/useRoomTranslation':{useRoomTranslation:()=>({text:()=>''})},
 '../services/mic':{controlRoomMic:async p=>{micCalls.push(p);},controlRoomSeat:async p=>{micCalls.push(p);},setRoomAdmin:async()=>{}},
 '../services/roomModeration':require('../src/services/roomModeration'),
 '../components/SafeRNChild':{safeRNChild:x=>x},
 '../components/roomEntranceGate':require('../src/components/roomEntranceGate'),
 '../components/entranceQueue':require('../src/components/entranceQueue'),
 '../components/entranceCatalog':require('../src/components/entranceCatalog'),
 '../components/LiveRoomBackdrop':{LiveRoomBackdrop:'Backdrop',LIVE_THEMES:[]},
 '../components/PremiumMotion':{...stubs,MIC_REACTIONS:[],resolveFrameVariant:()=>null},
 '../data/mock':{rooms:[{id:'demo',title:'Demo',host:{displayName:'Demo'}}],seats:[]},
 '../theme/clean':{live:{}},'../components/TierEmblem':{MembershipBadge:'Badge',TIER_COLORS:[]},
 'react-native':{Keyboard:{addListener:(event,cb)=>{keyboardListeners[event]=cb;return {remove(){delete keyboardListeners[event];}};}},useWindowDimensions:()=>({height:800,width:390}),Platform:{OS:'android'},KeyboardAvoidingView:'KeyboardAvoidingView',View:'View',Text:'Text',Pressable:'Button',ScrollView:'Scroll',TextInput:'Input',Switch:'Switch',Modal:({visible,children})=>visible?children:null,StyleSheet:{create:x=>x},Alert:{alert(){}},Share:{share(){}}},
 };
 const m={exports:{}};new Function('module','exports','require','setInterval','clearInterval',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/screens/RoomScreen.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>modules[id]??(id==='react'||id==='react/jsx-runtime'?require(id):stubs),()=>0,()=>{});
 return {Screen:m.exports.RoomScreen,room,host,admin,listener,voice,micCalls,keyboardListeners};
}
for(const role of ['host','admin','listener'])test(`${role} sees the right room mic entry, real seats and wallet coins`,async()=>{
 const h=runtime(role);let tree;const nav=[];
 try{
  await act(async()=>{tree=create(React.createElement(h.Screen,{route:{params:{roomId:h.room}},navigation:{navigate:(...x)=>nav.push(x),goBack(){}}}));});
  const button=label=>tree.root.findAllByType('Button').find(x=>x.props.accessibilityLabel===label);
  assert.ok(button('Your coins: 1234. Open wallet'));
  await act(()=>button('Your coins: 1234. Open wallet').props.onPress());assert.deepEqual(nav.at(-1),['Wallet']);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Replay my entrance/);
  assert.ok(button('Mic 2: open seat'),'listeners must not be painted into empty mic seats');
  assert.ok(button('Host: Host'));
  assert.equal(tree.root.findAllByType('Button').filter(x=>/^Mic [1-8]:/.test(x.props.accessibilityLabel??'')).length,8);
  assert.ok(tree.root.findByProps({testID:'room-chat-feed'}));
  await act(()=>h.keyboardListeners.keyboardDidShow());
  assert.ok(button('Host: Host'),'host stays visible while typing');
  assert.equal(tree.root.findAllByType('Button').filter(x=>/^Mic [1-8]:/.test(x.props.accessibilityLabel??'')).length,8,'all mic seats stay visible while typing');
  await act(()=>h.keyboardListeners.keyboardDidHide());
  if(role==='host'){assert.ok(button('Unmute host microphone'));await act(()=>button('Unmute host microphone').props.onPress());assert.ok(h.micCalls.some(c=>c.action==='self_mute'&&c.muted===false));assert.ok(h.micCalls.some(c=>c.nativeMuted===false));}
  await act(()=>button(role==='listener'?'My microphone options':'Manage microphones').props.onPress());
  const panel=tree.root.findByType('RoomMicControls');
  assert.equal(panel.props.seats.filter(x=>x.userId).length,2);
  assert.equal(panel.props.seats.find(x=>x.number===3).canManage,role!=='listener');
  assert.equal(panel.props.seats.find(x=>x.number===1).canManage,false);
  assert.equal(panel.props.seats.find(x=>x.number===2).canManage,role==='host');
 }finally{if(tree)await act(()=>tree.unmount());}
});

module.exports={runtime};
