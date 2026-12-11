const {test}=require('node:test'),assert=require('node:assert/strict');
const {createRoomSessionController}=require('../src/services/roomSessionController');
function harness(request){let id=0,now=1000;const states=[],calls=[];const session=createRoomSessionController({request:async(action,payload)=>{calls.push({action,payload});return request(action,payload);},newId:()=>String(++id),onState:s=>states.push(s),now:()=>now});return{session,states,calls,setNow:n=>now=n};}
test('room lifecycle serializes joins and closes a join that finishes after unmount',async()=>{
 let complete;const h=harness(action=>action==='join'?new Promise(resolve=>complete=resolve):Promise.resolve({ok:true}));
 const a=h.session.ensureJoined(),b=h.session.ensureJoined();assert.equal(h.calls.length,1);
 h.session.dispose();complete({ok:true});await Promise.all([a,b]);
 assert.deepEqual(h.calls.map(x=>x.action),['join','leave']);assert.equal(h.session.admitted,false);
});
test('private entry denial is not retried by polling; explicit password retry is admitted',async()=>{
 const h=harness(async(action,p)=>({ok:p.password==='valid',code:'access',error:'Password needed'}));
 await h.session.ensureJoined();await h.session.ensureJoined();assert.equal(h.calls.length,1);
 assert.equal(await h.session.retry('valid'),true);assert.equal(h.session.admitted,true);
});
test('expired lease reconnects with a new visit; removal never silently rejoins',async()=>{
 let code='expired';const h=harness(async action=>action==='heartbeat'?{ok:false,code,error:'Session ended'}:{ok:true});
 await h.session.ensureJoined();await h.session.heartbeat();
 assert.deepEqual(h.calls.map(x=>x.action),['join','heartbeat','join']);assert.notEqual(h.calls[0].payload.visitId,h.calls[2].payload.visitId);
 code='removed';await h.session.heartbeat();await h.session.ensureJoined();
 assert.equal(h.session.admitted,false);assert.equal(h.calls.filter(c=>c.action==='join').length,2);
});
test('the published visit ID stays stable through heartbeats and changes only for a fresh visit',async()=>{
 let code;const h=harness(async action=>action==='heartbeat'&&code?{ok:false,code}:{ok:true});
 await h.session.ensureJoined();assert.equal(h.states.at(-1).visitId,'1');
 await h.session.heartbeat();assert.equal(h.states.at(-1).visitId,'1');
 code='expired';await h.session.heartbeat();assert.equal(h.states.at(-1).visitId,'2');
 assert.equal(h.states.at(-1).admitted,true);
});
test('network outage stops presenting the session as admitted after its lease expires',async()=>{
 const h=harness(async action=>{if(action==='heartbeat')throw Error('Offline');return{ok:true};});
 await h.session.ensureJoined();h.setNow(40000);await h.session.heartbeat();assert.equal(h.session.admitted,true);
 h.setNow(92000);await h.session.heartbeat();assert.equal(h.session.admitted,false);
});
test('network recovery probes the existing visit and never rejoins a kicked account',async()=>{
 let mode='offline';const h=harness(async action=>{if(action==='heartbeat'){if(mode==='offline')throw Error('Offline');return{ok:false,code:'removed'};}return{ok:true};});
 await h.session.ensureJoined();h.setNow(92000);await h.session.heartbeat();assert.equal(h.session.admitted,false);
 mode='removed';await h.session.heartbeat();await h.session.heartbeat();await h.session.ensureJoined();
 assert.equal(h.calls.filter(x=>x.action==='join').length,1);assert.equal(h.states.at(-1).code,'removed');
});
test('24 hours of simulated heartbeats keep one stable visit and dispose once',async()=>{
 const h=harness(async()=>({ok:true}));await h.session.ensureJoined();
 for(let second=5;second<=86400;second+=5){h.setNow(1000+second*1000);await h.session.heartbeat();}
 assert.equal(h.calls.filter(x=>x.action==='join').length,1);
 assert.equal(h.calls.filter(x=>x.action==='heartbeat').length,17280);
 assert.equal(new Set(h.calls.map(x=>x.payload.visitId)).size,1);
 h.session.dispose();h.session.dispose();await h.session.heartbeat();
 assert.equal(h.calls.filter(x=>x.action==='leave').length,1);assert.equal(h.session.admitted,false);
});
test('missing server function preserves its code and never admits or requests a password automatically',async()=>{
 const h=harness(async()=>{throw Object.assign(Error('Rooms unavailable'),{code:'server_update'});});
 assert.equal(await h.session.ensureJoined(),false);
 assert.equal(h.states.at(-1).code,'server_update');
 assert.equal(h.session.admitted,false);
 await h.session.ensureJoined();assert.equal(h.calls.length,1);
 await h.session.retry();assert.equal(h.calls.length,2);assert.equal(h.calls[1].payload.password,'');
});
