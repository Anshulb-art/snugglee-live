const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { makeDatabase, asUser, action, seedPayoutPolicy } = require('./database-harness.cjs');

const migration = fs.readFileSync(path.join(__dirname,
  '../supabase/migrations/20261217142807_gift_currency_progression.sql'), 'utf8');

async function setup(t) {
  const db = await makeDatabase();
  t.after(() => db.close());
  const a = randomUUID(), b = randomUUID(), owner = randomUUID(), admin = randomUUID();
  for (const [id, num, role] of [[a, 120001, 'user'], [b, 120002, 'user'], [owner, 1000, 'owner'], [admin, 1003, 'admin']]) {
    await db.query('insert into auth.users(id) values($1)', [id]);
    await db.query(`insert into public.profiles(id,public_id,role,username,display_name,verified,unlimited_system_spend)
       values ($1,$2,$3,$4,$4,$5,$5)`, [id, num, role, 'test' + num, role === 'owner']);
    await db.query('insert into public.wallets(user_id,coins,crystals,diamonds) values ($1,1000,1000,50000)', [id]);
  }
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const wallet = user => one('select coins, crystals, diamonds from public.wallets where user_id=$1', [user]);
  return { db, one, wallet, a, b, owner, admin };
}

test('Room and Moment gifts use one server currency, one charge and independent XP tracks', { timeout: 90000 }, async t => {
  const { db, one, wallet, a, b, owner, admin } = await setup(t);
  await db.query('insert into public.level_progress(user_id,gifter_points) values ($1,7)', [a]);
  await db.exec(migration);
  const room = randomUUID(), moment = randomUUID();
  await db.query("insert into public.rooms(id,created_by,name,is_live) values ($1,$2,'Gift test',true)", [room, b]);
  await db.query("insert into public.moments(id,user_id,body,visibility) values ($1,$2,'Hello','public')", [moment, b]);
  await asUser(db, a, () => db.query("select public.room_session($1,'join',$2)", [room, { visitId: randomUUID() }]));
  const spark = await one("select id, currency_type from public.gift_catalog where sku='crystal_spark'");
  const brew = await one("select id, currency_type from public.gift_catalog where sku='morning_brew'");
  const send = (gift, quantity, key = randomUUID()) => asUser(db, a, async () =>
    (await one('select public.send_live_gift($1,$2,$3,$4,$5) as r', [room, b, gift.id, quantity, key])).r);
  const board = () => asUser(db, a, async () =>
    (await one("select public.room_contribution_ranking($1,'all') as r", [room])).r.rows);
  const progress = user => one('select gifter_points,host_points from public.level_progress where user_id=$1', [user]);
  assert.equal(spark.currency_type, 'CRYSTAL');
  assert.equal(brew.currency_type, 'COIN');
  await assert.rejects(() => db.query('update public.gift_catalog set crystal_price=5 where id=$1', [brew.id]), /gift_one_currency/);
  await assert.rejects(() => db.query('update public.gift_catalog set diamond_yield=7 where id=$1', [brew.id]), /gift_no_cash_yield/);
  await assert.rejects(() => db.query("update public.gift_catalog set currency_type='COIN' where id=$1", [spark.id]), /generated|DEFAULT/);
  await asUser(db, a, async () => {
    await assert.rejects(() => db.query('select public.process_room_gift($1,$2,$3,$4,1)', [a,b,room,brew.id]), /permission denied/);
    await assert.rejects(() => db.query('select * from private.crystal_gift_progress'), /permission denied/);
  });

  const key = randomUUID(), first = await send(spark, 1, key);
  assert.deepEqual(await send(spark, 1, key), first);
  assert.equal(first.currency_type, 'CRYSTAL');
  assert.equal(first.sender_xp, 0);
  assert.equal(first.recipient_xp, 0);
  const momentKey = randomUUID();
  const sendMoment = () => asUser(db, a, async () =>
    (await one('select public.moment_gift($1,$2,$3) as r', [moment, spark.id, momentKey])).r);
  const second = await sendMoment();
  assert.deepEqual(await sendMoment(), second);
  assert.equal(second.sender_xp, 1);
  assert.equal(second.recipient_xp, 1);
  assert.deepEqual(await progress(a), { gifter_points: 8, host_points: 0 });
  assert.deepEqual(await progress(b), { gifter_points: 0, host_points: 1 });
  assert.deepEqual(await board(), []);
  assert.equal(await one('select * from public.gift_supporter_totals'), undefined);
  assert.equal(await one('select * from public.aristocracy_status'), undefined);
  assert.equal(await one('select * from private.room_gift_totals'), undefined);
  await assert.rejects(() => send(spark, 201), /insufficient crystals/);
  await assert.rejects(() => send(brew, 60), /insufficient coins/);

  const coinKey = randomUUID(), result = await send(brew, 2, coinKey);
  assert.deepEqual(await send(brew, 2, coinKey), result);
  assert.equal(result.currency_type, 'COIN');
  assert.equal(result.diamonds, 0);
  assert.equal(result.sender_xp, 380);
  assert.equal(result.recipient_xp, 380);
  assert.deepEqual(await progress(a), { gifter_points: 388, host_points: 0 });
  assert.deepEqual(await progress(b), { gifter_points: 0, host_points: 381 });
  assert.deepEqual(await wallet(a), { coins: 962, crystals: 990, diamonds: 50000 });
  assert.deepEqual(await wallet(b), { coins: 1000, crystals: 1000, diamonds: 50000 });
  assert.deepEqual(await one('select count(*) as n, sum(sender_xp)::bigint as xp from public.gift_receipts'), { n: 3, xp: 381 });
  assert.deepEqual(await one('select count(*) as n from public.wallet_ledger'), { n: 3 });
  assert.deepEqual(await one('select gifts_received_count,gift_value_received from public.profile_social_stats where user_id=$1', [b]),
    { gifts_received_count: 4, gift_value_received: 38 });

  // Simulate assigning a store manager after the original eligible sends.
  await db.exec('create table if not exists private.store_managers(user_id uuid primary key references public.profiles(id) on delete cascade)');
  await db.query('insert into private.store_managers(user_id) values ($1)', [a]);
  for (const sender of [owner, admin, a]) {
    const { r } = await one('select public.process_room_gift($1,$2,$3,$4,1) as r', [sender,b,room,brew.id]);
    assert.equal(r.sender_xp, 0);
    assert.equal(r.recipient_xp, 0);
    assert.equal(r.system_spend, sender === owner);
  }
  assert.equal((await wallet(owner)).coins, 1000);
  assert.equal((await wallet(admin)).coins, 981);
  assert.equal((await progress(b)).host_points, 381);
  assert.equal((await one('select lifetime_points from public.aristocracy_status where user_id=$1', [a])).lifetime_points, 38);
  assert.equal((await one('select total from private.room_gift_totals where room_id=$1', [room])).total, 38);
  assert.deepEqual((await board()).map(row => [row.user_id, row.coins]), [[a, 38]]);
  assert.deepEqual((await db.query('select sender_id, total_coin_value, gifts_count from public.gift_supporter_totals')).rows,
    [{ sender_id: a, total_coin_value: 38, gifts_count: 2 }]);
});

test('Beta blocks withdrawal creation and approval and preserves recoverable legacy reservations', { timeout: 90000 }, async t => {
  const { db, one, wallet, a, owner } = await setup(t);
  await db.exec('update public.release_settings set payouts_enabled=true');
  await db.query("insert into public.verification_requests(user_id,status) values($1,'approved')", [a]);
  await seedPayoutPolicy(db);
  const quote = () => action(db, 'payout_quote', { diamonds: 10000, destination: 'provider_account_1' });
  const request = await asUser(db, a, async () => {
    const q = await quote();
    return action(db, 'payout_request', { requestKey: randomUUID(), quoteId: q.id, termsVersion: q.terms_version, accepted: true });
  });
  await db.exec(migration);
  assert.equal((await wallet(a)).diamonds, 40000);
  assert.equal((await one('select status from public.payout_requests where id=$1', [request.id])).status, 'pending');
  await assert.rejects(() => db.exec('update public.release_settings set payouts_enabled=true'), /beta_no_payouts/);
  await asUser(db, a, () => assert.rejects(quote, /Withdrawals are not open/));
  await assert.rejects(() => db.query("update public.payout_requests set status='paid',payment_reference='abc' where id=$1",
    [request.id]), /Withdrawals are disabled/);
  await asUser(db, owner, async () => {
    const review = decision => action(db, 'admin_action', { action: decision, id: request.id, note: 'Legacy reservation review' });
    await assert.rejects(() => review('payout_approve'), /Withdrawals are disabled/);
    await review('payout_reject');
    await assert.rejects(() => review('payout_reject'), /state transition/);
  });
  assert.equal((await wallet(a)).diamonds, 50000);
});
