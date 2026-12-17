begin;

-- Store one bundled scene key. The existing room version trigger notifies
-- members and live_room('snapshot') already returns both background fields.
create function private.set_live_room_theme(p_room uuid, p_theme text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  visit uuid;
  checked_at timestamptz;
begin
  if p_room is null or p_theme is null or octet_length(p_theme) > 16 or p_theme not in (
    'phoenix', 'library', 'coast', 'arcade', 'midnight', 'sakura',
    'royal', 'sunset', 'ice', 'velvet', 'neon', 'aurora',
    'jade', 'forest', 'moon', 'rose', 'cyber', 'starlight',
    'desert', 'ocean', 'ember', 'lavender', 'obsidian', 'nebula'
  ) then
    raise exception 'Choose a built-in room theme.' using errcode = '22023';
  end if;

  -- Reject outsiders before entering the room lock. Pin the visit so a
  -- delayed request cannot carry over to a replacement session.
  select m.visit_id into visit
    from public.rooms r join public.room_members m on m.room_id = r.id and m.user_id = caller
    where r.id = p_room and r.created_by = caller and r.is_live and m.room_role = 'host';
  if visit is null then
    raise exception 'Join this live room as host to change its theme.' using errcode = '42501';
  end if;

  -- Same ordering as room settings and room_session (room, then account).
  perform pg_advisory_xact_lock(hashtextextended(p_room::text, 388));
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 58));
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
    raise exception 'Join this live room as host to change its theme.' using errcode = '42501';
  end if;

  -- Recheck ownership and live state at write time. Repeating an applied
  -- choice must not advance updated_at or fan out another room invalidation.
  update public.rooms
     set theme_key = p_theme, background_url = null, updated_at = checked_at
   where id = p_room and created_by = caller and is_live
     and (theme_key is distinct from p_theme or background_url is not null);
  if not found and not exists (
    select 1 from public.rooms where id = p_room and created_by = caller and is_live
      and theme_key = p_theme and background_url is null
  ) then
    raise exception 'Join this live room as host to change its theme.' using errcode = '42501';
  end if;
  return p_theme;
end;
$$;

create function public.set_live_room_theme(p_room uuid, p_theme text)
returns text language sql security invoker set search_path = '' as $$
  select private.set_live_room_theme(p_room, p_theme)
$$;

revoke all on function private.set_live_room_theme(uuid, text) from public, anon, authenticated;
revoke all on function public.set_live_room_theme(uuid, text) from public, anon, authenticated;
grant execute on function private.set_live_room_theme(uuid, text) to authenticated;
grant execute on function public.set_live_room_theme(uuid, text) to authenticated;

commit;
