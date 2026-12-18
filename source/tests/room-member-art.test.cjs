const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

const sql = readFileSync(path.resolve(__dirname, "../supabase/migrations/20261218230000_room_member_art.sql"), "utf8");

// A minimal local fixture. No external connection, production data or table grants.
const schema = `
  create role anon;
  create role authenticated;
  create schema private;
  grant usage on schema private to authenticated, anon;
  create type public.cosmetic_type as enum ('frame','entrance','chat_bubble','mic_skin','badge');
  create table public.rooms(id uuid primary key, is_live boolean);
  create table public.room_members(room_id uuid, user_id uuid, visit_id uuid, last_seen_at timestamptz default now(), primary key(room_id,user_id));
  create table public.room_visits(id uuid primary key, room_id uuid, user_id uuid, last_seen_at timestamptz default now(), ended_at timestamptz);
  create table public.cosmetics(id uuid default gen_random_uuid() primary key, sku text unique, type public.cosmetic_type, name text, active boolean, coin_price bigint);
  create table public.user_cosmetics(user_id uuid, cosmetic_id uuid, equipped boolean, expires_at timestamptz, source text, primary key(user_id,cosmetic_id));
  create table public.account_controls(user_id uuid primary key, status text);
  create table public.room_bans(room_id uuid, user_id uuid, expires_at timestamptz);
  create table private.blocks(a uuid,b uuid);
  create table private.hidden(room_id uuid,user_id uuid);
  create table private.holds(user_id uuid, scope text, room_id uuid);
  create function private.room_trust_blocked(uuid,uuid) returns boolean language sql stable as $$
    select exists(select from private.blocks where (a=$1 and b=$2) or (a=$2 and b=$1))
  $$;
  create function private.room_staff_hidden(uuid,uuid) returns boolean language sql stable as $$
    select exists(select from private.hidden where room_id=$1 and user_id=$2)
  $$;
  create function private.live_restricted(uuid,text,uuid default null) returns boolean language sql stable as $$
    select exists(select from private.holds where user_id=$1 and scope=$2 and room_id is not distinct from $3)
  $$;
  create function private.assert_active() returns uuid language plpgsql stable as $$
  declare caller uuid := nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  begin
    if caller is null or private.live_restricted(caller,'GLOBAL_ACCOUNT') or
       exists(select from public.account_controls where user_id=caller and status <> 'active') then
      raise exception 'Access restricted' using errcode='42501';
    end if;
    return caller;
  end;
  $$;
`;

test("room_member_art projects only live, visible and equipped room styles", { timeout: 60000 }, async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(schema);
  await db.exec(sql);
  const [room, other, viewer, peer, outsider] = Array.from({ length: 5 }, () => randomUUID());
  await db.query("insert into public.rooms values ($1,true), ($2,true)", [room, other]);
  for (const [member, roomId] of [[viewer, room], [peer, room], [outsider, other]]) {
    const visit = randomUUID();
    await db.query("insert into public.room_visits(id,room_id,user_id) values ($1,$2,$3)", [visit, roomId, member]);
    await db.query("insert into public.room_members(room_id,user_id,visit_id) values ($1,$2,$3)", [roomId, member, visit]);
  }
  await db.exec(`
    insert into public.cosmetics(sku,type,name,active,coin_price) values
      ('halo','frame','Halo',true,1), ('ride','entrance','Ride',true,2),
      ('glass','chat_bubble','Glass',true,3), ('retired','frame','Retired',false,4),
      ('expired','entrance','Expired',true,5), ('bag','frame','Unequipped',true,6),
      ('mic','mic_skin','Mic',true,7), ('award','badge','Award',true,8);
  `);
  for (const member of [viewer, peer, outsider]) {
    await db.query(`
      insert into public.user_cosmetics(user_id,cosmetic_id,equipped,expires_at,source)
      select $1, id, sku <> 'bag',
        case sku when 'expired' then now() - interval '1 minute' when 'ride' then now() + interval '1 hour' end,
        'private-acquisition-source'
      from public.cosmetics
    `, [member]);
  }

  // Roll back each variation, including expected permission failures.
  async function run({ before, args = [], user = viewer, role = "authenticated",
    statement = "select * from public.room_member_art($1, $2::uuid[]) order by cosmetics->>'sku'",
    params = [room, [peer]] } = {}) {
    await db.exec("begin");
    try {
      if (before) await db.query(before, args);
      await db.exec(role === "anon" ? "set local role anon" : "set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? ""]);
      return (await db.query(statement, params)).rows;
    } finally { await db.exec("rollback"); }
  }

  await t.test("only requested people and allowed art fields return, even with repeated IDs", async () => {
    const rows = await run({ params: [room, [peer, peer, outsider, randomUUID(), null]] });
    assert.deepEqual(rows.map(row => row.cosmetics), [
      { type: "chat_bubble", sku: "glass", name: "Glass", active: true },
      { type: "frame", sku: "halo", name: "Halo", active: true },
      { type: "entrance", sku: "ride", name: "Ride", active: true },
    ]);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ["cosmetics", "equipped", "expires_at", "user_id"]);
      assert.equal(row.user_id, peer);
      assert.equal(row.equipped, true);
    }
    assert.equal(rows[0].expires_at, null);
    assert.ok(rows[2].expires_at);
    assert.equal((await run({ params: [room, [viewer, peer]] })).length, 6);
  });
  await t.test("neither function grants anonymous access or raw inventory access", async () => {
    for (const ns of ["public", "private"]) {
      await assert.rejects(run({ role: "anon", statement: `select * from ${ns}.room_member_art($1,$2::uuid[])` }), { code: "42501" });
    }
    await assert.rejects(run({ user: null }), { code: "42501" });
    await assert.rejects(run({ statement: "select * from public.user_cosmetics", params: [] }), { code: "42501" });
  });
  await t.test("the 40-target limit precedes deduplication and rejects multidimensional input", async () => {
    assert.equal((await run({ params: [room, Array(40).fill(peer)] })).length, 3);
    await assert.rejects(run({ params: [room, Array(41).fill(peer)] }), { code: "22023" });
    await assert.rejects(run({ params: [room, [[peer]]] }), { code: "22023" });
    for (const params of [[room, []], [room, null], [null, [peer]]]) assert.deepEqual(await run({ params }), []);
  });
  await t.test("room scope prevents cross-room reads and access to ended rooms", async () => {
    assert.deepEqual(await run({ params: [room, [outsider]] }), []);
    assert.deepEqual(await run({ params: [other, [outsider]] }), []);
    assert.deepEqual(await run({ user: outsider }), []);
    assert.deepEqual(await run({ before: "update public.rooms set is_live=false where id=$1", args: [room] }), []);
  });
  for (const [who, id] of [["viewer", viewer], ["peer", peer]]) {
    await t.test(`${who} must have a fresh membership and matching, fresh, open visit`, async () => {
      for (const before of [
        "update public.room_members set last_seen_at=now()-interval '90 seconds' where user_id=$1",
        "update public.room_visits set last_seen_at=now()-interval '90 seconds' where user_id=$1",
        "update public.room_visits set ended_at=now() where user_id=$1",
        "update public.room_visits set room_id=gen_random_uuid() where user_id=$1",
        "update public.room_visits set user_id=gen_random_uuid() where user_id=$1",
        "update public.room_members set visit_id=gen_random_uuid() where user_id=$1",
      ]) assert.deepEqual(await run({ before, args: [id] }), [], before);
    });
    await t.test(`${who} room bans and holds apply only in the affected room`, async () => {
      for (const before of [
        "insert into public.room_bans values($1,$2,null)",
        "insert into public.room_bans values($1,$2,now()+interval '1 minute')",
        "insert into private.holds values($2,'ROOM_ACCESS',$1)",
      ]) {
        assert.deepEqual(await run({ before, args: [room, id] }), []);
        assert.equal((await run({ before, args: [other, id] })).length, 3);
      }
      assert.equal((await run({ before: "insert into public.room_bans values($1,$2,now())", args: [room, id] })).length, 3);
    });
  }
  await t.test("mutual blocks and hidden staff omit the affected person only", async () => {
    for (const [before, args] of [
      ["insert into private.blocks values($1,$2)", [viewer, peer]],
      ["insert into private.blocks values($1,$2)", [peer, viewer]],
      ["insert into private.hidden values($1,$2)", [room, peer]],
    ]) {
      const rows = await run({ before, args, params: [room, [peer, viewer]] });
      assert.deepEqual(rows.map(row => row.user_id), [viewer, viewer, viewer]);
    }
  });
  await t.test("account holds reject the viewer and suppress a restricted peer without revealing why", async () => {
    for (const before of [
      "insert into private.holds values($1,'GLOBAL_ACCOUNT',null)",
      "insert into public.account_controls values($1,'suspended')",
      "insert into public.account_controls values($1,'deletion_pending')",
    ]) {
      await assert.rejects(run({ before, args: [viewer] }), { code: "42501" });
      assert.deepEqual(await run({ before, args: [peer] }), []);
    }
  });
});
