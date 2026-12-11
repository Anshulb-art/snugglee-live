-- Apply after the three 20260914 release migrations. No auth secrets or message access.
begin;

create table public.support_diagnostics (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 platform text not null check(platform in ('android','ios','web')),
 model text not null check(length(model) between 1 and 80),
 os_version text not null check(length(os_version) between 1 and 80),
 app_version text not null check(length(app_version) between 1 and 40),
 notice_version text not null check(notice_version='support-device-v1'),
 shared_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days',
 check(expires_at=shared_at+interval '30 days')
);
alter table public.support_diagnostics enable row level security;
revoke all on public.support_diagnostics from public,anon,authenticated;
grant select,delete on public.support_diagnostics to authenticated;
grant select,delete on public.support_diagnostics to service_role;
create policy support_diagnostics_own_read on public.support_diagnostics for select to authenticated
 using(user_id=(select auth.uid()) and expires_at>now());
create policy support_diagnostics_own_delete on public.support_diagnostics for delete to authenticated
 using(user_id=(select auth.uid()));
create index support_diagnostics_expiry on public.support_diagnostics(expires_at);

create function private.account_support(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); target uuid; role_name text; result jsonb; diagnostic jsonb;
 reason text; used integer;
begin
 if u is null then raise exception 'Sign in to continue'; end if;
 select role::text into role_name from public.profiles where id=u;
 if role_name is null then raise exception 'Account unavailable'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2048 then
   raise exception 'Invalid request'; end if;
 if p_action in ('mine','remove') then
   if p_payload<>'{}'::jsonb then raise exception 'Unsupported fields'; end if;
   if p_action='remove' then
     delete from public.support_diagnostics where user_id=u;
     return jsonb_build_object('removed',true);
   end if;
   select jsonb_build_object('platform',d.platform,'model',d.model,'os_version',d.os_version,
    'app_version',d.app_version,'notice_version',d.notice_version,'shared_at',d.shared_at,'expires_at',d.expires_at)
   into result from public.support_diagnostics d where user_id=u and expires_at>now();
   return result;
 end if;
 perform private.assert_active();
 if p_action is null or p_action not in ('share','detail') then raise exception 'Unsupported action'; end if;
 if p_action='detail' and role_name not in ('owner','super_admin','admin') then
   raise exception 'Admin access required'; end if;
 insert into private.request_limits(user_id,action,window_start,count)
 values(u,'account_support_'||p_action,date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set
 count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,
 window_start=date_trunc('minute',now()) returning count into used;
 if used>(case when p_action='share' then 5 else 30 end) then raise exception 'Too many requests. Try again in a minute.'; end if;
 if p_action='share' then
   if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('accepted','noticeVersion','platform','model','osVersion','appVersion')) then
     raise exception 'Unsupported fields'; end if;
   if (p_payload->'accepted') is distinct from 'true'::jsonb or
      (p_payload->>'noticeVersion') is distinct from 'support-device-v1' then
     raise exception 'Review and accept the current device-sharing notice'; end if;
   if exists(select 1 from unnest(array['platform','model','osVersion','appVersion']) k
    where jsonb_typeof(p_payload->k) is distinct from 'string' or length(trim(p_payload->>k))=0) then
     raise exception 'Complete the device details'; end if;
   if not exists(select 1 from public.support_tickets where user_id=u and status='open') then
     raise exception 'Open a support request before sharing device details'; end if;
   insert into public.support_diagnostics(user_id,platform,model,os_version,app_version,notice_version,shared_at,expires_at)
   values(u,p_payload->>'platform',trim(p_payload->>'model'),trim(p_payload->>'osVersion'),trim(p_payload->>'appVersion'),
    'support-device-v1',now(),now()+interval '30 days')
   on conflict(user_id) do update set platform=excluded.platform,model=excluded.model,os_version=excluded.os_version,
    app_version=excluded.app_version,notice_version=excluded.notice_version,shared_at=excluded.shared_at,expires_at=excluded.expires_at;
   return private.account_support('mine','{}'::jsonb);
 end if;
 if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('userId','reason')) then
   raise exception 'Unsupported fields'; end if;
 reason:=trim(coalesce(p_payload->>'reason',''));
 if length(reason) not between 10 and 500 then raise exception 'Add a support or safety reason (10–500 characters)'; end if;
 target:=nullif(p_payload->>'userId','')::uuid;
 -- Deliberately fixed fields: never serialize auth.users, raw metadata, or message rows.
 select jsonb_build_object('id',p.id,'public_id',p.public_id,'username',p.username,'display_name',p.display_name,
  'avatar_url',p.avatar_url,'cover_url',p.cover_url,'created_at',p.created_at,'role',p.role,
  'verified',p.verified,'onboarding_completed',p.onboarding_completed,'status',coalesce(c.status,'active'))
 into result from public.profiles p left join public.account_controls c on c.user_id=p.id where p.id=target;
 if result is null then raise exception 'Account not found'; end if;
 select jsonb_build_object('platform',d.platform,'model',d.model,'os_version',d.os_version,'app_version',d.app_version,
  'notice_version',d.notice_version,'shared_at',d.shared_at,'expires_at',d.expires_at)
 into diagnostic from public.support_diagnostics d where d.user_id=target and d.expires_at>now();
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
 values(u,'account_support_view','profile',target::text,jsonb_build_object('reason',reason,'device_details_shared',diagnostic is not null));
 return jsonb_build_object('account',result,'diagnostics',diagnostic);
end;$$;
revoke all on function private.account_support(text,jsonb) from public,anon;
grant execute on function private.account_support(text,jsonb) to authenticated;
create function public.account_support(p_action text,p_payload jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$select private.account_support(p_action,p_payload)$$;
revoke all on function public.account_support(text,jsonb) from public,anon;
grant execute on function public.account_support(text,jsonb) to authenticated;

-- Run with the existing scheduled presence worker. Expired rows are unreadable before cleanup.
create function public.sweep_support_diagnostics()
returns jsonb language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 delete from public.support_diagnostics where expires_at<=now();
 get diagnostics removed=row_count;
 return jsonb_build_object('removed',removed);
end;$$;
revoke all on function public.sweep_support_diagnostics() from public,anon,authenticated;
grant execute on function public.sweep_support_diagnostics() to service_role;
commit;
