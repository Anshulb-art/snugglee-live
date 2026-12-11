const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {makeDatabase}=require('./database-harness.cjs');
const sql=fs.readFileSync(path.join(__dirname,'../UPDATE-BACKEND-3.8.9.sql'),'utf8');
test('one-file backend upgrade works from the old schema and can safely be run twice',{timeout:60000},async t=>{
 const db=await makeDatabase({baselineOnly:true});t.after(()=>db.close());
 await db.exec("insert into public.gift_catalog(sku,name,artwork_key,coin_price,diamond_yield)values('velvet_rose','Velvet Rose','rose',13,3),('heartlight','Heartlight','heart',49,18),('sovereign_crown','Sovereign Crown','crown',199,75),('night_gt','Night GT','car',699,265),('astral_orbit','Astral Orbit','galaxy',1299,495),('moonlit_estate','Moonlit Estate','castle',2499,960);insert into public.cosmetics(sku,name,type,vip_required,active)values('frame_aurora_pulse','Aurora Pulse','frame',3,true)");
 await db.exec(sql);await db.exec(sql);
 assert.equal((await db.query('select count(*) n from public.gift_catalog')).rows[0].n,20);
 assert.equal((await db.query("select coin_price from public.gift_catalog where sku='velvet_rose'")).rows[0].coin_price,13,'operator pricing is retained');
 assert.deepEqual((await db.query("select m.kind,m.tier from public.membership_cosmetics m join public.cosmetics c on c.id=m.cosmetic_id where c.sku='frame_aurora_pulse' order by kind")).rows,[{kind:'aristocracy',tier:2},{kind:'vip',tier:3}]);
 const fn=(await db.query("select to_regprocedure('public.room_social(uuid,text,jsonb)')::text name")).rows[0].name;assert.ok(fn);
 assert.equal((await db.query("select has_function_privilege('anon','public.room_social(uuid,text,jsonb)','execute') allowed")).rows[0].allowed,false);
});
test('a partially applied stage rolls back preceding work instead of skipping it',{timeout:60000},async t=>{
 const db=await makeDatabase({baselineOnly:true});t.after(()=>db.close());
 await db.exec('create table private.room_access(room_id uuid)');
 await assert.rejects(()=>db.exec(sql),/Incomplete earlier upgrade/);await db.exec('rollback');
 assert.equal((await db.query("select to_regclass('public.release_settings')::text name")).rows[0].name,null);
});
