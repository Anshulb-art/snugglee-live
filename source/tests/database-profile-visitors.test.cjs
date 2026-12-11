const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {makeDatabase,asUser}=require('./database-harness.cjs');
test('visitor identities require active tier three and cannot read another profile',{timeout:60000},async t=>{
 const db=await makeDatabase();t.after(()=>db.close());
 const a='b1000000-0000-4000-8000-000000000001',b='b1000000-0000-4000-8000-000000000002';
 for(const [id,n] of [[a,12001],[b,12002]]){await db.query('insert into auth.users(id) values($1)',[id]);await db.query("insert into public.profiles(id,public_id,username,display_name) values($1,$2,$3,$3)",[id,n,'visitor'+n]);}
 await db.exec(fs.readFileSync('supabase/migrations/20260917174921_profile_visitors.sql','utf8'));
 await db.exec("insert into public.vip_tiers values(3,'VIP III',0,'gold','Test');insert into public.aristocracy_tiers values(3,'Aristocracy III',0,'gold','Test');");
 const call=(action,target=null)=>db.query('select public.profile_visitors($1,$2,0) as r',[action,target]).then(x=>x.rows[0].r);
 await asUser(db,b,async()=>{await call('record',a);await call('record',a);await assert.rejects(()=>db.query('select * from private.profile_visits'),/permission denied/);});
 await asUser(db,a,async()=>assert.deepEqual(await call('list'),{locked:true,people:[]}));
 await db.query("insert into public.vip_memberships(user_id,tier,expires_at) values($1,3,now()+interval '1 day') on conflict(user_id) do update set tier=3,expires_at=excluded.expires_at",[a]);
 await asUser(db,a,async()=>{const r=await call('list');assert.equal(r.people.length,1);assert.equal(r.people[0].id,b);await assert.rejects(()=>call('list',b),/own visitors/);});
 await db.query("update public.vip_memberships set expires_at=now()-interval '1 day' where user_id=$1",[a]);
 await asUser(db,a,async()=>assert.equal((await call('list')).locked,true));
 await db.query('insert into public.aristocracy_status(user_id,tier) values($1,3) on conflict(user_id) do update set tier=3',[a]);
 await asUser(db,a,async()=>assert.equal((await call('list')).locked,false));
 assert.equal((await db.query('select visitors_count from public.profile_social_stats where user_id=$1',[a])).rows[0].visitors_count,1);
});
