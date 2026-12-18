const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

test("profile and room badge levels use the live schema without exposing point totals", { timeout: 60000 }, async t => {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const migration of [
    "0005_profile_level_progress_details", "20260918200411_room_share_links",
    "20260918201612_live_room_control_system", "20261217180000_room_trust",
    "20261219210000_room_member_levels",
  ]) await db.exec(readFileSync(__dirname + "/../supabase/migrations/" + migration + ".sql", "utf8"));

  const [room, viewer, peer, staff, outsider] = Array.from({ length: 5 }, () => randomUUID());
  for (const [i, id] of [viewer, peer, staff, outsider].entries()) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,display_name,username,role) values($1,$2,$3,$3,$4)",
      [id, 764330 + i, "levels" + i, id === staff ? "super_admin" : "user"]);
  }
  await db.query("insert into public.rooms(id,room_id,created_by,name,is_live) values($1,838411,$2,'Cafe',true)", [room, viewer]);
  await db.exec("insert into public.level_thresholds(track,level,required_points) values('user',15,100),('host',8,20),('gifter',22,300)");
  await db.query("insert into public.level_progress(user_id,user_points,host_points,gifter_points) values($1,120,40,400)", [peer]);
  const read = (who, sql, args) => asUser(db, who, async () => (await db.query(sql, args)).rows);
  const local = (ids = [peer], who = viewer) => read(who, "select * from public.room_member_levels($1,$2::uuid[])", [room, ids]);
  const profile = (target = peer, who = viewer) => read(who, "select * from public.member_badge_levels($1)", [target]);
  const expected = [{ user_id: peer, user_level: 15, host_level: 8, gifter_level: 22 }];
  const join = async user => {
    const visitId = randomUUID();
    const [row] = await read(user, "select public.room_session($1,'join',$2) result", [room, { visitId }]);
    assert.equal(row.result.ok, true);
    return visitId;
  };

  assert.deepEqual(await profile(), expected);
  assert.deepEqual(await read(viewer, "select * from public.profile_levels where user_id=$1", [peer]), []);
  assert.deepEqual(await profile(randomUUID()), []);
  assert.deepEqual(await local(), []);
  await join(viewer);
  assert.deepEqual(await local(), []);
  await join(peer);
  assert.deepEqual(await local([peer, peer, outsider, randomUUID()]), expected);
  assert.deepEqual(await local(Array(40).fill(peer)), expected);
  assert.deepEqual(await local([viewer]), [{ user_id: viewer, user_level: null, host_level: null, gifter_level: null }]);
  assert.deepEqual(await local([peer], outsider), []);
  assert.deepEqual(await local([]), []);
  await assert.rejects(local(Array(41).fill(peer)), { code: "22023" });
  await assert.rejects(read(viewer, "select private.visible_badge_levels($1,$2::uuid[])", [outsider,[peer]]), { code: "42501" });
  await db.exec("set role anon");
  try {
    for (const ns of ["public", "private"]) {
      await assert.rejects(db.query(`select * from ${ns}.member_badge_levels($1)`, [peer]), { code: "42501" });
      await assert.rejects(db.query(`select * from ${ns}.room_member_levels($1,$2::uuid[])`, [room,[peer]]), { code: "42501" });
    }
  } finally { await db.exec("reset role"); }

  for (const pair of [[viewer,peer], [peer,viewer]]) {
    await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", pair);
    assert.deepEqual(await profile(), []);
    assert.deepEqual(await local(), []);
    await db.query("delete from public.user_blocks where blocker_id=$1", [pair[0]]);
  }
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [peer]);
  assert.deepEqual(await profile(), []);
  assert.deepEqual(await local(), []);
  await assert.rejects(profile(viewer, peer), /account access restricted/i);
  await assert.rejects(local([viewer], peer), /account access restricted/i);
  await db.query("update public.account_controls set status='active' where user_id=$1", [peer]);
  await db.query("insert into private.live_restrictions(target_user_id,moderator_id,scope) values ($1,$2,'GLOBAL_ACCOUNT')", [peer, staff]);
  assert.deepEqual(await profile(), []);
  assert.deepEqual(await local(), []);
  await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [peer]);
  assert.deepEqual(await profile(), expected);

  for (const target of [viewer, peer]) {
    await db.query("insert into public.room_bans(room_id,user_id,blocked_by) values ($1,$2,$3)", [room, target, staff]);
    assert.deepEqual(await local(), []);
    await db.query("update public.room_bans set expires_at=now()-interval '1 minute' where user_id=$1", [target]);
    assert.deepEqual(await local(), expected);
    await db.query("insert into private.live_restrictions(room_id,target_user_id,moderator_id,scope) values ($1,$2,$3,'ROOM_ACCESS')", [room, target, staff]);
    assert.deepEqual(await local(), []);
    await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [target]);
    await db.query("update public.room_members set last_seen_at=now()-interval '2 minutes' where user_id=$1", [target]);
    assert.deepEqual(await local(), []);
    await db.query("update public.room_members set last_seen_at=now() where user_id=$1", [target]);
    await db.query("update public.room_visits set ended_at=now() where user_id=$1 and ended_at is null", [target]);
    assert.deepEqual(await local(), []);
    await join(target);
    assert.deepEqual(await local(), expected);
  }

  await join(staff);
  assert.equal((await local([staff])).length, 1);
  await asUser(db, staff, () => db.query("select public.room_visibility($1,true)", [room]));
  assert.deepEqual(await local([staff]), []);
  assert.deepEqual(await profile(staff), []);
  assert.equal((await profile(staff, staff)).length, 1);
  await db.query("update public.rooms set is_live=false where id=$1", [room]);
  assert.deepEqual(await local(), []);
  assert.deepEqual(await profile(), expected);
});
