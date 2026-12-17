const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const {create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
const settings={paid_enabled:true,coin_entry:39,crystal_entry:4};
const empty=()=>({queue:null,match:null,settings});
const waiting=(game='chess',currency='free')=>({queue:{ticketId:'ticket-1',status:'waiting',game,currency,price:currency==='free'?0:currency==='coins'?39:4,playersFound:1,playersNeeded:2,expiresAt:new Date(Date.now()+120000).toISOString()},match:null,settings});
const matched=(game='chess')=>({queue:{...waiting(game).queue,status:'matched',playersFound:2},match:{id:'exact-table-42',game_key:game,status:'running',players:[{id:'me',name:'Me'},{id:'them',name:'Player'}],state:{}},settings});
const flatten=(node)=>typeof node==='string'?node:Array.isArray(node)?node.map(flatten).join(''):node?.children?flatten(node.children):'';
function harness(handler,options={}){
 let props={game:options.game||'chess',onClose:()=>calls.closed++,onRoomPlay:()=>calls.room++,onMatched:(game)=>calls.matched.push(game)},tree,timerId=0;
 const timers=new Map(),cache=new Map(),requests=[],calls={closed:0,room:0,matched:[],wallet:0};
 const appState={currentState:'active'};
 function load(file){
  if(cache.has(file))return cache.get(file).exports;
  const m={exports:{}};cache.set(file,m);
  const req=(id)=>{
   if(id.endsWith('/theme/appearance'))return require('./appearance-fixture.cjs');
   if(id==='react')return React;
   if(id==='react-native')return {ActivityIndicator:'Spinner',AppState:appState,Modal:({visible,children})=>visible?React.createElement('Modal',null,children):null,Pressable:'Button',ScrollView:'Scroll',StyleSheet:{create:x=>x},Text:'Text',View:'View'};
   if(id==='react-native-safe-area-context')return {useSafeAreaInsets:()=>({top:20,bottom:10})};
   if(id==='lucide-react-native')return new Proxy({},{get:(_,key)=>String(key)});
   if(id==='expo-crypto')return {randomUUID:()=>`request-${requests.length+1}`};
   if(id.endsWith('/services/supabase'))return {supabase:{functions:{invoke:async(name,request)=>{requests.push({name,...request.body});return {data:await handler(request.body,requests.length),error:null}}}}};
   if(id.endsWith('/context/AuthContext'))return {useAuth:()=>({wallet:options.wallet||{coins:100,crystals:7},session:{user:{id:'me'}},refreshAccount:async()=>calls.wallet++})};
   if(id.endsWith('/components/SnuggleeCoin'))return {SnuggleeCoin:'Coin'};
   if(id==='./GameArtwork')return {GameArtwork:'GameArtwork'};
   if(id==='./BoardGameHub')return {BoardGameHub:'BoardGameHub'};
   if(id==='./catalog')return load(path.join(__dirname,'../src/gaming/catalog.ts'));
   if(id.startsWith('.')){const resolved=path.resolve(path.dirname(file),id);for(const ext of ['.ts','.tsx','.js'])if(fs.existsSync(resolved+ext))return load(resolved+ext);}
   return require(id);
  };
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  new Function('module','exports','require','setTimeout','clearTimeout',code)(m,m.exports,req,fn=>{const id=++timerId;timers.set(id,fn);return id},id=>timers.delete(id));
  return m.exports;
 }
 const {GameLobby}=load(path.join(__dirname,'../src/gaming/GameLobby.tsx'));
 const api={requests,calls,appState,get root(){return tree.root},get text(){return flatten(tree.toJSON())},get boards(){return tree.root.findAllByType('BoardGameHub')},async mount(){await act(async()=>{tree=create(React.createElement(GameLobby,props))})},async update(next){props={...props,...next};await act(async()=>tree.update(React.createElement(GameLobby,props)))},async close(){await act(()=>tree.unmount())},button(label){const found=tree.root.findAllByType('Button').find(x=>x.props.accessibilityLabel===label||flatten(x)===label);assert.ok(found,`No button: ${label}; rendered ${api.text}`);return found},async press(label){const button=api.button(label);assert.notEqual(button.props.disabled,true,`${label} disabled`);await act(async()=>{button.props.onPress();await Promise.resolve()})},async tick(){const entry=timers.entries().next().value;assert.ok(entry,'No polling timer');timers.delete(entry[0]);await act(async()=>{entry[1]();await Promise.resolve()})}};
 return api;
}

test('random match progresses from status to waiting to exact playable table',async()=>{
 let stage=0;const h=harness(async body=>body.operation==='join'?(stage=1,waiting()):stage===0?empty():matched());
 try{await h.mount();assert.equal(h.boards.length,0);await h.press('Find a random match');assert.match(h.text,/Finding your table/);assert.match(h.text,/1 of 2 players ready/);await h.tick();assert.equal(h.boards.length,1);assert.equal(h.boards[0].props.matchId,'exact-table-42');assert.equal(h.boards[0].props.initialGame,'chess');assert.equal(h.boards[0].props.visible,true);assert.deepEqual(h.calls.matched,['chess']);assert.equal(h.requests.find(x=>x.operation==='join').currency,'free');assert.equal(h.requests.find(x=>x.operation==='join').price,0)}finally{await h.close()}
});
test('server prices and crystal entry choice are sent to matchmaking',async()=>{
 const h=harness(async body=>body.operation==='join'?waiting('chess','crystals'):empty());try{await h.mount();assert.match(h.text,/39 entry/);assert.match(h.text,/4 entry/);const crystal=h.root.findAllByType('Button').find(x=>x.props.accessibilityRole==='radio'&&flatten(x).startsWith('Crystals'));await act(()=>crystal.props.onPress());assert.match(h.text,/Entry: 4 crystals/);await h.press('Find a random match');const join=h.requests.find(x=>x.operation==='join');assert.equal(join.price,4);assert.equal(join.currency,'crystals');assert.equal(join.game,'chess');assert.ok(join.requestId)}finally{await h.close()}
});
test('unavailable paid mode and insufficient balance never enqueue a paid table',async()=>{
 for(const [paid,wallet,note]of[[false,{coins:100,crystals:7},/currently unavailable/],[true,{coins:2,crystals:1},/You need 39 coins/]]){
  const h=harness(async()=>({...empty(),settings:{...settings,paid_enabled:paid}}),{wallet});try{await h.mount();const coin=h.root.findAllByType('Button').find(x=>x.props.accessibilityRole==='radio'&&flatten(x).startsWith('Coins'));await act(()=>coin.props.onPress());assert.match(h.text,note);const button=h.button('Find a random match');assert.equal(button.props.disabled,true);await act(async()=>button.props.onPress());assert.equal(h.requests.filter(x=>x.operation==='join').length,0)}finally{await h.close()}
 }
});
test('cancellation racing with a match opens the assigned table without closing it',async()=>{
 const h=harness(async body=>body.operation==='cancel'?matched():waiting());try{await h.mount();await h.press('Cancel matchmaking and close');assert.equal(h.calls.closed,0);assert.equal(h.boards[0].props.matchId,'exact-table-42');assert.deepEqual(h.calls.matched,['chess']);assert.equal(h.requests.find(x=>x.operation==='cancel').ticketId,'ticket-1')}finally{await h.close()}
});
test('confirmed cancellation closes the lobby once without inventing a match',async()=>{
 const h=harness(async body=>body.operation==='cancel'?{...waiting(),queue:{...waiting().queue,status:'cancelled'}}:waiting());try{await h.mount();await h.press('Cancel search');assert.equal(h.calls.closed,1);assert.equal(h.boards.length,0)}finally{await h.close()}
});
test('an older in-flight status cannot replace a newer matched join response',async()=>{
 const status=deferred();let reads=0;const h=harness(async body=>body.operation==='join'?matched():++reads===1?empty():status.promise);try{await h.mount();await h.tick();await h.press('Find a random match');assert.equal(h.boards.length,1);await act(async()=>status.resolve(empty()));assert.equal(h.boards.length,1,'The exact matched table must survive a stale poll');assert.equal(h.boards[0].props.matchId,'exact-table-42')}finally{await h.close()}
});
test('switching games discards a stale status from the previous lobby',async()=>{
 const first=deferred();let reads=0;const h=harness(async()=>++reads===1?first.promise:empty());try{await h.mount();await h.update({game:'pool'});await act(async()=>first.resolve(waiting()));assert.match(h.text,/8-Ball Pool/);assert.doesNotMatch(h.text,/Finding your table/);assert.equal(h.boards.length,0)}finally{await h.close()}
});
test('returning from a table does not auto-reopen it on the next status poll',async()=>{
 const h=harness(async()=>matched());try{await h.mount();assert.equal(h.boards.length,1);await act(async()=>h.boards[0].props.onClose());assert.equal(h.boards.length,0);assert.match(h.text,/Return to match/);await h.tick();assert.equal(h.boards.length,0,'Polling must respect the user returning to the lobby');await h.press('Return to match');assert.equal(h.boards.length,1)}finally{await h.close()}
});
test('a stale cancellation must not close a newly selected game',async()=>{
 const cancel=deferred();let reads=0;const h=harness(async body=>body.operation==='cancel'?cancel.promise:++reads===1?waiting():empty());try{await h.mount();await h.press('Cancel search');await h.update({game:'pool'});await act(async()=>cancel.resolve({...waiting(),queue:{...waiting().queue,status:'cancelled'}}));assert.equal(h.calls.closed,0,'Cancellation from the old lobby must not close the new one');assert.match(h.text,/8-Ball Pool/)}finally{await h.close()}
});
test('join failures show the server message and leave the lobby actionable',async()=>{
 const h=harness(async body=>body.operation==='join'?{error:'Your game access is temporarily restricted.'}:empty());try{await h.mount();await h.press('Find a random match');assert.match(h.text,/Your game access is temporarily restricted/);assert.equal(h.boards.length,0);assert.equal(h.button('Find a random match').props.disabled,false)}finally{await h.close()}
});
test('a failed old join does not attach an error to a newly selected game',async()=>{
 const join=deferred();const h=harness(async body=>body.operation==='join'?join.promise:empty());try{await h.mount();await h.press('Find a random match');await h.update({game:'pool'});await act(async()=>join.resolve({error:'Old table payment was unavailable'}));assert.doesNotMatch(h.text,/Old table payment/);assert.match(h.text,/8-Ball Pool/)}finally{await h.close()}
});
test('repeated matched polls notify the parent only once',async()=>{
 const h=harness(async()=>matched('pool'),{game:'pool'});try{await h.mount();await h.tick();await h.tick();assert.deepEqual(h.calls.matched,['pool']);assert.equal(h.boards[0].props.initialGame,'pool')}finally{await h.close()}
});

test('a pending queue displays its server game and fee even after opening another title', async()=>{
 const h=harness(async()=>waiting('pool','coins'),{game:'chess'});
 try {
  await h.mount();
  assert.match(h.text,/8-Ball Pool/);
  assert.match(h.text,/39 coins per player/);
  assert.doesNotMatch(h.text,/Chess/);
  assert.equal(h.requests.length,1);
 } finally {await h.close()}
});
