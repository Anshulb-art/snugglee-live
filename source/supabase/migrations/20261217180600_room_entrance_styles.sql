begin;

-- A presentation preference only. The existing equipped item, its expiry
-- and the viewer's motion settings still determine whether anything plays.
create table private.room_entrance_styles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  style text not null check (style in ('ride', 'cinematic', 'banner')),
  updated_at timestamptz not null default now()
);
alter table private.room_entrance_styles enable row level security;
revoke all on private.room_entrance_styles from public, anon, authenticated;

create function private.set_room_entrance_style(p_style text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
begin
  if p_style is null or octet_length(p_style) > 9 or p_style not in ('ride', 'cinematic', 'banner') then
    raise exception 'Choose a supported entrance style.' using errcode = '22023';
  end if;

  insert into private.room_entrance_styles as current_style (user_id, style)
    values (caller, p_style)
    on conflict (user_id) do update
      set style = excluded.style, updated_at = clock_timestamp()
      where current_style.style is distinct from excluded.style;
  return p_style;
end;
$$;

-- A member can read their preference in the shop. During a live visit a
-- viewer may also read a visible peer's style. Missing, blocked and
-- unavailable peers produce the same null as an unset preference.
create function private.get_room_entrance_style(p_user_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := private.assert_active();
  cutoff timestamptz := now() - interval '90 seconds';
begin
  if p_user_id is null then return null; end if;
  if caller <> p_user_id and (
    private.room_trust_blocked(caller, p_user_id)
    or private.live_restricted(p_user_id, 'GLOBAL_ACCOUNT')
    or exists (
      select 1 from public.account_controls where user_id = p_user_id and status <> 'active'
    )
    or not exists (
      select 1 from public.room_members viewer
      join public.room_members peer on peer.room_id = viewer.room_id
      join public.rooms r on r.id = viewer.room_id
      join public.room_visits v on v.id = viewer.visit_id and v.room_id = r.id and v.user_id = caller
      join public.room_visits p on p.id = peer.visit_id and p.room_id = r.id and p.user_id = p_user_id
      where viewer.user_id = caller and peer.user_id = p_user_id and r.is_live
        and viewer.last_seen_at > cutoff and peer.last_seen_at > cutoff
        and v.ended_at is null and v.last_seen_at > cutoff
        and p.ended_at is null and p.last_seen_at > cutoff
        and not private.room_staff_hidden(r.id, p_user_id)
        and not private.live_restricted(caller, 'ROOM_ACCESS', r.id)
        and not private.live_restricted(p_user_id, 'ROOM_ACCESS', r.id)
        and not exists (
          select 1 from public.room_bans b
          where b.room_id = r.id and b.user_id in (caller, p_user_id)
            and (b.expires_at is null or b.expires_at > now())
        )
    )
  ) then return null; end if;

  return (select style from private.room_entrance_styles where user_id = p_user_id);
end;
$$;

create function public.set_room_entrance_style(p_style text)
returns text language sql security invoker set search_path = '' as $$
  select private.set_room_entrance_style(p_style)
$$;

create function public.get_room_entrance_style(p_user_id uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select private.get_room_entrance_style(p_user_id)
$$;

revoke all on function private.set_room_entrance_style(text), private.get_room_entrance_style(uuid),
  public.set_room_entrance_style(text), public.get_room_entrance_style(uuid)
  from public, anon, authenticated;
grant execute on function private.set_room_entrance_style(text), private.get_room_entrance_style(uuid),
  public.set_room_entrance_style(text), public.get_room_entrance_style(uuid)
  to authenticated;

commit;
