-- Add Assist while preserving the original Pro subscribers. An older
-- worker cannot update the new entitlement shape without a verified tier.
begin;
alter table private.assist_subscriptions
  add column tier text not null default 'pro' check (tier in ('assist','pro'));
alter table private.assist_subscriptions alter column tier drop default;
drop function public.sync_store_assist(uuid,text,timestamptz,timestamptz);

-- Keep a null-expiry tombstone when the subscription disappears or is refunded.
-- An older subscriber fetch completing late must not resurrect access.
create function public.sync_store_assist(
  p_user uuid, p_environment text, p_expiry timestamptz, p_observed_at timestamptz, p_tier text
) returns void language plpgsql security invoker set search_path='' as $$
begin
  if p_tier is null or p_tier not in ('assist','pro')
    or p_observed_at is null or not isfinite(p_observed_at)
    or p_observed_at > clock_timestamp()+interval '5 minutes'
    or (p_expiry is not null and not isfinite(p_expiry)) then
    raise exception 'Invalid Assist observation';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,71261));
  insert into private.assist_subscriptions as current_grant(user_id,environment,expires_at,observed_at,tier)
    values(p_user,p_environment,p_expiry,p_observed_at,p_tier)
    on conflict (user_id,environment) do update
      set expires_at=excluded.expires_at, observed_at=excluded.observed_at, tier=excluded.tier
      where current_grant.observed_at < excluded.observed_at
        or (current_grant.observed_at = excluded.observed_at and excluded.expires_at is null);
end $$;
revoke all on function public.sync_store_assist(uuid,text,timestamptz,timestamptz,text) from public,anon,authenticated;
grant execute on function public.sync_store_assist(uuid,text,timestamptz,timestamptz,text) to service_role;

-- Reuse the provider ledger and its erasure path. No texts, model responses,
-- payment identifiers or keys are stored. A change of plan does not reset
-- either counter. UTC makes the limits independent of phone and SQL timezone.
create or replace function private.assist_plan(p_reserve boolean default false, p_requires_pro boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=private.assert_active();
  expiry timestamptz;
  tier_name text;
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
  select g.expires_at,g.tier,r.billing_enabled into expiry,tier_name,sales
    from public.release_settings r left join private.assist_subscriptions g
      on g.environment=r.billing_environment and g.user_id=u
    where r.singleton;
  if expiry is null or expiry <= (moment_utc at time zone 'UTC') then tier_name:='free'; end if;
  eligible := exists(select 1 from public.account_age_confirmations where user_id=u and is_adult);
  if p_requires_pro and tier_name <> 'pro' then
    raise exception 'Assist Pro required' using errcode='PT403';
  end if;
  if tier_name in ('assist','pro') then
    period_start:=moment_utc::date;
    resets:=(period_start+1)::timestamp at time zone 'UTC';
    scope_name:='assist_pro_day';
    -- Both paid plans use the existing daily counter. Upgrading increases
    -- the ceiling without granting an extra fresh allowance on the same day.
    ceiling:=case when tier_name='pro' then 60 else 20 end;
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
  return jsonb_build_object('tier',tier_name,'pro',tier_name='pro','remaining',greatest(0,ceiling-coalesce(used,0)),
    'limit',ceiling,'resetsAt',resets,'expiresAt',case when tier_name<>'free' then expiry end,
    'eligible',eligible,'billing',coalesce(sales,false),'uid',u);
end $$;
revoke all on function private.assist_plan(boolean,boolean) from public,anon,authenticated;
grant execute on function private.assist_plan(boolean,boolean) to authenticated;
-- Legacy Edge instances calling 'assist' share the same bucket as new instances.
-- Paid tones and usage are checked in the same transaction.
create or replace function private.reserve_provider_usage(p_scope text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); used integer; current_plan jsonb;
begin
  if p_scope in ('assist','assist_plan','assist_plan_paid','assist_plan_pro') then
    current_plan:=private.assist_plan(true,p_scope='assist_plan_pro');
    if p_scope='assist_plan_paid' and current_plan->>'tier'='free' then
      raise exception 'Paid Assist required' using errcode='PT403';
    end if;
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
    case when p_action in ('use_plan','use_plan_paid','use_plan_pro') then 'use' else p_action end,p_fingerprint);
  if p_action='use_plan_pro' then
    perform private.assist_plan(false,true);
  elsif p_action='use_plan_paid' and private.assist_plan(false,false)->>'tier'='free' then
    raise exception 'Paid Assist required' using errcode='PT403';
  end if;
  return selection;
end $$;
commit;
