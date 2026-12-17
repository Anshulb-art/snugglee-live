const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  for (const name of [
    "20261211001500_age_confirmation",
    "20261217150144_message_assist_permissions",
    "20261217162201_assist_plans",
  ])
    await db.exec(readFileSync("supabase/migrations/" + name + ".sql", "utf8"));
  const [a, b] = [randomUUID(), randomUUID()].sort();
  const chat = randomUUID();
  for (const [index, id] of [a, b].entries()) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query(
      "insert into public.profiles(id,public_id,role,username,display_name) values($1,$2,'user',$3,$3)",
      [id, 95230 + index, "test" + index],
    );
    await db.query("insert into public.account_age_confirmations(user_id,is_adult) values($1,true)", [id]);
  }
  await db.query(
    "insert into public.friendships(user_a,user_b,requested_by,status) values($1,$2,$1,'accepted')",
    [a, b],
  );
  await db.query("insert into public.conversations(id) values($1)", [chat]);
  await db.query("insert into public.conversation_members(conversation_id,user_id)values($1,$2),($1,$3)", [
    chat,
    a,
    b,
  ]);
  await db.query(
    "insert into public.direct_messages(conversation_id,sender_id,body) values($1,$2,'hello')",
    [chat, a],
  );
  const run = (id, sql, args = []) =>
    asUser(db, id, async () => (await db.query(sql, args)).rows[0]?.result);
  const plan = (id = a) => run(id, "select public.assist_plan() result");
  const use = (area = "assist_plan") => run(a, "select public.reserve_provider_usage($1)", [area]);
  const shared = (op, hash = null, id = a) =>
    run(id, "select public.assist_chat($1,$2,$3) result", [chat, op, hash]);
  const grant = async (env = "SANDBOX", ttl = 3600, observed = 0) => {
    await db.exec("set role service_role");
    try {
      await db.query(
        "select public.sync_store_assist($1,$2,now()+$3 * interval '1 second',now()+$4 * interval '1 second')",
        [a, env, ttl, observed],
      );
    } finally {
      await db.exec("reset role");
    }
  };
  return { a, b, plan, use, shared, grant, run, db };
}
const limited = (e) => e.code === "PT429",
  premium = (e) => e.code === "PT403";
test("Free plans limit drafts and approved summaries together. Pro tone checks and consent failures roll back", async (t) => {
  const { a, b, plan, use, shared, db } = await setup(t);
  await db.exec("set time zone 'Asia/Kolkata'");
  const initial = await plan();
  assert.equal(initial.remaining, 3);
  assert.equal(initial.pro, false);
  assert.equal(initial.billing, false);
  const reset = new Date(initial.resetsAt);
  assert.equal(reset.getUTCDate(), 1);
  assert.equal(reset.getUTCHours(), 0);
  await assert.rejects(use("assist_plan_pro"), premium);
  const { fingerprint } = await shared("preview");
  await shared("approve", fingerprint);
  await assert.rejects(shared("use_plan", fingerprint), /Permission required/);
  await shared("approve", fingerprint, b);
  await assert.rejects(shared("use_plan_pro", fingerprint), premium);
  assert.equal((await plan()).remaining, 3);
  assert.equal((await shared("use_plan", fingerprint)).quotaReserved, true);
  await use("assist");
  await use();
  await assert.rejects(shared("use_plan", fingerprint), limited);
  await assert.rejects(use(), limited);
  assert.equal((await plan()).remaining, 0);
  assert.equal((await plan(b)).remaining, 3);
  await use("translation");
  await use("billing");
  await db.query(
    "update private.provider_usage set day=day-32 where user_id=$1 and scope='assist_free_month'",
    [a],
  );
  assert.equal((await plan()).remaining, 3);
  await db.query("update public.account_age_confirmations set is_adult=false where user_id=$1", [a]);
  await assert.rejects(use(), /Adult/);
});

test("Only a server-verified same-environment subscription unlocks Pro, with isolated quotas, refunds, and UTC reset", async (t) => {
  const { a, b, plan, use, shared, db, grant, run } = await setup(t);
  await assert.rejects(
    run(a, "select public.sync_store_assist($1,'SANDBOX',now()+interval '1 month',now())", [a]),
    /permission denied/,
  );
  await assert.rejects(run(a, "select * from private.assist_subscriptions"), /permission denied/);
  await use();
  await grant("PRODUCTION");
  assert.equal((await plan()).pro, false);
  await grant("SANDBOX", -1, -20);
  assert.equal((await plan()).pro, false);
  await grant("SANDBOX", 3600, -10);
  const p = await plan();
  assert.equal(p.pro, true);
  assert.equal(p.limit, 5);
  assert.equal(p.remaining, 5);
  assert.equal((await plan(b)).pro, false);
  const { fingerprint } = await shared("preview");
  await shared("approve", fingerprint);
  await shared("approve", fingerprint, b);
  await shared("use_plan_pro", fingerprint);
  await use("assist_plan_pro");
  await use();
  await use();
  await use();
  await assert.rejects(use(), limited);
  await grant("SANDBOX", 7200, -5);
  assert.equal((await plan()).remaining, 0);
  await db.query(
    "update private.provider_usage set day=day-1 where user_id=$1 and scope='assist_pro_day'",
    [a],
  );
  assert.equal((await plan()).remaining, 5);
  await grant("SANDBOX", null, -3);
  await grant("SANDBOX", 7200, -7);
  assert.equal((await plan()).pro, false);
  assert.equal((await plan()).remaining, 2);
  await assert.rejects(use("assist_plan_pro"), premium);
  await db.exec("update public.release_settings set billing_environment='PRODUCTION'");
  assert.equal((await plan()).pro, true);
});
