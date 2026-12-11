const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const HOST='13000000-0000-4000-8000-000000000001',A='13000000-0000-4000-8000-000000000002';
test('event scheduling: host permissions, versions, reminder deduplication, edits and cancellation',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 for(const[id,num]of[[HOST,100031],[A,100032]]){
  await db.query('insert into auth.users(id)values($1)',[id]);await db.query('insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)',[id,num,'event'+num]);
 }
 const call=(u,a,p)=>asUser(db,u,async()=>(await db.query('select public.event_action($1,$2) result',[a,p])).rows[0].result);
 const payload={id:randomUUID(),version:0,title:'Community night',description:'Conversation',startsAt:new Date(Date.now()+600000).toISOString(),endsAt:new Date(Date.now()+4200000).toISOString(),language:'en'};
 const event=await call(HOST,'save',payload);assert.equal(event.version,1);
 assert.equal((await call(HOST,'save',payload)).id,event.id);
 await assert.rejects(()=>call(A,'save',{...payload,version:1,title:'Hijacked'}),/Only the event host/);
 await asUser(db,A,()=>assert.rejects(()=>db.query('update public.scheduled_events set promoted=true where id=$1',[event.id]),/permission denied/));
 await assert.rejects(()=>call(HOST,'save',{...payload,id:randomUUID(),endsAt:payload.startsAt}),/end must be after/);
 await call(A,'remind',{id:event.id,enabled:true});await call(A,'remind',{id:event.id,enabled:true});
 const deliver=async()=>(await db.query('select public.deliver_event_reminders() result')).rows[0].result;
 assert.equal((await deliver()).notificationsCreated,1);assert.equal((await deliver()).notificationsCreated,0);
 await asUser(db,A,()=>assert.rejects(()=>db.query('select public.deliver_event_reminders()'),/permission denied/));
 const changed=await call(HOST,'save',{...payload,version:1,title:'Updated community night'});assert.equal(changed.version,2);
 await assert.rejects(()=>call(HOST,'save',{...payload,version:1}),/Event changed/);
 assert.equal((await db.query("select count(*) n from public.notifications where user_id=$1 and type='event_update'",[A])).rows[0].n,1);
 assert.equal((await deliver()).notificationsCreated,1);
 await call(A,'remind',{id:event.id,enabled:false});await call(A,'remind',{id:event.id,enabled:true});assert.equal((await deliver()).notificationsCreated,0);
 await call(HOST,'cancel',{id:event.id,version:2});
 assert.equal((await db.query("select count(*) n from public.notifications where user_id=$1 and title='Event cancelled'",[A])).rows[0].n,1);
 await assert.rejects(()=>call(A,'remind',{id:event.id,enabled:true}),/no longer/);
 assert.equal((await deliver()).notificationsCreated,0);
 await call(A,'remind',{id:event.id,enabled:false});
});
