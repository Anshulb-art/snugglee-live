const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const { makeDatabase, asUser } = require("./database-harness.cjs");

function pickerKeys() {
  const { outputText } = ts.transpileModule(readFileSync(__dirname + "/../src/room/roomThemes.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  new Function("exports", "require", outputText)(result, () => 1);
  return result.LIVE_THEMES.map(({ key }) => key);
}

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const migration of [
    "0005_profile_level_progress_details",
    "20260918200411_room_share_links",
    "20260918201612_live_room_control_system",
    "20261217180000_room_trust",
    "20261217180100_live_room_theme_selection",
  ])
    await db.exec(readFileSync(__dirname + "/../supabase/migrations/" + migration + ".sql", "utf8"));
  const [host, member, visitor, room, other] = Array.from({ length: 5 }, () => randomUUID());
  for (const [i, id] of [host, member, visitor].entries()) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into public.profiles(id,public_id,display_name,username) values($1,$2,$3,$3)", [
      id,
      610021 + i,
      "roomtheme" + i,
    ]);
  }
  await db.query(
    "insert into public.rooms(id,room_id,created_by,name,is_live) values ($1,838411,$2,'Radio',true),($3,838412,$4,'Cafe',true)",
    [room, host, other, visitor],
  );
  const rpc = (id, sql, args) => asUser(db, id, async () => (await db.query(sql, args)).rows[0].result);
  const join = async (id, target = room) => {
    const visitId = randomUUID();
    const res = await rpc(id, "select public.room_session($1,'join',$2) result", [target, { visitId }]);
    assert.equal(res.ok, true);
    return visitId;
  };
  const save = (theme, id = host, target = room) =>
    rpc(id, "select public.set_live_room_theme($1,$2) result", [target, theme]);
  const snapshot = (id = member) => rpc(id, "select public.live_room($1,'snapshot') result", [room]);
  const version = async () =>
    (await db.query("select version::int as v from public.room_live_versions where room_id=$1", [room]))
      .rows[0].v;
  return { db, host, member, visitor, room, other, join, save, snapshot, version, rpc };
}

test("New rooms accept Sky Loft and live rooms preserve the exact server preset list", {timeout:60000}, async (t) => {
  const {db,host,member,join,rpc}=await setup(t);
  // PGlite resolves both branches of the password CASE even for public rooms.
  // Require our public creation flow to leave password processing untouched.
  if (!process.env.SNUGGLEE_TEST_DATABASE_URL) await db.exec(`
    create schema extensions;
    create function extensions.gen_salt(text,integer) returns text language plpgsql as $$begin raise exception 'Unexpected password set'; end$$;
    create function extensions.crypt(text,text) returns text language plpgsql as $$begin raise exception 'Unexpected password set'; end$$;
  `);
  const fresh=await rpc(host,"select public.room_session(null,'create',$1) result",[{name:'New loft',theme:'skyloft',seats:9}]);
  await join(host, fresh.roomId);
  await join(member, fresh.roomId);
  const read=()=>rpc(member,"select public.live_room($1,'snapshot') result",[fresh.roomId]);
  assert.equal((await read()).room.theme_key,'skyloft');
  await assert.rejects(rpc(host,'select public.set_live_room_theme($1,$2) result',[fresh.roomId,'skyloft']),e=>e.code==='22023');
  const background='https://cdn.example.test/storage/v1/object/public/room-backgrounds/'+host+'/'+fresh.roomId+'/builtin-v1-skyloft-'+randomUUID()+'.jpg';
  await rpc(host,"select public.live_room($1,'settings',$2) result",[fresh.roomId,{background}]);
  assert.equal((await read()).room.background_url,background);
});

test(
  "Every server preset reaches listeners without an upload and retries cause no second room write",
  { timeout: 60000 },
  async (t) => {
    const { host, member, room, join, save, snapshot, version, rpc } = await setup(t);
    await join(host);
    await join(member);
    await rpc(host, "select public.live_room($1,'settings',$2) result", [
      room,
      {
        background:
          "https://cdn.example.test/storage/v1/object/public/room-backgrounds/" +
          host +
          "/" +
          room +
          "/image.jpg",
        name: "On air",
        description: "Music tonight",
        games: false,
        gifts: false,
        announcement: "Welcome!",
        chat: false,
      },
    ]);
    const before = await snapshot();
    const initial = await version();
    assert.ok(before.room.background_url);
    // Even the already selected theme must clear a later photo override.
    assert.equal(await save(before.room.theme_key), before.room.theme_key);
    assert.equal(await version(), initial + 1);
    const cleared = await snapshot();
    assert.equal(cleared.room.background_url, null);
    assert.deepEqual(cleared.room, {
      ...before.room,
      background_url: null,
      updated_at: cleared.room.updated_at,
    });
    assert.deepEqual(cleared.settings, before.settings);
    assert.equal(await save(cleared.room.theme_key), cleared.room.theme_key);
    assert.equal(await version(), initial + 1);
    assert.deepEqual((await snapshot()).room, cleared.room);

    const keys = pickerKeys();
    assert.equal(keys.length, 24);
    assert.equal(new Set(keys).size, keys.length);
    for (const key of keys) {
      const current = (await snapshot()).room.theme_key;
      const count = await version();
      assert.equal(await save(key), key);
      assert.equal(await save(key), key);
      assert.equal(await version(), count + Number(current !== key));
      const visible = await snapshot();
      assert.equal(visible.room.theme_key, key);
      assert.equal(visible.room.background_url, null);
      assert.deepEqual(visible.settings, before.settings);
    }
    const last = await version();
    for (const key of [null, "", "Coast", "coast ", "unknown", "/other.jpg", "a".repeat(65536)]) {
      await assert.rejects(save(key), (e) => e.code === "22023");
    }
    assert.equal(await version(), last);
  },
);

test("Only a current admitted host may save a room scene", { timeout: 60000 }, async (t) => {
  const { db, host, member, visitor, room, other, join, save, version, rpc } = await setup(t);
  const permissions = await db.query(`
    select n.nspname, p.prosecdef, p.proconfig,
      has_function_privilege('authenticated',p.oid,'execute') as member,
      has_function_privilege('anon',p.oid,'execute') as anon
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where p.proname='set_live_room_theme' order by n.nspname`);
  assert.deepEqual(
    permissions.rows.map((r) => [r.nspname, r.prosecdef, r.member, r.anon]),
    [
      ["private", true, true, false],
      ["public", false, true, false],
    ],
  );
  for (const row of permissions.rows) assert.deepEqual(row.proconfig, ['search_path=""']);
  const denied = (promise) => assert.rejects(promise, (e) => e.code === "42501");
  await denied(save("royal"));
  const visit = await join(host);
  await join(member);
  await denied(save("royal", visitor));
  await denied(save("royal", member));
  await db.query("update public.room_members set room_role='cohost' where user_id=$1", [member]);
  await denied(save("royal", member));
  await denied(rpc(member, "select private.set_live_room_theme($1,'royal') result", [room]));
  await denied(save("royal", host, other));

  await db.query("insert into public.room_bans(room_id,user_id,blocked_by) values ($1,$2,$3)", [
    room,
    host,
    visitor,
  ]);
  await denied(save("royal"));
  await db.query("update public.room_bans set expires_at=now()-interval '1 minute' where user_id=$1", [host]);
  await db.query(
    "insert into private.live_restrictions(room_id,target_user_id,moderator_id,scope) values ($1,$2,$3,'ROOM_ACCESS')",
    [room, host, visitor],
  );
  await denied(save("royal"));
  await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [host]);
  await db.query(
    "insert into private.live_restrictions(target_user_id,moderator_id,scope) values ($1,$2,'GLOBAL_ACCOUNT')",
    [host, visitor],
  );
  await assert.rejects(save("royal"), /account access restricted/i);
  await db.query("update private.live_restrictions set revoked_at=now() where target_user_id=$1", [host]);
  assert.equal(await save("royal"), "royal");

  await db.query("update public.room_members set last_seen_at=now()-interval '91 seconds' where user_id=$1", [
    host,
  ]);
  await denied(save("jade"));
  await db.query("update public.room_members set last_seen_at=now() where user_id=$1", [host]);
  await db.query("update public.room_visits set ended_at=now() where id=$1", [visit]);
  await denied(save("jade"));
  await join(host);
  await db.query("update public.rooms set is_live=false where id=$1", [room]);
  const ended = await version();
  await denied(save("jade"));
  assert.equal(await version(), ended);
  assert.equal(
    (await db.query("select theme_key from public.rooms where id=$1", [room])).rows[0].theme_key,
    "royal",
  );
});
