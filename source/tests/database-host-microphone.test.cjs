const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { makeDatabase, asUser } = require("./database-harness.cjs");

test(
  "Hosts start on seat one muted, and both hosts and approved guests control their own microphones",
  { timeout: 60000 },
  async (t) => {
    const db = await makeDatabase();
    t.after(() => db.close());
    for (const name of [
      "0005_profile_level_progress_details.sql",
      "20260918200411_room_share_links.sql",
      "20260918201612_live_room_control_system.sql",
      "20261217180000_room_trust.sql",
      "20261217180100_live_room_theme_selection.sql",
      "20261217180200_room_and_feed_policy_performance.sql",
      "20261217180300_host_microphone_consent.sql",
    ]) {
      await db.exec(fs.readFileSync(__dirname + "/../supabase/migrations/" + name, "utf8"));
    }
    const host = randomUUID(),
      guest = randomUUID(),
      room = randomUUID();
    for (const [id, n] of [
      [host, 231234],
      [guest, 231235],
    ]) {
      await db.query("insert into auth.users(id) values($1)", [id]);
      await db.query("insert into public.profiles(id,public_id,display_name,username) values($1,$2,$3,$3)", [
        id,
        n,
        "voice" + n,
      ]);
    }
    await db.query(
      "insert into public.rooms(id,room_id,created_by,name,is_live)values($1,876512,$2,'Night room',true)",
      [room, host],
    );
    const call = (user, name, action, payload = {}) =>
      asUser(
        db,
        user,
        async () =>
          (await db.query("select public." + name + "($1,$2,$3) as result", [room, action, payload])).rows[0]
            .result,
      );
    const join = (id, visitId = randomUUID()) => call(id, "room_session", "join", { visitId });
    const snap = (id) => call(id, "live_room", "snapshot");
    const mic = (id, action, options) => call(id, "room_mic_action", action, options);
    const self = (id, muted) => mic(id, "self_mute", { muted });
    const visit = randomUUID();
    assert.ok((await join(host, visit)).ok);
    let result = await snap(host);
    assert.equal(result.members.find((p) => p.user_id === host).seat_number, 1);
    assert.equal(result.me.canPublish, true);
    assert.equal(result.me.micMuted, true);
    await self(host, false);
    assert.equal((await snap(host)).me.micMuted, false);
    await join(host, visit);
    assert.equal((await snap(host)).me.micMuted, false, "idempotent join preserves deliberate consent");
    await self(host, true);
    assert.equal((await snap(host)).me.micMuted, true);
    await join(guest);
    await assert.rejects(self(guest, false), /restricted/i);
    await mic(guest, "request");
    await mic(host, "accept", { targetUserId: guest });
    result = await snap(guest);
    assert.ok(result.members.find((p) => p.user_id === guest).seat_number > 1);
    assert.equal(result.me.canPublish, true);
    assert.equal(result.me.micMuted, true);
    await self(guest, false);
    assert.equal((await snap(guest)).me.micMuted, false);
    await call(host, "live_moderation", "restrict", { userId: guest, scope: "ROOM_MIC_MUTE", minutes: 5 });
    assert.equal((await snap(guest)).me.micMuted, true, "moderation silences the guest without a second guest action");
    await assert.rejects(self(guest, false), /restricted/i);
    await call(host, "live_moderation", "release_mic", { userId: guest });
    assert.equal((await snap(guest)).me.micMuted, true);
    await self(guest, false);
    await self(guest, true);
    assert.equal((await snap(guest)).me.micMuted, true);
    await self(host, false);
    await join(host);
    assert.equal((await snap(host)).me.micMuted, true, "new host visit starts muted again");
  },
);
