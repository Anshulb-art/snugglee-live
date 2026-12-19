const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { makeDatabase, asUser } = require("./database-harness.cjs");
const policy = require("../src/content/legalPolicies.json");
const sql = (name) => readFileSync("supabase/migrations/" + name + ".sql", "utf8");

const updatedSections = ["Safety and optional automated features", "Who receives information"];
function section(title) {
  const match = policy.privacy.sections.find(([name]) => name === title);
  assert.ok(match, title);
  return match;
}

test("The preview URL and both published copies match every privacy section", () => {
  const file = policy.version + ".html";
  assert.equal(policy.privacy.publishedUrl, "https://snugglee-media-25b534ef.vercel.app/privacy/" + file);
  const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  for (const path of ["../media-cdn/" + file, "../website/dist/privacy/index.html"]) {
    const page = readFileSync(path, "utf8").replaceAll('<a href="mailto:' + policy.email + '">' + policy.email + "</a>", policy.email);
    assert.ok(page.includes(policy.version));
    assert.ok(page.includes(escape(policy.privacy.intro)));
    const sections = [...page.matchAll(/<section id="section-[0-9]+"><h2>(.*?)<\/h2><p>(.*?)<\/p><\/section>/gs)];
    assert.deepEqual(sections.map(([, title, body]) => [title, body]), policy.privacy.sections.map(pair => pair.map(escape)));
  }
});

test("App and generated site disclose Assist separately from moderation", () => {
  assert.equal(policy.version, "2026-12-17.1");
  assert.deepEqual(require("../../website/policy-content.json"), policy);
  const html = readFileSync("../website/dist/privacy/index.html", "utf8");
  const [safety, recipients] = updatedSections.map(title => section(title)[1]);
  for (const fragment of [
    "both adults",
    "12 recent text messages",
    "400 characters",
    "10 minutes",
    "sent to OpenAI to help flag",
    "send those excerpts to Google",
    "withdraw permission",
    "photos, videos and voice notes",
  ])
    assert.ok(safety.includes(fragment), fragment);
  assert.match(recipients, /OpenAI helps with moderation, Google processes/);
  assert.doesNotMatch(html, /eight recent text messages|OpenAI for moderation or requested text assistance/);
  for (const fragment of [safety, recipients, policy.version]) assert.ok(html.includes(fragment));
});

test("The new privacy notice preserves prior documents and never upgrades prior acceptances", async (t) => {
  const db = await makeDatabase();
  t.after(() => db.close());
  // Load the shipped policy sections without installing unrelated scheduled jobs.
  const shipped = sql("20260915180334_google_launch_policies_and_jobs");
  await db.exec(
    shipped.slice(
      shipped.indexOf("update public.legal_documents"),
      shipped.indexOf("-- Use existing service-only functions"),
    ),
  );
  const login = sql("20261008223722_login_activity_device_recording");
  await db.exec("begin;" + login.slice(login.indexOf("update public.legal_documents")));
  await db.exec(sql("20261008235125_login_signout_activity_notice"));
  const documents = async () =>
    (
      await db.query(
        "select id,document_type,version,active,content::jsonb as content from public.legal_documents",
      )
    ).rows;
  const before = await documents();
  const old = before.find((d) => d.document_type === "privacy" && d.active);
  assert.equal(old.version, "2026-10-09.2");
  const user = randomUUID();
  await db.query("insert into auth.users(id) values($1)", [user]);
  await db.query(
    "insert into public.profiles(id,public_id,role,username,display_name) values($1,95177,'user','testnotice','testnotice')",
    [user],
  );
  const accept = (version, adult = true, confirmed = true) =>
    asUser(db, user, () =>
      db.query("select public.accept_launch_policies($1,$2,$3)", [version, adult, confirmed]),
    );
  await accept(old.version);
  const migration = sql("20261217172226_assist_notice");
  await db.exec(migration);
  await db.exec(migration);
  const after = await documents();
  assert.equal(after.length, before.length + 1);
  for (const doc of before) {
    assert.deepEqual(
      after.find((d) => d.id === doc.id),
      doc === old ? { ...old, active: false } : doc,
    );
  }
  const active = after.find((d) => d.document_type === "privacy" && d.active);
  assert.equal(active.version, policy.version);
  const expected = structuredClone(old.content);
  for (const title of updatedSections) {
    const i = expected.sections.findIndex(([heading]) => heading === title);
    assert.ok(i >= 0);
    expected.sections[i] = section(title);
  }
  assert.deepEqual(active.content, expected);
  const versions = async () =>
    (
      await db.query(
        "select policy_version from public.policy_acceptances where user_id=$1 order by policy_version",
        [user],
      )
    ).rows.map((r) => r.policy_version);
  assert.deepEqual(await versions(), [old.version]);
  for (const version of ["2026-09-15.2", "2026-10-09.1", old.version, policy.version]) await accept(version);
  await assert.rejects(accept("unknown"));
  await assert.rejects(accept(policy.version, false));
  await assert.rejects(accept(policy.version, true, false));
  assert.deepEqual(await versions(), ["2026-09-15.2", "2026-10-09.1", old.version, policy.version]);
});
