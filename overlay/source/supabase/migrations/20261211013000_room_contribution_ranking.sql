-- Top supporters of a room for today, this week, or all time.
-- Read-only. Staff test gifts (system_spend) are not counted.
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
    where g.room_id = p_room and g.created_at >= v_since and coalesce(g.system_spend, false) = false
    group by g.sender_id
    order by coins desc, first_at asc
    limit v_limit
  ) t
  join public.profiles p on p.id = t.sender_id;

  return jsonb_build_object('period', p_period, 'rows', v_rows);
end $$;
revoke all on function public.room_contribution_ranking(uuid, text, integer) from public, anon;
grant execute on function public.room_contribution_ranking(uuid, text, integer) to authenticated;
