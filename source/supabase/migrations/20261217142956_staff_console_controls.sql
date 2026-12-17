-- Three console capabilities. Existing app roles remain authoritative.
begin;
-- The existing invoker wrappers require EXECUTE on their owner-checked implementations.
grant execute on function private.owner_revoke_reward(uuid,text), private.owner_reward_history(uuid) to authenticated;
create table if not exists private.store_managers (
  user_id uuid primary key references public.profiles(id) on delete cascade
);
create table private.staff_change_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  admin_id uuid not null,
  action text not null,
  target_id uuid not null,
  target_user_id uuid,
  currency text,
  amount bigint,
  reason text not null check (length(btrim(reason)) > 0),
  changes jsonb not null default '{}'::jsonb,
  check ((currency is null) = (amount is null))
);
create index staff_log_actor_time on private.staff_change_log(admin_id,occurred_at desc);
alter table private.store_managers enable row level security;
alter table private.staff_change_log enable row level security;
revoke all on private.store_managers,private.staff_change_log from public,anon,authenticated,service_role;
revoke insert,update,delete on public.dynamic_banners,public.gift_catalog,public.user_reports,
  public.scheduled_events from public,anon,authenticated;

create function private.immutable_staff_log() returns trigger
language plpgsql set search_path='' as $$
begin
  raise exception 'Staff history is append-only';
end $$;
revoke all on function private.immutable_staff_log() from public,anon,authenticated;
create trigger preserve_staff_log before update or delete or truncate on private.staff_change_log
  for each statement execute function private.immutable_staff_log();

-- This trigger also covers old mobile clients. Exceptions roll back earlier
-- writes in owner_grant, including any balance, XP and ledger changes.
create function private.limit_owner_awards() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.kind not in ('badge','cosmetic','vip','aristocracy') then
      raise exception 'Manual currency and level awards are disabled';
    end if;
    insert into private.staff_change_log(admin_id,action,target_id,target_user_id,reason,changes)
    values(new.owner_id,'award',new.request_id,new.recipient_id,new.reason,
           jsonb_build_object('kind',new.kind,'item',new.item_id));
  elsif old.revoked_at is null and new.revoked_at is not null then
    insert into private.staff_change_log(admin_id,action,target_id,target_user_id,currency,amount,reason,changes)
    values(new.revoked_by,'revoke_award',new.request_id,new.recipient_id,
      case when new.kind in ('coins','diamonds','crystals') then new.kind end,
      case when new.kind in ('coins','diamonds','crystals') then -new.amount end,
      new.revoke_reason,jsonb_build_object('kind',new.kind,'item',new.item_id));
  end if;
  return new;
end $$;
revoke all on function private.limit_owner_awards() from public,anon,authenticated;
create trigger guard_owner_awards before insert or update of revoked_at on private.owner_grants
  for each row execute function private.limit_owner_awards();

create function private.audit_legacy_return() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into private.staff_change_log(admin_id,action,target_id,target_user_id,currency,amount,reason)
  values(new.reviewed_by,'return_reservation',new.id,new.user_id,'diamonds',new.diamonds,new.review_note);
  return new;
end $$;
revoke all on function private.audit_legacy_return() from public,anon,authenticated;
create trigger audit_reservation after update of status on public.payout_requests
  for each row when (new.status='rejected' and old.status in ('pending','approved'))
  execute function private.audit_legacy_return();

update public.dynamic_banners set title='Collect free Crystals',
  subtitle='Check in daily and spend time in rooms to unlock rewards.'
where action_value='CrystalCenter' and title='7 days of welcome rewards'
  and subtitle='Log in daily to collect coins, crystals and premium cosmetics.';

create function private.staff_console(p_action text, p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := private.assert_active();
  app_role text;
  access_role text;
  result jsonb;
  target uuid;
  member uuid;
  next_value boolean;
  note text := btrim(p_payload->>'reason');
  changeset jsonb := '{}';
  desired text := p_payload->>'status';
  prior text := p_payload->>'previous';
begin
  select role::text into app_role from public.profiles where id=actor for share;
  if app_role in ('owner','super_admin') then access_role:='super_admin';
  elsif app_role in ('admin','moderator') then access_role:='safety';
  elsif app_role='user' then
    perform 1 from private.store_managers where user_id=actor for share;
    if found then access_role:='store'; end if;
  end if;
  if access_role is null then raise exception 'Staff access required' using errcode='42501'; end if;

  if p_action='overview' then
    result:=jsonb_build_object('role',access_role,'checkedAt',now());
    if access_role in ('super_admin','store') then
      result:=result||jsonb_build_object(
        'gifts',coalesce((select jsonb_agg(x order by x.name,x.id) from (
          select id,name,currency_type as currency,coalesce(crystal_price,coin_price) as price,active
          from public.gift_catalog) x),'[]'),
        'banners',coalesce((select jsonb_agg(x) from (
          select id,title as name,active from public.dynamic_banners order by priority desc,id limit 100) x),'[]'),
        'events',coalesce((select jsonb_agg(x) from (
          select id,title as name,promoted as active,starts_at from public.scheduled_events
          where status in ('scheduled','live') and (ends_at is null or ends_at>now())
          order by starts_at,id limit 100) x),'[]'));
    end if;
    if access_role in ('super_admin','safety') then
      result:=result||jsonb_build_object('reports',coalesce((select jsonb_agg(x) from (
        select id,room_id,category,details,status,created_at from public.user_reports
        where status in ('open','reviewing')
        order by (category='child_safety') desc,created_at,id limit 100) x),'[]'));
    end if;
    if access_role='super_admin' then
      result:=result||jsonb_build_object(
        'managers',coalesce((select jsonb_agg(p.public_id order by p.public_id)
          from private.store_managers m join public.profiles p on p.id=m.user_id),'[]'),
        'billing',(select jsonb_build_object('enabled',billing_enabled,'environment',billing_environment)
          from public.release_settings where singleton),
        'products',coalesce((select jsonb_agg(x) from (
          select product_id,store,coins,bonus_coins,active from public.billing_products
          where kind='coins' order by store,coins) x),'[]'),
        'log',coalesce((select jsonb_agg(x) from (
          select * from private.staff_change_log order by id desc limit 50) x),'[]'));
    end if;
    return result;
  end if;

  if coalesce(length(note),0) not between 5 and 250 then
    raise exception 'Enter a reason between 5 and 250 characters';
  end if;
  if p_action in ('gift','banner','manager') then
    if access_role='safety' or (p_action='manager' and access_role<>'super_admin') then
      raise exception 'Action unavailable for this role' using errcode='42501';
    end if;
    if jsonb_typeof(p_payload->'active') is distinct from 'boolean' then raise exception 'Invalid state'; end if;
    next_value:=(p_payload->>'active')::boolean;
    changeset:=jsonb_build_object('active',next_value);
    if p_action='manager' then
      select id into target from public.profiles
        where public_id=(p_payload->>'publicId')::bigint and id<>actor
          and (not next_value or role='user') for share;
      if target is null then raise exception 'Select an eligible member'; end if;
      member:=target;
      if next_value then
        insert into private.store_managers(user_id) values(target) on conflict do nothing;
      else
        delete from private.store_managers where user_id=target;
      end if;
    else
      target:=(p_payload->>'id')::uuid;
      if p_action='gift' then
        update public.gift_catalog set active=next_value where id=target and active<>next_value;
      else
        update public.dynamic_banners set active=next_value where id=target and active<>next_value;
      end if;
    end if;
  elsif p_action='report' and access_role in ('super_admin','safety') then
    target:=(p_payload->>'id')::uuid;
    changeset:=jsonb_build_object('from',prior,'to',desired);
    update public.user_reports set status=desired,reviewed_at=now()
      where id=target and status=prior and
      ((status='open' and desired='reviewing') or
       (status='reviewing' and desired in ('resolved','dismissed')));
  else
    raise exception 'Action unavailable for this role' using errcode='42501';
  end if;
  if not found then raise exception 'State changed or unavailable. Refresh and retry.'; end if;
  insert into private.staff_change_log(admin_id,action,target_id,target_user_id,reason,changes)
    values(actor,p_action,target,member,note,changeset);
  return jsonb_build_object('ok',true);
end $$;
revoke all on function private.staff_console(text,jsonb) from public,anon,authenticated;
grant execute on function private.staff_console(text,jsonb) to authenticated;
create function public.staff_console(p_action text,p_payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select private.staff_console(p_action,p_payload);
$$;
revoke all on function public.staff_console(text,jsonb) from public,anon,authenticated;
grant execute on function public.staff_console(text,jsonb) to authenticated;
commit;
