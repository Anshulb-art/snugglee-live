const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
const {loadNativeApplication,expoModules,androidModules}=require('../src/bootstrap/nativeCompatibility');
global.IS_REACT_ACT_ENVIRONMENT=true;
const present=name=>name==='ExpoCrypto'?{randomUUID:()=> 'secure-native-uuid'}:{};
test('missing ExpoCrypto stops before feature imports; no replacement UUID is synthesized',()=>{
 let imported=false;
 const result=loadNativeApplication({platform:'android',getExpoModule:name=>name==='ExpoCrypto'?null:present(name),getNativeModule:()=>({}),loadApp:()=>{imported=true;throw Error('Cannot find native module ExpoCrypto');}});
 assert.equal(imported,false);assert.equal(result.status,'rebuild');assert.deepEqual(result.missing,['ExpoCrypto']);
});
test('all missing media, notification and date picker modules are reported together',()=>{
 const result=loadNativeApplication({platform:'android',getExpoModule:()=>null,getNativeModule:()=>null,loadApp:()=>{throw Error('Must not import');}});
 assert.equal(result.status,'rebuild');assert.equal(result.missing.length,expoModules.length+androidModules.length+1);
 assert.ok(result.missing.includes('FileSystem'));assert.ok(result.missing.includes('RNPurchases'));assert.ok(result.missing.includes('RNCDatePicker'));
});
test('ExpoCrypto must expose the native UUID API and iOS does not require Android pickers',()=>{
 const noMethod=loadNativeApplication({platform:'ios',getExpoModule:()=>({}),getNativeModule:()=>({}),loadApp:()=>()=>null});assert.equal(noMethod.status,'rebuild');assert.deepEqual(noMethod.missing,['ExpoCrypto']);
 const ios=loadNativeApplication({platform:'ios',getExpoModule:present,getNativeModule:name=>name==='RNPurchases'?{}:null,loadApp:()=>()=>null});assert.equal(ios.status,'ready');
});
test('late missing-module imports produce rebuild instructions; other errors stay distinct',()=>{
 const base={platform:'android',getExpoModule:present,getNativeModule:()=>({})};
 assert.deepEqual(loadNativeApplication({...base,loadApp:()=>{throw Error("Cannot find native module 'ExpoOther'");}}),{status:'rebuild',missing:['ExpoOther']});
 const unrelated=loadNativeApplication({...base,loadApp:()=>{throw Error('Unexpected configuration issue');}});assert.equal(unrelated.status,'error');assert.equal(unrelated.detail,'Unexpected configuration issue');
});
function entryRuntime(missingCrypto){
 let loads=0;
 const rn={NativeModules:{},Platform:{OS:'android'},Pressable:'Pressable',SafeAreaView:'SafeAreaView',ScrollView:'ScrollView',StatusBar:'StatusBar',StyleSheet:{create:x=>x},Text:'Text',TurboModuleRegistry:{get:()=>({})},View:'View'};
 const content=()=>React.createElement('MainApp');
 const m={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../App.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require','__DEV__',code)(m,m.exports,id=>{
  if(id==='react-native')return rn;
  if(id==='./src/components/BrandLogo')return{BrandLogo:()=>React.createElement('BrandLogo')};
  if(id==='expo')return{requireOptionalNativeModule:name=>missingCrypto&&name==='ExpoCrypto'?null:present(name)};
  if(id==='./src/bootstrap/nativeCompatibility')return require('../src/bootstrap/nativeCompatibility');
  if(id==='./package.json')return require('../package.json');
  if(id==='./AppContent'){loads++;return{default:content};}
  return require(id);
 },false);
 return{App:m.exports.default,get loads(){return loads;}};
}
test('actual root renders recovery before loading AppContent on an old APK',async()=>{
 const runtime=entryRuntime(true);assert.equal(runtime.loads,0);let tree;
 try{
  await act(()=>{tree=create(React.createElement(runtime.App));});
  assert.equal(runtime.loads,0);
  assert.ok(JSON.stringify(tree.toJSON()).includes('Update your installed app'));
  assert.ok(!JSON.stringify(tree.toJSON()).includes('ExpoCrypto'));
  assert.ok(!JSON.stringify(tree.toJSON()).includes('BUILD-ANDROID'));
 }finally{if(tree)await act(()=>tree.unmount());}
});
test('actual root loads the unchanged application when native dependencies are present',async()=>{
 const runtime=entryRuntime(false);assert.equal(runtime.loads,0);let tree;
 try{
  await act(()=>{tree=create(React.createElement(runtime.App));});
  assert.equal(runtime.loads,1);assert.equal(tree.root.findAllByType('MainApp').length,1);
 }finally{if(tree)await act(()=>tree.unmount());}
});
