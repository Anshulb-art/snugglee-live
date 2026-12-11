#!/usr/bin/env node
// Credentials arrive on stdin from SETUP-LOGIN.cmd; never print or persist them.
const fs=require('node:fs');
const project='fzpokiuqrnqqlrgryfat', callback='snugglee://auth/callback';
function buildPatch(input,current){
 if(!['google','phone','both'].includes(input.mode))throw Error('Choose google, phone or both.');
 const patch={};
 if(input.mode!=='phone'){
  if(!/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(input.googleClientId||'')||!(input.googleSecret||'').trim())throw Error('Google Web client ID and client secret are required.');
  const redirects=String(current.uri_allow_list||'').split(',').map(x=>x.trim()).filter(Boolean);
  patch.uri_allow_list=Array.from(new Set([...redirects,callback])).join(',');
  Object.assign(patch,{external_google_enabled:true,external_google_client_id:input.googleClientId.trim(),external_google_secret:input.googleSecret,external_google_skip_nonce_check:false});
 }
 if(input.mode!=='google'){
  if(!input.vonageKey||!input.vonageSecret||!input.vonageFrom)throw Error('Vonage API key, secret and approved sender are required.');
  if(current.hook_send_sms_enabled)throw Error('A custom SMS hook is active. Review and remove that hook in Supabase before choosing a built-in SMS provider. No changes were sent.');
  Object.assign(patch,{external_phone_enabled:true,sms_provider:'vonage',sms_vonage_api_key:input.vonageKey,sms_vonage_api_secret:input.vonageSecret,sms_vonage_from:input.vonageFrom,sms_autoconfirm:false,sms_otp_length:6,sms_otp_exp:300,sms_max_frequency:60,sms_test_otp:'',sms_test_otp_valid_until:null});
  for(const field of ['sms_twilio_account_sid','sms_twilio_auth_token','sms_twilio_content_sid','sms_twilio_message_service_sid','sms_twilio_verify_account_sid','sms_twilio_verify_auth_token','sms_twilio_verify_message_service_sid'])patch[field]='';
 }
 return patch;
}
async function main(){
 let input;
 try{input=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''));}catch{throw Error('Run SETUP-LOGIN.cmd to enter credentials securely.');}
 if(!input.accessToken)throw Error('A Supabase personal access token with project auth write access is required.');
 const endpoint=`https://api.supabase.com/v1/projects/${project}/config/auth`;
 async function call(method,body){
  const res=await fetch(endpoint,{method,headers:{Authorization:`Bearer ${input.accessToken}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error(`Supabase configuration request failed (${res.status}). Check project access and entered credentials; no secret values were printed.`);
  return res.json();
 }
 const current=await call('GET'),patch=buildPatch(input,current);
 await call('PATCH',patch);
 const actual=await call('GET');
 if(input.mode!=='phone'&&(!actual.external_google_enabled||actual.external_google_client_id!==patch.external_google_client_id||!String(actual.uri_allow_list).split(',').includes(callback)))throw Error('Google settings did not verify. Review Authentication > Providers in Supabase.');
 if(input.mode!=='google'&&(!actual.external_phone_enabled||actual.sms_provider!=='vonage'||actual.sms_autoconfirm||actual.sms_test_otp))throw Error('Phone settings did not verify. Review Authentication > Phone in Supabase.');
 console.log('Sign-in settings saved and read back for Snugglee.');
 console.log('Google Cloud must allow https://'+project+'.supabase.co/auth/v1/callback.');
 console.log('Next: test Google sign-in and a real SMS on the installed Android build. Provider settings alone do not prove delivery.');
}
module.exports={buildPatch};
if(require.main===module)main().catch(()=>{console.error('Login setup did not complete. Check provider credentials and project administrator access. The server may have accepted a change before a connection failure; run CHECK-LAUNCH.cmd and inspect Authentication settings before retrying.');process.exitCode=1;});
