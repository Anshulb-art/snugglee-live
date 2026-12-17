const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => readFileSync(__dirname + "/../supabase/migrations/" + name + ".sql", "utf8");

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const name of [
    "0005_profile_level_progress_details",
    "20260918200411_room_share_links",
    "20260918201612_live_room_control_system",
    "20261217142807_gift_currency_progression",
    "20261217190000_live_room_discovery",
  ])
    await db.exec(migration(name));
  let number = 830000;
  const person = async (name, role = "user") => {
    const id = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [id]);
    // The owner account has a fixed public ID and system spending rights.
    await db.query(
      "insert into public.profiles(id,public_id,display_name,username,role,unlimited_system_spend) values($1,$2,$3,$3,$4,$5)",
      [id, role === "owner" ? 1000 : ++number, "discover" + name, role, role === "owner"],
    );
    return id;
  };
  const persons = async (...names) => {
    const ids = [];
    for (const name of names) ids.push(await person(name));
    return ids;
  };
  let publicId = 930000;
  const room = async (host, name, options = {}) => {
    const id = randomUUID();
    await db.query(
      "insert into public.rooms(id,room_id,created_by,name,is_live,is_private,is_primary,updated_at) values($1,$2,$3,$4,$5,$6,$7,now()-($8||' minutes')::interval)",
      [id, ++publicId, host, name, options.live ?? true, options.private ?? false, options.primary ?? true, String(options.ageMinutes ?? 60)],
    );
    return id;
  };
  // Presence is written by the server in production. Tests place it directly.
  const present = (roomId, user, seat = null, secondsAgo = 0) =>
    db.query(
      "insert into public.room_members(room_id,user_id,room_role,seat_number,last_seen_at) values($1,$2,$3,$4,now()-($5||' seconds')::interval)",
      [roomId, user, seat === 1 ? "host" : "listener", seat, String(secondsAgo)],
    );
  const discover = (viewer, limit = 40) =>
    asUser(db, viewer, async () => (await db.query("select public.discover_live_rooms($1) rooms", [limit])).rows[0].rooms);
  return { db, person, persons, room, present, discover };
}

test("Live rooms are listed by who is there now, with exact counts and one room per host", { timeout: 90000 }, async (t) => {
  const { db, persons, room, present, discover } = await setup(t);
  const [busyHost, quietHost, emptyHost, viewer, a, b, away] = await persons("busy", "quiet", "empty", "viewer", "aaa", "bbb", "away");
  const busy = await room(busyHost, "Busy", { ageMinutes: 180 });
  const quiet = await room(quietHost, "Quiet", { ageMinutes: 120 });
  const empty = await room(emptyHost, "Just edited", { ageMinutes: 0 });
  const second = await room(busyHost, "Second room", { ageMinutes: 1, primary: false });
  await room(emptyHost, "Private", { private: true, ageMinutes: 0, primary: false });
  await room(quietHost, "Ended", { live: false, ageMinutes: 0, primary: false });
  await present(busy, busyHost, 1);
  await present(busy, a, 2);
  await present(busy, b);
  await present(busy, away, null, 120); // left two minutes ago
  await present(quiet, quietHost, 1);

  const rooms = await discover(viewer);
  assert.deepEqual(rooms.map((r) => r.name), ["Busy", "Quiet", "Just edited"], "the newest edit no longer wins over people");
  assert.deepEqual(rooms.map((r) => [r.listeners, r.speakers]), [[3, 2], [1, 1], [0, 0]]);
  assert.deepEqual(rooms.map((r) => r.heat), [3 * 10 + 2 * 5 + 5, 10 + 5 + 5, 0]);
  assert.equal(rooms[0].id, busy);
  assert.equal(rooms[0].creator.display_name, "discoverbusy");
  assert.equal(rooms[0].creator.id, busyHost);
  assert.ok(!("password_hash" in rooms[0]));
  assert.deepEqual(rooms.map((r) => r.id), [busy, quiet, empty]);

  // A host's quieter second room replaces the first only when it becomes the busier one.
  for (const id of [a, b]) await db.query("update public.room_members set room_id=$1 where user_id=$2", [second, id]);
  await present(second, viewer);
  assert.deepEqual((await discover(viewer)).map((r) => r.name), ["Second room", "Quiet", "Just edited"]);

  assert.equal((await discover(viewer, 1)).length, 1);
  assert.equal((await discover(viewer, 0)).length, 1, "the limit is clamped rather than trusted");
  assert.equal((await discover(viewer, 100000)).length, 3);
});

test("Recent gifts lift a room, while old, staff and system gifts do not", { timeout: 90000 }, async (t) => {
  const { db, persons, room, present, discover } = await setup(t);
  const [giftedHost, talkHost, viewer, fan] = await persons("gifted", "talk", "viewer", "fan");
  const gifted = await room(giftedHost, "Gifted");
  const talk = await room(talkHost, "Talk");
  await present(talk, talkHost, 1);
  await present(talk, fan);
  const gift = (await db.query("select id from public.gift_catalog limit 1")).rows[0].id;
  const send = (coins, minutesAgo, flags = {}) =>
    db.query(
      "insert into public.gift_receipts(sender_id,recipient_id,gift_id,quantity,coin_value,room_id,created_at,system_spend,staff_send) values($1,$2,$3,1,$4,$5,now()-($6||' minutes')::interval,$7,$8)",
      [fan, giftedHost, gift, coins, gifted, String(minutesAgo), flags.system ?? false, flags.staff ?? false],
    );
  const heat = async () => Object.fromEntries((await discover(viewer)).map((r) => [r.name, r.heat]));

  assert.deepEqual(await heat(), { Talk: 30, Gifted: 0 });
  await send(5000, 20); // too old
  await send(5000, 1, { system: true });
  await send(5000, 1, { staff: true });
  assert.deepEqual(await heat(), { Talk: 30, Gifted: 0 });
  await send(400, 2);
  assert.deepEqual(await heat(), { Talk: 30, Gifted: 20 });
  await send(400, 1);
  assert.deepEqual((await discover(viewer)).map((r) => r.name), ["Gifted", "Talk"]);
  await send(1000000, 1);
  assert.equal((await heat()).Gifted, 200, "one large gift cannot buy the top of the list for ever");
});

test("Blocked hosts, banned rooms, hidden staff and restricted accounts are respected", { timeout: 90000 }, async (t) => {
  const { db, person, persons, room, present, discover } = await setup(t);
  const [host, other, viewer, blocker, banned, restricted] = await persons("host", "other", "viewer", "blocker", "banned", "restricted");
  const staff = await person("staff", "owner");
  const main = await room(host, "Main");
  const side = await room(other, "Side");
  await present(main, host, 1);
  await present(main, staff);
  await db.query("insert into private.room_staff_visibility(room_id,user_id,invisible) values($1,$2,true)", [main, staff]);
  const names = async (user) => (await discover(user)).map((r) => r.name);

  const listed = await discover(viewer);
  assert.deepEqual(listed.map((r) => r.name), ["Main", "Side"]);
  assert.equal(listed[0].listeners, 1, "invisible staff are not counted");

  await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [blocker, host]);
  assert.deepEqual(await names(blocker), ["Side"], "a room is not suggested to someone who blocked its host");
  await db.query("insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)", [other, viewer]);
  assert.deepEqual(await names(viewer), ["Main"], "nor to someone its host blocked");

  await db.query("insert into public.room_bans(room_id,user_id,blocked_by,expires_at) values($1,$2,$3,now()+interval '1 hour')", [main, banned, host]);
  assert.deepEqual(await names(banned), ["Side"]);
  await db.query("update public.room_bans set expires_at=now()-interval '1 minute' where user_id=$1", [banned]);
  assert.deepEqual(await names(banned), ["Main", "Side"], "an expired ban no longer hides the room");

  await db.query("insert into public.account_controls(user_id,status,reason) values($1,'suspended','test')", [restricted]);
  assert.deepEqual(await discover(restricted), []);

  // Signed-out visitors are refused.
  await db.exec("set role anon");
  try {
    await assert.rejects(db.query("select public.discover_live_rooms(5)"), (e) => e.code === "42501");
  } finally {
    await db.exec("reset role");
  }
  // Calling the private function directly gives a member no wider view.
  await asUser(db, viewer, async () => {
    const direct = (await db.query("select private.discover_live_rooms(5) rooms")).rows[0].rooms;
    assert.deepEqual(direct.map((r) => r.name), ["Main"]);
  });
});

test("Counts stay exact in rooms larger than one API page", { timeout: 120000 }, async (t) => {
  const { db, persons, room, discover } = await setup(t);
  const [host, viewer] = await persons("host", "viewer");
  const big = await room(host, "Arena");
  await db.exec(`
    insert into auth.users(id) select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid from generate_series(1,1100) i;
    insert into public.profiles(id,public_id,display_name,username)
      select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid, 840000+i, 'Listener'||i, 'listener'||i from generate_series(1,1100) i;
    insert into public.room_members(room_id,user_id,room_role,last_seen_at)
      select '${big}', ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid, 'listener', now() from generate_series(1,1100) i;
  `);
  const [arena] = await discover(viewer);
  assert.equal(arena.listeners, 1100);
  assert.equal(arena.speakers, 0);
});
