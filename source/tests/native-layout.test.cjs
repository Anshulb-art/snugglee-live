// Render complete components with React, using the installed RN StyleSheet implementation.
// Native drawing is stubbed; layout props, hooks, timers and frame changes are exercised.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const babel=require('@babel/core');
const React=require('react');
const {create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const flat=s=>Array.isArray(s)?Object.assign({},...s.map(flat)):(s||{});
const nativePath=path.join(path.dirname(require.resolve('react-native/package.json')),'Libraries/StyleSheet/StyleSheetExports.js');
const nativeCode=babel.transformSync(fs.readFileSync(nativePath,'utf8'),{configFile:false,babelrc:false,plugins:[require.resolve('@babel/plugin-transform-flow-strip-types'),require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
const sheetModule={exports:{}};
new Function('module','exports','require','__DEV__',nativeCode)(sheetModule,sheetModule.exports,id=>id.includes('flatten')?flat:id.includes('compose')?((a,b)=>[a,b]):{},false);
const StyleSheet=sheetModule.exports.default ?? sheetModule.exports;
function runtime(options={}){
 const cache=new Map();const raf=new Map();let rid=0;
 class Value{constructor(v){this.v=v;}setValue(v){this.v=v;}interpolate(o){return {value:this,options:o};}}
 const animation=()=>({start(){},stop(){}});
 const rn={AppState:{currentState:'active',addEventListener:()=>({remove(){}})},AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:()=>({remove(){}})},StyleSheet,View:'View',Text:'Text',Image:'Image',useWindowDimensions:()=>({width:400,height:800}),Animated:{View:'AnimatedView',Value,timing:animation,loop:animation},Easing:{linear:x=>x}};
 function load(file){
  if(cache.has(file))return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  const localRequire=id=>{
   if(id.endsWith('/services/supabase')&&options.supabase)return {supabase:options.supabase};
   if(id.endsWith('/services/signIn'))return {listenForAuthCallbacks:()=>()=>{}};
   if(id.endsWith('/services/loginRecording'))return {startLoginRecording:()=>()=>{}};
   if(id.endsWith('/services/logoutRecording'))return {recordLogout:async()=>{}};
   if(id==='react-native')return rn;
   if(id==='react-native-svg')return {__esModule:true,default:'Svg',Defs:'Defs',LinearGradient:'SvgGradient',Path:'Path',Stop:'Stop'};
   if(id==='expo-linear-gradient')return {LinearGradient:'Gradient'};
   if(id.startsWith('.')){let f=path.resolve(path.dirname(file),id);if(f.endsWith('.png'))return f;if(fs.existsSync(f+'.tsx'))return load(f+'.tsx');if(fs.existsSync(f+'.ts'))return load(f+'.ts');if(fs.existsSync(f+'.js'))return require(f+'.js');}
   return require(id);
  };
  new Function('module','exports','require','requestAnimationFrame','cancelAnimationFrame',code)(m,m.exports,localRequire,fn=>{raf.set(++rid,fn);return rid;},id=>raf.delete(id));
  return m.exports;
 }
 return {load,raf};
}
function assertFill(style){const s=flat(style);assert.equal(s.position,'absolute');for(const key of ['left','right','top','bottom'])assert.equal(s[key],0);}
test('installed RN has absoluteFill but has removed absoluteFillObject',()=>{
 assertFill(StyleSheet.absoluteFill);assert.equal(StyleSheet.absoluteFillObject,undefined);
});
test('cover photo renders inside a positioned full-size container',async()=>{
 const {ProfileCover}=runtime().load(path.resolve(__dirname,'../src/components/ProfileCover.tsx'));
 let tree;try{await act(()=>{tree=create(React.createElement(ProfileCover,{uri:'https://example.invalid/photo.jpg'}));});
 assertFill(tree.root.findByType('View').props.style);assertFill(tree.root.findByType('Gradient').props.style);
 assert.equal(tree.root.findByType('Image').props.style.height,'100%');
 }finally{if(tree)await act(()=>tree.unmount());}
});
// The room version cycles five sets of drawings during a single eight-second entrance.
// A plain, non-cinematic rendering still plays its sixteen drawings exactly once.
for (const cinematic of [true,false]) test(`room entrance fills its parent and advances real atlas image frames (cinematic=${cinematic})`,async()=>{
 const r=runtime();const {AnimatedEntranceSequence}=r.load(path.resolve(__dirname,'../src/components/AnimatedEntranceSequence.tsx'));
 let tree;try{await act(()=>{tree=create(React.createElement(AnimatedEntranceSequence,{variant:'blossom_love',cinematic}));});
 assertFill(tree.root.findAllByType('View')[0].props.style);
 await act(()=>tree.root.findByType('Image').props.onLoad());
 const tick=async time=>{const [id,fn]=r.raf.entries().next().value;r.raf.delete(id);await act(()=>fn(time));};
 const column=()=>{
   const style=tree.root.findByType('Image').props.style;
   const shift=cinematic ? style.transform[0].translateX : style.left;
   return Math.abs(shift)/(style.width/4);
 };
 await tick(0);
 assert.equal(column(),0);
 await tick(260);
 assert.equal(column(),cinematic ? 2 : 0,'the room cycles the drawings every 1.6s');
 await tick(520);
 assert.equal(column(),1,'both players reach column 1, in different rows');
 const style=tree.root.findByType('Image').props.style;
 assert.equal(Math.abs(cinematic ? style.transform[1].translateY : style.top),cinematic ? style.height/4 : 0);
 }finally{if(tree)await act(()=>tree.unmount());}
 assert.equal(r.raf.size,0);
});
test('saved photo updates the mounted profile and survives an older refresh response',async()=>{
 let delay=false,deliver,account;
 const oldProfile={id:'viewer',avatar_url:'old',cover_url:null};
 const supabase={rpc:async()=>({data:null,error:null}),auth:{getSession:async()=>({data:{session:{user:{id:'viewer'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:table=>({select(){return this;},eq(){return this;},single(){return table==='profiles'?(delay?new Promise(resolve=>{deliver=resolve;}):Promise.resolve({data:oldProfile})):Promise.resolve({data:null});},maybeSingle(){return Promise.resolve({data:null});}})};
 const {AuthProvider,useAuth}=runtime({supabase}).load(path.resolve(__dirname,'../src/context/AuthContext.tsx'));
 function Probe(){account=useAuth();return null;}
 let tree;
 try{
  await act(async()=>{tree=create(React.createElement(AuthProvider,null,React.createElement(Probe)));});
  assert.equal(account.profile.avatar_url,'old');delay=true;let pending;
  await act(async()=>{pending=account.refreshAccount();await Promise.resolve();});
  await act(()=>account.updateProfilePhotos('viewer',{avatar_url:'new',cover_url:'new-cover'}));
  await act(async()=>{deliver({data:oldProfile});await pending;});
  assert.equal(account.profile.avatar_url,'new');assert.equal(account.profile.cover_url,'new-cover');
 }finally{if(tree)await act(()=>tree.unmount());}
});
