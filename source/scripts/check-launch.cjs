const fs=require('node:fs'),path=require('node:path');
async function main(){
 const env=Object.fromEntries(fs.readFileSync(path.join(__dirname,'../.env'),'utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^['"]|['"]$/g,'')];}));
 const url=env.EXPO_PUBLIC_SUPABASE_URL,key=env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 const response=await fetch(url+'/auth/v1/settings',{headers:{apikey:key},signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Auth settings could not be read.');
 const settings=await response.json();const google=!!settings.external?.google;
 console.log('Google sign-in: '+(google?'enabled':'NOT ENABLED'));
 console.log('Phone SMS: paused in this Google-only app release. No SMS setup is required for this build.');
 console.log('This check sends no SMS and does not sign in or alter accounts.');
 console.log('Backend activation: run OPEN-BACKEND-UPDATE.cmd and UPDATE-SERVER.cmd.');
 console.log('APK: build with BUILD-FRIENDS-APK.cmd, install and test Google sign-in on a real Android phone.');
 if(!google)process.exitCode=1;
}
main().catch(()=>{console.error('Launch check could not reach the auth service. Check your connection and .env public settings.');process.exitCode=1;});
