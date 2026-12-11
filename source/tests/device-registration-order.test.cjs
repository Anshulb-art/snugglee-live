const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { makeDatabase, asUser } = require('./database-harness.cjs');
const migration = fs.readFileSync('supabase/migrations/20261017220134_device_admission_before_profile.sql', 'utf8');

async function database(t, deferred = true) {
  const db = await makeDatabase(); t.after(() => db.close());
  await db.exec(migration);
  await db.exec('create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user()');
  if (deferred) await db.exec('update private.member_registration_policy set defer_profiles=true');
  return db;
}
async function user(db, metadata = {}) {
  const id = randomUUID();
  await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)', [id, metadata]);
  return id;
}
const claim = (db, id, hash = 'a'.repeat(64)) => asUser(db, id, async () =>
  (await db.query('select public.register_device_account($1) result', [hash])).rows[0].result);
const scalar = async (db, sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];

test('fourth account is rejected before public ID, profile, wallet or device allocation', { timeout: 60000 }, async t => {
  const db = await database(t), ids = [];
  for (let i = 0; i < 4; i++) ids.push(await user(db));
  assert.equal(await scalar(db, 'select count(*) from public.profiles'), 0);
  assert.equal(await scalar(db, 'select is_called from private.member_public_id_seq'), false);
  for (let i = 0; i < 3; i++) assert.deepEqual(await claim(db, ids[i]), { allowed: true, count: i + 1, limit: 3 });
  const before = await scalar(db, 'select last_value from private.member_public_id_seq');
  assert.deepEqual(await claim(db, ids[3]), { allowed: false, count: 3, limit: 3, code: 'device_account_limit' });
  assert.equal(await scalar(db, 'select last_value from private.member_public_id_seq'), before);
  assert.equal(await scalar(db, 'select count(*) from public.profiles where id=$1', [ids[3]]), 0);
  for (const table of ['wallets', 'user_private', 'user_preferences', 'level_progress'])
    assert.equal(await scalar(db, `select count(*) from public.${table} where user_id=$1`, [ids[3]]), 0);
  assert.equal(await scalar(db, 'select count(*) from private.device_accounts where user_id=$1', [ids[3]]), 0);
  assert.deepEqual((await db.query('select public_id from public.profiles order by public_id')).rows.map(r => r.public_id), [10501, 10502, 10503]);
});

test('admission is retry safe, ignores privileged metadata and preserves returning balances and IDs', { timeout: 60000 }, async t => {
  const db = await database(t), id = await user(db, { role: 'owner', public_id: 1000, unlimited_system_spend: true, display_name: 'Friend' });
  await claim(db, id);
  const profile = (await db.query('select public_id,role,unlimited_system_spend from public.profiles where id=$1', [id])).rows[0];
  assert.deepEqual(profile, { public_id: 10501, role: 'user', unlimited_system_spend: false });
  await db.query('update public.wallets set coins=77,diamonds=9,crystals=21 where user_id=$1', [id]);
  assert.equal((await claim(db, id)).count, 1);
  assert.equal((await claim(db, id, 'b'.repeat(64))).count, 1);
  assert.deepEqual((await db.query('select coins,diamonds,crystals from public.wallets where user_id=$1', [id])).rows[0], { coins: 77, diamonds: 9, crystals: 21 });
  assert.equal(await scalar(db, 'select last_value from private.member_public_id_seq'), 10501);
  assert.equal(await scalar(db, 'select count(*) from public.profiles where id=$1', [id]), 1);
});

test('rollout starts compatible with existing clients and never renumbers existing accounts', { timeout: 60000 }, async t => {
  const db = await database(t, false), id = await user(db);
  assert.equal(await scalar(db, 'select public_id from public.profiles where id=$1', [id]), 10501);
  await db.exec('update private.member_registration_policy set defer_profiles=true');
  assert.equal((await claim(db, id)).allowed, true);
  assert.equal(await scalar(db, 'select public_id from public.profiles where id=$1', [id]), 10501);
  const pending = await user(db);
  assert.equal(await scalar(db, 'select count(*) from public.profiles where id=$1', [pending]), 0);
});

test('pending clients cannot provision directly, toggle rollout or bypass RLS; malformed hashes allocate no ID', { timeout: 60000 }, async t => {
  const db = await database(t), id = await user(db);
  for (const hash of ['bad', 'a'.repeat(64) + '\n']) await assert.rejects(() => claim(db, id, hash), /Unable to identify/);
  await asUser(db, id, async () => {
    for (const sql of [
      `select private.provision_device_member('${id}')`,
      'select * from private.member_registration_policy',
      'update private.member_registration_policy set defer_profiles=false',
    ]) await assert.rejects(() => db.exec(sql), /permission denied/);
    await assert.rejects(() => db.query('insert into public.profiles(id,public_id,username) values($1,10501,$2)', [id, 'bypass']), /row-level security/);
  });
  assert.equal(await scalar(db, 'select is_called from private.member_public_id_seq'), false);
  await db.exec('set role anon');
  await assert.rejects(() => db.query('select public.register_device_account($1)', ['a'.repeat(64)]), /permission denied/);
  await db.exec('reset role');
});

test('restricted existing accounts cannot reuse a device claim', { timeout: 60000 }, async t => {
  const db = await database(t), id = await user(db); await claim(db, id);
  await db.query("insert into public.account_controls(user_id,status) values($1,'suspended')", [id]);
  await assert.rejects(() => claim(db, id), /restricted/);
});
