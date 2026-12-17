const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const migration of [
    "0005_profile_level_progress_details",
    "20260918200411_room_share_links",
    "20260918201612_live_room_control_system",
    "20261217180000_room_trust",
    "20261217180600_room_entrance_styles",
  ])
    await db.exec(readFileSync(__dirname + "/../supabase/migrations/" + migration + ".sql", "utf8"));
  const [host, member, visitor, room] = Array.from({ length: 4 }, () => randomUUID());
  for (const [i, id] of [host, member, visitor].entries()) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,display_name,username) values($1,$2,$3,$3)", [
      id,
      765301 + i,
      "entrance" + i,
    ]);
  }
  await db.query(
    "insert into public.rooms(id,room_id,created_by,name,is_live) values($1,838411,$2,'Cafe',true)",
    [room, host],
  );
  const rpc = (id, sql, args) => asUser(db, id, async () => (await db.query(sql, args)).rows[0].result);
  const join = async (id) => {
    const visitId = randomUUID();
    assert.equal(
      (await rpc(id, "select public.room_session($1,'join',$2) result", [room, { visitId }])).ok,
      true,
    );
    return visitId;
  };
  const save = (who, style) => rpc(who, "select public.set_room_entrance_style($1) result", [style]);
  const get = (who, target = who) => rpc(who, "select public.get_room_entrance_style($1) result", [target]);
  return { db, host, member, visitor, room, join, save, get };
}

test(
  "Only a member can update their own style, without granting items, and repeated saves are inert",
  { timeout: 60000 },
  async (t) => {
    const { db, member, visitor, save, get } = await setup(t);
    const rows = async () => (await db.query("select * from private.room_entrance_styles")).rows;
    assert.equal(await get(member), null);
    for (const style of ["ride", "cinematic", "banner"]) {
      assert.equal(await save(member, style), style);
      assert.equal(await get(member), style);
    }
    const expected = await rows();
    assert.equal(expected.length, 1);
    assert.equal(expected[0].user_id, member);
    assert.equal(expected[0].style, "banner");
    await save(member, "banner");
    for (const invalid of ["", "RIDE", "ride ", "unsupported", null]) {
      await assert.rejects(save(member, invalid), { code: "22023" });
    }
    assert.deepEqual(await rows(), expected);
    assert.equal(await get(visitor), null);
    assert.equal(await get(visitor, member), null);
    await save(visitor, "cinematic");
    assert.equal(await get(member), "banner");
    assert.equal((await db.query("select count(*)::int as n from public.user_cosmetics")).rows[0].n, 0);
    assert.equal((await db.query("select count(*)::int as n from public.wallet_ledger")).rows[0].n, 0);
    await db.query("delete from public.profiles where id=$1", [visitor]);
    assert.deepEqual(await rows(), expected);
    await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [member]);
    await assert.rejects(save(member, "ride"), /account access restricted/i);
    await assert.rejects(get(member), /account access restricted/i);
    assert.deepEqual(await rows(), expected);
  },
);

test(
  "Only peers sharing current live visits see the style, with blocks, bans and suspensions enforced",
  { timeout: 60000 },
  async (t) => {
    const { db, host, member, visitor, room, join, save, get } = await setup(t);
    await save(member, "cinematic");
    await join(host);
    assert.equal(await get(host, member), null);
    const visit = await join(member);
    assert.equal(await get(host, member), "cinematic");
    assert.equal(await get(visitor, member), null);
    assert.equal(await get(host, randomUUID()), null);
    for (const [a, b] of [
      [host, member],
      [member, host],
    ]) {
      await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [a, b]);
      assert.equal(await get(host, member), null);
      await db.query("delete from public.user_blocks where blocker_id=$1", [a]);
    }
    await db.query("insert into public.room_bans(room_id,user_id,blocked_by) values ($1,$2,$3)", [
      room,
      member,
      host,
    ]);
    assert.equal(await get(host, member), null);
    await db.query("update public.room_bans set expires_at=now()-interval '1 minute' where user_id=$1", [
      member,
    ]);
    await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [member]);
    assert.equal(await get(host, member), null);
    await db.query("update public.account_controls set status='active' where user_id=$1", [member]);
    assert.equal(await get(host, member), "cinematic");
    await db.query(
      "insert into private.live_restrictions(room_id,target_user_id,moderator_id,scope) values ($1,$2,$3,'ROOM_ACCESS')",
      [room, host, visitor],
    );
    assert.equal(await get(host, member), null);
    await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [host]);
    assert.equal(await get(host, member), "cinematic");
    await db.query(
      "update public.room_members set last_seen_at=now()-interval '2 minutes' where user_id=$1",
      [host],
    );
    assert.equal(await get(host, member), null);
    await db.query("update public.room_members set last_seen_at=now() where user_id=$1", [host]);
    await db.query("update public.room_visits set ended_at=now() where id=$1", [visit]);
    assert.equal(await get(host, member), null);
    await join(member);
    assert.equal(await get(host, member), "cinematic");
    const staff = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [staff]);
    await db.query(
      "insert into public.profiles(id,public_id,display_name,username,role) values($1,765306,'Staff','staff','super_admin')",
      [staff],
    );
    await save(staff, "banner");
    await join(staff);
    assert.equal(await get(host, staff), "banner");
    await asUser(db, staff, () => db.query("select public.room_visibility($1,true)", [room]));
    assert.equal(await get(host, staff), null);
    await db.query("update public.rooms set is_live=false where id=$1", [room]);
    assert.equal(await get(host, member), null);
    assert.equal(await get(member), "cinematic");
  },
);

test(
  "The preference table cannot be listed or modified directly, and anonymous RPCs are denied",
  { timeout: 60000 },
  async (t) => {
    const { db, member, save } = await setup(t);
    await save(member, "ride");
    const denied = (query) => assert.rejects(query, { code: "42501" });
    await asUser(db, member, async () => {
      await denied(db.query("select * from private.room_entrance_styles"));
      await denied(db.query("update private.room_entrance_styles set style='banner'"));
    });
    const endpoints = (
      await db.query(`
    select n.nspname, p.proname, p.prosecdef, p.proconfig,
      has_function_privilege('authenticated', p.oid, 'execute') as member,
      has_function_privilege('anon', p.oid, 'execute') as anon
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.proname in ('get_room_entrance_style','set_room_entrance_style')
  `)
    ).rows;
    assert.equal(endpoints.length, 4);
    for (const p of endpoints) {
      assert.equal(p.prosecdef, p.nspname === "private");
      assert.equal(p.anon, false);
      assert.equal(p.member, true);
      assert.deepEqual(p.proconfig, ['search_path=""']);
    }
    await db.exec("set role anon");
    try {
      await denied(db.query("select public.get_room_entrance_style($1)", [member]));
      await denied(db.query("select public.set_room_entrance_style('banner')"));
    } finally {
      await db.exec("reset role");
    }
  },
);
