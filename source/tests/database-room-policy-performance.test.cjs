const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => readFileSync(__dirname + "/../supabase/migrations/" + name + ".sql", "utf8");

test(
  "Optimizing room and feed policies keeps the same audiences and publishing rights",
  { timeout: 90000 },
  async (t) => {
    const db = await makeDatabase();
    t.after(() => db.close());
    for (const name of [
      "0005_profile_level_progress_details",
      "20260918200411_room_share_links",
      "20260918201612_live_room_control_system",
      "20261217180000_room_trust",
      "20261217180100_live_room_theme_selection",
    ])
      await db.exec(migration(name));
    const [host, friend, visitor, blocked, staff, room] = Array.from({ length: 6 }, () => randomUUID());
    const read = (user, sql, args = []) => asUser(db, user, async () => (await db.query(sql, args)).rows);
    for (const [i, id] of [host, friend, visitor, blocked, staff].entries()) {
      await db.query("insert into auth.users(id) values($1)", [id]);
      await db.query(
        "insert into public.profiles(id,public_id,display_name,username,role,unlimited_system_spend) values($1,$2,$3,$3,$4,$5)",
        [id, id === staff ? 1000 : 810070 + i, "viewtest" + i, id === staff ? "owner" : "user", id === staff],
      );
    }
    await db.query(
      "insert into public.rooms(id,room_id,created_by,name,is_live,is_private) values ($1,818030,$2,'Radio',true,false)",
      [room, host],
    );
    for (const id of [host, friend, staff]) {
      const [row] = await read(id, "select public.room_session($1,'join',$2) result", [
        room,
        { visitId: randomUUID() },
      ]);
      assert.equal(row.result.ok, true);
    }
    await read(staff, "select public.room_visibility($1,true)", [room]);
    await db.query(
      "insert into public.friendships(user_a,user_b,requested_by,status) values($1,$2,$1,'accepted')",
      [host, friend].sort(),
    );
    await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [blocked, host]);
    for (const visibility of ["public", "friends", "private"])
      await db.query("insert into public.moments(user_id,body,visibility) values($1,$2,$2)", [
        host,
        visibility,
      ]);
    const items = (await db.query("select id from public.membership_decorations order by id limit 3")).rows;
    for (const [i, item] of items.entries())
      await db.query(
        "insert into public.user_membership_decorations(user_id,decoration_id,expires_at,equipped) values($1,$2,now()+$3::interval,$4)",
        [host, item.id, i === 1 ? "-1 day" : "1 day", i !== 2],
      );

    async function check() {
      for (const [viewer, expected] of [
        [host, ["friends", "private", "public"]],
        [friend, ["friends", "public"]],
        [visitor, ["public"]],
        [blocked, []],
      ]) {
        const feed = await read(viewer, "select body from public.moments where user_id=$1 order by body", [
          host,
        ]);
        assert.deepEqual(
          feed.map((r) => r.body),
          expected,
        );
      }
      const decor = "select decoration_id from public.user_membership_decorations where user_id=$1";
      assert.equal((await read(host, decor, [host])).length, 3);
      assert.deepEqual(await read(friend, decor, [host]), [{ decoration_id: items[0].id }]);
      const members = "select user_id from public.room_members where room_id=$1";
      assert.deepEqual(
        (await read(friend, members, [room])).map((r) => r.user_id).sort(),
        [host, friend].sort(),
      );
      assert.ok((await read(staff, members, [room])).some((r) => r.user_id === staff));
      for (const insert of [
        "insert into public.room_messages(room_id,user_id,body) values($1,$2,'Welcome')",
        "insert into public.room_reactions(room_id,user_id,emoji) values($1,$2,'👍')",
      ]) {
        await read(friend, insert, [room, friend]);
        await assert.rejects(() => read(staff, insert, [room, staff]), /row-level security/);
      }
    }
    await check();
    await db.exec(migration("20261217180200_room_and_feed_policy_performance"));
    await check();
    const policies = (
      await db.query(
        "select policyname from pg_policies where schemaname='public' and tablename='moments' and cmd='SELECT' and permissive='PERMISSIVE'",
      )
    ).rows;
    assert.deepEqual(policies, [{ policyname: "release_moment_friends" }]);
  },
);
