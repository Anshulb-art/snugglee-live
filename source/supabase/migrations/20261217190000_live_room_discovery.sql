-- Live room discovery ranked by what is happening in each room right now.
--
-- The app used to read the most recently edited rooms and then download every
-- member row to count them on the phone. That had three problems:
--   * a room somebody had just renamed was listed above a room full of people;
--   * the API returns at most 1,000 rows per request, so listener counts became
--     too low as soon as the listed rooms held more people than that;
--   * a home refresh needed three requests.
-- One call now returns the rooms already ranked, with exact counts.
--
-- Ranking ("heat"), highest first:
--   10 per person present, 5 more for each person on a mic seat, 5 if the host
--   is in the room, plus 1 per 20 Coins gifted in the last 15 minutes (at most
--   200). Staff and system gifts do not count.
-- A host still appears once: their busiest live room, then their primary room.
-- Rooms are left out when either side has blocked the other, or while the
-- viewer is banned from the room.

begin;

create index if not exists rooms_live_public
  on public.rooms (updated_at desc)
  where is_live and not is_private;

create or replace function private.discover_live_rooms(p_limit integer default 40)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with viewer as (
    -- The same account checks as the row policies on public.rooms.
    select (select auth.uid()) as id,
      (select auth.uid()) is not null
        and private.account_write_allowed()
        and private.live_account_allowed() as allowed
  ),
  live as (
    select r.id, r.room_id, r.created_by, r.name, r.cover_url, r.description, r.category,
      r.language_code, r.theme_key, r.is_private, r.seat_count, r.is_primary, r.updated_at
    from public.rooms r
    cross join viewer v
    where v.allowed and r.is_live and not r.is_private
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = v.id and b.blocked_id = r.created_by)
           or (b.blocker_id = r.created_by and b.blocked_id = v.id))
      and not exists (
        select 1 from public.room_bans x
        where x.room_id = r.id and x.user_id = v.id
          and (x.expires_at is null or x.expires_at > now()))
  ),
  hidden as (
    -- Invisible staff are never counted, matching private.room_staff_hidden.
    select s.room_id, s.user_id
    from private.room_staff_visibility s
    join public.profiles p on p.id = s.user_id
    where s.invisible and p.role in ('owner', 'super_admin')
  ),
  audience as (
    select m.room_id,
      count(*)::integer as listeners,
      (count(*) filter (where m.seat_number > 0))::integer as speakers,
      bool_or(m.user_id = l.created_by) as host_present
    from public.room_members m
    join live l on l.id = m.room_id
    where m.last_seen_at > now() - interval '90 seconds'
      and not exists (
        select 1 from hidden h where h.room_id = m.room_id and h.user_id = m.user_id)
    group by m.room_id
  ),
  gifted as (
    select g.room_id, sum(g.coin_value)::bigint as coins
    from public.gift_receipts g
    join live l on l.id = g.room_id
    where g.created_at > now() - interval '15 minutes'
      and g.coin_value > 0 and not g.system_spend and not g.staff_send
    group by g.room_id
  ),
  scored as (
    select l.*,
      coalesce(a.listeners, 0) as listeners,
      coalesce(a.speakers, 0) as speakers,
      (coalesce(a.listeners, 0) * 10
        + coalesce(a.speakers, 0) * 5
        + case when coalesce(a.host_present, false) then 5 else 0 end
        + least(coalesce(g.coins, 0) / 20, 200))::integer as heat
    from live l
    left join audience a on a.room_id = l.id
    left join gifted g on g.room_id = l.id
  ),
  per_host as (
    select distinct on (s.created_by) s.*
    from scored s
    order by s.created_by, s.heat desc, s.is_primary desc, s.updated_at desc, s.id
  ),
  ranked as (
    select h.*
    from per_host h
    order by h.heat desc, h.is_primary desc, h.updated_at desc, h.id
    limit least(greatest(coalesce(p_limit, 40), 1), 100)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'room_id', r.room_id, 'created_by', r.created_by, 'name', r.name,
      'cover_url', r.cover_url, 'description', r.description, 'category', r.category,
      'language_code', r.language_code, 'theme_key', r.theme_key, 'is_private', r.is_private,
      'seat_count', r.seat_count, 'is_primary', r.is_primary, 'updated_at', r.updated_at,
      'listeners', r.listeners, 'speakers', r.speakers, 'heat', r.heat,
      'creator', case when p.id is null then null else jsonb_build_object(
        'id', p.id, 'display_name', p.display_name, 'username', p.username,
        'public_id', p.public_id, 'avatar_url', p.avatar_url,
        'verified', p.verified, 'role', p.role) end
    ) order by r.heat desc, r.is_primary desc, r.updated_at desc, r.id), '[]'::jsonb)
  from ranked r
  left join public.profiles p on p.id = r.created_by;
$$;

create or replace function public.discover_live_rooms(p_limit integer default 40)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.discover_live_rooms(p_limit);
$$;

revoke all on function private.discover_live_rooms(integer) from public, anon, authenticated;
revoke all on function public.discover_live_rooms(integer) from public, anon, authenticated;
grant execute on function private.discover_live_rooms(integer) to authenticated;
grant execute on function public.discover_live_rooms(integer) to authenticated;

commit;
