-- A closed-loop gift economy. Historical wallets, XP, reservations and receipts
-- are left intact. Both room and Moment sends keep their existing request keys.
begin;

-- Catalogue prices are authoritative. A client cannot supply a second,
-- contradictory currency tag. Keep the legacy yield column for older clients.
update public.gift_catalog set diamond_yield = 0 where diamond_yield <> 0;
alter table public.gift_catalog
  add column currency_type text generated always as (
    case when crystal_price is null then 'COIN' else 'CRYSTAL' end
  ) stored,
  add constraint gift_no_cash_yield check (diamond_yield = 0),
  add constraint gift_positive_price check (not active or coalesce(crystal_price, coin_price) > 0);

-- NULL XP means the receipt predates this model. Never retroactively credit it.
alter table public.gift_receipts
  add column staff_send boolean not null default false,
  add column sender_xp bigint check (sender_xp >= 0),
  add column recipient_xp bigint check (recipient_xp >= 0);

-- Cumulative spend per direction allows different senders, rooms and Moments
-- to share the same 10-Crystal threshold without sharing fractional XP.
create table private.crystal_gift_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sent bigint not null default 0 check (sent >= 0),
  received bigint not null default 0 check (received >= 0)
);
alter table private.crystal_gift_progress enable row level security;
revoke all on private.crystal_gift_progress from public, anon, authenticated;

-- One trigger owns recipient counters. The processor no longer increments
-- them a second time on installations with the original social trigger.
create or replace function public.sync_gift_received_stats()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.profile_social_stats(user_id, gifts_received_count, gift_value_received)
    values (new.recipient_id, new.quantity,
      case when new.system_spend or new.staff_send then 0 else new.coin_value end)
    on conflict (user_id) do update set
      gifts_received_count = public.profile_social_stats.gifts_received_count + excluded.gifts_received_count,
      gift_value_received = public.profile_social_stats.gift_value_received + excluded.gift_value_received,
      updated_at = now();
    return new;
  end if;
  update public.profile_social_stats set
    gifts_received_count = greatest(0, gifts_received_count - old.quantity),
    gift_value_received = greatest(0, gift_value_received -
      case when old.system_spend or old.staff_send then 0 else old.coin_value end),
    updated_at = now()
  where user_id = old.recipient_id;
  return old;
end;
$$;
revoke all on function public.sync_gift_received_stats() from public, anon, authenticated;
drop trigger if exists trg_gift_received_stats on public.gift_receipts;
create trigger trg_gift_received_stats after insert or delete on public.gift_receipts
  for each row execute function public.sync_gift_received_stats();

create or replace function private.count_room_gift()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.room_id is not null and new.coin_value > 0 and not new.system_spend and not new.staff_send then
    insert into private.room_gift_totals(room_id, total) values (new.room_id, new.coin_value)
    on conflict (room_id) do update set total = private.room_gift_totals.total + excluded.total;
  end if;
  return new;
end;
$$;
revoke all on function private.count_room_gift() from public, anon, authenticated;

create or replace function public.process_room_gift(
  p_sender uuid, p_recipient uuid, p_room uuid, p_gift uuid, p_quantity integer default 1
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_gift public.gift_catalog%rowtype;
  v_sender public.profiles%rowtype;
  v_cost bigint;
  v_currency text;
  v_system boolean;
  v_staff boolean;
  v_sender_balance bigint;
  v_sender_xp bigint := 0;
  v_recipient_xp bigint := 0;
  v_paid_value bigint := 0;
  v_receipt uuid;
begin
  if p_quantity is null or p_quantity not between 1 and 999 then raise exception 'invalid quantity'; end if;
  if p_sender = p_recipient then raise exception 'Choose another recipient'; end if;
  select * into v_gift from public.gift_catalog where id = p_gift and active for share;
  if not found then raise exception 'gift unavailable'; end if;
  select * into v_sender from public.profiles where id = p_sender for share;
  if not found then raise exception 'sender unavailable'; end if;
  if not exists (select from public.profiles where id = p_recipient) then raise exception 'recipient unavailable'; end if;
  if p_room is not null and not exists (select from public.rooms where id = p_room) then
    raise exception 'room unavailable';
  end if;

  v_currency := case v_gift.currency_type when 'CRYSTAL' then 'crystals' else 'coins' end;
  v_cost := coalesce(v_gift.crystal_price, v_gift.coin_price) * p_quantity;
  v_system := coalesce(v_sender.unlimited_system_spend, false);
  v_staff := v_sender.role is distinct from 'user';
  -- Store Managers are assigned separately by the following console migration.
  if not v_staff and to_regclass('private.store_managers') is not null then
    v_staff := exists (select from private.store_managers where user_id = p_sender);
  end if;

  -- Stable order also serializes reciprocal sends, XP remainders and level changes.
  perform 1 from public.wallets where user_id in (p_sender, p_recipient) order by user_id for update;
  if not v_system then
    if v_currency = 'crystals' then
      update public.wallets set crystals = crystals - v_cost, updated_at = now()
      where user_id = p_sender and crystals >= v_cost returning crystals into v_sender_balance;
      if not found then raise exception 'insufficient crystals'; end if;
    else
      update public.wallets set coins = coins - v_cost, updated_at = now()
      where user_id = p_sender and coins >= v_cost returning coins into v_sender_balance;
      if not found then raise exception 'insufficient coins'; end if;
    end if;

    insert into public.wallet_ledger(user_id, currency, amount, balance_after, reason, reference_type, reference_id, metadata)
    values (p_sender, v_currency, -v_cost, v_sender_balance, 'room_gift_sent', 'gift', p_gift::text,
      jsonb_build_object('room_id', p_room, 'recipient_id', p_recipient, 'quantity', p_quantity));
  end if;

  if not v_system and not v_staff then
    if v_currency = 'coins' then
      v_paid_value := v_cost;
      v_sender_xp := v_cost * 10;
      v_recipient_xp := v_sender_xp;
      -- Paid prestige advances by the original Coin amount, never by XP.
      insert into public.aristocracy_status(user_id, lifetime_points, status_source)
      values (p_sender, v_cost, 'earned') on conflict (user_id) do update set
        lifetime_points = public.aristocracy_status.lifetime_points + excluded.lifetime_points,
        updated_at = now();
    else
      -- Award the number of complete tens crossed in this transaction only.
      insert into private.crystal_gift_progress(user_id, sent) values (p_sender, v_cost)
      on conflict (user_id) do update set sent = private.crystal_gift_progress.sent + excluded.sent
      returning sent / 10 - (sent - v_cost) / 10 into v_sender_xp;
      insert into private.crystal_gift_progress(user_id, received) values (p_recipient, v_cost)
      on conflict (user_id) do update set received = private.crystal_gift_progress.received + excluded.received
      returning received / 10 - (received - v_cost) / 10 into v_recipient_xp;
    end if;

    -- Existing milestone triggers listen for UPDATE, including the first award.
    insert into public.level_progress(user_id) values (p_sender), (p_recipient) on conflict do nothing;
    if v_sender_xp > 0 then
      update public.level_progress set gifter_points = gifter_points + v_sender_xp, updated_at = now()
      where user_id = p_sender;
    end if;
    if v_recipient_xp > 0 then
      update public.level_progress set host_points = host_points + v_recipient_xp, updated_at = now()
      where user_id = p_recipient;
    end if;
  end if;

  insert into public.gift_receipts(
    sender_id, recipient_id, gift_id, quantity, coin_value, room_id, system_spend, crystal_value,
    staff_send, sender_xp, recipient_xp
  ) values (
    p_sender, p_recipient, p_gift, p_quantity, case when v_currency = 'coins' then v_cost else 0 end,
    p_room, v_system, case when v_currency = 'crystals' then v_cost else 0 end,
    v_staff, v_sender_xp, v_recipient_xp
  ) returning id into v_receipt;

  insert into public.user_activity_stats(user_id, gifts_sent_count, gifts_sent_value)
  values (p_sender, p_quantity, v_paid_value) on conflict (user_id) do update set
    gifts_sent_count = public.user_activity_stats.gifts_sent_count + excluded.gifts_sent_count,
    gifts_sent_value = public.user_activity_stats.gifts_sent_value + excluded.gifts_sent_value,
    updated_at = now();

  return jsonb_build_object('receipt_id', v_receipt, 'cost', v_cost, 'diamonds', 0,
    'system_spend', v_system, 'currency', v_currency, 'currency_type', v_gift.currency_type,
    'sender_xp', v_sender_xp, 'recipient_xp', v_recipient_xp);
end;
$$;
revoke all on function public.process_room_gift(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.process_room_gift(uuid, uuid, uuid, uuid, integer) to service_role;

-- Paid ranking excludes Crystal-only members entirely, even as zero-value rows.
create or replace view public.gift_supporter_totals with (security_invoker = true) as
select recipient_id, sender_id, sum(coin_value)::bigint as total_coin_value,
  sum(quantity)::bigint as gifts_count, max(created_at) as last_gift_at
from public.gift_receipts
where sender_id is not null and coin_value > 0 and not system_spend and not staff_send
group by recipient_id, sender_id;
revoke all on public.gift_supporter_totals from public, anon;
grant select on public.gift_supporter_totals to authenticated;

-- Top supporters of a room for today, this week, or all time.
create or replace function public.room_contribution_ranking(
  p_room uuid, p_period text default 'day', p_limit integer default 20
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_since timestamptz;
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_rows jsonb;
begin
  perform private.assert_active();
  if p_room is null or not private.can_access_room(p_room) then
    raise exception using errcode = '42501', message = 'Room unavailable';
  end if;
  v_since := case p_period
    when 'day' then date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    when 'week' then date_trunc('week', now() at time zone 'utc') at time zone 'utc'
    when 'all' then '-infinity'::timestamptz
  end;
  if v_since is null then
    raise exception using errcode = '22023', message = 'Unknown ranking period';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', t.sender_id, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
      'public_id', p.public_id, 'coins', t.coins
    ) order by t.coins desc, t.first_at asc), '[]'::jsonb)
  into v_rows
  from (
    select g.sender_id, sum(g.coin_value)::bigint as coins, min(g.created_at) as first_at
    from public.gift_receipts g
    where g.room_id = p_room and g.created_at >= v_since
      and g.coin_value > 0 and not g.system_spend and not g.staff_send
    group by g.sender_id
    order by coins desc, first_at asc
    limit v_limit
  ) t
  join public.profiles p on p.id = t.sender_id;

  return jsonb_build_object('period', p_period, 'rows', v_rows);
end $$;
revoke all on function public.room_contribution_ranking(uuid, text, integer) from public, anon;
grant execute on function public.room_contribution_ranking(uuid, text, integer) to authenticated;

-- No new withdrawals or payout processing. Preserve historic reservations so
-- the existing reviewed rejection path can restore the original wallet balance.
update public.release_settings set payouts_enabled = false, updated_at = now() where payouts_enabled;
alter table public.release_settings add constraint beta_no_payouts check (payouts_enabled is false);
create function private.gate_beta_payouts()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.status in ('pending', 'approved') and new.status = 'rejected' then return new; end if;
  end if;
  raise exception using errcode = '42501', message = 'Withdrawals are disabled';
end;
$$;
revoke all on function private.gate_beta_payouts() from public, anon, authenticated;
create trigger beta_no_payouts before insert or update of status on public.payout_requests
  for each row execute function private.gate_beta_payouts();
commit;
