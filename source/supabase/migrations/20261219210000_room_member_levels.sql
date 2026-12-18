begin;

-- Keep raw level_progress and thresholds behind the existing policies. Both
-- entry points return only public badge numbers, never points or progress.
-- The inner helper is owner-only. Callers must never supply a viewer ID.
create function private.visible_badge_levels(p_viewer uuid, p_members uuid[])
returns table(user_id uuid, user_level integer, host_level integer, gifter_level integer)
language sql stable security invoker set search_path = '' as $$
  select p.id, l.user_level::integer, l.host_level::integer, l.gifter_level::integer
  from public.profiles p
  left join public.profile_levels l on l.user_id = p.id
  where p.id = any(p_members)
    and not private.room_trust_blocked(p_viewer, p.id)
    and not private.live_restricted(p.id, 'GLOBAL_ACCOUNT')
    and not exists (
      select 1 from public.account_controls a where a.user_id = p.id and a.status <> 'active'
    )
$$;
revoke all on function private.visible_badge_levels(uuid,uuid[]) from public, anon, authenticated;

create function private.member_badge_levels(p_user uuid)
returns table(user_id uuid, user_level integer, host_level integer, gifter_level integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
begin
  if p_user is null then return; end if;
  -- The profile lookup must not act as a way to ask for a hidden staff
  -- member's badges. Do not reveal where or whether they are in a live visit.
  if p_user <> caller and exists (
    select 1 from private.room_staff_visibility s
    where s.user_id = p_user and s.invisible and private.room_staff_hidden(s.room_id, p_user)
  ) then return; end if;
  return query select * from private.visible_badge_levels(caller, array[p_user]);
end;
$$;

create function private.room_member_levels(p_room_id uuid, p_members uuid[])
returns table(user_id uuid, user_level integer, host_level integer, gifter_level integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
  cutoff timestamptz := now() - interval '90 seconds';
  permitted uuid[];
begin
  if p_room_id is null or coalesce(cardinality(p_members), 0) = 0 then return; end if;
  if cardinality(p_members) > 40 or array_ndims(p_members) <> 1 then
    raise exception 'Choose up to 40 room members.' using errcode = '22023';
  end if;

  -- Include the caller for admission only. A matching current visit and a
  -- fresh membership are required for everyone, including the viewer.
  select array_agg(m.user_id) into permitted
  from public.rooms r
  join public.room_members m on m.room_id = r.id
  join public.room_visits v on v.id = m.visit_id and v.room_id = m.room_id and v.user_id = m.user_id
  where r.id = p_room_id and r.is_live and m.user_id = any(array_append(p_members, caller))
    and m.last_seen_at > cutoff and v.ended_at is null and v.last_seen_at > cutoff
    and not private.live_restricted(m.user_id, 'ROOM_ACCESS', r.id)
    and not exists (
      select 1 from public.room_bans b where b.room_id = r.id and b.user_id = m.user_id
        and (b.expires_at is null or b.expires_at > now())
    );
  if permitted is null or not (caller = any(permitted)) then return; end if;

  -- A permitted member without progress has null levels. An omitted person
  -- must stay undecorated, even if a client retains an earlier snapshot.
  return query
    select l.* from private.visible_badge_levels(caller, permitted) l
    where l.user_id = any(p_members)
      and not private.room_staff_hidden(p_room_id, l.user_id);
end;
$$;

create function public.member_badge_levels(p_user uuid)
returns table(user_id uuid, user_level integer, host_level integer, gifter_level integer)
language sql stable security invoker set search_path = '' as $$
  select * from private.member_badge_levels(p_user)
$$;

create function public.room_member_levels(p_room_id uuid, p_members uuid[])
returns table(user_id uuid, user_level integer, host_level integer, gifter_level integer)
language sql stable security invoker set search_path = '' as $$
  select * from private.room_member_levels(p_room_id, p_members)
$$;

revoke all on function private.member_badge_levels(uuid), public.member_badge_levels(uuid),
  private.room_member_levels(uuid,uuid[]), public.room_member_levels(uuid,uuid[])
  from public, anon, authenticated;
grant execute on function private.member_badge_levels(uuid), public.member_badge_levels(uuid),
  private.room_member_levels(uuid,uuid[]), public.room_member_levels(uuid,uuid[])
  to authenticated;

commit;
