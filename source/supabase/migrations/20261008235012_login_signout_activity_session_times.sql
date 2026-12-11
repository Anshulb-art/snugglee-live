begin;
-- Use the Auth session creation time, including when the app restores a session.

CREATE OR REPLACE FUNCTION private.record_login_activity(p_user uuid, p_session uuid, p_gateway_ip text, p_request_user_agent text, p_client_user_agent text, p_device jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s auth.sessions%rowtype; field text; value text; limit_length integer;
 login_ip text; source text; used integer; previous boolean;
begin
 if auth.role() is distinct from 'service_role' then
  raise exception using errcode='42501',message='Server access required';
 end if;
 -- A verified JWT is insufficient after logout/revocation: the matching live
 -- session must still exist and must not have reached its absolute expiry.
 select * into s from auth.sessions where id=p_session and user_id=p_user
  and (not_after is null or not_after>now()) for key share;
 if not found then raise exception using errcode='28000',message='Invalid session';end if;
 if p_device is null or jsonb_typeof(p_device)<>'object' or octet_length(p_device::text)>2048 then
  raise exception using errcode='22023',message='Invalid device payload';end if;
 if exists(select 1 from jsonb_object_keys(p_device) k where k not in
  ('platform','manufacturer','brand','model_name','model_id','os_name','os_version','app_version','app_build','application_id','device_type','is_physical')) then
  raise exception using errcode='22023',message='Unsupported device fields';end if;
 foreach field in array array['platform','manufacturer','brand','model_name','model_id','os_name','os_version','app_version','app_build','application_id','device_type'] loop
  if p_device ? field and jsonb_typeof(p_device->field) not in ('string','null') then
   raise exception using errcode='22023',message='Invalid device field';end if;
  value:=p_device->>field;
  limit_length:=case field when 'platform' then 10 when 'manufacturer' then 80 when 'brand' then 80
   when 'model_name' then 120 when 'model_id' then 120 when 'os_name' then 40 when 'os_version' then 80
   when 'app_version' then 40 when 'app_build' then 40 when 'application_id' then 160 else 16 end;
  if length(value)>limit_length or value~'[[:cntrl:]]' then
   raise exception using errcode='22023',message='Invalid device field';end if;
 end loop;
 if coalesce(p_device->>'platform','') not in ('ios','android','web') or
  (p_device->>'device_type' is not null and p_device->>'device_type' not in ('phone','tablet','desktop','tv','unknown')) or
  (p_device ? 'is_physical' and jsonb_typeof(p_device->'is_physical') not in ('boolean','null')) then
  raise exception using errcode='22023',message='Invalid device type';end if;
 if length(p_request_user_agent)>512 or length(p_client_user_agent)>512 or
  p_request_user_agent~'[[:cntrl:]]' or p_client_user_agent~'[[:cntrl:]]' then
  raise exception using errcode='22023',message='Invalid user agent';end if;
 if p_gateway_ip is not null and (length(p_gateway_ip)>45 or p_gateway_ip~'[/%]') then
  raise exception using errcode='22023',message='Invalid gateway address';end if;
 begin
  login_ip:=case when s.ip is not null then host(s.ip)
   when nullif(p_gateway_ip,'') is not null then host(p_gateway_ip::inet) else null end;
 exception when invalid_text_representation then
  raise exception using errcode='22023',message='Invalid gateway address';end;
 source:=case when s.ip is not null then 'auth_session' when login_ip is not null then 'gateway_forwarded' else 'unavailable' end;
 insert into private.request_limits(user_id,action,window_start,count)
 values(p_user,'record_login',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set
 count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,
 window_start=date_trunc('minute',now()) returning count into used;
 if used>30 then raise exception using errcode='P0001',message='Too many login recording requests';end if;
 previous:=exists(select 1 from public.user_logins where user_id=p_user and session_id=p_session);
 insert into public.user_logins(user_id,session_id,logged_at,ip_address,ip_source,user_agent,request_user_agent,client_user_agent,
  platform,manufacturer,brand,model_name,model_id,os_name,os_version,app_version,app_build,application_id,device_type,is_physical)
 values(p_user,p_session,s.created_at,login_ip,source,
  coalesce(nullif(p_client_user_agent,''),nullif(p_request_user_agent,''),left(s.user_agent,512)),
  p_request_user_agent,p_client_user_agent,p_device->>'platform',p_device->>'manufacturer',p_device->>'brand',
  p_device->>'model_name',p_device->>'model_id',p_device->>'os_name',p_device->>'os_version',
  p_device->>'app_version',p_device->>'app_build',p_device->>'application_id',p_device->>'device_type',(p_device->>'is_physical')::boolean)
 on conflict(user_id,session_id) do update set
  logged_at=excluded.logged_at,updated_at=now(),ip_address=coalesce(excluded.ip_address,user_logins.ip_address),
  ip_source=case when excluded.ip_address is null then user_logins.ip_source else excluded.ip_source end,
  user_agent=coalesce(excluded.user_agent,user_logins.user_agent),
  request_user_agent=coalesce(excluded.request_user_agent,user_logins.request_user_agent),
  client_user_agent=coalesce(excluded.client_user_agent,user_logins.client_user_agent),
  platform=excluded.platform,manufacturer=coalesce(excluded.manufacturer,user_logins.manufacturer),
  brand=coalesce(excluded.brand,user_logins.brand),model_name=coalesce(excluded.model_name,user_logins.model_name),
  model_id=coalesce(excluded.model_id,user_logins.model_id),os_name=coalesce(excluded.os_name,user_logins.os_name),
  os_version=coalesce(excluded.os_version,user_logins.os_version),app_version=coalesce(excluded.app_version,user_logins.app_version),
  app_build=coalesce(excluded.app_build,user_logins.app_build),application_id=coalesce(excluded.application_id,user_logins.application_id),
  device_type=coalesce(excluded.device_type,user_logins.device_type),is_physical=coalesce(excluded.is_physical,user_logins.is_physical);
 return jsonb_build_object('recorded',true,'already_recorded',previous);
end;$function$
;


-- Capture only the genuine history still retained by Auth. Preserve app device metadata.
insert into public.user_logins(user_id,session_id,logged_at,updated_at,ip_address,ip_source,user_agent)
select s.user_id,s.id,s.created_at,coalesce(s.updated_at,s.created_at),host(s.ip),
 case when s.ip is null then 'unavailable' else 'auth_session' end,left(s.user_agent,512)
from auth.sessions s where s.created_at>=now()-interval '30 days'
on conflict(user_id,session_id) do nothing;
update public.user_logins l set logged_at=s.created_at
from auth.sessions s where l.user_id=s.user_id and l.session_id=s.id and l.logged_at is distinct from s.created_at;


commit;
