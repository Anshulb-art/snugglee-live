const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const {create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const key=(game)=>`snugglee.gameMusic.v2.${game}`;
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
function runtime(options={}){
 const storage=new Map(options.values||[]), events={}, sources=[];
 const replacements=[],requests=[],invalidated=[];
 const useCosmeticPack=id=>{
  requests.push(id);
  const status=id?(options.packStatus||'ready'):'fallback';
  return {status,uris:status==='ready'?[`file:///cache/${id}.m4a`]:null,invalidate:()=>invalidated.push(id)};
 };
 const player={replace(source){replacements.push(source)},volume:0,loop:false,playing:false,play(){if(options.playError)throw Error('native');this.playing=true;},pause(){this.playing=false;},addListener(_,fn){events.audio=fn;return {remove(){delete events.audio}}}};
 const useAudioPlayer=(source)=>{sources.push(source);React.useEffect(()=>()=>{player.playing=false},[]);return player};
 const m={exports:{}};
 const req=(id)=>id==='react'?React:id==='react-native'?{AppState:{currentState:'active',addEventListener(_,fn){events.state=fn;return {remove(){delete events.state}}}}}:id==='expo-audio'?{useAudioPlayer}:id==='@react-native-async-storage/async-storage'?{getItem:options.getItem||((k)=>Promise.resolve(storage.get(k)||null)),setItem:options.setItem||((k,v)=>{storage.set(k,v);return Promise.resolve()})}:id==='../cosmetics/useCosmeticPack'?{useCosmeticPack}:require(id);
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/gaming/useGameMusic.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function('module','exports','require',code)(m,m.exports,req);
 let result,tree;
 function Probe(props){result=m.exports.useGameMusic(props.game,props.active,props.options);return null;}
 return {storage,player,events,sources,requests,replacements,invalidated,get music(){return result},async mount(props){await act(async()=>{tree=create(React.createElement(Probe,props))})},async update(props){await act(async()=>{tree.update(React.createElement(Probe,props))})},async close(){await act(()=>tree.unmount())}};
}
test('each game remembers its own choice and returning restores it',async()=>{
 const h=runtime();try{
  await h.mount({game:'chess',active:true}); assert.equal(h.music.enabled,false);
  await act(async()=>h.music.toggle()); assert.equal(h.player.playing,true); assert.equal(h.storage.get(key('chess')),'on');
  await h.update({game:'pool',active:true}); assert.equal(h.music.enabled,false);assert.equal(h.player.playing,false);
  await h.update({game:'chess',active:true});assert.equal(h.music.enabled,true);assert.equal(h.player.playing,true);
 }finally{await h.close()}
});
test('a late preference read cannot undo a quick user selection',async()=>{
 const read=deferred(),h=runtime({getItem:()=>read.promise});try{
  await h.mount({game:'pool',active:true});assert.equal(h.music.ready,false);
  await act(async()=>h.music.toggle());assert.equal(h.music.enabled,true);
  await act(async()=>read.resolve('off'));assert.equal(h.music.enabled,true);assert.equal(h.player.playing,true);
 }finally{await h.close()}
});
test('two rapid taps return to off and persist in order',async()=>{
 const first=deferred(),written=[];
 const h=runtime({setItem:async(k,v)=>{written.push(v);if(written.length===1)await first.promise;}});try{
  await h.mount({game:'chess',active:true});
  await act(async()=>{h.music.toggle();h.music.toggle()});
  assert.equal(h.music.enabled,false);assert.equal(h.player.playing,false);assert.deepEqual(written,['on']);
  await act(async()=>first.resolve());assert.deepEqual(written,['on','off']);
 }finally{await h.close()}
});
test('stale reads from a previous game cannot select the current game music',async()=>{
 const read=deferred();const h=runtime({getItem:(k)=>k===key('chess')?read.promise:Promise.resolve('off')});try{
  await h.mount({game:'chess',active:true});await h.update({game:'pool',active:true});
  await act(async()=>read.resolve('on'));assert.equal(h.music.enabled,false);assert.equal(h.player.playing,false);
 }finally{await h.close()}
});
test('music ducks for voice, pauses in background/closed table and leaves microphone alone',async()=>{
 const h=runtime({values:[[key('pool'),'on']]});try{
  await h.mount({game:'pool',active:true});assert.equal(h.player.volume,.12);assert.equal(h.player.playing,true);
  await h.update({game:'pool',active:true,options:{voiceActive:true}});assert.equal(h.player.volume,.048);assert.equal(h.player.playing,true);
  await act(()=>h.events.state('background'));assert.equal(h.player.playing,false);
  await act(()=>h.events.state('active'));assert.equal(h.player.playing,true);
  await h.update({game:'pool',active:false});assert.equal(h.player.playing,false);
 }finally{await h.close()}
 assert.equal(h.events.state,undefined);assert.equal(h.events.audio,undefined);assert.equal(h.player.playing,false);
});
test('native player failures are exposed without crashing the game',async()=>{
 const h=runtime({playError:true,values:[[key('chess'),'on']]});try{
  await h.mount({game:'chess',active:true});assert.match(h.music.error,/could not play/);
 }finally{await h.close()}
});
test('storage failures do not prevent music controls from working',async()=>{
 const h=runtime({getItem:async()=>{throw Error('read')},setItem:async()=>{throw Error('write')}});try{
  await h.mount({game:'chess',active:true});assert.equal(h.music.ready,true);
  await act(async()=>h.music.toggle());assert.equal(h.player.playing,true);assert.match(h.music.error,/could not be saved/);
 }finally{await h.close()}
});
test('native error events are surfaced and cleared after recovery',async()=>{
 const h=runtime({values:[[key('pool'),'on']]});try{
  await h.mount({game:'pool',active:true});await act(()=>h.events.audio({error:'decode error'}));assert.match(h.music.error,/could not play/);
  await act(()=>h.events.audio({error:null,playing:false}));assert.match(h.music.error,/could not play/);
  await act(()=>h.events.audio({error:null,playing:true}));assert.equal(h.music.error,null);
 }finally{await h.close()}
});
test('legacy preference survives upgrade but per-game setting takes precedence',async()=>{
 const h=runtime({values:[['snugglee.gameMusic.v1','on'],[key('pool'),'off']]});try{
  await h.mount({game:'chess',active:true});assert.equal(h.music.enabled,true);
  await h.update({game:'pool',active:true});assert.equal(h.music.enabled,false);
 }finally{await h.close()}
});

test('native decode failure reloads only the selected score on explicit retry',async()=>{
 const h=runtime();try{
  await h.mount({game:'ludo',active:true});
  await act(async()=>h.music.toggle());
  await act(()=>h.events.audio({error:'decoder failed',playing:false}));
  await act(async()=>h.music.toggle());assert.equal(h.music.enabled,false);
  await act(async()=>h.music.toggle());
  assert.equal(h.music.enabled,true);assert.equal(h.player.playing,true);
  assert.deepEqual(h.replacements,['file:///cache/music/ludo.m4a','file:///cache/music/ludo.m4a']);
  assert.deepEqual(h.invalidated,['music/ludo']);
 }finally{await h.close()}
});
test('successful playback status cannot hide an unsaved preference warning',async()=>{
 const h=runtime({setItem:async()=>{throw Error('storage')}});try{
  await h.mount({game:'ludo',active:true});await act(async()=>h.music.toggle());
  await act(()=>h.events.audio({error:null,playing:true}));
  assert.match(h.music.error,/could not be saved/);
 }finally{await h.close()}
});

test('the soundtrack is requested only after opt-in and only in the foreground at an active table', async()=>{
 const h=runtime();try{
  await h.mount({game:'ludo',active:false});
  await act(async()=>h.music.toggle());
  assert.equal(h.music.enabled,true);
  assert.ok(h.requests.every(id=>id===null));
  assert.deepEqual(h.replacements,[]);
  await h.update({game:'ludo',active:true});
  assert.equal(h.requests.at(-1),'music/ludo');
  assert.deepEqual(h.replacements,['file:///cache/music/ludo.m4a']);
  await h.update({game:'ludo',active:true,options:{voiceActive:true}});
  assert.equal(h.replacements.length,1);
  await act(()=>h.events.state('background'));
  assert.equal(h.requests.at(-1),null);
  assert.equal(h.player.playing,false);
  await act(()=>h.events.state('active'));
  assert.equal(h.requests.at(-1),'music/ludo');
  assert.equal(h.player.playing,true);
  await act(async()=>h.music.toggle());
  assert.equal(h.requests.at(-1),null);
  assert.equal(h.player.playing,false);
  assert.ok(h.sources.every(source=>source===null));
 }finally{await h.close()}
});

test('missing packs stay silent, preserve the saved choice and never play a stale track', async()=>{
 const opts={values:[[key('pool'),'on'],[key('chess'),'on']]};
 const h=runtime(opts);try{
  await h.mount({game:'pool',active:true});
  assert.equal(h.player.playing,true);
  opts.packStatus='loading';
  await h.update({game:'chess',active:true});
  assert.equal(h.requests.at(-1),'music/chess');
  assert.equal(h.music.error,null);
  assert.equal(h.player.playing,false);
  opts.packStatus='fallback';
  await h.update({game:'chess',active:true});
  assert.match(h.music.error,/unavailable/);
  assert.equal(h.storage.get(key('chess')),'on');
  assert.equal(h.player.playing,false);
  assert.deepEqual(h.replacements,['file:///cache/music/pool.m4a']);
  opts.packStatus='ready';
  await h.update({game:'chess',active:true});
  assert.equal(h.music.error,null);
  assert.equal(h.player.playing,true);
  assert.equal(h.replacements.at(-1),'file:///cache/music/chess.m4a');
  await h.update({game:null,active:true});
  assert.equal(h.requests.at(-1),null);
  assert.equal(h.player.playing,false);
 }finally{await h.close()}
});

test('all game and room-activity scores are complete hash-verified downloads outside the bundle',()=>{
 const { createHash }=require('node:crypto');
 const folder=path.join(__dirname,'../assets/game-music');
 const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
 const source=fs.readFileSync(path.join(__dirname,'../src/gaming/useGameMusic.ts'),'utf8');
 assert.doesNotMatch(source,/require\(.*game-music/);
 const packs=require('../src/cosmetics/packs.json');
 const references=Object.keys(packs).filter(id=>id.startsWith('music/')).map(id=>id.slice(6)).sort();
 assert.deepEqual(references,Object.keys(manifest.tracks).sort());
 assert.equal(references.length,27);
 const hashes=new Set();
 for(const name of references){
  const track=fs.readFileSync(path.join(folder,name+'.m4a')),spec=manifest.tracks[name];
  assert.ok(track.length>100_000,`${name} is incomplete`);
  assert.equal(track.length,spec.bytes,`${name} byte count`);
  assert.equal(track.subarray(4,8).toString(),'ftyp',`${name} AAC container`);
  const digest=createHash('sha256').update(track).digest('hex');
  const files=packs['music/'+name].files;
  assert.equal(files.length,1);
  assert.equal(files[0].path,'game-music/'+name+'.m4a');
  assert.equal(files[0].bytes,track.length);
  assert.equal(files[0].sha256,digest);
  assert.equal(digest,spec.sha256,`${name} checksum`);
  assert.ok(!hashes.has(digest),`${name} duplicates another track`);hashes.add(digest);
  assert.equal(spec.channels,2);assert.equal(spec.sampleRate,44100);
  assert.ok(Math.abs(spec.durationSeconds-64*60/spec.bpm)<.001,`${name} full sixteen-bar loop`);
 }
});
