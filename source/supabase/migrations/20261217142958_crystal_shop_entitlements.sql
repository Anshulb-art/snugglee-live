-- Incremental upgrade for the existing service-only redeem-crystal-item RPC.
-- Keep earlier receipts, catalog rows, balances and inventory unchanged on install.
begin;

revoke insert, update, delete on public.crystal_shop_items, public.crystal_redemptions
  from public, anon, authenticated;

-- Restrict the existing active-items read policy without granting new access.
-- Only the two trials with an installed renderer and an actual inventory item
-- are available. Hide unsupported rewards and owned styles, even on old apps.
create policy crystal_shop_deliverable on public.crystal_shop_items
as restrictive for select to authenticated using (
  active and crystal_price > 0 and duration_days > 0 and exists (
    select 1 from public.cosmetics c
    where c.active and
      (crystal_shop_items.sku, crystal_shop_items.category, c.sku, c.type::text) in (
        ('crystal_orbit_frame', 'frame', 'frame_royal_orbit', 'frame'),
        ('crystal_entrance_trial', 'entrance', 'entrance_voltage', 'entrance')
      )
      and not exists (
        select 1 from public.user_cosmetics owned
        where owned.user_id = (select auth.uid()) and owned.cosmetic_id = c.id
          and (owned.expires_at is null or owned.expires_at > now())
      )
  )
);

create or replace function public.process_crystal_redemption(p_user uuid, p_item uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item record;
  balance bigint;
  expiry timestamptz;
  reward_data jsonb;
  receipt uuid;
begin
  if p_user is null or p_item is null or exists (
    select 1 from public.account_controls where user_id = p_user and status <> 'active'
  ) then raise exception 'Redemption unavailable'; end if;

  -- Same user lock as acquire_cosmetic and equip_member_style. The endpoint
  -- carries only the item ID, so resolve and lock the mapping and price here.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 41));
  select i.name, i.sku, i.category, i.duration_days, i.crystal_price, c.id as cosmetic_id
    into item
    from public.crystal_shop_items i
    join public.cosmetics c on (i.sku, i.category, c.sku, c.type::text) in (
      ('crystal_orbit_frame', 'frame', 'frame_royal_orbit', 'frame'),
      ('crystal_entrance_trial', 'entrance', 'entrance_voltage', 'entrance')
    )
    where i.id = p_item and i.active and c.active and i.crystal_price > 0 and i.duration_days > 0
    for share of i, c;
  if not found then raise exception 'This reward is unavailable'; end if;

  select crystals into balance from public.wallets where user_id = p_user for update;
  if not found then raise exception 'Wallet unavailable'; end if;

  -- An overlapping request or a stale catalog view cannot replace or extend
  -- active inventory. NULL expiry denotes permanent ownership. Conditional
  -- conflict handling also covers a simultaneous grant from another issuer.
  insert into public.user_cosmetics as owned
    (user_id, cosmetic_id, acquired_at, expires_at, equipped, source)
  values (
    p_user, item.cosmetic_id, now(), now() + make_interval(hours => item.duration_days * 24),
    false, 'crystal_shop'
  )
  on conflict (user_id, cosmetic_id) do update set
    acquired_at = excluded.acquired_at, expires_at = excluded.expires_at,
    equipped = false, source = excluded.source
  where owned.expires_at is not null and owned.expires_at <= now()
  returning expires_at into expiry;

  if not found then
    select expires_at into expiry from public.user_cosmetics
      where user_id = p_user and cosmetic_id = item.cosmetic_id
        and (expires_at is null or expires_at > now());
    if not found then raise exception 'Unable to confirm inventory'; end if;
    return jsonb_build_object('already_owned', true, 'charged', 0, 'balance', balance,
      'name', item.name, 'redemption_id', null,
      'reward', jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', item.cosmetic_id,
                                 'expires_at', expiry, 'category', item.category));
  end if;

  -- The grant, wallet debit, receipt, ledger and inventory notification share
  -- one transaction. Any failure rolls all of them back.
  update public.wallets set crystals = crystals - item.crystal_price, updated_at = now()
    where user_id = p_user and crystals >= item.crystal_price
    returning crystals into balance;
  if not found then raise exception 'Insufficient Crystals'; end if;
  reward_data := jsonb_build_object('kind', 'cosmetic', 'cosmetic_id', item.cosmetic_id,
                                    'expires_at', expiry, 'category', item.category);
  insert into public.crystal_redemptions(user_id, item_id, crystal_cost, reward)
    values (p_user, p_item, item.crystal_price, reward_data) returning id into receipt;
  insert into public.wallet_ledger(user_id, currency, amount, balance_after, reason,
                                   reference_type, reference_id, metadata)
    values (p_user, 'crystals', -item.crystal_price, balance, 'crystal_shop_redeem',
            'crystal_item', p_item::text, reward_data || jsonb_build_object('redemption_id', receipt));
  return jsonb_build_object('redemption_id', receipt, 'balance', balance, 'reward', reward_data,
                            'name', item.name, 'already_owned', false, 'charged', item.crystal_price);
end;
$$;
-- CREATE OR REPLACE retains the service_role grant from the launch migration.
revoke all on function public.process_crystal_redemption(uuid, uuid) from public, anon, authenticated;
commit;
