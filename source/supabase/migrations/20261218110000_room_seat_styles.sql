begin;

-- Keep the existing theme_key/background_url pair for the room scene.
-- Both old and new rooms have a usable set of free microphone seats.
alter table public.rooms
  add column style_key text not null default 'radio' check (style_key in ('moon', 'radio', 'drift')),
  add column seat_style text not null default 'normal' check (seat_style in ('normal', 'lotus', 'sofa', 'race'));

-- Room seats are permanent host decorations. Keep commerce separate from
-- room membership, microphone permissions and the legacy unquoted shop.
create table private.room_seat_prices (
  seat text primary key check (seat in ('lotus', 'sofa', 'race')),
  coins integer not null check (coins > 0)
);
insert into private.room_seat_prices (seat, coins) values ('lotus', 500), ('sofa', 500), ('race', 500);

create table private.room_seat_ownership (
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat text not null references private.room_seat_prices(seat),
  coins_paid integer not null check (coins_paid > 0),
  acquired_at timestamptz not null default clock_timestamp(),
  primary key (user_id, seat)
);
alter table private.room_seat_prices enable row level security;
alter table private.room_seat_ownership enable row level security;
revoke all on private.room_seat_prices, private.room_seat_ownership from public, anon, authenticated;

-- Some existing installs allow a creator to update other room columns
-- directly. The new fields can only change through the checked RPC.
create function private.guard_room_style() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    new.seat_style := 'normal';
  end if;
  if current_user in ('authenticated', 'anon') and (
    (tg_op = 'INSERT' and (new.style_key <> 'radio' or new.seat_style <> 'normal'))
    or (tg_op = 'UPDATE' and (new.style_key is distinct from old.style_key
          or new.seat_style is distinct from old.seat_style))
  ) then
    raise exception 'Change room styles from the live room.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_room_style() from public, anon, authenticated;
create trigger guard_room_style before insert or update of style_key, seat_style, created_by
  on public.rooms for each row execute function private.guard_room_style();

create function private.room_seat_catalog() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'key', p.seat, 'price', p.coins, 'owned', o.user_id is not null
    ) order by p.seat), '[]'::jsonb)
    from private.room_seat_prices p
    left join private.room_seat_ownership o on o.seat = p.seat and o.user_id = caller
  );
end;
$$;

create function private.purchase_room_seat(p_seat text, p_expected_price integer, p_expected_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
  price integer;
  balance bigint;
begin
  if p_expected_user is distinct from caller then
    raise exception 'Account changed. Reopen the seat shop.' using errcode = '42501';
  end if;
  if p_seat is null or octet_length(p_seat) > 5 or p_expected_price is null or p_expected_price <= 0 then
    raise exception 'Choose a seat style and confirm its price.' using errcode = '22023';
  end if;

  -- Same ordering as acquire_cosmetic. Keep the quote and wallet locked
  -- through the inventory write, debit and ledger entry.
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 41));
  select coins into price from private.room_seat_prices where seat = p_seat for share;
  if not found then raise exception 'Seat style unavailable.' using errcode = '22023'; end if;
  select coins into balance from public.wallets where user_id = caller for update;
  if not found then raise exception 'Wallet unavailable.'; end if;
  perform private.assert_active();

  if exists (select 1 from private.room_seat_ownership where user_id = caller and seat = p_seat) then
    return jsonb_build_object('key', p_seat, 'already_owned', true, 'charged', 0, 'balance', balance);
  end if;
  if p_expected_price <> price then
    raise exception 'Seat price changed. Review the new price before buying.' using errcode = '22023';
  end if;

  update public.wallets set coins = coins - price, updated_at = clock_timestamp()
   where user_id = caller and coins >= price returning coins into balance;
  if not found then raise exception 'Not enough coins.'; end if;

  insert into private.room_seat_ownership (user_id, seat, coins_paid) values (caller, p_seat, price);
  insert into public.wallet_ledger (user_id, currency, amount, balance_after, reason,
                                    reference_type, reference_id, metadata)
    values (caller, 'coins', -price, balance, 'room_seat_purchase', 'room_seat', p_seat,
            jsonb_build_object('seat', p_seat, 'permanent', true));
  return jsonb_build_object('key', p_seat, 'already_owned', false, 'charged', price, 'balance', balance);
end;
$$;

create function private.set_live_room_style(p_room uuid, p_style text, p_seat text, p_background text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  visit uuid;
  checked_at timestamptz;
  current_room public.rooms%rowtype;
begin
  if p_room is null or p_style is null or octet_length(p_style) > 5 or p_style not in ('moon', 'radio', 'drift')
    or p_seat is null or octet_length(p_seat) > 6 or p_seat not in ('normal', 'lotus', 'sofa', 'race')
    or (p_background is not null and (octet_length(p_background) > 16 or p_background not in (
      'pavilion', 'peachfm', 'slipstream',
      'phoenix', 'library', 'coast', 'arcade', 'midnight', 'sakura',
      'royal', 'sunset', 'ice', 'velvet', 'neon', 'aurora',
      'jade', 'forest', 'moon', 'rose', 'cyber', 'starlight',
      'desert', 'ocean', 'ember', 'lavender', 'obsidian', 'nebula'
    ))) then
    raise exception 'Choose a supported room style, seat and background.' using errcode = '22023';
  end if;

  -- Match set_live_room_theme admission, lock order and visit pinning.
  select m.visit_id into visit
    from public.rooms r join public.room_members m on m.room_id = r.id and m.user_id = caller
    where r.id = p_room and r.created_by = caller and r.is_live and m.room_role = 'host';
  if visit is null then
    raise exception 'Join this live room as host to change its style.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_room::text, 388));
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 58));
  select * into current_room from public.rooms
   where id = p_room and created_by = caller and is_live for update;
  if not found then
    raise exception 'Join this live room as host to change its style.' using errcode = '42501';
  end if;
  perform private.assert_active();
  checked_at := clock_timestamp();
  if not exists (
    select 1 from public.room_members m
    join public.room_visits v on v.id = m.visit_id and v.room_id = m.room_id and v.user_id = m.user_id
    where m.room_id = p_room and m.user_id = caller and m.room_role = 'host'
      and m.visit_id = visit and v.ended_at is null
      and m.last_seen_at > checked_at - interval '90 seconds'
      and v.last_seen_at > checked_at - interval '90 seconds'
  ) or private.live_restricted(caller, 'ROOM_ACCESS', p_room)
    or exists (
      select 1 from public.room_bans where room_id = p_room and user_id = caller
        and (expires_at is null or expires_at > checked_at)
    ) then
    raise exception 'Join this live room as host to change its style.' using errcode = '42501';
  end if;
  if p_seat <> 'normal' and not exists (
    select 1 from private.room_seat_ownership where user_id = caller and seat = p_seat
  ) then
    raise exception 'Purchase this seat style before applying it.' using errcode = '42501';
  end if;

  -- A null background leaves both built-in and uploaded scenes untouched.
  -- Reapplying the same choices must not invalidate listeners' snapshots.
  if current_room.style_key <> p_style or current_room.seat_style <> p_seat
    or (p_background is not null and (current_room.theme_key <> p_background or current_room.background_url is not null))
  then
    update public.rooms set style_key = p_style, seat_style = p_seat, updated_at = checked_at,
           theme_key = coalesce(p_background, theme_key),
           background_url = case when p_background is null then background_url else null end
      where id = p_room returning * into current_room;
  end if;
  return jsonb_build_object('style_key', current_room.style_key, 'seat_style', current_room.seat_style,
                            'theme_key', current_room.theme_key, 'background_url', current_room.background_url);
end;
$$;

create function public.room_seat_catalog() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.room_seat_catalog()
$$;
create function public.purchase_room_seat(p_seat text, p_expected_price integer, p_expected_user uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select private.purchase_room_seat(p_seat, p_expected_price, p_expected_user)
$$;
create function public.set_live_room_style(p_room uuid, p_style text, p_seat text, p_background text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.set_live_room_style(p_room, p_style, p_seat, p_background)
$$;

revoke all on function public.room_seat_catalog(), private.room_seat_catalog(),
  public.purchase_room_seat(text, integer, uuid), private.purchase_room_seat(text, integer, uuid),
  public.set_live_room_style(uuid, text, text, text), private.set_live_room_style(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.room_seat_catalog(), private.room_seat_catalog(),
  public.purchase_room_seat(text, integer, uuid), private.purchase_room_seat(text, integer, uuid),
  public.set_live_room_style(uuid, text, text, text), private.set_live_room_style(uuid, text, text, text)
  to authenticated;

commit;
