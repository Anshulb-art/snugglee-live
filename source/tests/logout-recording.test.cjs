const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const transpile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const shared={};new Function('require','exports',transpile('supabase/functions/record-login/handler.ts'))(require,shared);
const edge={};new Function('require','exports',transpile('supabase/functions/record-logout/handler.ts'))(name=>{
 assert.equal(name,'../record-login/handler.ts');return shared;
},edge);
const USER='e1000000-0000-4000-8000-000000000001',OTHER='e1000000-0000-4000-8000-000000000002';
const SESSION='e2000000-0000-4000-8000-000000000001',SECOND='e2000000-0000-4000-8000-000000000002';
const token=(claims={})=>`header.${Buffer.from(JSON.stringify({sub:USER,session_id:SESSION,role:'authenticated',...claims})).toString('base64url')}.signature`;
const payload={device:{platform:'android',model_name:'Pixel 9'},client_user_agent:'Snugglee/3.9.6 Android'};
const request=(body=payload,claims={})=>new Request('https://example.test/record-logout',{method:'POST',headers:{authorization:`Bearer ${token(claims)}`,'content-type':'application/json'},body:JSON.stringify(body)});
function harness(overrides={}){
 const calls=[];
 const deps={
  verifyToken:async()=>{calls.push('verify');return {id:USER};},
  record:async args=>{calls.push(['record',args]);return {data:{recorded:true},error:null};},
  prepare:async(user,session)=>{calls.push(['prepare',user,session]);return {data:{session_ids:[SESSION,SECOND]},error:null};},
  signOut:async jwt=>{calls.push(['revoke',jwt]);return {error:null};},
  complete:async(...args)=>{calls.push(['complete',...args]);return {data:{recorded:true},error:null};},
  ...overrides,
 };
 return {calls,handler:edge.createLogoutHandler(deps)};
}
test('logout rejects missing, anonymous and mismatched identities before revocation',async()=>{
 const h=harness();assert.equal((await h.handler(new Request('https://example.test',{method:'POST',body:'{}'}))).status,401);assert.equal(h.calls.length,0);
 for(const claims of [{sub:OTHER},{session_id:'invalid'},{role:'service_role'},{is_anonymous:true}])assert.equal((await h.handler(request(payload,claims))).status,401);
 assert.ok(h.calls.every(call=>call==='verify'));
 const denied=harness({verifyToken:async()=>null});assert.equal((await denied.handler(request())).status,401);
 const anonymous=harness({verifyToken:async()=>({id:USER,is_anonymous:true})});assert.equal((await anonymous.handler(request())).status,401);
});
test('logout records only after confirmed Auth revocation, with server-derived account and sessions',async()=>{
 const h=harness(),res=await h.handler(request());assert.equal(res.status,200);
 assert.deepEqual(await res.json(),{signed_out:true,history_recorded:true});assert.equal(res.headers.get('cache-control'),'no-store');
 assert.deepEqual(h.calls.map(x=>Array.isArray(x)?x[0]:x),['verify','record','prepare','revoke','complete']);
 assert.equal(h.calls[1][1].p_user,USER);assert.equal(h.calls[1][1].p_session,SESSION);
 assert.deepEqual(h.calls[4],['complete',USER,SESSION,[SESSION,SECOND]]);
 assert.equal(h.calls[3][1],token());
});
test('invalid body and revoked SQL sessions never reach Auth sign-out',async()=>{
 for(const body of [{...payload,user_id:OTHER},{...payload,session_ids:[SECOND]},{...payload,signed_out_at:'yesterday'}]){
  const h=harness();assert.equal((await h.handler(request(body))).status,400);assert.ok(h.calls.every(x=>x==='verify'));
 }
 const expired=harness({record:async()=>({data:null,error:{code:'28000'}})});assert.equal((await expired.handler(request())).status,401);assert.equal(expired.calls.length,1);
 const failed=harness({prepare:async()=>({data:null,error:{code:'42501'}})});assert.equal((await failed.handler(request())).status,503);assert.equal(failed.calls.filter(x=>x[0]==='revoke').length,0);
});
test('failed revocation creates no sign-out event; failed history preserves successful Auth result',async()=>{
 const failed=harness({signOut:async()=>({error:new Error('private failure')})});assert.equal((await failed.handler(request())).status,503);assert.equal(failed.calls.filter(x=>x[0]==='complete').length,0);
 const missed=harness({complete:async()=>({data:null,error:{code:'internal details'}})}),res=await missed.handler(request());
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{signed_out:true,history_recorded:false});
 const thrown=harness({complete:async()=>{throw new Error('database detail');}});assert.deepEqual(await(await thrown.handler(request())).json(),{signed_out:true,history_recorded:false});
});
function native(options={}){
 const calls=[],exports={};
 const supabase={functions:{invoke:async(...args)=>{calls.push(['invoke',...args]);return options.invoke?options.invoke(...args):{data:{signed_out:true},error:null};}},auth:{signOut:async args=>{calls.push(['clear',args]);return {error:options.authError||null};}}};
 vm.runInNewContext(transpile('src/services/logoutRecording.ts'),{exports,require:name=>name==='./supabase'?{supabase}:{collectLoginPayload:()=>payload},AbortController,setTimeout,clearTimeout});
 return {calls,signOut:exports.signOutWithRecording};
}
test('native sign-out uses captured token and clears the local session after server confirmation',async()=>{
 const h=native();await h.signOut({access_token:'captured-token',user:{id:USER}});
 assert.equal(h.calls[0][1],'record-logout');assert.equal(h.calls[0][2].headers.Authorization,'Bearer captured-token');
 assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0][2].body)),payload);
 assert.deepEqual(JSON.parse(JSON.stringify(h.calls[1])),['clear',{scope:'global'}]);
});
test('history service failure falls back to ordinary global sign-out and reports Auth errors',async()=>{
 for(const invoke of [async()=>({data:null,error:{message:'offline'}}),async()=>{throw new Error('offline');}]){
  const h=native({invoke});await h.signOut({access_token:'token'});assert.equal(h.calls[1][0],'clear');
 }
 const h=native();await h.signOut(null);assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'clear');
 const error=new Error('Auth failed'),failed=native({invoke:async()=>({data:null,error:{}}),authError:error});await assert.rejects(failed.signOut({access_token:'token'}),/Auth failed/);
 const confirmed=native({authError:error});await confirmed.signOut({access_token:'token'});
});
