begin;

-- Additive read model for the live room. No changes to grants or policies
-- on inventory tables. Requires room_trust and the live room controls.
create function private.room_member_art(p_room_id uuid, p_members uuid[])
returns table(user_id uuid, equipped boolean, expires_at timestamptz, cosmetics jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
  cutoff timestamptz := now() - interval '90 seconds';
begin
  if p_room_id is null or coalesce(cardinality(p_members), 0) = 0 then return; end if;
  if cardinality(p_members) > 40 or array_ndims(p_members) <> 1 then
    raise exception 'Choose up to 40 room members.' using errcode = '22023';
  end if;

  -- Resolve the caller independently of the requested IDs. A visit must
  -- match all three keys. A fresh row cannot revive an ended visit.
  if private.live_restricted(caller, 'ROOM_ACCESS', p_room_id)
    or exists (
      select 1 from public.room_bans b
      where b.room_id = p_room_id and b.user_id = caller
        and (b.expires_at is null or b.expires_at > now())
    )
    or not exists (
      select 1
      from public.rooms r
      join public.room_members m on m.room_id = r.id and m.user_id = caller
      join public.room_visits v on v.id = m.visit_id and v.room_id = r.id and v.user_id = m.user_id
      where r.id = p_room_id and r.is_live and m.last_seen_at > cutoff
        and v.ended_at is null and v.last_seen_at > cutoff
    ) then return;
  end if;

  -- Filter people before looking up items. ANY deduplicates repeated target
  -- IDs. Unavailable people have the same empty result as a bare portrait.
  return query
    with visible as materialized (
      select m.user_id
      from public.room_members m
      join public.room_visits v on v.id = m.visit_id and v.room_id = m.room_id and v.user_id = m.user_id
      where m.room_id = p_room_id and m.user_id = any(p_members)
        and m.last_seen_at > cutoff and v.ended_at is null and v.last_seen_at > cutoff
        and not private.room_staff_hidden(p_room_id, m.user_id)
        and not private.room_trust_blocked(caller, m.user_id)
        and not private.live_restricted(m.user_id, 'GLOBAL_ACCOUNT')
        and not private.live_restricted(m.user_id, 'ROOM_ACCESS', p_room_id)
        and not exists (
          select 1 from public.account_controls a
          where a.user_id = m.user_id and a.status <> 'active'
        )
        and not exists (
          select 1 from public.room_bans b
          where b.room_id = p_room_id and b.user_id = m.user_id
            and (b.expires_at is null or b.expires_at > now())
        )
    )
    select u.user_id, u.equipped, u.expires_at,
      jsonb_build_object('type', c.type, 'sku', c.sku, 'name', c.name, 'active', c.active)
    from visible x
    join public.user_cosmetics u on u.user_id = x.user_id
    join public.cosmetics c on c.id = u.cosmetic_id
    where u.equipped and (u.expires_at is null or u.expires_at > now())
      and c.active and c.type::text in ('frame', 'entrance', 'chat_bubble');
end;
$$;

create function public.room_member_art(p_room_id uuid, p_members uuid[])
returns table(user_id uuid, equipped boolean, expires_at timestamptz, cosmetics jsonb)
language sql stable security invoker set search_path = '' as $$
  select * from private.room_member_art(p_room_id, p_members)
$$;

revoke all on function private.room_member_art(uuid, uuid[]), public.room_member_art(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function private.room_member_art(uuid, uuid[]), public.room_member_art(uuid, uuid[])
  to authenticated;

commit;
