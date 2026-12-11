const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const {resolveEntrance}=require('../src/components/entranceCatalog');
test('all reported names have their own visual and opaque SKUs use the name',()=>{
 const names=['Neon Hypercar','Blossom Love','Storm Titan','Shadow Reaper','Heavenly Pegasus','Galaxy Portal','Angelic Ascension',"King’s Arrival",'Phoenix Rebirth'];
 const variants=names.map(name=>resolveEntrance('entrance_001',name));
 assert.equal(new Set(variants).size,9);assert.ok(variants.every(Boolean));
 assert.equal(resolveEntrance('unknown','Unknown future effect'),undefined);
 assert.equal(resolveEntrance('entrance_kings_arrival'), 'kings_arrival');
});
test('auth listener returns before refresh calls back into Supabase; cleanup cancels work',async()=>{
 const source=fs.readFileSync(require.resolve('../src/context/AuthContext.tsx'),'utf8');
 const code=source.slice(source.indexOf('  useEffect(() => {'),source.indexOf('  const signOut='));
 let cleanup, listener, timer, calls=0, locked=false, unsubscribed=false;
 const scope={useEffect:fn=>cleanup=fn(),accountIdentity:{current:null},accountRequest:{current:0},selectAccount(){},refreshAccount:async()=>{assert.equal(locked,false,'Supabase auth lock must be released');calls++;},setLoading(){},setSession(){},console,
  setTimeout:fn=>{timer=fn;return 1;},clearTimeout:()=>{timer=null;},
  supabase:{auth:{onAuthStateChange:fn=>{listener=fn;return {data:{subscription:{unsubscribe:()=>{unsubscribed=true;}}}};}}}};
 vm.runInNewContext(stripTypeScriptTypes(code),scope);
 assert.equal(calls,1);locked=true;assert.equal(listener('TOKEN_REFRESHED',{}),undefined);assert.equal(calls,1);
 locked=false;timer();await Promise.resolve();assert.equal(calls,2);
 listener('SIGNED_IN',{});cleanup();assert.equal(timer,null);assert.equal(unsubscribed,true);
});

// Stable catalog identity takes precedence for the new original collection.
test('Sovereign Gate has its own player without rerouting the limousine or dragon', () => {
 assert.equal(resolveEntrance('entrance_sovereign_gate', 'Sovereign Gate'), 'sovereign_gate');
 assert.equal(resolveEntrance('entrance_royal_limo', 'Sovereign Limousine'), 'royal_limo');
 assert.equal(resolveEntrance('entrance_dragon_rider', 'Dragon Sovereign'), 'dragon_rider');
});
