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
    "20261218230000_room_member_art",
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

test("room cosmetics use the project schema, account checks and the active visit", {timeout: 60000}, async t => {
  const { db, host, member, visitor, room, join } = await setup(t);
  const read = id => asUser(db, id, async () => (await db.query(
    "select * from public.room_member_art($1, $2) order by cosmetics->>'type'",
    [room, [member, member]]
  )).rows);
  await db.exec(`insert into public.cosmetics(sku,name,type,active) values
    ('qa_frame','Metal','frame',true),('qa_ride','Ride','entrance',true),
    ('qa_bubble','Chat','chat_bubble',true),('qa_retired','Old','frame',false)`);
  await db.query("insert into public.user_cosmetics(user_id,cosmetic_id,source,equipped) select $1,id,'internal-note',true from public.cosmetics where sku like 'qa_%'",[member]);
  await join(host);
  assert.deepEqual(await read(host), []);
  await join(member);
  assert.deepEqual(await read(visitor), []);
  const rows = await read(host);
  assert.deepEqual(rows.map(row => row.cosmetics.sku), ['qa_bubble','qa_ride','qa_frame']);
  assert.ok(!JSON.stringify(rows).includes('internal-note'));
  for (const [a,b] of [[host,member],[member,host]]) {
    await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [a,b]);
    assert.deepEqual(await read(host), []);
    await db.query("delete from public.user_blocks where blocker_id=$1", [a]);
  }
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [member]);
  assert.deepEqual(await read(host), []);
  await db.query("update public.account_controls set status='active' where user_id=$1", [member]);
  assert.equal((await read(host)).length, 3);
  await db.query("update public.room_members set last_seen_at=now()-interval '2 minutes' where user_id=$1", [member]);
  assert.deepEqual(await read(host), []);
});
