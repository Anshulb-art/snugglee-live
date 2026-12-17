const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const {initialState,transition,projectMatch}=require('./game-engine-loader.cjs');
const {randomUUID}=require('node:crypto');
const ids=Array.from({length:6},(_,i)=>`15000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
async function setup(t){
 const db=await makeDatabase();t.after(()=>db.close());
 if(!process.env.SNUGGLEE_TEST_DATABASE_URL)await db.exec(`create schema extensions;create function extensions.gen_salt(text,integer) returns text language sql as $$select 'test-salt'::text$$;create function extensions.crypt(text,text) returns text language sql as $$select 'hash'::text$$;`);
 for(const f of ['0005_profile_level_progress_details.sql','20260918200411_room_share_links.sql','20260918201612_live_room_control_system.sql','20260918161603_multiplayer_game_hub.sql','20260918170527_expanded_game_catalog.sql','20260920221454_global_game_matchmaking.sql'])await db.exec(fs.readFileSync(__dirname+'/../supabase/migrations/'+f,'utf8'));
 for(const [i,id] of ids.entries()){await db.query('insert into auth.users(id)values($1)',[id]);await db.query('insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)',[id,150001+i,'GlobalPlayer'+i]);await db.query('insert into public.wallets(user_id,coins,crystals)values($1,100,20)',[id]);}
 return db;
}
async function service(db,fn){await db.exec('set role service_role');try{return await fn();}finally{await db.exec('reset role');}}
const call=async(db,name,args)=>service(db,async()=> (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) result`,args)).rows[0].result);
const matchmake=(db,user,op,body={})=>call(db,'game_matchmake',[user,op,body.requestId|| (op==='status'?null:randomUUID()),body.ticketId||null,body.game||null,body.currency||null,body.price??null,op==='join'?initialState(body.game):null]);
const join=(db,user,game='tictactoe',currency='free',requestId=randomUUID())=>matchmake(db,user,'join',{game,currency,price:currency==='coins'?10:currency==='crystals'?1:0,requestId});
const load=(db,user,id,request=null)=>call(db,'game_global_load',[id,user,request]);
const wallet=async(db)=>(await db.query('select coins,crystals from public.wallets order by user_id')).rows;
async function commit(db,user,old,action,more={},request=randomUUID()){
 const next=transition(old,{id:user,name:'Player'},false,old.id,{action,matchId:old.id,version:old.version,...more},{paid_enabled:true,coin_entry:10,crystal_entry:1});
 return call(db,'game_global_commit',[old.id,user,request,old.version,action,next]);
}
test('Global matchmaking: actual opponents, no room required, exact reconnect, hidden state and client isolation',{timeout:60000},async t=>{
 const db=await setup(t),a=await join(db,ids[0],'chess'),request=randomUUID();
 assert.equal(a.queue.status,'waiting');assert.equal(a.match,null);
 const b=await join(db,ids[1],'chess','free',request);assert.equal(b.queue.status,'matched');assert.equal(b.match.status,'running');assert.equal(b.match.scope,'global');assert.equal(b.match.room_id,null);assert.equal(b.match.players.length,2);
 assert.equal((await join(db,ids[1],'chess','free',request)).match.id,b.match.id);
 const resumed=await matchmake(db,ids[0],'status');assert.equal(resumed.match.id,b.match.id);
 assert.equal((await db.query('select count(*)::int n from public.rooms')).rows[0].n,0);
 await assert.rejects(()=>load(db,ids[2],b.match.id),/not available/);
 for(const sql of ['select * from private.game_match_queue',`select public.game_global_load('${b.match.id}','${ids[0]}')`,`select public.game_matchmake('${ids[0]}','status')`])await asUser(db,ids[0],()=>assert.rejects(()=>db.query(sql),/permission denied/));
 const moved=await commit(db,ids[0],b.match,'move',{move:{from:'e2',to:'e4'}});assert.equal(moved.version,2);
 await assert.rejects(()=>commit(db,ids[1],b.match,'move',{move:{from:'e7',to:'e5'}}),/not your turn|Game updated/);
 assert.equal((await load(db,ids[1],moved.id)).match.version,2);
});
test('Global matchmaking: idempotent paid capture, waiting cancellation, insufficient funds and expiry refunds',{timeout:60000},async t=>{
 const db=await setup(t),before=await wallet(db);
 const waiting=await join(db,ids[0],'chess','coins');assert.deepEqual(await wallet(db),before);
 await matchmake(db,ids[0],'cancel',{ticketId:waiting.queue.ticketId});
 await matchmake(db,ids[0],'cancel',{ticketId:waiting.queue.ticketId});assert.deepEqual(await wallet(db),before);
 assert.equal((await join(db,ids[0],'chess','coins',waiting.queue.ticketId)).queue.status,'cancelled');
 await join(db,ids[0],'chess','coins');
 await db.query('update public.wallets set coins=0 where user_id=$1',[ids[0]]);
 const notCharged=await join(db,ids[1],'chess','coins');assert.equal(notCharged.match,null);assert.equal((await wallet(db))[1].coins,100);
 await db.query('update public.wallets set coins=100 where user_id=$1',[ids[0]]);
 const r=randomUUID(),matched=await join(db,ids[0],'chess','coins',r);await join(db,ids[0],'chess','coins',r);
 assert.equal(matched.match.status,'running');assert.deepEqual((await wallet(db)).slice(0,2).map(x=>x.coins),[90,90]);
 assert.equal((await db.query("select count(*)::int n from public.wallet_ledger where reason='game_entry'")).rows[0].n,2);
 await db.query("update private.game_match_presence set last_seen_at=now()-interval '3 minutes' where user_id=$1",[ids[1]]);
 await call(db,'game_hub_sweep',[]);await call(db,'game_hub_sweep',[]);
 assert.deepEqual(await wallet(db),before);assert.equal((await load(db,ids[0],matched.match.id)).match.status,'cancelled');
 assert.equal((await db.query("select count(*)::int n from public.wallet_ledger where reason='game_entry_refund'")).rows[0].n,2);
});
test('Global matchmaking: mode separation, four-player matching, stale queue and server price consent',{timeout:60000},async t=>{
 const db=await setup(t);await join(db,ids[0],'jackaroo','crystals');await join(db,ids[1],'jackaroo','crystals');
 await join(db,ids[2],'jackaroo','free');const last=await join(db,ids[3],'jackaroo','crystals');assert.equal(last.match,null);
 await matchmake(db,ids[2],'cancel',{ticketId:(await matchmake(db,ids[2],'status')).queue.ticketId});
 const g=(await join(db,ids[2],'jackaroo','crystals')).match;assert.equal(g.players.length,4);
 for(const uid of ids.slice(0,4)){const p=projectMatch(g,uid);assert.equal(p.state.hand.length,4);assert.equal(p.state.hands,undefined);assert.equal(p.state.deck,undefined);}
 assert.deepEqual((await wallet(db)).slice(0,4).map(x=>x.crystals),[19,19,19,19]);
 const q=await join(db,ids[4],'pool');await db.query("update private.game_match_queue set expires_at=now()-interval '1 second' where user_id=$1",[ids[4]]);
 const other=await join(db,ids[5],'pool');assert.equal(other.match,null);assert.equal((await matchmake(db,ids[4],'status')).queue.status,'expired');
 await assert.rejects(()=>matchmake(db,ids[4],'join',{game:'chess',currency:'coins',price:999}),/price changed/);
 await db.exec('update private.game_hub_settings set paid_enabled=false');await assert.rejects(()=>join(db,ids[4],'chess','coins'),/not enabled/);
});
test('Global matchmaking: blocks, suspensions, chat restriction, voice consent and chat idempotence',{timeout:60000},async t=>{
 const db=await setup(t);await db.query('insert into public.user_blocks(blocker_id,blocked_id)values($1,$2)',[ids[0],ids[1]]);
 await join(db,ids[0]);const blocked=await join(db,ids[1]);assert.equal(blocked.match,null);
 const third=await join(db,ids[2]);assert.equal(third.match.players.some(x=>x.id===ids[1]),false);
 const g=third.match,request=randomUUID();
 const chat=()=>call(db,'game_global_chat',[g.id,ids[0],request,'hello there']);assert.equal((await chat()).length,1);assert.equal((await chat()).length,1);
 await assert.rejects(()=>call(db,'game_global_chat',[g.id,ids[3],randomUUID(),'intrude']),/not available/);
 const restriction=async(scope,user)=>db.query("insert into private.live_restrictions(target_user_id,moderator_id,scope,reason,expires_at)values($1,$2,$3,'test',now()+interval '1 hour')",[user,ids[4],scope]);
 await restriction('GLOBAL_CHAT',ids[0]);await assert.rejects(()=>call(db,'game_global_chat',[g.id,ids[0],randomUUID(),'muted']),/chat access/);
 await restriction('GLOBAL_MIC',ids[0]);const voice=await call(db,'game_global_voice_state',[g.id,ids[0]]);assert.equal(voice.canPublish,false);assert.equal(voice.uid,150001);
 await restriction('GLOBAL_ACCOUNT',ids[3]);await assert.rejects(()=>join(db,ids[3]),/restricted/);
 await db.query("update private.live_restrictions set expires_at=now()-interval '1 second' where target_user_id=$1",[ids[3]]);assert.equal((await join(db,ids[3])).queue.status,'matched');
});
test('Global matchmaking: same request race is one ticket and stale commits cannot overwrite',{timeout:60000},async t=>{
 const db=await setup(t),request=randomUUID();
 // PGlite serializes requests. Native PostgreSQL runs the separate-connection
 // lock gate below; this gate still validates retry and CAS transaction effects.
 const a=await join(db,ids[0],'tictactoe','coins',request);await join(db,ids[0],'tictactoe','coins',request);
 const b=await join(db,ids[1],'tictactoe','coins');
 assert.equal((await db.query('select count(*)::int n from private.game_match_queue where user_id=$1',[ids[0]])).rows[0].n,1);
 const moveReq=randomUUID(),next=await commit(db,ids[0],b.match,'move',{move:{cell:0}},moveReq);
 assert.equal((await commit(db,ids[0],b.match,'move',{move:{cell:0}},moveReq)).version,next.version);
 await assert.rejects(()=>call(db,'game_global_commit',[b.match.id,ids[0],randomUUID(),b.match.version,'move',b.match]),/Game updated/);
 const cancelled=await matchmake(db,ids[0],'cancel',{ticketId:a.queue.ticketId});assert.equal(cancelled.queue.status,'matched','matched cancellation race cannot silently discard a running table');
});
test('Global matchmaking: real Edge handler to database starts a game, plays to result and sends private table chat',{timeout:60000},async t=>{
 const db=await setup(t),ts=require('typescript'),engine=require('./game-engine-loader.cjs');let handler;
 const http={headers:{},json:(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}}),readBody:r=>r.json(),requestUser:async r=>{
  const id=r.headers.get('x-test-user');return {user:{id},client:{from:()=>({select:()=>({eq:()=>({single:async()=>({data:{display_name:'HTTPPlayer'}})})})})}};
 },serviceClient:()=>({rpc:async(name,args)=>{try{return{data:await service(db,async()=> (await db.query(`select public.${name}(${Object.keys(args).map((key,i)=>key+' => $'+(i+1)).join(',')}) result`,Object.values(args))).rows[0].result),error:null};}catch(e){return{data:null,error:{message:e.message}};}}})};
 const code=ts.transpileModule(fs.readFileSync('supabase/functions/game-hub/index.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports','Deno',code)(id=>id.endsWith('http.ts')?http:engine,{}, {serve:fn=>handler=fn});
 const request=async(user,body)=>{const response=await handler(new Request('https://example.invalid/game-hub',{method:'POST',headers:{'x-test-user':user},body:JSON.stringify(body)}));const value=await response.json();assert.equal(response.status,200,JSON.stringify(value));return value;};
 const queueBody={action:'matchmake',operation:'join',game:'tictactoe',currency:'free',price:0};
 assert.equal((await request(ids[0],{...queueBody,requestId:randomUUID()})).queue.status,'waiting');
 let g=(await request(ids[1],{...queueBody,requestId:randomUUID(),state:{winners:[1]}})).match;
 assert.equal(g.state.result,null,'client supplied game state is ignored');
 const messages=await request(ids[0],{action:'chat',matchId:g.id,requestId:randomUUID(),text:'Ready to play?'});assert.equal(messages.messages[0].body,'Ready to play?');
 for(const [uid,cell] of [[ids[0],0],[ids[1],3],[ids[0],1],[ids[1],4],[ids[0],2]])g=(await request(uid,{action:'move',matchId:g.id,version:g.version,requestId:randomUUID(),move:{cell}})).match;
 assert.equal(g.status,'finished');assert.deepEqual(g.state.winners,[0]);
 const finished=await request(ids[1],{action:'get',matchId:g.id});assert.equal(finished.messages.length,1);assert.equal(finished.match.status,'finished');
});
test('Global matchmaking: account deletion refunds global survivors and prevents stale-ticket resurrection',{timeout:60000},async t=>{
 const db=await setup(t),request=randomUUID();await join(db,ids[0],'pool','coins',request);const g=(await join(db,ids[1],'pool','coins')).match;
 await assert.rejects(()=>join(db,ids[0],'chess','coins',request),/Invalid request/);
 await db.query('delete from public.profiles where id=$1',[ids[1]]);
 assert.equal((await db.query('select coins from public.wallets where user_id=$1',[ids[0]])).rows[0].coins,100);
 const saved=(await load(db,ids[0],g.id)).match;assert.equal(saved.status,'cancelled');assert.equal(JSON.stringify(saved.players).includes(ids[1]),false);
});
test('Global matchmaking: native PostgreSQL concurrent joins create one table and charge each account once',{timeout:60000,skip:!process.env.SNUGGLEE_TEST_DATABASE_URL},async t=>{
 const db=await setup(t),{Client}=require('pg'),url=new URL(process.env.SNUGGLEE_TEST_DATABASE_URL);
 url.pathname='/'+(await db.query('select current_database() name')).rows[0].name;
 // Release all workers before the harness drops this isolated database.
 const clients=ids.slice(0,4).map(()=>new Client({connectionString:url.toString()}));
 try {
  await Promise.all(clients.map(async c=>{await c.connect();await c.query('set role service_role');}));
  const requests=ids.slice(0,4).map(()=>randomUUID()),state=initialState('jackaroo');
  const run=(i)=>clients[i].query('select public.game_matchmake($1,$2,$3,null,$4,$5,$6,$7) result',[ids[i],'join',requests[i],'jackaroo','coins',10,state]);
  await Promise.all([0,1,2,3].map(run));await Promise.all([0,1,2,3].map(run));
  assert.equal((await db.query("select count(*)::int n from private.game_hub_matches where scope='global'")).rows[0].n,1);
  assert.equal((await db.query("select count(*)::int n from private.game_match_queue where status='matched'")).rows[0].n,4);
  assert.equal((await db.query("select count(*)::int n from public.wallet_ledger where reason='game_entry'")).rows[0].n,4);
  assert.deepEqual((await wallet(db)).slice(0,4).map(x=>x.coins),[90,90,90,90]);
  const matchId=(await db.query("select id from private.game_hub_matches where scope='global'")).rows[0].id;
  await db.query("update private.game_match_presence set last_seen_at=now()-interval '3 minutes' where match_id=$1",[matchId]);
  await Promise.all(clients.map(c=>c.query('select public.game_hub_sweep()')));
  assert.equal((await db.query("select count(*)::int n from public.wallet_ledger where reason='game_entry_refund'")).rows[0].n,4);
  assert.deepEqual((await wallet(db)).slice(0,4).map(x=>x.coins),[100,100,100,100]);
 } finally {
  await Promise.all(clients.map(c=>c.end()));
 }
});
test('Global matchmaking: queued price changes expire consent; closing a room leaves global tables alive',{timeout:60000},async t=>{
 const db=await setup(t);await join(db,ids[0],'chess','coins');await db.exec('update private.game_hub_settings set coin_entry=20');
 assert.equal((await matchmake(db,ids[0],'status')).queue.status,'expired');assert.equal((await wallet(db))[0].coins,100);
 const a=await join(db,ids[0]);const g=(await join(db,ids[1])).match;const room=randomUUID();
 await db.query("insert into public.rooms(id,created_by,name,is_live)values($1,$2,'Room',true)",[room,ids[0]]);
 await db.query('update public.rooms set is_live=false where id=$1',[room]);assert.equal((await load(db,ids[0],g.id)).match.status,'running');
 await assert.rejects(()=>call(db,'game_hub_load',[room,ids[0],null]),/Join a live room/);
 assert.equal((await call(db,'game_global_chat',[g.id,ids[0]])).length,0);
});
test('Global matchmaking: a blocked older queue cannot starve mutually eligible newer players',{timeout:60000},async t=>{
 const db=await setup(t);
 for(const uid of [ids[1],ids[2]])await db.query('insert into public.user_blocks(blocker_id,blocked_id)values($1,$2)',[ids[0],uid]);
 await join(db,ids[0]);await join(db,ids[1]);const c=await join(db,ids[2]);
 assert.equal(c.match.status,'running');assert.deepEqual(c.match.players.map(p=>p.id),[ids[1],ids[2]]);
 assert.equal((await matchmake(db,ids[0],'status')).queue.status,'waiting');
});
