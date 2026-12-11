const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const gate=JSON.parse(fs.readFileSync(path.join(root,'parity.json'),'utf8'));
const incomplete=gate.features.filter(x=>x.status!=='verified');
if(incomplete.length)throw Error('Release blocked: '+incomplete.map(x=>x.name).join(', ')+'. Complete and verify migration parity first.');
if(!fs.existsSync(path.join(root,'pubspec.lock')))throw Error('Resolve and commit the reviewed dependency lockfile first.');
if(!fs.existsSync(path.join(root,'android/key.properties')))throw Error('Use the existing Expo release keystore; never generate a substitute for an update.');
const config=JSON.parse(fs.readFileSync(path.join(root,'config/public.json'),'utf8'));
if(!config.SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'))throw Error('Use the existing public publishable key.');
for(const [k,v]of Object.entries(config)){
 if(/SECRET|PASSWORD|SERVICE_ROLE|PRIVATE|CERTIFICATE/.test(k)||/sb_secret_|GOCSPX-|BEGIN.*PRIVATE KEY|sk-proj-/.test(String(v)))throw Error('Private configuration is not allowed in the client.');
}
console.log('Release prerequisites satisfied. Confirm version code exceeds every distributed build.');
