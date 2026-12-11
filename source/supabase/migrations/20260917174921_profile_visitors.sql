begin;
create table private.profile_visits (
 profile_id uuid not null references public.profiles(id) on delete cascade,
 visitor_id uuid not null references public.profiles(id) on delete cascade,
 visited_at timestamptz not null default now(),
 primary key(profile_id,visitor_id),check(profile_id<>visitor_id)
);
alter table private.profile_visits enable row level security;
revoke all on private.profile_visits from public,anon,authenticated;
create index profile_visits_recent on private.profile_visits(profile_id,visited_at desc,visitor_id);
create function private.profile_visitors(p_action text,p_target uuid,p_page integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); permitted boolean; people jsonb; used integer;
begin
 if p_action='record' then
  if p_target=u then return '{"ok":true}'::jsonb;end if;
  if p_target is null or not exists(select 1 from public.profiles where id=p_target) then raise exception 'Profile unavailable';end if;
  if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=p_target) or (blocker_id=p_target and blocked_id=u)) then return '{"ok":true}'::jsonb;end if;
  insert into private.request_limits(user_id,action,window_start,count) values(u,'profile_visit',date_trunc('minute',now()),1) on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into used;
  if used>60 then raise exception 'Too many profile visits. Try again shortly.';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_target::text,3817));
  insert into private.profile_visits(profile_id,visitor_id) values(p_target,u)
  on conflict(profile_id,visitor_id) do update set visited_at=now() where private.profile_visits.visited_at<now()-interval '1 hour';
  insert into public.profile_social_stats(user_id,visitors_count) values(p_target,(select count(*) from private.profile_visits where profile_id=p_target))
  on conflict(user_id) do update set visitors_count=excluded.visitors_count;
  return '{"ok":true}'::jsonb;
 elsif p_action='list' then
  if p_target is not null and p_target<>u then raise exception 'Only your own visitors are available';end if;
  if p_page is null or p_page<0 or p_page>10000 then raise exception 'Invalid page';end if;
  select exists(select 1 from public.profiles where id=u and role='owner') or
   exists(select 1 from public.vip_memberships where user_id=u and tier>=3 and (expires_at is null or expires_at>now())) or
   exists(select 1 from public.aristocracy_status where user_id=u and tier>=3) into permitted;
  if not permitted then return '{"locked":true,"people":[]}'::jsonb;end if;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into people from (
   select p.id,p.display_name,p.avatar_url,p.username,p.public_id,v.visited_at
   from private.profile_visits v join public.profiles p on p.id=v.visitor_id
   where v.profile_id=u and v.visited_at>now()-interval '30 days'
   and not exists(select 1 from public.user_blocks b where (b.blocker_id=u and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=u))
   order by v.visited_at desc,v.visitor_id limit 25 offset p_page*25
  )x;
  return jsonb_build_object('locked',false,'people',people);
 end if;
 raise exception 'Unsupported action';
end;$$;
revoke all on function private.profile_visitors(text,uuid,integer) from public,anon;
grant execute on function private.profile_visitors(text,uuid,integer) to authenticated;
create function public.profile_visitors(p_action text,p_target uuid default null,p_page integer default 0) returns jsonb
language sql security invoker set search_path='' as $$select private.profile_visitors(p_action,p_target,p_page)$$;
revoke all on function public.profile_visitors(text,uuid,integer) from public,anon;
grant execute on function public.profile_visitors(text,uuid,integer) to authenticated;
commit;
