begin;
-- Snapshot before calling Auth global sign-out. No sign-out is counted here.
create function private.prepare_logout_activity(p_user uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare snapshot uuid[]; used integer;
begin
 if auth.role() is distinct from 'service_role' then
  raise exception using errcode='42501',message='Server access required';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_user
  and (not_after is null or not_after>now()) for key share;
 if not found then raise exception using errcode='28000',message='Invalid session';end if;
 insert into private.request_limits(user_id,action,window_start,count)
 values(p_user,'record_logout',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set
 count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,
 window_start=date_trunc('minute',now()) returning count into used;
 if used>30 then raise exception 'Too many sign-out recording requests';end if;
 select array_agg(id order by id) into snapshot from (
  select id from auth.sessions where user_id=p_user order by id limit 1001
 )s;
 if coalesce(cardinality(snapshot),0) not between 1 and 1000 or not p_session=any(snapshot) then
  raise exception using errcode='22023',message='Invalid session snapshot';end if;
 insert into public.user_logins(user_id,session_id,logged_at,updated_at,ip_address,ip_source,user_agent)
 select s.user_id,s.id,s.created_at,coalesce(s.updated_at,s.created_at),host(s.ip),
  case when s.ip is null then 'unavailable' else 'auth_session' end,left(s.user_agent,512)
 from auth.sessions s where s.user_id=p_user and s.id=any(snapshot)
 on conflict(user_id,session_id) do nothing;
 return jsonb_build_object('session_ids',to_jsonb(snapshot));
end;$$;
revoke all on function private.prepare_logout_activity(uuid,uuid) from public,anon,authenticated;
grant execute on function private.prepare_logout_activity(uuid,uuid) to service_role;
create function public.prepare_logout_activity(p_user uuid,p_session uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.prepare_logout_activity(p_user,p_session)
$$;
revoke all on function public.prepare_logout_activity(uuid,uuid) from public,anon,authenticated;
grant execute on function public.prepare_logout_activity(uuid,uuid) to service_role;

-- The trusted Edge handler calls this only after Auth confirms revocation.
-- One all-device sign-out is one action; each captured session gets its timestamp.
create function private.complete_logout_activity(p_user uuid,p_session uuid,p_sessions uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare stamp timestamptz; session_count integer;
begin
 if auth.role() is distinct from 'service_role' then
  raise exception using errcode='42501',message='Server access required';end if;
 session_count:=cardinality(p_sessions);
 if coalesce(session_count,0) not between 1 and 1000 or p_session is null
  or not p_session=any(p_sessions) or array_position(p_sessions,null) is not null
  or (select count(distinct x) from unnest(p_sessions) x)<>session_count
  or (select count(*) from public.user_logins where user_id=p_user and session_id=any(p_sessions))<>session_count then
  raise exception using errcode='22023',message='Invalid session snapshot';end if;
 insert into private.user_sign_out_events(user_id,initiating_session_id,ended_sessions)
 values(p_user,p_session,session_count)
 on conflict(user_id,initiating_session_id) do nothing;
 select signed_out_at into stamp from private.user_sign_out_events
 where user_id=p_user and initiating_session_id=p_session;
 update public.user_logins set signed_out_at=stamp,sign_out_scope='global'
 where user_id=p_user and session_id=any(p_sessions) and signed_out_at is null;
 return jsonb_build_object('recorded',true);
end;$$;
revoke all on function private.complete_logout_activity(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function private.complete_logout_activity(uuid,uuid,uuid[]) to service_role;
create function public.complete_logout_activity(p_user uuid,p_session uuid,p_sessions uuid[])
returns jsonb language sql security invoker set search_path='' as $$
 select private.complete_logout_activity(p_user,p_session,p_sessions)
$$;
revoke all on function public.complete_logout_activity(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.complete_logout_activity(uuid,uuid,uuid[]) to service_role;


commit;
