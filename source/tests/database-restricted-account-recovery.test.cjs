const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeDatabase, asUser, action } = require('./database-harness.cjs');

const ids = {
  active: 'b1000000-0000-4000-8000-000000000001',
  suspended: 'b1000000-0000-4000-8000-000000000002',
  pending: 'b1000000-0000-4000-8000-000000000003',
  global: 'b1000000-0000-4000-8000-000000000004',
  other: 'b1000000-0000-4000-8000-000000000005',
  retry: 'b1000000-0000-4000-8000-000000000006',
  payout: 'b1000000-0000-4000-8000-000000000007',
  underage: 'b1000000-0000-4000-8000-000000000008',
  owner: 'b1000000-0000-4000-8000-000000000009',
  superAdmin: 'b1000000-0000-4000-8000-000000000010',
};
const missingUser = 'b1000000-0000-4000-8000-000000000099';
const support = { subject: 'Account recovery', message: 'Please review this test account.' };

async function cumulativeDatabase(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  // Match the existing complete-upgrade test, including the newer age migrations.
  await db.exec('alter trigger fixture_private_protect on public.profiles rename to protect_profile_sensitive_fields');
  const dir = path.join(__dirname, '../supabase/migrations');
  await db.exec(fs.readFileSync(path.join(dir, '0005_profile_level_progress_details.sql'), 'utf8'));
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz,updated_at timestamptz,not_after timestamptz,ip inet,user_agent text)');
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.sql') && f > '20260915235306_play_launch_safety.sql').sort()) {
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
  let publicId = 120001;
  for (const [name, id] of Object.entries(ids)) {
    const role = name === 'owner' ? 'owner' : name === 'superAdmin' ? 'super_admin' : 'user';
    await db.query('insert into auth.users(id) values($1)', [id]);
    await db.query('insert into public.profiles(id,public_id,role,username,display_name,unlimited_system_spend) values($1,$2,$3,$4,$4,$5)',
      [id, role === 'owner' ? 1000 : role === 'super_admin' ? 1001 : publicId++, role, 'recovery_' + name.toLowerCase(), role === 'owner']);
  }
  await db.query("insert into public.account_controls(user_id,status,reason) values($1,'suspended','Test suspension'),($2,'deletion_pending','Interrupted deletion'),($3,'suspended','Test payout review')", [ids.suspended, ids.pending, ids.payout]);
  await db.query("insert into private.live_restrictions(target_user_id,moderator_id,scope,reason) values($1,$2,'GLOBAL_ACCOUNT','Test global restriction')", [ids.global, ids.owner]);
  return db;
}

test('cumulative migrations allow restricted account recovery without relaxing other guards', { timeout: 60000 }, async t => {
  const db = await cumulativeDatabase(t);

  await t.test('support and status stay available and bound to the signed-in account', async () => {
    const otherTicket = await asUser(db, ids.other, () => action(db, 'support_create', support));
    for (const [name, expectedStatus] of [['suspended', 'suspended'], ['pending', 'deletion_pending'], ['global', 'suspended']]) {
      await asUser(db, ids[name], async () => {
        const status = await action(db, 'account_status', { userId: ids.other });
        assert.equal(status.status, expectedStatus);
        if (name === 'global') assert.equal(status.reason, 'Test global restriction');
        // Check a global-only ban before deletion also writes account_controls.
        await assert.rejects(() => action(db, 'billing_catalog'), /Account access restricted/);
        const ticket = await action(db, 'support_create', { ...support, userId: ids.other });
        assert.equal(ticket.user_id, ids[name]);
        const tickets = await action(db, 'support_list', { userId: ids.other });
        assert.ok(tickets.some(item => item.id === ticket.id));
        assert.ok(tickets.every(item => item.user_id === ids[name]));
        assert.ok(tickets.every(item => item.id !== otherTicket.id));
      });
    }
  });

  await t.test('restricted accounts can request deletion and retry an interrupted request', async () => {
    for (const name of ['suspended', 'pending', 'global']) {
      await asUser(db, ids[name], async () => {
        await assert.rejects(() => action(db, 'deletion_request', { confirmation: 'no' }), /Type DELETE/);
        for (let attempt = 0; attempt < 2; attempt++) {
          assert.deepEqual(await action(db, 'deletion_request', { confirmation: 'DELETE', userId: ids.owner }), { status: 'deletion_pending' });
        }
      });
      assert.equal((await db.query('select status from public.account_controls where user_id=$1', [ids[name]])).rows[0].status, 'deletion_pending');
    }
    assert.equal((await db.query('select count(*)::int as count from public.account_controls where user_id=$1', [ids.owner])).rows[0].count, 0);
    assert.equal((await db.query('select count(*)::int as count from public.profiles where id=$1', [ids.owner])).rows[0].count, 1);
  });

  await t.test('an ordinary user can resume deletion after the first request commits', async () => {
    await asUser(db, ids.retry, async () => {
      assert.deepEqual(await action(db, 'deletion_request', { confirmation: 'DELETE' }), { status: 'deletion_pending' });
      assert.deepEqual(await action(db, 'deletion_request', { confirmation: 'DELETE' }), { status: 'deletion_pending' });
      assert.equal((await action(db, 'account_status')).status, 'deletion_pending');
      assert.equal((await action(db, 'support_create', support)).user_id, ids.retry);
      await assert.rejects(() => db.query('select public.prepare_account_erasure($1)', [ids.other]), /permission denied/);
    });
  });

  await t.test('anonymous, missing-account, malformed and legacy-entry requests stay denied', async () => {
    await db.exec('set role anon');
    try { await assert.rejects(() => action(db, 'support_list'), /permission denied/); }
    finally { await db.exec('reset role'); }
    await asUser(db, '', () => assert.rejects(() => action(db, 'support_create', support), /Sign in/));
    await asUser(db, missingUser, () => assert.rejects(() => action(db, 'support_create', support), /Account unavailable/));
    await asUser(db, ids.active, async () => {
      for (const payload of [null, [], { note: 'x'.repeat(33000) }]) {
        await assert.rejects(() => action(db, 'account_status', payload), /Invalid request/);
      }
      for (const helper of ['release_action_v370', 'release_action_before_staff_3814']) {
        await assert.rejects(() => db.query(`select private.${helper}('support_list','{}')`), /permission denied/);
      }
    });
  });

  await t.test('all other restricted actions and owner-only payout authority stay guarded', async () => {
    for (const name of ['suspended', 'pending', 'global']) {
      await asUser(db, ids[name], async () => {
        for (const op of ['billing_catalog', 'verification_request', 'admin_overview', 'payout_quote', 'report', 'block']) {
          await assert.rejects(() => action(db, op, { userId: ids.owner, role: 'owner' }), /Account access restricted/);
        }
        await assert.rejects(() => db.query("select public.reserve_provider_usage('billing')"), /Account access restricted/);
      });
    }
    for (const id of [ids.active, ids.superAdmin]) {
      await asUser(db, id, async () => {
        for (const op of ['payout_approve', 'payout_reject', 'payout_paid']) {
          await assert.rejects(() => action(db, 'admin_action', { action: op, userId: ids.owner, role: 'owner' }), /Only the owner can authorize payouts/);
        }
      });
    }
    await asUser(db, ids.active, () => assert.rejects(() => action(db, 'admin_overview'), /Admin access required/));
  });

  await t.test('protected accounts and pending or approved payouts still prevent deletion', async () => {
    for (const id of [ids.owner, ids.superAdmin]) {
      await asUser(db, id, () => assert.rejects(() => action(db, 'deletion_request', { confirmation: 'DELETE' }), /Transfer platform ownership/));
    }
    await db.query("insert into public.payout_requests(user_id,request_key,diamonds,destination_reference) values($1,$2,10000,'test-only-destination')", [ids.payout, 'b2000000-0000-4000-8000-000000000001']);
    for (const status of ['pending', 'approved']) {
      await db.query('update public.payout_requests set status=$1 where user_id=$2', [status, ids.payout]);
      await asUser(db, ids.payout, () => assert.rejects(() => action(db, 'deletion_request', { confirmation: 'DELETE' }), /Resolve your pending payout/));
      assert.equal((await db.query('select status from public.account_controls where user_id=$1', [ids.payout])).rows[0].status, 'suspended');
    }
  });

  await t.test('the newer age-confirmation gate is preserved', async () => {
    await asUser(db, ids.active, async () => {
      await assert.rejects(() => db.query('update public.profiles set onboarding_completed=true where id=$1', [ids.active]), /Confirm your age/);
      await assert.rejects(() => db.query('update public.profiles set age_confirmed=true where id=$1', [ids.active]), /Age confirmation cannot be changed directly/);
      assert.equal((await db.query("select public.confirm_adult_age('2000-01-01'::date) as result")).rows[0].result.ok, true);
      await db.query('update public.profiles set onboarding_completed=true where id=$1', [ids.active]);
      assert.equal((await db.query('select onboarding_completed from public.profiles where id=$1', [ids.active])).rows[0].onboarding_completed, true);
    });
    await asUser(db, ids.underage, async () => {
      assert.deepEqual((await db.query("select public.confirm_adult_age(((now() at time zone 'utc')::date - interval '17 years')::date) as result")).rows[0].result, { ok: false, reason: 'underage' });
      await assert.rejects(() => db.query('update public.profiles set onboarding_completed=true where id=$1', [ids.underage]), /Confirm your age/);
    });
  });
});
