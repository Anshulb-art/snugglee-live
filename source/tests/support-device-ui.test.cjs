const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
function runtime(){
 const requests=[];let previewReads=0;
 const details={platform:'android',model:'Test phone',os_version:'15',app_version:'3.8.2',notice_version:'support-device-v1',shared_at:new Date().toISOString(),expires_at:new Date(Date.now()+30*86400000).toISOString()};
 const m={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/SupportDevicePanel.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require',code)(m,m.exports,id=>{
  if(id==='react-native')return{Text:'Text',View:'View',Switch:'Switch'};
  if(id==='@react-navigation/native')return{useFocusEffect:callback=>React.useEffect(callback,[callback])};
  if(id==='./ScreenKit')return{Button:'Button',Notice:'Notice',useScreenStyles:()=>({})};
  if(id==='../services/accountSupport')return{
   DEVICE_NOTICE:'Device sharing is optional',DEVICE_NOTICE_VERSION:'support-device-v1',
   previewDeviceDetails:()=>{previewReads++;return{platform:'android',model:'Test phone',osVersion:'15',appVersion:'3.8.2'};},
   accountSupport:async(action,payload)=>{requests.push({action,payload});return action==='share'?details:null;},
  };
  return require(id);
 });
 return{Panel:m.exports.SupportDevicePanel,requests,get previewReads(){return previewReads;}};
}
function button(tree,title){return tree.root.findAllByType('Button').find(n=>n.props.title===title);}
test('device preview is local; sharing requires an unchecked opt-in and removal clears it',async()=>{
 const r=runtime();let tree;
 try {
  await act(async()=>{tree=create(React.createElement(r.Panel,{userId:'user-a',hasOpenRequest:true}));});
  assert.deepEqual(r.requests.map(x=>x.action),['mine']);assert.equal(r.previewReads,0);
  await act(async()=>button(tree,'Preview this device’s details').props.onPress());
  assert.equal(r.previewReads,1);assert.equal(r.requests.length,1);
  assert.equal(tree.root.findByType('Switch').props.value,false);
  assert.equal(button(tree,'Share these details for 30 days').props.disabled,true);
  await act(async()=>button(tree,'Share these details for 30 days').props.onPress());
  assert.equal(r.requests.length,1);
  await act(async()=>tree.root.findByType('Switch').props.onValueChange(true));
  await act(async()=>button(tree,'Share these details for 30 days').props.onPress());
  assert.deepEqual(r.requests[1],{action:'share',payload:{platform:'android',model:'Test phone',osVersion:'15',appVersion:'3.8.2',accepted:true,noticeVersion:'support-device-v1'}});
  assert.equal(tree.root.findAllByType('Switch').length,0);
  await act(async()=>button(tree,'Remove shared device details').props.onPress());
  assert.deepEqual(r.requests[2],{action:'remove',payload:{}});
  assert.equal(button(tree,'Remove shared device details'),undefined);
 }finally{if(tree)await act(async()=>tree.unmount());}
});
test('device sharing cannot start without a support request; consent resets after account change',async()=>{
 const r=runtime();let tree;
 try {
  await act(async()=>{tree=create(React.createElement(r.Panel,{userId:'user-a',hasOpenRequest:false}));});
  await act(async()=>button(tree,'Preview this device’s details').props.onPress());
  await act(async()=>tree.root.findByType('Switch').props.onValueChange(true));
  assert.equal(button(tree,'Share these details for 30 days').props.disabled,true);
  await act(async()=>button(tree,'Share these details for 30 days').props.onPress());assert.equal(r.requests.length,1);
  await act(async()=>tree.update(React.createElement(r.Panel,{userId:'user-b',hasOpenRequest:true})));
  assert.deepEqual(r.requests.map(x=>x.action),['mine','mine']);
  await act(async()=>button(tree,'Preview this device’s details').props.onPress());
  assert.equal(tree.root.findByType('Switch').props.value,false);
 }finally{if(tree)await act(async()=>tree.unmount());}
});
