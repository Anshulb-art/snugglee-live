const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const m={exports:{}};
new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/RoomMicControls.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,id=>id==='react-native'?{View:'View',Text:'Text',Pressable:'Button',StyleSheet:{create:x=>x}}:id==='lucide-react-native'?new Proxy({},{get:()=>()=>null}):require(id));
const Panel=m.exports.RoomMicControls;
const seat={number:4,userId:'member',name:'Guest',own:false,host:false,locked:false,muted:false,restricted:false,canManage:true};
const buttons=tree=>tree.root.findAllByType('Button');
const button=(tree,label)=>buttons(tree).find(x=>x.props.accessibilityLabel===label);
test('host/admin per-person controls wait for confirmation from server and display failures without pretending success',async()=>{
 let tree,finish,calls=[];
 try{
  await act(()=>{tree=create(React.createElement(Panel,{seats:[seat],onAction:(...a)=>{calls.push(a);return new Promise(resolve=>finish=resolve);}}));});
  assert.deepEqual(buttons(tree).map(x=>x.props.accessibilityLabel),['Mute','Unmute','Lock mic']);
  await act(()=>{button(tree,'Mute').props.onPress();button(tree,'Mute').props.onPress();});
  assert.equal(calls.length,1);assert.deepEqual(calls[0],[seat,'mute']);assert.ok(button(tree,'Lock mic').props.disabled);
  await act(async()=>finish());
  await act(()=>tree.update(React.createElement(Panel,{seats:[{...seat,locked:true}],onAction:async()=>{throw Error('The person on this mic changed');}})));
  assert.ok(button(tree,'Unmute').props.disabled);assert.ok(button(tree,'Unlock mic'));
  await act(()=>button(tree,'Unlock mic').props.onPress());
  assert.match(JSON.stringify(tree.toJSON()),/person on this mic changed/);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Mic updated/);
 }finally{if(tree)await act(()=>tree.unmount());}
});
test('own host mic, protected peers and empty seats expose the appropriate controls',async()=>{
 let tree,calls=[];
 const render=async(s,allowRequest=true)=>act(()=>{const node=React.createElement(Panel,{seats:[s],allowRequest,onAction:async(...args)=>calls.push(args)});if(tree)tree.update(node);else tree=create(node);});
 try{
  await render({...seat,number:1,own:true,host:true,canManage:false,muted:true});
  assert.deepEqual(buttons(tree).map(x=>x.props.accessibilityLabel),['Unmute my mic']);
  await act(()=>button(tree,'Unmute my mic').props.onPress());assert.equal(calls[0][1],'self_unmute');
  await render({...seat,own:true,muted:true,restricted:true});assert.ok(button(tree,'Unmute my mic').props.disabled);
  await render({...seat,canManage:false});assert.equal(buttons(tree).length,0);
  await render({...seat,userId:undefined,name:'Empty seat'});assert.deepEqual(buttons(tree).map(x=>x.props.accessibilityLabel),['Lock mic']);
  await render({...seat,userId:undefined,canManage:false});assert.ok(button(tree,'Request this mic'));
  await render({...seat,userId:undefined,canManage:false},false);assert.equal(buttons(tree).length,0);
 }finally{if(tree)await act(()=>tree.unmount());}
});
