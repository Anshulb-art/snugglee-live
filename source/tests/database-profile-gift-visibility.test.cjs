const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = "supabase/migrations/20261017224819_profile_gift_visibility.sql";
const id = n => `b3000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("public gift collections and top 50 respect opt-in without exposing private preferences", { timeout: 60000 }, async t => {
  const db = await makeDatabase();
  t.after(() => db.close());
  const recipient = id(1), viewer = id(2), firstSender = id(3);
  for (let n = 1; n <= 57; n++) {
    await db.query("insert into auth.users(id) values($1)", [id(n)]);
    await db.query("insert into public.profiles(id,public_id,username,display_name) values($1,$2,$3,$3)", [id(n), 14000 + n, "publicgift" + n]);
  }
  // Load the real production restriction table/function prerequisite, rather
  // than substituting a permissive test function for global account bans.
  const live = fs.readFileSync("supabase/migrations/20260918201612_live_room_control_system.sql", "utf8");
  await db.exec(live.slice(0, live.indexOf("create or replace function private.assert_active()")) + "commit;");
  // The older schema snapshot has tables/policies but not views. Restore the
  // production security-invoker view from its original migration verbatim.
  const social = fs.readFileSync("supabase/migrations/0006_social_identity_ecosystem.sql", "utf8");
  await db.exec(social.slice(social.indexOf("create or replace view public.gift_supporter_totals")));
  await db.query("insert into public.user_preferences(user_id,show_gift_activity) values($1,true)", [recipient]);
  const gift = (await db.query("select id from public.gift_catalog where sku='cuddle_bear'")).rows[0].id;
  for (let n = 3; n <= 57; n++) {
    await db.query("insert into public.gift_receipts(sender_id,recipient_id,gift_id,quantity,coin_value) values($1,$2,$3,$4,$5)", [id(n), recipient, gift, n, n * 10]);
  }
  const receipts = who => asUser(db, who, async () => (await db.query("select count(*)::int n from public.gift_receipts where recipient_id=$1", [recipient])).rows[0].n);
  const supporters = who => asUser(db, who, async () => (await db.query("select * from public.gift_supporter_totals where recipient_id=$1 order by total_coin_value desc, sender_id limit 50", [recipient])).rows);
  await t.test("reproduces hidden public receipts behind owner-only preference RLS", async () => {
    assert.equal(await receipts(viewer), 0);
    assert.equal((await supporters(viewer)).length, 0);
    assert.equal(await receipts(recipient), 55);
    assert.equal(await receipts(firstSender), 1);
  });
  await db.exec(fs.readFileSync(migration, "utf8"));
  await db.exec(fs.readFileSync(migration, "utf8")); // Idempotent policy/function replacement.
  await t.test("unrelated members see all opted-public gifts and the correctly ranked first 50 supporters", async () => {
    assert.equal(await receipts(viewer), 55);
    const top = await supporters(viewer);
    assert.equal(top.length, 50);
    assert.equal(top[0].sender_id, id(57));
    assert.equal(Number(top[0].total_coin_value), 570);
    assert.equal(top[49].sender_id, id(8));
    assert.equal(Number(top[49].gifts_count), 8);
    await asUser(db, viewer, async () => {
      assert.deepEqual((await db.query("select * from public.user_preferences where user_id=$1", [recipient])).rows, []);
      const update = await db.query("update public.user_preferences set show_gift_activity=false where user_id=$1 returning user_id", [recipient]);
      assert.deepEqual(update.rows, []);
    });
  });
  await t.test("opt-out or no preference denies public reads but preserves sender and recipient history", async () => {
    await db.query("update public.user_preferences set show_gift_activity=false where user_id=$1", [recipient]);
    assert.equal(await receipts(viewer), 0);
    assert.equal((await supporters(viewer)).length, 0);
    assert.equal(await receipts(firstSender), 1);
    assert.equal(await receipts(recipient), 55);
    await db.query("delete from public.user_preferences where user_id=$1", [recipient]);
    assert.equal(await receipts(viewer), 0);
    assert.equal(await receipts(firstSender), 1);
    assert.equal(await receipts(recipient), 55);
    await db.query("insert into public.user_preferences(user_id,show_gift_activity) values($1,true)", [recipient]);
  });
  await t.test("bilateral blocks hide public activity while retaining a participant's own receipts", async () => {
    for (const [blocker, blocked] of [[recipient, viewer], [viewer, recipient]]) {
      await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [blocker, blocked]);
      assert.equal(await receipts(viewer), 0);
      assert.equal((await supporters(viewer)).length, 0);
      await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [blocker, blocked]);
    }
    await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [recipient, firstSender]);
    assert.equal(await receipts(firstSender), 1);
    assert.equal(await receipts(recipient), 55);
    await db.query("delete from public.user_blocks where blocker_id=$1 and blocked_id=$2", [recipient, firstSender]);
  });
  await t.test("inactive or globally banned viewer/recipient cannot publish gift history to unrelated viewers", async () => {
    for (const subject of [recipient, viewer]) {
      await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [subject]);
      assert.equal(await receipts(viewer), 0);
      assert.equal(await receipts(recipient), 55);
      await db.query("delete from public.account_controls where user_id=$1", [subject]);
      const restriction = (await db.query("insert into private.live_restrictions(target_user_id,moderator_id,scope) values($1,$2,'GLOBAL_ACCOUNT') returning id", [subject, recipient])).rows[0].id;
      assert.equal(await receipts(viewer), 0);
      await db.query("update private.live_restrictions set revoked_at=now() where id=$1", [restriction]);
      assert.equal(await receipts(viewer), 55);
      await db.query("update private.live_restrictions set revoked_at=null, expires_at=now()-interval '1 second' where id=$1", [restriction]);
      assert.equal(await receipts(viewer), 55);
    }
  });
  await t.test("anonymous, empty and missing-profile viewers cannot call or bypass the narrow helper", async () => {
    assert.equal(await receipts(id(999)), 0);
    await asUser(db, "", async () => {
      assert.equal((await db.query("select private.can_view_public_gift_activity($1) allowed", [recipient])).rows[0].allowed, false);
      assert.equal((await db.query("select count(*)::int n from public.gift_receipts")).rows[0].n, 0);
    });
    await db.exec("set role anon");
    try {
      await assert.rejects(() => db.query("select private.can_view_public_gift_activity($1)", [recipient]), /permission denied/);
      await assert.rejects(() => db.query("select * from public.gift_receipts"), /permission denied/);
    } finally { await db.exec("reset role"); }
    const acl = (await db.query("select p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'execute') anon_execute,has_function_privilege('authenticated',p.oid,'execute') member_execute from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='can_view_public_gift_activity'")).rows[0];
    assert.equal(acl.prosecdef, true);
    assert.deepEqual(acl.proconfig, ['search_path=""']);
    assert.equal(acl.anon_execute, false);
    assert.equal(acl.member_execute, true);
  });
  // Read-only policy repair must not mint, transfer or alter any gifts.
  assert.equal((await db.query("select count(*)::int n from public.gift_receipts")).rows[0].n, 55);
  assert.equal((await db.query("select count(*)::int n from public.wallet_ledger")).rows[0].n, 0);
});
