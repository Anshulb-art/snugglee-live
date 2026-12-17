const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { makeDatabase, asUser, action } = require("./database-harness.cjs");
const [host, cohost, a, b, c, d, room, other] = Array.from({ length: 8 }, () => randomUUID());

async function setup(t, beforeMigration) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const migration of [
    "0005_profile_level_progress_details.sql",
    "20260918200411_room_share_links.sql",
    "20260918201612_live_room_control_system.sql",
  ])
    await db.exec(fs.readFileSync(__dirname + "/../supabase/migrations/" + migration, "utf8"));
  for (const [i, id] of [host, cohost, a, b, c, d].entries()) {
    await db.query("insert into auth.users(id) values ($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,display_name,username) values ($1,$2,$3,$3)", [
      id,
      100001 + i,
      "Member" + (100001 + i),
    ]);
  }
  await db.query(
    "insert into public.rooms(id,room_id,created_by,name,is_live) values ($1,839270,$2,'Cafe',true),($3,839271,$4,'Garden',true)",
    [room, host, other, b],
  );
  const rpc = (id, fn, action, payload = {}, target = room) =>
    asUser(
      db,
      id,
      async () =>
        (await db.query("select public." + fn + "($1,$2,$3) result", [target, action, payload])).rows[0]
          .result,
    );
  const join = (id, target = room) => rpc(id, "room_session", "join", { visitId: randomUUID() }, target);
  const live = (id, action, payload) => rpc(id, "live_room", action, payload);
  const invite = async (id, target, seat = 2) => {
    await live(id, "invite_mic", { userId: target, seat });
    return (await live(target, "snapshot")).invites.find((row) => row.user_id === target).id;
  };
  const block = (id, target) =>
    asUser(db, id, () =>
      db.query("insert into public.user_blocks(blocker_id,blocked_id) values ($1,$2)", [id, target]),
    );
  const post = (id, body, reply = null, target = room) =>
    asUser(
      db,
      id,
      async () =>
        (
          await db.query(
            "insert into public.room_messages(room_id,user_id,body,reply_to) values ($1,$2,$3,$4) returning id",
            [target, id, body, reply],
          )
        ).rows[0].id,
    );
  for (const id of [host, cohost, a, b, c, d]) assert.equal((await join(id)).ok, true);
  await db.query("update public.room_members set room_role='cohost' where user_id=$1", [cohost]);
  const fixture = { db, live, invite, post, join, block, rpc };
  if (beforeMigration) await beforeMigration(fixture);
  await db.exec(fs.readFileSync(__dirname + "/../supabase/migrations/20261217180000_room_trust.sql", "utf8"));
  return fixture;
}

test(
  "Room chat caps rapid sends across sessions and rooms without silencing other members",
  { timeout: 60000 },
  async (t) => {
    const { db, post, join, rpc } = await setup(t);
    for (const fake of ["2000-01-01", "2099-01-01"]) {
      await asUser(db, a, () =>
        db.query("insert into public.room_messages(room_id,user_id,body,created_at) values ($1,$2,$3,$4)", [
          room,
          a,
          "hello " + fake,
          fake,
        ]),
      );
    }
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.room_messages where user_id=$1 and created_at between now()-interval '10 seconds' and now()",
          [a],
        )
      ).rows[0].n,
      2,
    );
    for (let i = 0; i < 6; i++) await post(a, "line " + i);
    await assert.rejects(post(a, "overflow"), /slow down/i);
    await post(b, "all good");
    await join(a, other);
    await assert.rejects(post(a, "changed room", null, other), /slow down/i);
    await db.query(
      "update public.room_messages set created_at=now()-interval '70 seconds' where user_id=$1",
      [a],
    );
    await post(a, "back online", null, other);
    await join(a);
    await rpc(host, "live_moderation", "restrict", { userId: a, scope: "ROOM_CHAT", minutes: 5 });
    await assert.rejects(post(a, "muted"), /chat access/i);
    await post(b, "still here");
  },
);

test(
  "Room chat checks batch inserts, sustained traffic, empty text and repeat messages",
  { timeout: 60000 },
  async (t) => {
    const { db, post } = await setup(t);
    await assert.rejects(
      asUser(db, a, () =>
        db.query(
          "insert into public.room_messages(room_id,user_id,body) select $1,$2,'bulk '||n from generate_series(1,9) n",
          [room, a],
        ),
      ),
      /slow down/i,
    );
    assert.equal(
      (await db.query("select count(*)::int n from public.room_messages where user_id=$1", [a])).rows[0].n,
      0,
    );
    await assert.rejects(post(a, " \n\t\u200b"), /enter a message/i);
    await post(a, "Hello room");
    await post(a, "HELLO   ROOM");
    await assert.rejects(post(a, "he\u200bllo\nroom"), /same message/i);
    await post(a, "हाय 👋🏾");
    await db.query(
      "insert into public.room_messages(room_id,user_id,body,created_at) select $1,$2,'earlier '||n,now()-interval '35 seconds' from generate_series(1,35) n",
      [room, b],
    );
    await assert.rejects(post(b, "new thread"), /slow down/i);
    await asUser(db, c, () =>
      assert.rejects(
        db.query("insert into public.room_messages(room_id,user_id,body) values ($1,$2,'pretend')", [
          room,
          d,
        ]),
        /own|row-level security/i,
      ),
    );
    await post(d, "real sender");
    await db.query(
      "update public.room_members set last_seen_at=now()-interval '2 minutes' where user_id=$1",
      [host],
    );
    await assert.rejects(post(host, "offline host"), /join this live room/i);
  },
);

test(
  "A block cancels pending mic invites, prevents replies both ways and keeps moderation available",
  { timeout: 60000 },
  async (t) => {
    const { db, live, invite, post, block, rpc } = await setup(t);
    const first = await post(cohost, "Welcome");
    const second = await post(a, "Thanks", first);
    const id = await invite(cohost, a);
    const result = await asUser(db, a, () => action(db, "block", { userId: cohost, blocked: true }));
    assert.equal(result.ok, true);
    assert.equal((await live(a, "snapshot")).invites.length, 0);
    await assert.rejects(live(a, "accept_invite", { id }), /expired/i);
    await assert.rejects(invite(cohost, a), /unavailable/i);
    await assert.rejects(post(cohost, "hi", second), /unavailable/i);
    await assert.rejects(post(a, "hi", first), /unavailable/i);
    const report = await asUser(db, a, () =>
      action(db, "report", { messageId: first, category: "spam", note: "Repeat invites" }),
    );
    assert.ok(report.id);
    await post(b, "Thanks too", first);
    await post(a, "Good to see everyone");
    await block(cohost, b);
    await assert.rejects(invite(cohost, b), /unavailable/i);
    const otherId = await invite(host, a);
    assert.equal((await live(a, "accept_invite", { id: otherId })).seat, 2);
    assert.equal((await live(a, "snapshot")).me.micMuted, true);
    await rpc(cohost, "live_moderation", "restrict", { userId: a, scope: "ROOM_CHAT", minutes: 5 });
    await assert.rejects(post(a, "after moderation"), /chat access/i);
    assert.equal(
      (await db.query("select status from public.room_mic_invites where id=$1", [id])).rows[0].status,
      "cancelled",
    );
  },
);

test(
  "A declined invitation buys quiet time across hosts, while the listener can still request a seat",
  { timeout: 60000 },
  async (t) => {
    const { db, live, invite, rpc } = await setup(t);
    const id = await invite(host, a);
    await live(a, "decline_invite", { id });
    await assert.rejects(invite(cohost, a, 3), /unavailable/i);
    await assert.rejects(invite(host, a), /unavailable/i);
    await rpc(a, "room_mic_action", "request", { preferredSeat: 2 });
    await rpc(host, "room_mic_action", "accept", { targetUserId: a });
    assert.equal((await live(a, "snapshot")).me.micMuted, true);
    const next = await invite(host, b, 3);
    await live(b, "decline_invite", { id: next });
    await db.query("update public.room_mic_invites set created_at=now()-interval '11 minutes' where id=$1", [
      next,
    ]);
    const retry = await invite(cohost, b, 3);
    assert.equal((await live(b, "accept_invite", { id: retry })).seat, 3);
  },
);

test(
  "Cancelling cannot reset listener or sender limits, and guard functions stay private",
  { timeout: 60000 },
  async (t) => {
    const { db, live, invite } = await setup(t);
    for (const sender of [host, cohost]) {
      const id = await invite(sender, a);
      await live(sender, "cancel_invite", { id });
    }
    await assert.rejects(invite(host, a), /unavailable/i);
    await db.query(
      "insert into public.room_mic_invites(room_id,user_id,invited_by,seat_number,status) select $1,$2,$3,2,'cancelled' from generate_series(1,9)",
      [room, b, host],
    );
    await assert.rejects(invite(host, c), /slow down/i);
    await invite(cohost, c);
    await asUser(db, b, async () => {
      await assert.rejects(
        db.query(
          "insert into public.room_mic_invites(room_id,user_id,invited_by,seat_number) values ($1,$2,$3,4)",
          [room, c, b],
        ),
        /permission denied|row-level security/i,
      );
      const rows = (
        await db.query(
          "select proname,has_function_privilege('authenticated',p.oid,'execute') as member,has_function_privilege('anon',p.oid,'execute') as guest from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname like 'room_trust_%'",
        )
      ).rows;
      assert.ok(rows.length >= 3);
      assert.ok(rows.every((r) => !r.member && !r.guest));
    });
  },
);

test(
  "Upgrade releases blocked reservations and preserves unrelated invitations",
  { timeout: 60000 },
  async (t) => {
    let blockedId, validId;
    const { live, db } = await setup(t, async ({ block, invite }) => {
      blockedId = await invite(cohost, a, 2);
      validId = await invite(host, b, 3);
      await block(a, cohost);
    });
    assert.deepEqual(
      (await live(host, "snapshot")).invites.map((row) => row.id),
      [validId],
    );
    assert.equal(
      (await db.query("select status from public.room_mic_invites where id=$1", [blockedId])).rows[0].status,
      "cancelled",
    );
    await asUser(db, a, () => action(db, "block", { userId: cohost, blocked: false }));
    await assert.rejects(live(a, "accept_invite", { id: blockedId }), /expired/i);
    assert.equal((await live(b, "accept_invite", { id: validId })).seat, 3);
  },
);

// PGlite is single-connection. The native test runner provisions an isolated
// loopback database per test and can verify transaction interleaving directly.
if (process.env.SNUGGLEE_TEST_DATABASE_URL)
  test("Concurrent sends and blocks wait for earlier uncommitted writes", { timeout: 60000 }, async (t) => {
    const { db, post, invite, live } = await setup(t);
    const target = new URL(process.env.SNUGGLEE_TEST_DATABASE_URL);
    assert.ok(["127.0.0.1", "localhost"].includes(target.hostname));
    target.pathname = "/" + (await db.query("select current_database() name")).rows[0].name;
    const { Client } = require("pg");
    const second = new Client({ connectionString: target.toString() });
    await second.connect();
    const peer = { exec: (sql) => second.query(sql), query: (sql, params) => second.query(sql, params) };
    async function overlap(first, other) {
      await db.exec("begin");
      let result;
      try {
        await first();
        result = other().then(
          () => "ok",
          (err) => err.message,
        );
        const until = Date.now() + 5000;
        while (
          !(
            await db.query("select 1 from pg_locks where pid=$1 and locktype='advisory' and not granted", [
              second.processID,
            ])
          ).rows.length
        ) {
          assert.ok(Date.now() < until, "Second writer did not wait for the first");
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        await db.exec("commit");
        return await result;
      } catch (e) {
        await db.exec("rollback");
        await result;
        throw e;
      }
    }
    try {
      for (let i = 0; i < 7; i++) await post(a, "line " + i);
      const ninth = await overlap(
        () => post(a, "eighth"),
        () =>
          asUser(peer, a, () =>
            peer.query("insert into public.room_messages(room_id,user_id,body) values ($1,$2,'ninth')", [
              room,
              a,
            ]),
          ),
      );
      assert.match(ninth, /slow down/i);
      const blocked = await overlap(
        () => invite(cohost, a),
        () => asUser(peer, a, () => action(peer, "block", { userId: cohost, blocked: true })),
      );
      assert.equal(blocked, "ok");
      assert.equal((await live(a, "snapshot")).invites.length, 0);
    } finally {
      await second.end();
    }
  });
