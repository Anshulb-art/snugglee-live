const {test}=require('node:test'),assert=require('node:assert/strict');
const {makeDatabase,asUser}=require('./database-harness.cjs');
const A='14000000-0000-4000-8000-000000000001',B='14000000-0000-4000-8000-000000000002';
async function setup(t){const db=await makeDatabase();t.after(()=>db.close());for(let n=1;n<=8;n++)await db.query('insert into public.vip_tiers(tier,name,required_points,accent,benefit_summary) values($1,$2,$3,$4,$5)',[n,'VIP '+n,n*1000,'#fff','Test']);for(const [u,id]of [[A,10501],[B,10502]]){await db.query('insert into auth.users(id) values($1)',[u]);await db.query('insert into public.profiles(id,public_id,display_name,username)values($1,$2,$3,$3)',[u,id,'user'+id]);await db.query("insert into public.vip_memberships(user_id,tier,lifetime_points,expires_at)values($1,8,0,now()+interval '2 days')",[u]);}return db;}
const reward=async(db,category,tier=8)=>(await db.query("select id from public.membership_decorations where kind='vip' and category=$1 and tier=$2",[category,tier])).rows[0].id;
const act=(db,u,action,id,settings={})=>asUser(db,u,()=>db.query('select public.membership_decoration($1,$2,$3)',[action,id,settings]));
test('all 16 tiers have frames; all 64 decorative rewards use protected, expiring claims',{timeout:60000},async t=>{const db=await setup(t);
 assert.equal((await db.query('select count(*)::int n from public.membership_decorations')).rows[0].n,64);
 assert.equal((await db.query("select count(*)::int n from public.cosmetics where sku like 'membership_%_frame'")).rows[0].n,16);
 const id=await reward(db,'profile_border');await act(db,A,'claim',id);const before=(await db.query('select expires_at,equipped from public.user_membership_decorations where user_id=$1',[A])).rows[0];assert.equal(before.equipped,false);assert.ok(new Date(before.expires_at)<new Date(Date.now()+49*3600000));
 await act(db,A,'claim',id);assert.equal(String((await db.query('select expires_at from public.user_membership_decorations where user_id=$1',[A])).rows[0].expires_at),String(before.expires_at));
 await db.query('update public.vip_memberships set tier=1 where user_id=$1',[B]);await assert.rejects(()=>act(db,B,'claim',id),/requires tier/);
 await asUser(db,A,()=>assert.rejects(()=>db.query('update public.user_membership_decorations set expires_at=now()+interval \'99 days\''),/permission denied/));
 await db.query("update public.user_membership_decorations set expires_at=now()-interval '1 second' where user_id=$1",[A]);await assert.rejects(()=>act(db,A,'equip',id),/active reward/);
});
test('custom IDs enforce uniqueness, reserved names, expiry and slot switching',{timeout:60000},async t=>{const db=await setup(t),id=await reward(db,'custom_id'),other=await reward(db,'custom_id',7);
 for(const u of[A,B])await act(db,u,'claim',id);
 await assert.rejects(()=>act(db,A,'equip',id),/Choose your custom ID/);
 for(const alias of['admin','owner001','1000','a','officialuser','xx<script>'])await assert.rejects(()=>act(db,A,'customize',id,{alias}),/reserved/);
 await act(db,A,'customize',id,{alias:'Moonlight'});await assert.rejects(()=>act(db,B,'customize',id,{alias:'moonlight'}),/already taken/);
 await act(db,A,'claim',other);await act(db,A,'customize',other,{alias:'luna'});assert.equal((await db.query('select count(*)::int n from public.user_membership_decorations where user_id=$1 and equipped',[A])).rows[0].n,1);
 await act(db,B,'customize',id,{alias:'moonlight'});await act(db,B,'unequip',id);await act(db,A,'customize',other,{alias:'moonlight'});
 assert.equal((await db.query('select public_id from public.profiles where id=$1',[A])).rows[0].public_id,10501);
 await asUser(db,B,async()=>assert.equal((await db.query('select * from public.user_membership_decorations where user_id=$1',[A])).rows.length,1));
});
test('theme customization rejects foreign paths and invalid colours; one active style per category',{timeout:60000},async t=>{const db=await setup(t),id=await reward(db,'custom_theme');await act(db,A,'claim',id);
 await assert.rejects(()=>act(db,A,'customize',id,{accent:'#FFF',image_path:null}),/valid accent/);
 await assert.rejects(()=>act(db,A,'customize',id,{accent:'#AABBCC',image_path:B+'/membership-123.jpg'}),/own uploaded/);
 await assert.rejects(()=>act(db,A,'customize',id,{accent:'#AABBCC',image_path:A+'/membership-../../secret.jpg'}),/own uploaded/);
 await act(db,A,'customize',id,{accent:'#aabbcc',image_path:A+'/membership-123.jpg'});
 assert.equal((await db.query('select settings from public.user_membership_decorations where user_id=$1',[A])).rows[0].settings.accent,'#AABBCC');
 const frames=(await db.query("select id from public.cosmetics where sku in ('membership_vip_1_frame','membership_vip_2_frame') order by sku")).rows;
 for(const f of frames){await asUser(db,A,()=>db.query("select public.claim_membership_cosmetic('vip',$1)",[f.id]));await asUser(db,A,()=>db.query("select public.equip_member_style('cosmetic',$1,true)",[f.id]));}
 assert.equal((await db.query('select count(*)::int n from public.user_cosmetics where user_id=$1 and equipped',[A])).rows[0].n,1);
 await asUser(db,B,()=>assert.rejects(()=>db.query("select public.equip_member_style('cosmetic',$1,true)",[frames[0].id]),/do not own/));
});

test('Nobility renames preserve Aristocracy points, unlock thresholds and the equipped frame', { timeout: 60000 }, async t => {
 const fs = require('node:fs'), path = require('node:path');
 const db = await setup(t);
 const ranks = ['Patron', 'Noble', 'Baron', 'Count', 'Marquis', 'Duke', 'Prince', 'Sovereign'];
 const thresholds = [10000, 30000, 80000, 200000, 500000, 1200000, 3000000, 7500000];
 for (const [i, title] of ranks.entries()) await db.query(
   "insert into public.aristocracy_tiers(tier,name,required_points,accent,privilege_summary) values($1,$2,$3,'#ddd','Test')",
   [i + 1, title, thresholds[i]],
 );
 await db.query("insert into public.aristocracy_status(user_id,tier,lifetime_points) values($1,3,84000)", [A]);
 const [{ id }, { id: next }] = (await db.query("select id from public.cosmetics where sku in ('membership_aristocracy_3_frame','membership_aristocracy_4_frame') order by sku")).rows;
 await asUser(db, A, async () => {
   await db.query("select public.claim_membership_cosmetic('aristocracy',$1)", [id]);
   await db.query("select public.equip_member_style('cosmetic',$1,true)", [id]);
 });
 const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261107125320_nobility_collection_presentation.sql'), 'utf8');
 const readEquip = () => db.query("select * from public.user_cosmetics where user_id=$1 and cosmetic_id=$2", [A,id]).then(result => result.rows[0]);
 const before = await readEquip();
 await db.exec(sql);
 await db.exec(sql); // A repeated upgrade must neither reset time nor replace items.
 const after = await readEquip();
 assert.deepEqual(after, before);
 assert.equal(after.equipped, true);
 const updated = (await db.query("select name,required_points from public.aristocracy_tiers order by tier")).rows;
 assert.deepEqual(updated.map(tier => tier.name), ['Knight','Baron','Viscount','Count','Marquis','Duke','Prince','Sovereign']);
 assert.deepEqual(updated.map(tier => Number(tier.required_points)), thresholds);
 assert.equal((await db.query("select name from public.cosmetics where id=$1",[id])).rows[0].name, 'Viscount Portrait Frame');
 assert.equal(Number((await db.query("select lifetime_points from public.aristocracy_status where user_id=$1",[A])).rows[0].lifetime_points), 84000);
 await asUser(db, A, () => assert.rejects(() => db.query("select public.claim_membership_cosmetic('aristocracy',$1)", [next]), /requires aristocracy tier 4/i));
});
