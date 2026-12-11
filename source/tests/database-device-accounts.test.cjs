const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {makeDatabase,asUser}=require('./database-harness.cjs');
test('device account policy permits three distinct users, rejects a fourth, preserves returning access and isolates devices',{timeout:60000},async(t)=>{
 const db=await makeDatabase();t.after(()=>db.close());const ids=Array.from({length:4},()=>randomUUID());
 for(let i=0;i<ids.length;i++){
  await db.query('insert into auth.users(id)values($1)',[ids[i]]);
  await db.query('insert into public.profiles(id,public_id,username,display_name)values($1,$2,$3,$3)',[ids[i],24000+i,'device'+i]);
 }
 const claim=(id,hash='a'.repeat(64))=>asUser(db,id,async()=> (await db.query('select public.register_device_account($1) result',[hash])).rows[0].result);
 for(let i=0;i<3;i++)assert.deepEqual(await claim(ids[i]),{allowed:true,count:i+1,limit:3});
 assert.deepEqual(await claim(ids[3]),{allowed:false,count:3,limit:3,code:'device_account_limit'});
 assert.equal((await claim(ids[0])).allowed,true);assert.equal((await claim(ids[0])).count,3);
 assert.equal((await claim(ids[3],'b'.repeat(64))).count,1);
 await assert.rejects(()=>claim(ids[0],'invalid'),/Unable to identify/);
 await asUser(db,ids[0],async()=>{
  await assert.rejects(()=>db.query('select * from private.device_accounts'),/permission denied/);
  await assert.rejects(()=>db.query('delete from private.device_accounts'),/permission denied/);
 });
 await db.exec('set role anon');await assert.rejects(()=>db.query('select public.register_device_account($1)',['c'.repeat(64)]),/permission denied/);await db.exec('reset role');
});
