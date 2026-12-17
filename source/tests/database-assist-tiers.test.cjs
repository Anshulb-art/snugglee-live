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
  await db.query("insert into public.direct_messages(conversation_id,sender_id,body) values($1,$2,'hello')", [
    chat,
    a,
  ]);
  const run = (id, sql, args = []) => asUser(db, id, async () => (await db.query(sql, args)).rows[0]?.result);
  const plan = (id = a) => run(id, "select public.assist_plan() result");
  const use = (area = "assist_plan") => run(a, "select public.reserve_provider_usage($1)", [area]);
  const shared = (op, hash = null, id = a) =>
    run(id, "select public.assist_chat($1,$2,$3) result", [chat, op, hash]);
  const legacy = async () => {
    await db.exec("set role service_role");
    try {
      await db.query(
        "select public.sync_store_assist($1,'SANDBOX',now()+interval '1 month',now()-interval '1 minute')",
        [a],
      );
    } finally {
      await db.exec("reset role");
    }
  };
  const upgrade = async () =>
    db.exec(readFileSync("supabase/migrations/20261217171535_assist_subscription_tiers.sql", "utf8"));
  const grant = async (tier, ttl = 3600, observed = 0, env = "SANDBOX") => {
    await db.exec("set role service_role");
    try {
      await db.query(
        "select public.sync_store_assist($1,$2,now()+$3 * interval '1 second',now()+$4 * interval '1 second',$5)",
        [a, env, ttl, observed, tier],
      );
    } finally {
      await db.exec("reset role");
    }
  };
  return { a, b, plan, use, shared, grant, run, db, legacy, upgrade };
}
const limited = (e) => e.code === "PT429",
  premium = (e) => e.code === "PT403";

test("Pre-existing verified Pro accounts retain access and switch to the new daily limit", async (t) => {
  const { a, b, plan, grant, upgrade, legacy, run, use, shared, db } = await setup(t);
  await legacy();
  await use();
  await upgrade();
  const status = await plan();
  assert.equal(status.tier, "pro");
  assert.equal(status.limit, 60);
  assert.equal(status.remaining, 59);
  assert.equal(status.pro, true);
  assert.equal((await plan(b)).tier, "free");
  await assert.rejects(
    run(a, "select public.sync_store_assist($1,'SANDBOX',now()+interval '1 month',now(),'assist')", [a]),
    /permission denied/,
  );
  await assert.rejects(run(a, "select * from private.assist_subscriptions"), /permission denied/);
  await assert.rejects(grant("vip"), /Invalid Assist/);
  await use("assist_plan_paid");
  const { fingerprint } = await shared("preview");
  await shared("approve", fingerprint);
  await shared("approve", fingerprint, b);
  await shared("use_plan_pro", fingerprint);
  assert.equal((await plan()).remaining, 57);
  await db.query("update private.provider_usage set count=59 where user_id=$1 and scope='assist_pro_day'", [
    a,
  ]);
  await use("assist_plan_pro");
  await assert.rejects(use("assist_plan_pro"), limited);
  await assert.rejects(shared("use_plan_pro", fingerprint), limited);
  await grant("assist", 3600, -10);
  assert.equal((await plan()).tier, "assist");
  assert.equal((await plan()).remaining, 0);
  await grant("pro", 3600, -5);
  assert.equal((await plan()).remaining, 0);
  await db.query("update private.provider_usage set day=day-1 where user_id=$1 and scope='assist_pro_day'", [
    a,
  ]);
  assert.equal((await plan()).remaining, 60);
});
test("Assist has 20 shared daily uses, blocks Pro tones, and preserves free usage across refunds", async (t) => {
  const { a, b, plan, grant, upgrade, use, shared, db } = await setup(t);
  await upgrade();
  const free = await plan();
  assert.deepEqual([free.tier, free.limit, free.pro], ["free", 3, false]);
  await use();
  const { fingerprint } = await shared("preview");
  await shared("approve", fingerprint);
  await shared("approve", fingerprint, b);
  for (const scope of ["assist_plan_pro", "assist_plan_paid"]) await assert.rejects(use(scope), premium);
  for (const action of ["use_plan_pro", "use_plan_paid"])
    await assert.rejects(shared(action, fingerprint), premium);
  assert.equal((await plan()).remaining, 2);
  await grant("pro", 3600, -31, "PRODUCTION");
  assert.equal((await plan()).tier, "free");
  await grant("assist", 3600, -30);
  const p = await plan();
  assert.deepEqual([p.tier, p.limit, p.pro, p.remaining], ["assist", 20, false, 20]);
  assert.equal(new Date(p.resetsAt).getUTCHours(), 0);
  await assert.rejects(use("assist_plan_pro"), premium);
  await assert.rejects(shared("use_plan_pro", fingerprint), premium);
  assert.equal((await plan()).remaining, 20);
  await shared("use_plan_paid", fingerprint);
  await use("assist_plan_paid");
  assert.equal((await plan()).remaining, 18);
  for (let i = 0; i < 18; i++) await use();
  await assert.rejects(use(), limited);
  await grant("pro", 3600, -25);
  assert.equal((await plan()).remaining, 40);
  await grant("assist", null, -21);
  await grant("pro", 3600, -23);
  assert.deepEqual([(await plan()).tier, (await plan()).remaining], ["free", 2]);
  await grant("assist", -30, -10);
  assert.equal((await plan()).tier, "free");
  await db.exec("update public.release_settings set billing_environment='PRODUCTION'");
  assert.equal((await plan()).tier, "pro");
});
