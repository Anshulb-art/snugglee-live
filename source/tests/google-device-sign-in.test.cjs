const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function setup({cancel=false,token='signed-google-token',backendError=false,nativeError=null}={}) {
 const calls=[];
 const sdk={GoogleSignin:{configure:x=>calls.push(['configure',x]),hasPlayServices:async()=>{},signOut:async()=>calls.push(['clear-selection']),signIn:async()=>{if(nativeError)throw nativeError;return cancel?{type:'cancelled'}:{type:'success',data:{idToken:token}};}},isSuccessResponse:r=>r.type==='success',isErrorWithCode:e=>typeof e?.code==='string',statusCodes:{SIGN_IN_CANCELLED:'cancelled',IN_PROGRESS:'busy',PLAY_SERVICES_NOT_AVAILABLE:'unavailable'}};
 const modules={'@react-native-google-signin/google-signin':sdk,'./supabase':{supabase:{auth:{signInWithIdToken:async payload=>{calls.push(['exchange',payload]);return {data:{session:backendError?null:{user:{id:'existing-owner'}}},error:backendError?{}:null};}}}}};
 const exports={};
 const source=ts.transpileModule(fs.readFileSync('src/services/googleDeviceSignIn.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(source,{exports,require:n=>modules[n]});return {calls,run:()=>exports.signInWithDeviceGoogle('123-web.apps.googleusercontent.com')};
}
test('device picker exchanges the Google token with Supabase without editing profiles or roles',async()=>{const h=setup();await h.run();assert.equal(h.calls[0][1].offlineAccess,false);assert.equal(h.calls[1][0],'clear-selection');assert.equal(h.calls[2][0],'exchange');assert.equal(h.calls[2][1].provider,'google');assert.equal(h.calls[2][1].token,'signed-google-token');});
test('cancellation does not create a session',async()=>{const h=setup({cancel:true});await h.run();assert.equal(h.calls.length,2);});
test('missing token and failed verification cannot be treated as login success',async()=>{for(const args of [{token:null},{backendError:true}])await assert.rejects(setup(args).run,/Google/);});
test('unavailable Play services offers browser fallback',async()=>{await assert.rejects(setup({nativeError:{code:'unavailable'}}).run,/browser sign-in/);});
