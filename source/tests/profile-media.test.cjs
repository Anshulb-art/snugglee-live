const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const {profileImageBytes}=require('../src/services/profileImageBytes');
const jpg=Buffer.from([255,216,255,224,0,16,12,45,255,217]);
test('inline picker bytes round-trip without corruption and detect JPEG',()=>{
 for(let length=3;length<=jpg.length;length++){
  const result=profileImageBytes(jpg.subarray(0,length).toString('base64'),'avatar');
  assert.deepEqual(Buffer.from(result.data),jpg.subarray(0,length));
  assert.equal(result.contentType,'image/jpeg');
 }
});
test('PNG and WebP use their actual byte types',()=>{
 assert.equal(profileImageBytes(Buffer.from([137,80,78,71,13,10,26,10,0]).toString('base64'),'avatar').ext,'png');
 assert.equal(profileImageBytes(Buffer.from('RIFF0000WEBPdata').toString('base64'),'cover').contentType,'image/webp');
});
test('invalid, unsupported and oversized photos are rejected',()=>{
 for(const value of [null,'','%%%=',Buffer.from('not a photo').toString('base64')])assert.throws(()=>profileImageBytes(value,'avatar'));
 assert.throws(()=>profileImageBytes('A'.repeat(8*1024*1024),'avatar'),/under 5 MB/);
});
const source=readFileSync(path.join(__dirname,'../src/screens/EditProfileScreen.tsx'),'utf8');
const uploadCode=source.slice(source.indexOf('const upload ='),source.indexOf('const save ='));
function harness({cancel=false,pickerError=false,storageError=false,saveError=false,imageError=false}={}){
 const state={uploading:null,avatar:null,cover:null,notice:'',calls:[],alerts:[]};
 const scope={session:{user:{id:'viewer'}},saving:false,uploadLock:{current:false},profileImageBytes,refreshAccount:async()=>{},
  updateProfilePhotos:(id,saved)=>{assert.equal(id,'viewer');assert.equal(saved.id,'viewer');},
  setTimeout,clearTimeout,Image:{getSize:(url,ok,fail)=>imageError?fail():ok(120,120)},
  setUploading:v=>state.uploading=v,setPhotoNotice:v=>state.notice=v,setAvatar:v=>state.avatar=v,setCover:v=>state.cover=v,
  Alert:{alert:(...args)=>state.alerts.push(args)},
  ImagePicker:{launchImageLibraryAsync:async options=>{assert.equal(options.base64,true);if(pickerError)throw Error('Photo access denied');return cancel?{canceled:true}:{canceled:false,assets:[{base64:jpg.toString('base64'),mimeType:'image/heic'}]};}},
  supabase:{from:table=>({update:payload=>({eq:(field,id)=>{assert.equal(table,'profiles');assert.equal(field,'id');assert.equal(id,'viewer');assert.equal(Object.keys(payload).length,1);return {select:()=>({single:async()=>({data:saveError?null:{id,...payload},error:saveError?{message:'Profile update denied'}:null})})};}})}),storage:{from:bucket=>({upload:async(p,data,options)=>{state.calls.push({bucket,p,data,options});return {error:storageError?{message:'Storage policy rejected upload'}:null};},getPublicUrl:p=>({data:{publicUrl:'https://example.invalid/'+bucket+'/'+p}})})}}
 };vm.createContext(scope);vm.runInContext(stripTypeScriptTypes(uploadCode)+'\nglobalThis.run=upload;',scope);
 return {state,scope,run:scope.run};
}
test('avatar and cover upload correct binary data to own unique paths',async()=>{
 const h=harness();await h.run('avatar');await h.run('cover');
 assert.deepEqual(h.state.calls.map(x=>x.bucket),['avatars','covers']);
 for(const call of h.state.calls){assert.match(call.p,/^viewer\//);assert.match(call.p,/\.jpg$/);assert.equal(call.options.upsert,false);assert.deepEqual(Buffer.from(call.data),jpg);}
 assert.ok(h.state.avatar&&h.state.cover);assert.equal(h.state.notice,'Photo saved.');assert.equal(h.state.uploading,null);
});
test('cancel, picker exception and storage denial release upload lock',async()=>{
 for(const options of [{cancel:true},{pickerError:true},{storageError:true},{saveError:true},{imageError:true}]){
  const h=harness(options);await h.run('avatar');assert.equal(h.state.uploading,null);assert.equal(h.scope.uploadLock.current,false);assert.equal(h.state.avatar,null);
  if(!options.cancel)assert.equal(h.state.alerts.length,1);
 }
});
test('save cannot run while a photo is uploading; server update must return a row',()=>{
 const save=source.slice(source.indexOf('const save ='),source.indexOf('if (!profile)'));
 assert.match(save,/if \(uploadLock.current \|\| saving\) return/);
 assert.match(save,/\.select\(["']id["']\)\s*\.single\(\)/);
 assert.match(save,/finally\s*\{\s*setSaving\(false\);\s*\}/);
});
test('unreadable public image never reaches the profile write',async()=>{
 const h=harness({imageError:true});
 h.scope.supabase.from=()=>{throw Error('Profile write must not be attempted');};
 await h.run('cover');
 assert.equal(h.state.cover,null);assert.equal(h.state.notice,'');
 assert.match(h.state.alerts[0][1],/not readable/);
});
test('profile displays cover, removes duplicate badge and provides edit entry points',()=>{
 const p=readFileSync(path.join(__dirname,'../src/screens/ProfileScreen.tsx'),'utf8');
 assert.match(p,/<ProfileCover uri=\{profile.cover_url\}/);
 assert.doesNotMatch(p,/style=\{s.ownerCrown\}/);
 assert.match(p,/["']View profile photo["']\s*:\s*["']Add profile photo["']/);
 assert.doesNotMatch(p,/accessibilityLabel="Change cover photo"/);
 assert.match(source,/Change cover/);
});
test('Live icon fits its slot with no negative margin over its label',()=>{
 const p=readFileSync(path.join(__dirname,'../src/navigation/MainTabs.tsx'),'utf8');
 assert.match(p,/tabBarIconStyle:\s*\{\s*width:\s*40,\s*height:\s*40\s*\}/);
 assert.match(p,/liveButton:\s*\{\s*width:\s*36,\s*height:\s*36/);
 assert.doesNotMatch(p,/marginTop:\s*-/);
 assert.match(p,/tabBarLabelPosition:\s*["']below-icon["']/);
});
