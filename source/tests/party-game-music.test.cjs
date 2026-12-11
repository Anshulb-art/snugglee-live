const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const React=require('react');
const {create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
test('room activities duck for room voice, expose music failures and clear their timer on close',async()=>{
 let listening=true,lastMusic,tree;
 const timers=new Set();
 const imports=id=>{
  if(id==='react')return React;
  if(id==='react-native')return {AppState:{currentState:'active',addEventListener:()=>({remove(){}})},ActivityIndicator:'ActivityIndicator',Modal:'Modal',Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x}};
  if(id==='expo-linear-gradient')return {LinearGradient:'Gradient'};
  if(id==='lucide-react-native')return new Proxy({},{get:(_,k)=>props=>React.createElement(String(k),props)});
  if(id==='../context/AuthContext')return {useAuth:()=>({session:{user:{id:'member'}}})};
  if(id==='../room/LiveRoomProvider')return {useRoomVoice:()=>({joined:true,listening})};
  if(id==='../gaming/BoardGameHub')return {BoardGameHub:props=>React.createElement('GameHub',props)};
  if(id==='../gaming/useGameMusic')return {useGameMusic:(...args)=>{lastMusic=args;return {enabled:false,ready:true,toggle(){},error:'Music retry available'};}};
  if(id==='../services/supabase')return {supabase:{rpc:async()=>({data:{id:'party',game_key:'quiz',status:'running',version:1,state:{players:[],options:[]}}})}};
  throw Error(id);
 };
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync('src/components/RoomGamePanel.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
 new Function('module','exports','require','setInterval','clearInterval',code)(module,module.exports,imports,fn=>{timers.add(fn);return fn;},fn=>timers.delete(fn));
 const element=()=>React.createElement(module.exports.RoomGamePanel,{roomId:'room',visible:true,onClose(){}});
 try{
  await act(()=>{tree=create(element());});
  await act(async()=>tree.root.findByType('GameHub').props.onParty());
  assert.deepEqual(lastMusic,['quiz',true,{voiceActive:true}]);
  assert.ok(tree.root.findAllByType('Text').some(x=>x.props.accessibilityRole==='alert'&&x.props.children==='Music retry available'));
  assert.equal(timers.size,1);
  listening=false;await act(()=>tree.update(element()));
  assert.deepEqual(lastMusic,['quiz',true,{voiceActive:false}]);
 }finally{await act(()=>tree?.unmount());}
 assert.equal(timers.size,0);
});
