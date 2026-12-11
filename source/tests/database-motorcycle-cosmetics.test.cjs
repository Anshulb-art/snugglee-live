const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const migration=fs.readFileSync('supabase/migrations/20260920221639_motorcycle_entrances.sql','utf8');
test('motorcycle ownership charges once, equips exclusively, and does not give Officials free vehicles',{timeout:90000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());await db.exec(migration);await db.exec(migration);
 const normal='98000000-0000-4000-8000-000000000001',official='98000000-0000-4000-8000-000000000002',owner='98000000-0000-4000-8000-000000000003';
 for(const [id,n,role]of[[normal,119101,'user'],[official,1091,'official'],[owner,1000,'owner']]){
  await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.profiles(id,public_id,role,username,display_name,unlimited_system_spend) values($1,$2,$3,$4,$4,$5)',[id,n,role,'rider'+n,role==='owner']);
  await db.query('insert into public.wallets(user_id,coins)values($1,10000)',[id]);
 }
 const items=(await db.query("select id,sku,coin_price from public.cosmetics where sku in ('entrance_motorcycle','entrance_blazing_motorcycle') order by coin_price")).rows;assert.equal(items.length,2);
 const acquire=(u,id)=>asUser(db,u,async()=>(await db.query('select public.acquire_cosmetic($1) result',[id])).rows[0].result);
 const equip=(u,id)=>asUser(db,u,async()=>(await db.query("select public.equip_member_style('cosmetic',$1,true) result",[id])).rows[0].result);
 await assert.rejects(()=>equip(normal,items[0].id),/do not own/);
 assert.equal((await acquire(normal,items[0].id)).source,'coin_purchase');
 assert.equal((await acquire(normal,items[0].id)).already_owned,true);
 assert.equal((await db.query('select coins from public.wallets where user_id=$1',[normal])).rows[0].coins,7001);
 await equip(normal,items[0].id);await acquire(normal,items[1].id);await equip(normal,items[1].id);
 assert.equal((await db.query('select count(*)::int n from public.user_cosmetics where user_id=$1 and equipped',[normal])).rows[0].n,1);
 await assert.rejects(()=>equip(official,items[1].id),/do not own/);
 assert.equal((await acquire(official,items[1].id)).source,'coin_purchase');
 assert.equal((await db.query('select coins from public.wallets where user_id=$1',[official])).rows[0].coins,4001);
 assert.equal((await acquire(owner,items[1].id)).source,'official_free');
 assert.equal((await db.query('select coins from public.wallets where user_id=$1',[owner])).rows[0].coins,10000);
 await db.query("update public.user_cosmetics set expires_at=now()-interval '1 minute',equipped=false where user_id=$1",[normal]);
 await assert.rejects(()=>equip(normal,items[1].id),/do not own/);
 await assert.rejects(()=>acquire(normal,items[1].id),/Not enough coins/);
 await db.exec('set role anon');try{await assert.rejects(()=>db.query('select public.acquire_cosmetic($1)',[items[0].id]),/permission denied/);}finally{await db.exec('reset role');}
});
