const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");
const migration = "supabase/migrations/20261017215922_profile_showcase_and_visitor_consistency.sql";

test("public showcase keeps active profile artwork while protecting blocks, expiry and private acquisition data", { timeout: 60000 }, async t => {
  const db = await makeDatabase();
  t.after(() => db.close());
  const owner = "b2000000-0000-4000-8000-000000000001";
  const viewer = "b2000000-0000-4000-8000-000000000002";
  for (const [id, publicId] of [[owner, 13001], [viewer, 13002]]) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,username,display_name) values($1,$2,$3,$3)", [id, publicId, "showcase" + publicId]);
  }
  await db.exec(fs.readFileSync(migration, "utf8"));
  // Reapplication must also replace the older broad public RPC safely.
  await db.exec(fs.readFileSync("supabase/migrations/20260918171000_public_profile_showcase.sql", "utf8"));
  await db.exec(fs.readFileSync(migration, "utf8"));
  await db.exec("insert into public.badge_catalog(sku,name,artwork_key,active) values('public_test','Public medal','champion',true),('hidden_test','Retired medal','vip',false)");
  await db.query("insert into public.user_badges(user_id,badge_id,equipped,source) select $1,id,true,'private_admin_note' from public.badge_catalog where sku in ('public_test','hidden_test')", [owner]);
  await db.exec("insert into public.cosmetics(sku,name,type,active) values('public_frame','Public frame','frame',true),('expired_frame','Expired frame','frame',true),('retired_frame','Retired frame','frame',false)");
  await db.query("insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,source,equipped) select $1,id,case when sku='expired_frame' then now()-interval '1 second' else null end,'private_admin_note',true from public.cosmetics where sku in ('public_frame','expired_frame','retired_frame')", [owner]);
  const call = target => db.query("select public.public_profile_showcase($1) as result", [target]).then(r => r.rows[0].result);
  await asUser(db, viewer, async () => {
    const result = await call(owner);
    assert.deepEqual(result.badges.map(b => b.name), ["Public medal"]);
    assert.deepEqual(result.cosmetics.map(c => c.sku), ["public_frame"]);
    assert.equal(result.badges[0].equipped, true);
    assert.equal(result.cosmetics[0].equipped, true);
    assert.equal(JSON.stringify(result).includes("private_admin_note"), false);
    assert.equal("source" in result.badges[0], false);
    assert.equal("user_id" in result.cosmetics[0], false);
    await assert.rejects(() => call(null), /Profile unavailable/);
  });
  await asUser(db, owner, async () => assert.equal((await call(owner)).cosmetics.length, 1));
  for (const [blocker, blocked] of [[owner, viewer], [viewer, owner]]) {
    await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [blocker, blocked]);
    await asUser(db, viewer, async () => assert.deepEqual(await call(owner), { badges: [], cosmetics: [] }));
    await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [blocker, blocked]);
  }
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended') on conflict(user_id) do update set status=excluded.status", [owner]);
  await asUser(db, viewer, async () => assert.deepEqual(await call(owner), { badges: [], cosmetics: [] }));
  await db.exec("set role anon");
  try { await assert.rejects(() => call(owner), /permission denied/); }
  finally { await db.exec("reset role"); }
  await db.query("update public.account_controls set status='suspended' where user_id=$1", [viewer]);
  // Ensure a restricted caller cannot use the definer function to bypass access.
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended') on conflict(user_id) do update set status=excluded.status", [viewer]);
  await asUser(db, viewer, async () => assert.rejects(() => call(owner), /restricted/));
});
