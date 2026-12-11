const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
function load(file,mocks){const m={exports:{}};new Function('module','exports','require','setInterval','clearInterval',ts.transpileModule(fs.readFileSync(require('path').join(__dirname,'../',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>mocks[id]??require(id),()=>1,()=>{});return m.exports;}
test('navigation unmounts the screen without leaving; explicit leave ends membership and audio',async()=>{
 const calls=[],voiceEvents=[],auth={session:{user:{id:'member'}}},bg={start:async()=>{},stop(){},confirm(){},onTick:()=>()=>{},onStopped:()=>()=>{}};
 const hook=load('src/hooks/useRoomSession.ts',{'../room/backgroundAudio':{backgroundAudio:bg},'react-native':{AppState:{addEventListener:()=>({remove(){}})}},'expo-crypto':{randomUUID:require('crypto').randomUUID},'../services/roomSession':{roomAction:async(room,action)=>{calls.push([room,action]);return {ok:true};}},'../services/roomSessionController':require('../src/services/roomSessionController')});
 const snapshot={room:{id:'room-a',room_id:839274,is_live:true,name:'Lounge'},me:{micMuted:true,canPublish:false},members:[],settings:{},seats:[],requests:[],invites:[]};
 const channel={on(){return this;},subscribe(){return this;}};
 const mod=load('src/room/LiveRoomProvider.tsx',{'./backgroundAudio':{backgroundAudio:bg},'react-native':{AppState:{addEventListener:()=>({remove(){}})}},'../context/AuthContext':{useAuth:()=>auth},'../hooks/useRoomSession':hook,'../hooks/useRoomVoiceEngine':{useRoomVoiceEngine:(id,ready)=>{React.useEffect(()=>{if(ready){voiceEvents.push('connected');return()=>voiceEvents.push('disconnected');}},[id,ready]);return {joined:ready,muted:true,refreshRole:async()=>{},setMuted:async()=>{},refreshAfterMicChange:async()=>{}};}},'../services/supabase':{supabase:{channel:()=>channel,removeChannel:async()=>{}}},'../services/mic':{},'./api':{liveAction:async()=>snapshot}});
 let core,tree;function Probe(){core=mod.useLiveRoom();return null;}function Route(){return React.createElement('RoomScreen');}const app=visible=>React.createElement(mod.LiveRoomProvider,null,React.createElement(Probe),visible?React.createElement(Route):React.createElement('ProfileScreen'));
 await act(async()=>{tree=create(app(true));});await act(async()=>{core.enter({roomId:'room-a'});});await act(async()=>{});assert.equal(core.session.admitted,true);assert.equal(calls.filter(c=>c[1]==='join').length,1);assert.equal(voiceEvents.at(-1),'connected');
 await act(async()=>{tree.update(app(false));core.setVisible(false);});assert.equal(core.active.roomId,'room-a');assert.equal(calls.filter(c=>c[1]==='leave').length,0);assert.equal(voiceEvents.filter(v=>v==='disconnected').length,0);
 await act(async()=>{core.leave();});assert.equal(core.active,null);assert.equal(calls.filter(c=>c[1]==='leave').length,1);assert.equal(voiceEvents.at(-1),'disconnected');await act(async()=>tree.unmount());
});
test('a quickly renewed membership publishes its new visit even when admission and busy flags finish unchanged',async()=>{
 let core,updateSession,tree;
 const auth={session:{user:{id:'member'}}},snapshot={room:{id:'room',room_id:1,is_live:true,name:'Room'},me:{micMuted:true},members:[],settings:{},seats:[],requests:[],invites:[]};
 const bg={start:async()=>{},stop(){},confirm(){},onTick:()=>()=>{},onStopped:()=>()=>{}};
 const channel={on(){return this;},subscribe(){return this;}};
 const mod=load('src/room/LiveRoomProvider.tsx',{'./backgroundAudio':{backgroundAudio:bg},'react-native':{AppState:{addEventListener:()=>({remove(){}})}},'../context/AuthContext':{useAuth:()=>auth},'../hooks/useRoomSession':{useRoomSession:()=>{const [value,set]=React.useState({admitted:true,busy:false,visitId:'first'});updateSession=set;return value;}},'../hooks/useRoomVoiceEngine':{useRoomVoiceEngine:()=>({joined:false,muted:true,refreshRole:async()=>{},musicMixing:'idle'})},'../services/supabase':{supabase:{channel:()=>channel,removeChannel:async()=>{}}},'../services/mic':{},'./api':{liveAction:async()=>snapshot}});
 function Probe(){core=mod.useLiveRoom();return null;}
 await act(async()=>{tree=create(React.createElement(mod.LiveRoomProvider,null,React.createElement(Probe)));});
 await act(async()=>core.enter({roomId:'room'}));assert.equal(core.session.visitId,'first');
 await act(async()=>updateSession({admitted:true,busy:false,visitId:'renewed'}));
 assert.equal(core.session.visitId,'renewed');assert.equal(core.session.admitted,true);
 await act(async()=>tree.unmount());
});
