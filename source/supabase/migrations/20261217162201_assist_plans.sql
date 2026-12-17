-- Independent monthly Assist Pro subscription. No grant comes from coins,
-- VIP levels, the device or a webhook payload. Store dates come from RevenueCat.
begin;
create table private.assist_subscriptions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  environment text not null check (environment in ('SANDBOX','PRODUCTION')),
  expires_at timestamptz,
  observed_at timestamptz not null,
  primary key(user_id, environment)
);
alter table private.assist_subscriptions enable row level security;
revoke all on private.assist_subscriptions from public,anon,authenticated,service_role;
grant select,insert,update on private.assist_subscriptions to service_role;

-- Keep a null-expiry tombstone when the subscription disappears or is refunded.
-- An older subscriber fetch completing late must not resurrect access.
create function public.sync_store_assist(
  p_user uuid, p_environment text, p_expiry timestamptz, p_observed_at timestamptz
) returns void language plpgsql security invoker set search_path='' as $$
begin
  if p_observed_at is null or not isfinite(p_observed_at)
    or p_observed_at > clock_timestamp()+interval '5 minutes'
    or (p_expiry is not null and not isfinite(p_expiry)) then
    raise exception 'Invalid Assist observation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,71261));
  insert into private.assist_subscriptions as current_grant(user_id,environment,expires_at,observed_at)
    values(p_user,p_environment,p_expiry,p_observed_at)
    on conflict (user_id,environment) do update
      set expires_at=excluded.expires_at, observed_at=excluded.observed_at
      where current_grant.observed_at < excluded.observed_at
        or (current_grant.observed_at = excluded.observed_at and excluded.expires_at is null);
end $$;
revoke all on function public.sync_store_assist(uuid,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.sync_store_assist(uuid,text,timestamptz,timestamptz) to service_role;

-- Reuse the provider ledger and its erasure path. No texts, model responses,
-- payment identifiers or keys are stored. A change of plan does not reset
-- either counter. UTC makes the limits independent of phone and SQL timezone.
create function private.assist_plan(p_reserve boolean default false, p_requires_pro boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=private.assert_active();
  expiry timestamptz;
  active_pro boolean;
  eligible boolean;
  moment_utc timestamp;
  period_start date;
  resets timestamptz;
  scope_name text;
  ceiling integer;
  used integer;
  sales boolean;
begin
  if coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  if p_reserve then perform pg_advisory_xact_lock(hashtextextended(u::text,71261)); end if;
  moment_utc := clock_timestamp() at time zone 'UTC';
  select g.expires_at,r.billing_enabled into expiry,sales
    from public.release_settings r left join private.assist_subscriptions g
      on g.environment=r.billing_environment and g.user_id=u
    where r.singleton;
  active_pro := coalesce(expiry>(moment_utc at time zone 'UTC'),false);
  eligible := exists(select 1 from public.account_age_confirmations where user_id=u and is_adult);
  if p_requires_pro and not active_pro then
    raise exception 'Assist Pro required' using errcode='PT403';
  end if;
  if active_pro then
    period_start:=moment_utc::date;
    resets:=(period_start+1)::timestamp at time zone 'UTC';
    scope_name:='assist_pro_day';
    ceiling:=5;
  else
    period_start:=date_trunc('month',moment_utc)::date;
    resets:=(period_start+interval '1 month') at time zone 'UTC';
    scope_name:='assist_free_month';
    ceiling:=3;
  end if;
  if p_reserve then
    if not eligible then raise exception 'Adult confirmation required' using errcode='42501'; end if;
    insert into private.provider_usage as usage(user_id,scope,day,count)
      values(u,scope_name,period_start,1)
      on conflict (user_id,scope,day) do update set count=usage.count+1
        where usage.count<ceiling returning count into used;
    if not found then raise exception 'Assist limit reached' using errcode='PT429'; end if;
  else
    select count into used from private.provider_usage
      where user_id=u and scope=scope_name and day=period_start;
  end if;
  return jsonb_build_object('pro',active_pro,'remaining',greatest(0,ceiling-coalesce(used,0)),
    'limit',ceiling,'resetsAt',resets,'expiresAt',case when active_pro then expiry end,
    'eligible',eligible,'billing',coalesce(sales,false),'uid',u);
end $$;
revoke all on function private.assist_plan(boolean,boolean) from public,anon,authenticated;
grant execute on function private.assist_plan(boolean,boolean) to authenticated;
create function public.assist_plan() returns jsonb language sql security invoker set search_path='' as $$
  select private.assist_plan(false,false);
$$;
revoke all on function public.assist_plan() from public,anon,authenticated;
grant execute on function public.assist_plan() to authenticated;

-- Legacy Edge instances calling 'assist' share the same bucket as new instances.
-- The two new operations fail closed against databases without this migration.
create or replace function private.reserve_provider_usage(p_scope text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); used integer;
begin
  if p_scope in ('assist','assist_plan','assist_plan_pro') then
    perform private.assist_plan(true,p_scope='assist_plan_pro');
    return;
  end if;
  if p_scope is null or p_scope not in ('translation','billing') then raise exception 'Unknown provider scope'; end if;
  insert into private.provider_usage values(u,p_scope,current_date,1)
    on conflict(user_id,scope,day) do update set count=private.provider_usage.count+1 returning count into used;
  if used>200 then raise exception 'Daily usage limit reached'; end if;
end $$;

-- Existing private.assist_chat('use') rechecks the exact approved selection
-- after reserving under the same advisory lock. Every failed check rolls back.
create or replace function public.assist_chat(p_conversation uuid,p_action text,p_fingerprint text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare selection jsonb;
begin
  selection:=private.assist_chat(p_conversation,
    case when p_action in ('use_plan','use_plan_pro') then 'use' else p_action end,p_fingerprint);
  if p_action='use_plan_pro' then perform private.assist_plan(false,true); end if;
  return selection;
end $$;
commit;
