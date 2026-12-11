const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
function runtime(){let current,timer;const calls=[];const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/hooks/useRoomSocial.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require','setInterval','clearInterval',code)(m,m.exports,id=>{
  if(id==='react-native')return{AppState:{currentState:'active',addEventListener:()=>({remove(){}})}};
  if(id==='expo-crypto')return{randomUUID:require('node:crypto').randomUUID};
  if(id==='../services/supabase')return{supabase:{rpc:(_name,args)=>new Promise(resolve=>calls.push({args,resolve}))}};
  return require(id);
 },cb=>{timer=cb;return 1;},()=>{});
 return{calls,get current(){return current;},tick:()=>timer(),Harness:({roomId='one'})=>{current=m.exports.useRoomSocial(roomId,'user',true);return null;}};
}
const result=(total,events=[])=>({data:{total,serverTime:new Date().toISOString(),events,identities:[]},error:null});
test('room snapshots do not reduce a newly confirmed heart; repeated gift receipts are deduplicated',async()=>{const r=runtime();let tree;try{
 await act(async()=>{tree=create(React.createElement(r.Harness));});
 await act(async()=>r.calls[0].resolve(result(10)));
 await act(async()=>r.tick()); // older snapshot still pending
 await act(async()=>{void r.current.sendHeart();void r.current.sendHeart();});assert.equal(r.calls.length,3);
 await act(async()=>r.calls[2].resolve({data:{total:11,code:'ok'},error:null}));assert.equal(r.current.total,11);
 const event={id:'receipt',giftName:'Rose',artwork:'rose',sender:'A',recipient:'B',quantity:1};
 await act(async()=>r.current.rememberGift(event));
 await act(async()=>r.calls[1].resolve(result(10,[event])));assert.equal(r.current.total,11);assert.equal(r.current.giftEvents.length,1);
 }finally{if(tree)await act(async()=>tree.unmount());}});
test('room changes discard old responses and retries reuse an unconfirmed heart key',async()=>{const r=runtime();let tree;try{
 await act(async()=>{tree=create(React.createElement(r.Harness));});
 await act(async()=>tree.update(React.createElement(r.Harness,{roomId:'two'})));
 await act(async()=>r.calls[0].resolve(result(999)));assert.equal(r.current.total,null);
 await act(async()=>r.calls[1].resolve(result(2)));
 await act(async()=>{void r.current.sendHeart();});const key=r.calls[2].args.p_payload.requestKey;
 await act(async()=>r.calls[2].resolve({data:null,error:{message:'Timeout'}}));
 await act(async()=>{void r.current.sendHeart();});assert.equal(r.calls[3].args.p_payload.requestKey,key);
 await act(async()=>r.calls[3].resolve({data:{total:3,code:'duplicate'},error:null}));assert.equal(r.current.total,3);
 }finally{if(tree)await act(async()=>tree.unmount());}});
