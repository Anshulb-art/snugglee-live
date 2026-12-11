const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('supabase/functions/record-login/handler.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const mod={};new Function('require','exports',code)(require,mod);
const USER='e1000000-0000-4000-8000-000000000001',OTHER='e1000000-0000-4000-8000-000000000002',SESSION='e2000000-0000-4000-8000-000000000001';
const token=claims=>`${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:USER,session_id:SESSION,role:'authenticated',...claims})).toString('base64url')}.test-signature`;
const payload={device:{platform:'ios',manufacturer:'Apple',brand:'Apple',model_name:'iPhone 16 Pro',model_id:'iPhone17,1',os_name:'iOS',os_version:'20.0',app_version:'3.9.6',app_build:'396',application_id:'com.snugglee.app',device_type:'phone',is_physical:true},client_user_agent:'Snugglee/3.9.6 (iOS 20.0; iPhone 16 Pro)'};
const request=(body=payload,headers={},claims={},method='POST')=>new Request('https://project.supabase.co/functions/v1/record-login',{
 method,headers:{authorization:`Bearer ${token(claims)}`,'content-type':'application/json','user-agent':'Snugglee native transport',...headers},
 ...(method==='POST'?{body:JSON.stringify(body)}:{})
});
test('login recorder authenticates before decoding claims and rejects anonymous/forged identities',async()=>{
 let writes=0,verifications=0;
 const handler=mod.createRecorderHandler({verifyToken:async()=>{verifications++;return null;},record:async()=>{writes++;return {data:{},error:null};}});
 const unauthenticated=new Request('https://example.test',{method:'POST',body:'{}'});
 assert.equal((await handler(unauthenticated)).status,401);assert.equal(verifications,0);
 assert.equal((await handler(request())).status,401);assert.equal(verifications,1);assert.equal(writes,0);
 const anonymous=mod.createRecorderHandler({verifyToken:async()=>({id:USER,is_anonymous:true}),record:async()=>{writes++;return {data:{},error:null};}});
 assert.equal((await anonymous(request())).status,401);
 const authenticated=mod.createRecorderHandler({verifyToken:async()=>({id:USER}),record:async()=>{writes++;return {data:{},error:null};}});
 for(const claims of [{sub:OTHER},{session_id:'not-a-session'},{role:'service_role'},{is_anonymous:true}])assert.equal((await authenticated(request(payload,{},claims))).status,401);
 assert.equal(writes,0);
});
test('native login metadata is bounded, original account/session identity is server-derived, and HTTP responses reveal no details',async()=>{
 const calls=[];const handler=mod.createRecorderHandler({verifyToken:async()=>({id:USER}),record:async args=>{calls.push(args);return {data:{recorded:true,session_id:SESSION,ip_address:'8.8.8.8'},error:null};}});
 const res=await handler(request(payload,{'x-forwarded-for':'1.1.1.1, 8.8.8.8','cf-connecting-ip':'9.9.9.9'}));
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{recorded:true});assert.equal(res.headers.get('cache-control'),'no-store');
 assert.equal(calls[0].p_user,USER);assert.equal(calls[0].p_session,SESSION);assert.equal(calls[0].p_gateway_ip,'8.8.8.8');
 assert.equal(calls[0].p_client_user_agent,payload.client_user_agent);assert.equal(calls[0].p_request_user_agent,'Snugglee native transport');
 assert.equal(calls[0].p_device.model_name,'iPhone 16 Pro');
 for(const key of ['user_id','session_id','ip_address','ip','user_agent','token','device_id'])assert.equal((await handler(request({...payload,[key]:OTHER}))).status,400,key);
 for(const device of [{...payload.device,imei:'12345'},{...payload.device,model_name:{name:'Forged'}},{...payload.device,device_name:'Personal phone'},{...payload.device,platform:'desktop'},{...payload.device,is_physical:'true'},{...payload.device,model_name:'x'.repeat(121)},{...payload.device,model_id:'bad\nvalue'}])assert.equal((await handler(request({...payload,device}))).status,400);
 assert.equal((await handler(request({...payload,client_user_agent:'x'.repeat(513)}))).status,400);
 assert.equal((await handler(request({...payload,client_user_agent:'header\r\nBearer token'}))).status,400);
 assert.equal((await handler(request({...payload,extra:'x'.repeat(4096)}))).status,413);
 assert.equal(calls.length,1,'invalid requests cannot write any records');
 const android={device:{platform:'android',brand:'Google',model_name:'Pixel 10',is_physical:false},client_user_agent:'Snugglee Android'};
 assert.equal((await handler(request(android))).status,200);assert.equal(calls.at(-1).p_device.is_physical,false);
 assert.equal(calls.at(-1).p_device.manufacturer,null);
});
test('gateway IP ignores spoofed leading entries, body IP and arbitrary CF headers; missing or non-public connecting address stays absent',()=>{
 const address=headers=>mod.gatewayAddress(request(payload,headers));
 assert.equal(address({'x-forwarded-for':'9.9.9.9, 8.8.8.8','cf-connecting-ip':'1.1.1.1'}),'8.8.8.8');
 assert.equal(address({'x-forwarded-for':'9.9.9.9, 2606:4700:4700::1111'}),'2606:4700:4700::1111');
 assert.equal(address({'cf-connecting-ip':'1.1.1.1','x-real-ip':'9.9.9.9'}),null);
 for(const end of ['127.0.0.1','10.0.0.1','172.16.1.2','192.168.0.1','169.254.1.1','100.64.0.1','::1','fe80::1','fd00::1','not-an-ip','8.8.8.8/24',''])assert.equal(address({'x-forwarded-for':`1.1.1.1, ${end}`}),null,end);
});
test('invalid/expired SQL session errors are handled without leaking database errors or secrets',async()=>{
 for(const [code,status,error] of [['28000',401,'INVALID_SESSION'],['22023',400,'INVALID_PAYLOAD'],['42501',503,'RECORDING_UNAVAILABLE']]){
  const handler=mod.createRecorderHandler({verifyToken:async()=>({id:USER}),record:async()=>({data:null,error:{code,message:'SECRET_AUTH_TOKEN'}})});
  const response=await handler(request());assert.equal(response.status,status);assert.deepEqual(await response.json(),{error});
 }
 const handler=mod.createRecorderHandler({verifyToken:async()=>{throw new Error('SECRET_AUTH_TOKEN');},record:async()=>assert.fail('Must not write')});
 assert.equal((await handler(request())).status,503);
 assert.equal((await handler(request(payload,{},{} ,'GET'))).status,405);
 assert.equal((await handler(request(payload,{},{} ,'OPTIONS'))).status,200);
});
