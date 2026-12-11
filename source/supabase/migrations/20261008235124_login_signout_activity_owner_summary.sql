begin;
-- Extend the existing audited, reason-gated owner response without exposing IDs.

CREATE OR REPLACE FUNCTION private.owner_account_security(p_action text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=private.assert_active(); target uuid; result jsonb; reason text; term text; page integer; used integer;
begin
 perform 1 from public.profiles where id=u and role='owner' for share;
 if not found then raise exception 'Owner access required';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2048 then raise exception 'Invalid request';end if;
 reason:=btrim(coalesce(p_payload->>'reason',''));
 if length(reason) not between 10 and 500 then raise exception 'Add a security or support reason (10–500 characters)';end if;
 insert into private.request_limits(user_id,action,window_start,count) values(u,'owner_security',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into used;
 if used>30 then raise exception 'Too many requests. Try again in a minute.';end if;
 if p_action='list' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('reason','search','page')) then raise exception 'Unsupported fields';end if;
  term:=btrim(coalesce(p_payload->>'search',''));page:=coalesce((p_payload->>'page')::integer,0);
  if length(term)>80 or page not between 0 and 100000 then raise exception 'Invalid search';end if;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into result from (select id,public_id,display_name,username,role from public.profiles where term='' or public_id::text=term or lower(username)=lower(term) order by public_id limit 25 offset page*25)x;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_security_list','accounts',u::text,jsonb_build_object('reason',reason,'page',page));
  return result;
 elsif p_action='detail' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('reason','userId')) then raise exception 'Unsupported fields';end if;
  target:=(p_payload->>'userId')::uuid;
  result:=private.account_support('detail',jsonb_build_object('userId',target,'reason',reason));
  result:=result||jsonb_build_object(
   'sessions',coalesce((select jsonb_agg(x) from (
    select s.created_at,coalesce(l.updated_at,s.updated_at) as updated_at,
     coalesce(l.ip_address,host(s.ip)) as ip_address,left(coalesce(l.user_agent,s.user_agent),512) as user_agent
    from auth.sessions s left join public.user_logins l on l.user_id=s.user_id and l.session_id=s.id and l.logged_at>=now()-interval '30 days'
    where s.user_id=target and coalesce(l.updated_at,s.updated_at,s.created_at)>=now()-interval '30 days'
    order by s.created_at desc limit 20)x),'[]'::jsonb),
   'login_records',coalesce((select jsonb_agg(x) from (
    select logged_at,signed_out_at,sign_out_scope,updated_at,ip_address,ip_source,left(user_agent,512) as user_agent,
     left(request_user_agent,512) as request_user_agent,left(client_user_agent,512) as client_user_agent,
     platform,manufacturer,brand,model_name,model_id,os_name,os_version,app_version,app_build,application_id,device_type,is_physical
    from public.user_logins where user_id=target and logged_at>=now()-interval '30 days'
    order by logged_at desc limit 20)x),'[]'::jsonb),
   'login_summary',jsonb_build_object(
    'window_days',30,
    'recorded_sign_ins',(select count(*) from public.user_logins where user_id=target and session_id is not null and logged_at>=now()-interval '30 days'),
    'recorded_sign_outs',(select count(*) from private.user_sign_out_events where user_id=target and signed_out_at>=now()-interval '30 days'),
    'last_sign_in_at',(select max(logged_at) from public.user_logins where user_id=target and session_id is not null and logged_at>=now()-interval '30 days'),
    'last_sign_out_at',(select max(signed_out_at) from private.user_sign_out_events where user_id=target and signed_out_at>=now()-interval '30 days')),
   'sign_outs',coalesce((select jsonb_agg(x) from (
    select signed_out_at,scope,ended_sessions from private.user_sign_out_events
    where user_id=target and signed_out_at>=now()-interval '30 days'
    order by signed_out_at desc limit 20)x),'[]'::jsonb),
   'devices',coalesce((select jsonb_agg(x) from (select left(device_hash,16) as fingerprint,created_at,last_seen_at from private.device_accounts where user_id=target order by last_seen_at desc limit 20)x),'[]'::jsonb),
   'profile_country',(select country_code from public.profiles where id=target),
   'ip_location',null,'location_status','Not available: no IP geolocation source configured');
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_security_view','profile',target::text,jsonb_build_object('reason',reason));
  return result;
 end if;
 raise exception 'Unsupported action';
end;$function$
;

CREATE OR REPLACE FUNCTION private.sweep_login_records()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare removed integer;
begin
 delete from public.user_logins where logged_at<now()-interval '30 days';
 get diagnostics removed=row_count;
 delete from private.user_sign_out_events where signed_out_at<now()-interval '30 days';
 return jsonb_build_object('removed',removed);
end;$function$
;


-- For the SQL Editor/service only; the mobile UI uses the audited owner RPC above.
create view private.user_login_activity_summary with (security_invoker=true) as
select u.id as user_id,p.public_id,p.display_name,u.email,
 coalesce(i.recorded_sign_ins,0) as recorded_sign_ins,
 coalesce(o.recorded_sign_outs,0) as recorded_sign_outs,
 i.last_sign_in_at,o.last_sign_out_at,30 as window_days
from auth.users u left join public.profiles p on p.id=u.id
left join (
 select user_id,count(*) as recorded_sign_ins,max(logged_at) as last_sign_in_at
 from public.user_logins where session_id is not null and logged_at>=now()-interval '30 days'
 group by user_id
)i on i.user_id=u.id
left join (
 select user_id,count(*) as recorded_sign_outs,max(signed_out_at) as last_sign_out_at
 from private.user_sign_out_events where signed_out_at>=now()-interval '30 days'
 group by user_id
)o on o.user_id=u.id;
revoke all on private.user_login_activity_summary from public,anon,authenticated;
grant select on private.user_login_activity_summary to service_role;
comment on view private.user_login_activity_summary is 'Recorded sign-in sessions and explicit global sign-out actions in the past 30 days; not lifetime totals or online presence.';

commit;
