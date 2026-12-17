const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

const migration = (name) => readFileSync(__dirname + "/../supabase/migrations/" + name + ".sql", "utf8");
const hardening = migration("20261217190100_review_hardening");

async function setup(t, options = {}) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const name of [
    "20260917085852_staff_awards_owner_analytics",
    "20260917174921_profile_visitors",
    "20260918120000_social_presence_profile_and_analytics",
    "20261211001500_age_confirmation",
  ])
    await db.exec(migration(name));
  const ids = { owner: randomUUID(), ana: randomUUID(), ben: randomUUID(), hidden: randomUUID(), noProfile: randomUUID() };
  const people = [
    [ids.owner, 1000, "owner"],
    [ids.ana, 77101, "user"],
    [ids.ben, 77102, "user"],
    [ids.hidden, 77103, "user"],
  ];
  for (const [id, publicId, role] of people) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query(
      "insert into public.profiles(id,public_id,role,username,display_name,unlimited_system_spend) values($1,$2,$3,$4,$4,$5)",
      [id, publicId, role, "harden" + publicId, role === "owner"],
    );
    await db.query(
      "insert into public.user_preferences(user_id,show_online_status) values($1,$2) on conflict(user_id) do update set show_online_status=excluded.show_online_status",
      [id, id !== ids.hidden],
    );
    await db.query("insert into public.user_presence(user_id) values($1) on conflict do nothing", [id]);
    await db.query(
      "insert into public.account_age_confirmations(user_id,birth_date,is_adult) values($1,'1990-01-01',true) on conflict do nothing",
      [id],
    );
  }
  // Signed in, but the profile row was never created.
  await db.query("insert into auth.users(id) values($1)", [ids.noProfile]);
  if (options.apply !== false) await db.exec(hardening);
  const rows = async (id, sql, args = []) => (await asUser(db, id, () => db.query(sql, args))).rows;
  return { db, ids, rows };
}

test("Platform analytics refuses a signed-in account that has no profile", async (t) => {
  const { db, ids, rows } = await setup(t, { apply: false });
  const call = (id) => rows(id, "select public.super_admin_analytics() as report");

  // Before: the role check let a missing role through; only an unrelated
  // constraint on the next statement happened to stop the call.
  await assert.rejects(() => call(ids.noProfile), (error) => !/Super admin access required/.test(error.message));

  await db.exec(hardening);
  await assert.rejects(() => call(ids.noProfile), /Super admin access required/);
  await assert.rejects(() => call(ids.ana), /Super admin access required/);
  const [{ report }] = await call(ids.owner);
  assert.equal(typeof report, "object");
  assert.ok(report && Object.keys(report).length > 0, "the owner still receives the report");
});

test("Cached provider notices are removed and real translations are kept", async (t) => {
  const { db, ids } = await setup(t, { apply: false });
  const chat = randomUUID(), room = randomUUID();
  await db.query("insert into public.conversations(id) values($1)", [chat]);
  await db.query("insert into public.conversation_members(conversation_id,user_id) values($1,$2),($1,$3)", [chat, ids.ana, ids.ben]);
  await db.query("insert into public.rooms(id,created_by,name) values($1,$2,'Translations')", [room, ids.ana]);
  const bodies = [
    ["MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN 10 HOURS 20 MINUTES 05 SECONDS VISIT HTTPS://MYMEMORY.TRANSLATED.NET/DOC/USAGELIMITS.PHP TO TRANSLATE MORE", false],
    ["QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS", false],
    ["  mymemory warning: quota", false],
    ["INVALID LANGUAGE PAIR SPECIFIED. EXAMPLE: LANGPAIR=EN|IT USING 2 LETTER ISO OR RFC3066 LIKE ZH-CN.", false],
    ["How are you?", true],
    ["My memory of that day is a warning to us all", true],
    ["The query length limit exceeded what I expected", true],
  ];
  for (const table of ["direct", "room"]) {
    for (const [body] of bodies) {
      const id = randomUUID();
      if (table === "direct") {
        await db.query("insert into public.direct_messages(id,conversation_id,sender_id,body) values($1,$2,$3,'original')", [id, chat, ids.ana]);
        await db.query("insert into public.message_translations(message_id,language_code,translated_body,provider) values($1,'en',$2,'mymemory')", [id, body]);
      } else {
        await db.query("insert into public.room_messages(id,room_id,user_id,body) values($1,$2,$3,'original')", [id, room, ids.ana]);
        await db.query("insert into public.room_message_translations(message_id,language_code,translated_body,provider) values($1,'en',$2,'mymemory')", [id, body]);
      }
    }
  }
  await db.exec(hardening);
  const kept = bodies.filter(([, keep]) => keep).map(([body]) => body).sort();
  for (const table of ["message_translations", "room_message_translations"]) {
    const left = (await db.query("select translated_body from public." + table + " order by 1")).rows.map((r) => r.translated_body);
    assert.deepEqual(left, kept, table);
  }
  // The original messages are never touched.
  assert.equal((await db.query("select count(*)::int as n from public.direct_messages")).rows[0].n, bodies.length);
  assert.equal((await db.query("select count(*)::int as n from public.room_messages")).rows[0].n, bodies.length);
});

test("Members can see who is online again, and nothing else about them", async (t) => {
  const before = await setup(t, { apply: false });
  const after = await setup(t);
  const view = async ({ ids, rows }) => {
    const name = new Map(Object.entries(ids).map(([key, id]) => [id, key]));
    const seen = {};
    for (const who of ["ana", "hidden", "noProfile"]) {
      seen[who] = {
        // The app reads this view for the green dot on friends, chats and profiles.
        online: (await rows(ids[who], "select user_id from public.visible_user_presence")).map((r) => name.get(r.user_id)).sort(),
        age: (await rows(ids[who], "select user_id from public.account_age_confirmations")).map((r) => name.get(r.user_id)).sort(),
        preferences: (await rows(ids[who], "select user_id from public.user_preferences")).map((r) => name.get(r.user_id)).sort(),
      };
    }
    return seen;
  };
  // Before: the setting lookup ran with the reader's own rights, so nobody
  // could ever see another member online.
  assert.deepEqual(await view(before), {
    ana: { online: ["ana"], age: ["ana"], preferences: ["ana"] },
    hidden: { online: ["hidden"], age: ["hidden"], preferences: ["hidden"] },
    noProfile: { online: [], age: [], preferences: [] },
  });
  // After: everyone who shares their status, and always yourself. A member who
  // switched the setting off stays invisible to others.
  assert.deepEqual(await view(after), {
    ana: { online: ["ana", "ben", "owner"], age: ["ana"], preferences: ["ana"] },
    hidden: { online: ["ana", "ben", "hidden", "owner"], age: ["hidden"], preferences: ["hidden"] },
    noProfile: { online: ["ana", "ben", "owner"], age: [], preferences: [] },
  });

  // Switching the setting takes effect immediately in both directions.
  await after.rows(after.ids.ben, "update public.user_preferences set show_online_status=false where user_id=$1", [after.ids.ben]);
  await after.rows(after.ids.hidden, "update public.user_preferences set show_online_status=true where user_id=$1", [after.ids.hidden]);
  assert.deepEqual((await view(after)).ana.online, ["ana", "hidden", "owner"]);

  const policies = (await after.db.query(
    "select policyname, qual from pg_policies where schemaname='public' and tablename in ('user_presence','account_age_confirmations') order by 1",
  )).rows;
  assert.deepEqual(policies.map((p) => p.policyname), ["age confirmation own read", "visible_presence"]);
  // The caller is resolved once per statement, not once per row.
  for (const policy of policies) {
    assert.match(policy.qual, /SELECT auth\.uid\(\)/i, policy.policyname);
    assert.doesNotMatch(policy.qual.replace(/\(\s*SELECT auth\.uid\(\)[^)]*\)/gi, ""), /auth\.uid\(\)/, policy.policyname);
  }
  // Visitors who are not signed in cannot use the helper, and members still
  // cannot write either table directly.
  const helper = (await after.db.query(
    "select has_function_privilege('anon','private.shares_online_status(uuid)','EXECUTE') as visitor, has_function_privilege('authenticated','private.shares_online_status(uuid)','EXECUTE') as member",
  )).rows[0];
  assert.deepEqual(helper, { visitor: false, member: true });
  await assert.rejects(() => after.rows(after.ids.ana, "update public.account_age_confirmations set is_adult=false"), /permission denied/);
  await assert.rejects(() => after.rows(after.ids.ana, "delete from public.user_presence"), /permission denied/);
});

test("The upgrade is repeatable and stops if the analytics function has changed", async (t) => {
  const { db, ids, rows } = await setup(t);
  const definition = async () => (await db.query("select pg_get_functiondef('public.super_admin_analytics()'::regprocedure) as text")).rows[0].text;
  const grants = async () => (await db.query(
    "select has_function_privilege('authenticated','public.super_admin_analytics()','EXECUTE') as member, has_function_privilege('anon','public.super_admin_analytics()','EXECUTE') as visitor",
  )).rows[0];
  const once = await definition();
  assert.equal(once.split("if r is null or r not in('owner','super_admin') then").length, 2);
  assert.deepEqual(await grants(), { member: true, visitor: false });

  await db.exec(hardening);
  assert.equal(await definition(), once, "a second run changes nothing");
  assert.deepEqual(await grants(), { member: true, visitor: false });
  // Without the scheduler extension the game-table job is skipped, not an error.
  assert.equal((await db.query("select to_regclass('cron.job') as jobs")).rows[0].jobs, null);

  await db.exec(
    "create or replace function public.super_admin_analytics() returns jsonb language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb; end;$$",
  );
  await assert.rejects(() => db.exec(hardening), /Review public\.super_admin_analytics before upgrading/);
  // The failed upgrade left nothing half applied.
  assert.deepEqual((await rows(ids.ana, "select public.super_admin_analytics() as report"))[0].report, {});
});
