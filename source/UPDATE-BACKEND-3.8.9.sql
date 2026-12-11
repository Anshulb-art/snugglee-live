-- Snugglee 3.8.9: reviewed incremental upgrade for the existing Snugglee database.
-- Run in the Supabase SQL editor as the project administrator after taking a backup.
-- This file is not a fresh-database installer. Existing gift prices are retained.
-- All eight stages run in ONE transaction. Already present stages are skipped.
-- Partial stages stop the upgrade. Edge Functions still need their separate deployment.
begin;
select pg_advisory_xact_lock(hashtextextended('snugglee-release-upgrade',384));
do $snugglee_preflight$ begin
 if to_regclass('public.gift_catalog') is null or to_regclass('public.vip_tiers') is null or to_regclass('public.aristocracy_tiers') is null then raise exception 'This is not the existing Snugglee database. Stop and check the selected project.';end if;
end;$snugglee_preflight$;

-- 20260914123515_launch_candidate.sql
do $snugglee_stage_0$ declare first_present boolean:=(to_regclass('public.release_settings') is not null); last_present boolean:=(to_regprocedure('public.send_live_gift(uuid,uuid,uuid,integer,uuid)') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914123515_launch_candidate.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_0$

create table public.release_settings (
 singleton boolean primary key default true check(singleton),
 billing_enabled boolean not null default false,
 billing_environment text not null default 'SANDBOX' check(billing_environment in ('SANDBOX','PRODUCTION')),
 payouts_enabled boolean not null default false,
 minimum_payout_diamonds bigint not null default 10000 check(minimum_payout_diamonds>0),
 updated_at timestamptz not null default now()
);
insert into public.release_settings(singleton) values(true);
alter table public.release_settings enable row level security;
grant select on public.release_settings to authenticated;
create policy release_settings_read on public.release_settings for select to authenticated using(true);

create table public.account_controls (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 status text not null default 'active' check(status in ('active','suspended','deletion_pending')),
 reason text not null default '',
 updated_at timestamptz not null default now()
);
alter table public.account_controls enable row level security;
grant select on public.account_controls to authenticated;
create policy account_controls_own on public.account_controls for select to authenticated using(user_id=(select auth.uid()));

create table public.support_tickets (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 subject text not null check(length(subject) between 3 and 100),
 message text not null check(length(message) between 5 and 2000),
 status text not null default 'open' check(status in ('open','reviewing','resolved')),
 reply text check(length(reply)<=2000),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
grant select on public.support_tickets to authenticated;
create policy support_own on public.support_tickets for select to authenticated using(user_id=(select auth.uid()));
create index support_user on public.support_tickets(user_id,created_at desc);

create table public.payout_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete restrict,
 request_key uuid not null,
 diamonds bigint not null check(diamonds>0),
 status text not null default 'pending' check(status in ('pending','approved','paid','rejected')),
 destination_reference text not null check(length(destination_reference) between 3 and 150),
 payment_reference text, review_note text,
 reviewed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(user_id,request_key),
 check(status<>'paid' or length(payment_reference)>=3)
);
alter table public.payout_requests enable row level security;
grant select on public.payout_requests to authenticated;
create policy payouts_own on public.payout_requests for select to authenticated using(user_id=(select auth.uid()));
create index payouts_user on public.payout_requests(user_id,created_at desc);
create index payouts_status on public.payout_requests(status,created_at);

create table public.billing_products (
 product_id text not null, store text not null check(store in ('PLAY_STORE','APP_STORE')),
 kind text not null check(kind in ('coins','vip')),
 coins bigint not null default 0 check(coins>=0), bonus_coins bigint not null default 0 check(bonus_coins>=0),
 vip_tier smallint references public.vip_tiers(tier),
 active boolean not null default false,
 primary key(product_id,store),
 check((kind='coins' and coins>0 and vip_tier is null) or (kind='vip' and coins=0 and bonus_coins=0 and vip_tier is not null))
);
alter table public.billing_products enable row level security;
grant select on public.billing_products to authenticated;
create policy billing_products_read on public.billing_products for select to authenticated using(active);

create table private.request_limits (
 user_id uuid not null, action text not null, window_start timestamptz not null,
 count integer not null default 0, primary key(user_id,action)
);
create or replace function private.assert_active()
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'Sign in to continue'; end if;
 if not exists(select 1 from public.profiles where id=u) then raise exception 'Account unavailable'; end if;
 if exists(select 1 from public.account_controls where user_id=u and status<>'active') then raise exception 'Account access restricted. Contact support.'; end if;
 return u;
end;$$;
revoke all on function private.assert_active() from public,anon;
grant execute on function private.assert_active() to authenticated;

create or replace function private.release_action(p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); role_name text; target uuid; item uuid; room uuid; result jsonb;
 note text:=trim(coalesce(p_payload->>'note',''));
 admin_action_name text:=coalesce(p_payload->>'action','');
 next_status text; count_rows integer; balance bigint; amount bigint;
 request public.payout_requests%rowtype;
begin
 if u is null then raise exception 'Sign in to continue'; end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>32768 then raise exception 'Invalid request'; end if;
 select role::text into role_name from public.profiles where id=u;
 if role_name is null then raise exception 'Account unavailable'; end if;
 if p_action not in ('support_create','account_status','deletion_request','support_list') then perform private.assert_active(); end if;
 if p_action='account_status' then
   return coalesce((select jsonb_build_object('status',a.status,'reason',a.reason) from public.account_controls a where user_id=u),'{"status":"active"}'::jsonb);
 end if;
 if p_action='support_list' then
   return coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.support_tickets where user_id=u order by created_at desc limit 50)t),'[]'::jsonb);
 end if;
 if p_action='billing_catalog' then
   return jsonb_build_object('settings',(select to_jsonb(s) from public.release_settings s),'products',coalesce((select jsonb_agg(to_jsonb(p)) from public.billing_products p where active),'[]'::jsonb));
 end if;
 if p_action='admin_overview' then
   if role_name not in ('owner','super_admin','admin') then raise exception 'Admin access required'; end if;
   return jsonb_build_object(
    'reports',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.user_reports where status in ('open','reviewing') order by created_at limit 100)t),'[]'::jsonb),
    'support',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.support_tickets where status<>'resolved' order by created_at limit 100)t),'[]'::jsonb),
    'verification',coalesce((select jsonb_agg(to_jsonb(t)) from (select v.*,p.display_name,p.public_id from public.verification_requests v join public.profiles p on p.id=v.user_id where v.status in ('pending','needs_info') order by requested_at limit 100)t),'[]'::jsonb),
    'payouts',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.payout_requests where status in ('pending','approved') order by created_at limit 100)t),'[]'::jsonb),
    'rooms',coalesce((select jsonb_agg(to_jsonb(t)) from (select id,name,created_by from public.rooms where is_live order by updated_at desc limit 100)t),'[]'::jsonb),
    'moderation',coalesce((select jsonb_agg(to_jsonb(t)) from (select c.*,case c.source_type when 'moment' then (select left(body,1200) from public.moments where id::text=c.source_id) when 'room_message' then (select left(body,1200) from public.room_messages where id::text=c.source_id) when 'profile' then (select left(bio,1200) from public.profiles where id::text=c.source_id) else null end as preview from public.content_moderation_flags c where status='open' order by created_at limit 50)t),'[]'::jsonb),
    'workerFailures',coalesce((select jsonb_agg(to_jsonb(t)) from (select id,source_type,last_error,attempts from public.moderation_jobs where status='failed' order by created_at limit 25)t),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from public.audit_logs order by created_at desc limit 100)t),'[]'::jsonb));
 end if;
 if p_action='admin_lookup' then
   if role_name not in ('owner','super_admin','admin') then raise exception 'Admin access required'; end if;
   return coalesce((select jsonb_agg(to_jsonb(p)) from (select id,public_id,display_name,role,verified from public.profiles where public_id::text=p_payload->>'query' or username=lower(p_payload->>'query') limit 10)p),'[]'::jsonb);
 end if;
 -- Fixed windows, atomically updated; no arbitrary client-selected quotas.
 insert into private.request_limits(user_id,action,window_start,count) values(u,p_action,date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set
 count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,
 window_start=date_trunc('minute',now()) returning count into count_rows;
 if count_rows>60 then raise exception 'Too many requests. Try again in a minute.'; end if;
 if p_action='support_create' then
   if count_rows>5 then raise exception 'Please wait before opening another ticket'; end if;
   insert into public.support_tickets(user_id,subject,message) values(u,trim(p_payload->>'subject'),trim(p_payload->>'message')) returning to_jsonb(support_tickets) into result;
   return result;
 end if;
 if p_action='report' then
   target:=nullif(p_payload->>'userId','')::uuid; room:=nullif(p_payload->>'roomId','')::uuid;
   if target=u or (target is null and room is null) then raise exception 'Choose a user or room to report'; end if;
   if count_rows>10 then raise exception 'Please wait before sending another report'; end if;
   insert into public.user_reports(reporter_id,reported_user_id,room_id,category,details)
   values(u,target,room,p_payload->>'category',left(note,1000)) returning id into item;
   return jsonb_build_object('id',item);
 end if;
 if p_action='block' then
   target:=(p_payload->>'userId')::uuid;
   if target=u then raise exception 'Cannot block yourself'; end if;
   if coalesce((p_payload->>'blocked')::boolean,true) then
     insert into public.user_blocks(blocker_id,blocked_id) values(u,target) on conflict do nothing;
   else delete from public.user_blocks where blocker_id=u and blocked_id=target; end if;
   return '{"ok":true}'::jsonb;
 end if;
 if p_action='verification_request' then
   insert into public.verification_requests(user_id,status,requested_at,public_note) values(u,'pending',now(),left(note,300))
   on conflict(user_id) do update set status='pending',requested_at=now(),public_note=excluded.public_note,updated_at=now()
   where public.verification_requests.status in ('not_started','rejected','needs_info');
   return '{"status":"pending"}'::jsonb;
 end if;
 if p_action='deletion_request' then
   if role_name in ('owner','super_admin') then raise exception 'Transfer platform ownership through support before deleting this account'; end if;
   if p_payload->>'confirmation' is distinct from 'DELETE' then raise exception 'Type DELETE to confirm'; end if;
   if exists(select 1 from public.payout_requests where user_id=u and status in ('pending','approved')) then raise exception 'Resolve your pending payout before deleting the account'; end if;
   insert into public.account_controls(user_id,status,reason) values(u,'deletion_pending','Account deletion requested')
   on conflict(user_id) do update set status='deletion_pending',reason=excluded.reason,updated_at=now();
   return '{"status":"deletion_pending"}'::jsonb;
 end if;
 if p_action='payout_request' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,41));
   if not (select payouts_enabled from public.release_settings) then raise exception 'Withdrawals are not open yet'; end if;
   if role_name in ('owner','super_admin','admin','official') or (select unlimited_system_spend from public.profiles where id=u) then raise exception 'Official system balances are not withdrawable'; end if;
   if not exists(select 1 from public.verification_requests where user_id=u and status='approved') then raise exception 'Complete verification before requesting a payout'; end if;
   select * into request from public.payout_requests where user_id=u and request_key=(p_payload->>'requestKey')::uuid;
   if found then return to_jsonb(request); end if;
   amount:=(p_payload->>'diamonds')::bigint;
   if amount is null or amount<(select minimum_payout_diamonds from public.release_settings) then raise exception 'Amount is below the payout minimum'; end if;
   update public.wallets set diamonds=diamonds-amount,updated_at=now() where user_id=u and diamonds>=amount returning diamonds into balance;
   if balance is null then raise exception 'Not enough eligible diamonds'; end if;
   insert into public.payout_requests(user_id,request_key,diamonds,destination_reference) values(u,(p_payload->>'requestKey')::uuid,amount,trim(p_payload->>'destination')) returning * into request;
   insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
   values(u,'diamonds',-amount,balance,'payout_reserved','payout',request.id::text);
   return to_jsonb(request);
 end if;
 if p_action='admin_action' then
   if role_name not in ('owner','super_admin','admin') then raise exception 'Admin access required'; end if;
   if length(note)<3 or length(note)>1000 then raise exception 'Provide a review reason (3–1000 characters)'; end if;
   target:=nullif(p_payload->>'userId','')::uuid; item:=nullif(p_payload->>'id','')::uuid;
   if target is not null then
     if target=u then raise exception 'Another administrator must review your account'; end if;
     if not exists(select 1 from public.profiles where id=target) then raise exception 'Account not found'; end if;
     if exists(select 1 from public.profiles where id=target and (role::text='owner' or (role::text='super_admin' and role_name<>'owner') or (role::text='admin' and role_name='admin'))) then raise exception 'Insufficient authority for this account'; end if;
   end if;
   if admin_action_name in ('suspend','restore') then
     if target is null then raise exception 'Choose an account'; end if;
     if admin_action_name='restore' and exists(select 1 from private.billing_debts where user_id=target and coins>0) then raise exception 'Resolve the outstanding store refund with billing support before restoring access';end if;
     insert into public.account_controls(user_id,status,reason) values(target,case when admin_action_name='suspend' then 'suspended' else 'active' end,note)
     on conflict(user_id) do update set status=excluded.status,reason=excluded.reason,updated_at=now();
     if admin_action_name='suspend' then delete from public.room_members where user_id=target; update public.rooms set is_live=false where created_by=target; end if;
   elsif admin_action_name='close_room' then
     if not exists(select 1 from public.rooms where id=item) then raise exception 'Room not found'; end if;
     if exists(select 1 from public.rooms r join public.profiles p on p.id=r.created_by where r.id=item and p.role::text in ('owner','super_admin') and r.created_by<>u) then raise exception 'Protected room'; end if;
     update public.rooms set is_live=false,updated_at=now() where id=item;
     delete from public.room_members where room_id=item;
   elsif admin_action_name in ('resolve_report','dismiss_report') then
     update public.user_reports set status=case when admin_action_name='resolve_report' then 'resolved' else 'dismissed' end,reviewed_at=now() where id=item and status in ('open','reviewing');
     if not found then raise exception 'Report already reviewed or unavailable'; end if;
   elsif admin_action_name in ('resolve_moderation','dismiss_moderation') then
     update public.content_moderation_flags set status=case when admin_action_name='resolve_moderation' then 'actioned' else 'cleared' end,reviewed_at=now() where id=item and status='open';
     if not found then raise exception 'Flag already reviewed or unavailable';end if;
   elsif admin_action_name='support_reply' then
     if length(note)>2000 then raise exception 'Reply too long'; end if;
     update public.support_tickets set status='resolved',reply=note,updated_at=now() where id=item;
     if not found then raise exception 'Ticket not found'; end if;
   elsif admin_action_name in ('verify_approve','verify_reject','verify_needs_info') then
     if target is null then raise exception 'Choose an account'; end if;
     next_status:=case admin_action_name when 'verify_approve' then 'approved' when 'verify_reject' then 'rejected' else 'needs_info' end;
     update public.verification_requests set status=next_status,reviewed_at=now(),public_note=left(note,300),updated_at=now() where user_id=target and verification_requests.status in ('pending','needs_info');
     if not found then raise exception 'Verification request unavailable'; end if;
     update public.profiles set verified=(next_status='approved') where id=target;
   elsif admin_action_name in ('payout_approve','payout_reject','payout_paid') then
     select * into request from public.payout_requests where id=item for update;
     if not found then raise exception 'Payout unavailable'; end if;
     if request.user_id=u then raise exception 'Cannot approve your own payout'; end if;
     if admin_action_name in ('payout_approve','payout_paid') then
       if exists(select 1 from public.account_controls where user_id=request.user_id and account_controls.status<>'active') or exists(select 1 from private.billing_debts where user_id=request.user_id and coins>0) then raise exception 'Account is restricted';end if;
       if not exists(select 1 from public.verification_requests where user_id=request.user_id and status='approved') then raise exception 'Verification is required';end if;
     end if;
     if admin_action_name='payout_approve' and request.status='pending' then
       if exists(select 1 from public.account_controls where user_id=request.user_id and account_controls.status<>'active') then raise exception 'Account is restricted'; end if;
       next_status:='approved';
     elsif admin_action_name='payout_reject' and request.status in ('pending','approved') then
       next_status:='rejected';
       update public.wallets set diamonds=diamonds+request.diamonds,updated_at=now() where user_id=request.user_id returning diamonds into balance;
       insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
       values(request.user_id,'diamonds',request.diamonds,balance,'payout_released','payout',request.id::text);
     elsif admin_action_name='payout_paid' and request.status='approved' then
       if length(trim(coalesce(p_payload->>'paymentReference','')))<3 then raise exception 'Enter the actual payment provider reference'; end if;
       next_status:='paid';
     else raise exception 'Invalid payout state transition'; end if;
     update public.payout_requests set status=next_status,review_note=note,reviewed_by=u,payment_reference=nullif(trim(p_payload->>'paymentReference'),''),updated_at=now() where id=item;
   else raise exception 'Unknown admin action'; end if;
   insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)
   values(u,admin_action_name,case when target is null then 'record' else 'user' end,coalesce(target,item)::text,jsonb_build_object('reason',note));
   return '{"ok":true}'::jsonb;
 end if;
 raise exception 'Unknown action';
end;$$;
revoke all on function private.release_action(text,jsonb) from public,anon;
grant execute on function private.release_action(text,jsonb) to authenticated;
create or replace function public.release_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select private.release_action(p_action,p_payload); $$;
revoke all on function public.release_action(text,jsonb) from public,anon;
grant execute on function public.release_action(text,jsonb) to authenticated;

-- Close unauthenticated entry points. Server gift APIs must not accept a forged sender.
revoke execute on function public.acquire_cosmetic(uuid) from public,anon;
revoke execute on function public.purchase_cosmetic(uuid) from public,anon;
revoke execute on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) to service_role;

-- Restrictive policies supplement existing per-row access rules.
create or replace function private.account_write_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select 1 from public.account_controls where user_id=auth.uid() and status<>'active');
$$;
revoke all on function private.account_write_allowed() from public,anon;
grant execute on function private.account_write_allowed() to authenticated;
do $$ declare t text; begin
 foreach t in array array['rooms','room_members','room_messages','direct_messages','moments','moment_likes','moment_comments','user_cosmetics'] loop
   execute format('create policy release_active_account on public.%I as restrictive for all to authenticated using ((select private.account_write_allowed())) with check ((select private.account_write_allowed()))',t);
 end loop;
end $$;
-- Further release modules append before this transaction is committed.
create table public.room_message_translations(
 message_id uuid not null references public.room_messages(id) on delete cascade,
 language_code text not null,translated_body text not null,provider text not null,created_at timestamptz not null default now(),
 primary key(message_id,language_code)
);
alter table public.room_message_translations enable row level security;
grant select on public.room_message_translations to authenticated;
grant all on public.room_message_translations to service_role;
create policy room_translation_members on public.room_message_translations for select to authenticated using(exists(select 1 from public.room_messages where id=message_id));
-- Preserve the existing purchase/VIP rules while serializing ownership checks and charging.
CREATE OR REPLACE FUNCTION public.acquire_cosmetic(p_item uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_item public.cosmetics%rowtype;
  v_profile public.profiles%rowtype;
  v_wallet public.wallets%rowtype;
  v_vip_tier smallint := 0;
  v_source text;
  v_expires timestamptz;
begin
  perform private.assert_active();
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,41));
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_item from public.cosmetics where id=p_item and active=true for share;
  if not found then raise exception 'Cosmetic unavailable'; end if;

  if exists(select 1 from public.user_cosmetics where user_id=v_user and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('ok',true,'already_owned',true,'source','existing');
  end if;

  select * into v_profile from public.profiles where id=v_user;
  if not found then raise exception 'Profile not found'; end if;

  select coalesce(tier,0) into v_vip_tier
  from public.vip_memberships
  where user_id=v_user and (expires_at is null or expires_at>now())
  limit 1;
  v_vip_tier := coalesce(v_vip_tier,0);

  if v_profile.role in ('owner','super_admin','admin','official') or coalesce(v_profile.unlimited_system_spend,false) then
    v_source := 'official_free';
  elsif v_item.vip_required is not null and v_vip_tier >= v_item.vip_required then
    v_source := 'vip_unlock';
  else
    if coalesce(v_item.coin_price,0) <= 0 then
      raise exception 'This cosmetic is not available for coin purchase';
    end if;

    select * into v_wallet from public.wallets where user_id=v_user for update;
    if not found then raise exception 'Wallet not found'; end if;
    if v_wallet.coins < v_item.coin_price then raise exception 'Not enough coins'; end if;

    update public.wallets
    set coins = coins - v_item.coin_price, updated_at=now()
    where user_id=v_user
    returning * into v_wallet;

    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
    values(v_user,'coins',-v_item.coin_price,v_wallet.coins,'cosmetic_purchase','cosmetic',v_item.id::text,
      jsonb_build_object('sku',v_item.sku,'name',v_item.name,'type',v_item.type));
    v_source := 'coin_purchase';
  end if;

  v_expires := case when v_item.duration_days is null then null else now() + make_interval(days => v_item.duration_days) end;

  insert into public.user_cosmetics(user_id,cosmetic_id,acquired_at,expires_at,equipped,source)
  values(v_user,v_item.id,now(),v_expires,false,v_source)
  on conflict (user_id,cosmetic_id) do update set
    acquired_at=excluded.acquired_at,
    expires_at=excluded.expires_at,
    equipped=false,
    source=excluded.source;

  return jsonb_build_object('ok',true,'source',v_source,'expires_at',v_expires,'vip_tier',v_vip_tier);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.purchase_cosmetic(p_cosmetic uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_item public.cosmetics%rowtype;
  v_role text;
  v_unlimited boolean := false;
  v_vip smallint := 0;
  v_wallet bigint := 0;
  v_expires timestamptz;
  v_method text;
begin
  perform private.assert_active();
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,41));
  if v_user is null then raise exception 'Unauthorized'; end if;
  select * into v_item from public.cosmetics where id=p_cosmetic and active=true;
  if not found then raise exception 'Cosmetic unavailable'; end if;

  if exists(select 1 from public.user_cosmetics where user_id=v_user and cosmetic_id=p_cosmetic and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('ok',true,'method','owned','itemId',p_cosmetic);
  end if;

  select role::text, unlimited_system_spend into v_role,v_unlimited from public.profiles where id=v_user;
  select coalesce(tier,0) into v_vip from public.vip_memberships where user_id=v_user and (expires_at is null or expires_at>now());

  if v_role in ('owner','super_admin','admin','moderator','official') then
    v_method := 'staff';
  elsif v_unlimited then
    v_method := 'owner';
  elsif v_item.vip_required is not null and v_vip >= v_item.vip_required then
    v_method := 'vip';
  elsif coalesce(v_item.coin_price,0) > 0 then
    select coins into v_wallet from public.wallets where user_id=v_user for update;
    if coalesce(v_wallet,0) < v_item.coin_price then raise exception 'Not enough coins'; end if;
    update public.wallets set coins=coins-v_item.coin_price, updated_at=now() where user_id=v_user;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(v_user,'coins',-v_item.coin_price,v_wallet-v_item.coin_price,'cosmetic_purchase','cosmetic',p_cosmetic::text,jsonb_build_object('sku',v_item.sku,'name',v_item.name));
    v_method := 'coins';
  else
    raise exception 'This cosmetic requires VIP or staff access';
  end if;

  v_expires := case when v_item.duration_days is null then null else now() + make_interval(days=>v_item.duration_days) end;
  insert into public.user_cosmetics(user_id,cosmetic_id,acquired_at,expires_at,equipped,source)
    values(v_user,p_cosmetic,now(),v_expires,false,v_method)
  on conflict(user_id,cosmetic_id) do update set acquired_at=excluded.acquired_at, expires_at=excluded.expires_at, source=excluded.source, equipped=false;

  return jsonb_build_object('ok',true,'method',v_method,'itemId',p_cosmetic,'expiresAt',v_expires);
end $function$
;
revoke execute on function public.process_crystal_redemption(uuid,uuid) from public,anon,authenticated;
grant execute on function public.process_crystal_redemption(uuid,uuid) to service_role;
-- Verification and report writes use the validated RPC; clients cannot submit approved states.
revoke insert,update,delete on public.verification_requests from authenticated;
revoke insert,update,delete on public.user_reports from authenticated;

create table private.deletion_economy_archive(
 id uuid primary key default gen_random_uuid(),deleted_at timestamptz not null default now(),
 ledger jsonb not null,transactions jsonb not null,payouts jsonb not null
);
create or replace function public.prepare_account_erasure(p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.account_controls where user_id=p_user and status='deletion_pending') then raise exception 'Deletion was not requested';end if;
 if exists(select 1 from public.profiles where id=p_user and role::text in ('owner','super_admin')) then raise exception 'Protected platform account';end if;
 if exists(select 1 from public.payout_requests where user_id=p_user and status in ('pending','approved')) then raise exception 'Payout requires review';end if;
 insert into private.deletion_economy_archive(ledger,transactions,payouts)
 values(
 coalesce((select jsonb_agg(to_jsonb(l)-'user_id'-'metadata') from public.wallet_ledger l where user_id=p_user),'[]'::jsonb),
 coalesce((select jsonb_agg(to_jsonb(t)-'user_id') from public.store_transactions t where user_id=p_user),'[]'::jsonb),
 coalesce((select jsonb_agg(to_jsonb(p)-'user_id'-'destination_reference'-'review_note'-'reviewed_by') from public.payout_requests p where user_id=p_user),'[]'::jsonb));
 delete from public.store_transactions where user_id=p_user;
 delete from public.payout_requests where user_id=p_user;
 update public.payout_requests set reviewed_by=null where reviewed_by=p_user;
 delete from private.billing_debts where user_id=p_user;
 delete from private.subscription_sync where user_id=p_user;
 delete from private.request_limits where user_id=p_user;
 delete from private.provider_usage where user_id=p_user;
 delete from private.gift_request_keys where user_id=p_user;
end;$$;
revoke all on function public.prepare_account_erasure(uuid) from public,anon,authenticated;
grant execute on function public.prepare_account_erasure(uuid) to service_role;

create table private.provider_usage(user_id uuid not null,scope text not null,day date not null,count integer not null,primary key(user_id,scope,day));
create or replace function private.reserve_provider_usage(p_scope text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); used integer;
begin
 if p_scope not in ('translation','assist','billing') then raise exception 'Unknown provider scope';end if;
 insert into private.provider_usage values(u,p_scope,current_date,1)
 on conflict(user_id,scope,day) do update set count=private.provider_usage.count+1 returning count into used;
 if used>(case when p_scope in ('translation','billing') then 200 else 50 end) then raise exception 'Daily usage limit reached';end if;
end;$$;
revoke all on function private.reserve_provider_usage(text) from public,anon;
grant execute on function private.reserve_provider_usage(text) to authenticated;
create or replace function public.reserve_provider_usage(p_scope text) returns void language sql security invoker set search_path='' as $$select private.reserve_provider_usage(p_scope)$$;
revoke all on function public.reserve_provider_usage(text) from public,anon;
grant execute on function public.reserve_provider_usage(text) to authenticated;

alter table public.release_settings add column ai_moderation_enabled boolean not null default false;
create table public.moderation_jobs(
 id uuid primary key default gen_random_uuid(),source_type text not null,source_id text not null,
 revision uuid not null default gen_random_uuid(),created_at timestamptz not null default now(),flag_id uuid,
 user_id uuid references public.profiles(id) on delete cascade,body text not null,
 status text not null default 'pending' check(status in ('pending','processing','done','failed')),
 attempts integer not null default 0,available_at timestamptz not null default now(),last_error text,
 unique(source_type,source_id)
);
alter table public.moderation_jobs enable row level security;
revoke all on public.moderation_jobs from anon,authenticated;
grant all on public.moderation_jobs to service_role;
create index moderation_jobs_work on public.moderation_jobs(status,available_at);
create or replace function private.queue_text_moderation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (select ai_moderation_enabled from public.release_settings) and length(coalesce(new.body,''))>0 then
  insert into public.moderation_jobs(source_type,source_id,user_id,body) values(case when tg_table_name='moments' then 'moment' else 'room_message' end,new.id::text,new.user_id,left(new.body,4000))
  on conflict(source_type,source_id) do update set body=excluded.body,status='pending',available_at=now(),attempts=0,revision=gen_random_uuid(),last_error=null;
 end if;
 return new;
end;$$;
create trigger release_moderate_moments after insert or update of body on public.moments for each row execute function private.queue_text_moderation();
create trigger release_moderate_room_text after insert on public.room_messages for each row execute function private.queue_text_moderation();
create or replace function public.claim_moderation_jobs() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not (select ai_moderation_enabled from public.release_settings) then return '[]'::jsonb;end if;
 with picked as(select id from public.moderation_jobs where (status='pending' or (status='processing' and available_at<now())) and attempts<5 and available_at<=now() order by available_at for update skip locked limit 5),
 updated as(update public.moderation_jobs j set status='processing',attempts=attempts+1,available_at=now()+interval '5 minutes' from picked p where j.id=p.id returning j.*)
 select jsonb_agg(to_jsonb(u)) into result from updated u;
 return coalesce(result,'[]'::jsonb);
end;$$;
revoke all on function public.claim_moderation_jobs() from public,anon,authenticated;
grant execute on function public.claim_moderation_jobs() to service_role;

-- Complete a leased revision atomically, so retries cannot duplicate flags or overwrite edits.
create or replace function public.finish_moderation_job(p_id uuid,p_revision uuid,p_categories jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare j public.moderation_jobs%rowtype;flag uuid;
begin
 select * into j from public.moderation_jobs where id=p_id and revision=p_revision and status='processing' for update;
 if not found then return;end if;
 if jsonb_typeof(p_categories)<>'array' or jsonb_array_length(p_categories)>40 then raise exception 'Invalid moderation result';end if;
 if jsonb_array_length(p_categories)>0 then
  flag:=coalesce(j.flag_id,gen_random_uuid());
  insert into public.content_moderation_flags(id,source_type,source_id,user_id,category,provider,status,metadata)
  values(flag,j.source_type,j.source_id,j.user_id,left(p_categories::text,200),'openai','open',jsonb_build_object('categories',p_categories,'job_id',j.id,'revision',j.revision))
  on conflict(id) do update set category=excluded.category,status='open',metadata=excluded.metadata,reviewed_at=null;
 end if;
 update public.moderation_jobs set status='done',body='',last_error=null,flag_id=coalesce(flag,flag_id) where id=p_id;
end;$$;
revoke all on function public.finish_moderation_job(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.finish_moderation_job(uuid,uuid,jsonb) to service_role;

create table public.room_game_sessions (
 id uuid primary key default gen_random_uuid(),room_id uuid not null references public.rooms(id) on delete cascade,
 game_key text not null check(game_key in ('quiz','truth','tictactoe')),
 status text not null default 'lobby' check(status in ('lobby','running','finished')),
 state jsonb not null default '{}', version bigint not null default 1,
 created_by uuid not null references public.profiles(id) on delete cascade,
 updated_at timestamptz not null default now()
);
create unique index room_game_active on public.room_game_sessions(room_id) where status<>'finished';
alter table public.room_game_sessions enable row level security;
grant select on public.room_game_sessions to authenticated;
create policy room_game_members on public.room_game_sessions for select to authenticated using(
 exists(select 1 from public.room_members where room_id=room_game_sessions.room_id and user_id=(select auth.uid())) or exists(select 1 from public.rooms where id=room_game_sessions.room_id and created_by=(select auth.uid())));
create table private.quiz_questions(id integer primary key,prompt text not null,options jsonb not null,answer integer not null check(answer between 0 and 3));
insert into private.quiz_questions values
(1,'Which planet is known as the Red Planet?','["Venus","Mars","Jupiter","Mercury"]',1),
(2,'How many sides does a hexagon have?','["Five","Seven","Six","Eight"]',2),
(3,'Which ocean is the largest?','["Atlantic","Indian","Arctic","Pacific"]',3),
(4,'What is the chemical symbol for gold?','["Ag","Fe","Au","Cu"]',2),
(5,'Which instrument has keys, pedals, and strings?','["Flute","Piano","Trumpet","Drum"]',1),
(6,'What does a thermometer measure?','["Speed","Pressure","Temperature","Distance"]',2),
(7,'Which number is a prime number?','["9","15","17","21"]',2),
(8,'Which animal is a mammal?','["Shark","Dolphin","Trout","Octopus"]',1),
(9,'What is the capital of Japan?','["Kyoto","Osaka","Tokyo","Nagoya"]',2),
(10,'Which gas do plants absorb during photosynthesis?','["Oxygen","Nitrogen","Helium","Carbon dioxide"]',3);
create or replace function private.game_question(p_state jsonb,p_round integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q private.quiz_questions%rowtype;
begin
 select * into q from private.quiz_questions where id=((p_state->'questionOrder')->>(p_round-1))::integer;
 return p_state||jsonb_build_object('round',p_round,'questionId',q.id,'prompt',q.prompt,'options',q.options,'answered','[]'::jsonb,'deadline',now()+interval '25 seconds');
end;$$;
revoke all on function private.game_question(jsonb,integer) from public,anon,authenticated;

create or replace function private.room_game_action(p_room uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); g public.room_game_sessions%rowtype; v_state jsonb; players jsonb;
 idx integer; n integer; turn_idx integer; round_no integer; qid integer; correct integer; cell integer;
 mark text; board jsonb; winner text; host boolean; line integer[]; answer_score integer; question_order jsonb;
begin
 if p_room is null or p_payload is null or octet_length(p_payload::text)>4096 then raise exception 'Invalid game request';end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.games_enabled and (r.created_by=u or exists(select 1 from public.room_members m where m.room_id=r.id and m.user_id=u))) then raise exception 'Join a live room with games enabled';end if;
 host:=exists(select 1 from public.rooms where id=p_room and created_by=u) or exists(select 1 from public.room_members where room_id=p_room and user_id=u and room_role in ('host','cohost'));
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,44));
 select * into g from public.room_game_sessions where room_id=p_room order by updated_at desc limit 1 for update;
 if p_action='get' then return case when g.id is null then 'null'::jsonb else to_jsonb(g) end;end if;
 if p_action='create' then
  if not host then raise exception 'The host starts room games';end if;
  if g.id is not null and g.status<>'finished' then return to_jsonb(g);end if;
  insert into public.room_game_sessions(room_id,game_key,created_by,state)
  values(p_room,p_payload->>'game',u,jsonb_build_object('players',jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))),'scores','{}'::jsonb,'turn',0,'round',1))
  returning * into g;return to_jsonb(g);
 end if;
 if g.id is null or g.status='finished' then raise exception 'The host can start a new game';end if;
 if p_payload->>'sessionId' is distinct from g.id::text then raise exception 'Game changed. Refresh and try again.';end if;
 if p_action not in ('join','leave') and (p_payload->>'version')::bigint is distinct from g.version then raise exception 'Game updated. Try again.';end if;
 v_state:=g.state;players:=v_state->'players';n:=jsonb_array_length(players);
 select ord::integer-1 into idx from jsonb_array_elements(players) with ordinality x(value,ord) where value->>'id'=u::text;
 if p_action='join' then
  if g.status<>'lobby' then raise exception 'Wait for the next round';end if;
  if idx is not null then return to_jsonb(g);end if;
  if n>=(case when g.game_key='tictactoe' then 2 else 12 end) then raise exception 'Game is full';end if;
  v_state:=jsonb_set(v_state,'{players}',players||jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))));
 elsif p_action='leave' then
  if idx is null then return to_jsonb(g);end if;
  if g.status='lobby' then v_state:=jsonb_set(v_state,'{players}',players-idx);
  else g.status:='finished';v_state:=v_state||'{"result":"A player left. Start a new game."}'::jsonb;end if;
 elsif p_action='end' then
  if not host then raise exception 'Host access required';end if;g.status:='finished';v_state:=v_state||'{"result":"Game ended by the host"}'::jsonb;
 elsif p_action='start' then
  if not host or g.status<>'lobby' then raise exception 'Only the host can start the lobby';end if;
  if n<2 then raise exception 'At least two players must join';end if;
  g.status:='running';
  if g.game_key='quiz' then
   select jsonb_agg(id) into question_order from (select id from private.quiz_questions order by random() limit 5)q;
   v_state:=private.game_question(v_state||jsonb_build_object('questionOrder',question_order),1);
  elsif g.game_key='tictactoe' then v_state:=v_state||'{"board":["","","","","","","","",""],"turn":0,"deadline":null}'::jsonb;
  else v_state:=v_state||'{"prompt":"Choose Truth or Dare. You can always skip.","turn":0}'::jsonb;end if;
 elsif idx is null then raise exception 'Join the game before playing';
 elsif g.status<>'running' then raise exception 'The game has not started';
 elsif g.game_key='tictactoe' and p_action='move' then
  turn_idx:=(v_state->>'turn')::integer;cell:=(p_payload->>'cell')::integer;board:=v_state->'board';
  if idx<>turn_idx then raise exception 'It is not your turn';end if;
  if cell is null or cell<0 or cell>8 or board->>cell<>'' then raise exception 'Choose an empty square';end if;
  mark:=case when idx=0 then 'X' else 'O' end;board:=jsonb_set(board,array[cell::text],to_jsonb(mark));
  foreach line slice 1 in array array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]] loop
   if board->>line[1]=mark and board->>line[2]=mark and board->>line[3]=mark then winner:=mark;end if;
  end loop;
  v_state:=v_state||jsonb_build_object('board',board,'turn',1-turn_idx);
  if winner is not null then g.status:='finished';v_state:=v_state||jsonb_build_object('result',(players->idx->>'name')||' wins!');elsif not board @> '[""]'::jsonb then g.status:='finished';v_state:=v_state||'{"result":"Draw!"}'::jsonb;end if;
 elsif g.game_key='truth' and p_action in ('truth','dare','skip','done') then
  if idx<>(v_state->>'turn')::integer then raise exception 'It is not your turn';end if;
  if p_action in ('skip','done') then v_state:=v_state||jsonb_build_object('turn',(idx+1)%n,'prompt','Choose Truth or Dare. You can always skip.');
  elsif p_action='truth' then v_state:=v_state||jsonb_build_object('prompt',(array['What hobby would you love to try?','What is your happiest childhood memory?','What song always improves your mood?','What is a small goal you achieved recently?','Where would you like to travel?'])[1+floor(random()*5)::integer]);
  else v_state:=v_state||jsonb_build_object('prompt',(array['Do your best movie narrator voice.','Describe yourself using three funny words.','Hum a tune for the room to guess.','Give someone in the room a kind compliment.','Tell a story using only five words.'])[1+floor(random()*5)::integer]);end if;
 elsif g.game_key='quiz' and p_action in ('answer','next') then
  round_no:=(v_state->>'round')::integer;qid:=(v_state->>'questionId')::integer;
  if p_action='answer' then
   if (v_state->'answered') @> to_jsonb(array[u::text]) then raise exception 'You already answered';end if;
   if now()>(v_state->>'deadline')::timestamptz then raise exception 'Time is up';end if;
   correct:=(p_payload->>'answer')::integer;if correct is null or correct not between 0 and 3 then raise exception 'Choose an answer';end if;
   select case when answer=correct then 1 else 0 end into answer_score from private.quiz_questions where id=qid;
   v_state:=jsonb_set(v_state,'{scores}',(v_state->'scores')||jsonb_build_object(u::text,coalesce((v_state->'scores'->>u::text)::integer,0)+answer_score));
   v_state:=jsonb_set(v_state,'{answered}',(v_state->'answered')||to_jsonb(array[u::text]));
  elsif not host or now()<(v_state->>'deadline')::timestamptz then raise exception 'The host can advance after time is up';end if;
  if jsonb_array_length(v_state->'answered')=n or p_action='next' then
   if round_no>=5 then g.status:='finished';v_state:=v_state||'{"result":"Quiz complete! Final scores below."}'::jsonb;
   else v_state:=private.game_question(v_state,round_no+1);end if;
  end if;
 else raise exception 'Invalid game action';end if;
 update public.room_game_sessions set state=v_state,status=g.status,version=version+1,updated_at=now() where id=g.id returning * into g;
 return to_jsonb(g);
end;$$;
revoke all on function private.room_game_action(uuid,text,jsonb) from public,anon;
grant execute on function private.room_game_action(uuid,text,jsonb) to authenticated;
create or replace function public.room_game_action(p_room uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$select private.room_game_action(p_room,p_action,p_payload)$$;
revoke all on function public.room_game_action(uuid,text,jsonb) from public,anon;
grant execute on function public.room_game_action(uuid,text,jsonb) to authenticated;

create table private.push_deliveries(
 id uuid primary key default gen_random_uuid(),notification_id uuid not null references public.notifications(id) on delete cascade,
 token_id uuid not null references public.device_push_tokens(id) on delete cascade,
 state text not null default 'pending' check(state in ('pending','sending','ticket','checking','sent','failed')),
 attempts integer not null default 0, ticket_id text, last_error text,
 available_at timestamptz not null default now(), unique(notification_id,token_id)
);
create index push_deliveries_work on private.push_deliveries(state,available_at);
create or replace function private.enqueue_notification_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into private.push_deliveries(notification_id,token_id)
 select new.id,t.id from public.device_push_tokens t where t.user_id=new.user_id and t.active and t.token~'^(ExponentPushToken|ExpoPushToken)\['
 on conflict do nothing;
 return new;
end;$$;
create trigger release_notification_push after insert on public.notifications for each row execute function private.enqueue_notification_push();
create or replace function public.claim_push_work(p_receipts boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 -- Recover leases after worker interruption; retry only a bounded number of times.
 update private.push_deliveries set state=case when ticket_id is null then 'pending' else 'ticket' end
 where state in ('sending','checking') and available_at<now();
 with picked as(
  select d.id from private.push_deliveries d where d.state=case when p_receipts then 'ticket' else 'pending' end and d.available_at<=now() and d.attempts<6
  order by d.available_at for update skip locked limit 100
 ), claimed as(
  update private.push_deliveries d set state=case when p_receipts then 'checking' else 'sending' end,attempts=d.attempts+1,available_at=now()+interval '5 minutes'
  from picked p where d.id=p.id returning d.*
 )
 select jsonb_agg(jsonb_build_object('id',d.id,'ticketId',d.ticket_id,'token',t.token,'tokenId',t.id,'active',t.active,
 'userId',n.user_id,'title',n.title,'body',n.body,'data',n.data))
 into result from claimed d join public.notifications n on n.id=d.notification_id join public.device_push_tokens t on t.id=d.token_id
 where t.user_id=n.user_id;
 return coalesce(result,'[]'::jsonb);
end;$$;
create or replace function public.finish_push_work(p_id uuid,p_state text,p_ticket text default null,p_error text default null,p_disable boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state not in ('pending','ticket','sent','failed') then raise exception 'Invalid delivery state'; end if;
 update private.push_deliveries set state=case when attempts>=6 and p_state in ('pending','ticket') then 'failed' else p_state end,
 ticket_id=coalesce(p_ticket,ticket_id),last_error=left(p_error,300),
 available_at=now()+case when p_state='ticket' then interval '15 minutes' else interval '2 minutes' end
 where id=p_id and state in ('sending','checking');
 if p_disable then update public.device_push_tokens set active=false where id=(select token_id from private.push_deliveries where id=p_id);end if;
end;$$;
revoke all on function public.claim_push_work(boolean) from public,anon,authenticated;
revoke all on function public.finish_push_work(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_push_work(boolean) to service_role;
grant execute on function public.finish_push_work(uuid,text,text,text,boolean) to service_role;

create table public.store_transactions (
 store text not null, environment text not null, transaction_id text not null,
 user_id uuid not null references public.profiles(id) on delete restrict,
 product_id text not null, coins bigint not null default 0,
 paid_points bigint not null default 0, refunded boolean not null default false,
 created_at timestamptz not null default now(), primary key(store,environment,transaction_id)
);
alter table public.store_transactions enable row level security;
grant select on public.store_transactions to authenticated;
create policy store_transactions_own on public.store_transactions for select to authenticated using(user_id=(select auth.uid()));
create index store_transactions_user on public.store_transactions(user_id,created_at desc);
create table private.store_events(id text primary key,received_at timestamptz not null default now());
create table private.subscription_sync(user_id uuid primary key,observed_at timestamptz not null);
create table private.billing_debts(user_id uuid primary key references public.profiles(id),coins bigint not null check(coins>=0));

create or replace function public.apply_store_event(p_event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=(p_event->>'userId')::uuid; product public.billing_products%rowtype;
 existing public.store_transactions%rowtype; bal bigint; debit bigint; points bigint;
 event_kind text:=p_event->>'kind'; credited bigint;
begin
 if p_event->>'environment' is distinct from (select billing_environment from public.release_settings) then raise exception 'Wrong billing environment'; end if;
 if event_kind not in ('purchase','refund') or u is null or length(coalesce(p_event->>'id',''))<1 or length(coalesce(p_event->>'transactionId',''))<1 then raise exception 'Invalid store event'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 if exists(select 1 from private.store_events where id=p_event->>'id') then return '{"duplicate":true}'::jsonb; end if;
 select * into product from public.billing_products where product_id=p_event->>'productId' and store=p_event->>'store';
 if not found then raise exception 'Unmapped store product'; end if;
 if product.kind<>'coins' then raise exception 'Use verified subscription synchronization for VIP'; end if;
 if not exists(select 1 from public.profiles where id=u and not unlimited_system_spend) then raise exception 'Purchase account unavailable'; end if;
 select * into existing from public.store_transactions where store=p_event->>'store' and environment=p_event->>'environment' and transaction_id=p_event->>'transactionId' for update;
 if found and (existing.user_id<>u or existing.product_id<>product.product_id) then raise exception 'Transaction belongs to another account or product'; end if;
 if event_kind='purchase' then
  if existing.transaction_id is null then
   if not product.active then raise exception 'Product inactive'; end if;
   credited:=product.coins+product.bonus_coins;
   update public.wallets set coins=coins+credited,updated_at=now() where user_id=u returning coins into bal;
   if bal is null then raise exception 'Wallet unavailable'; end if;
   insert into public.store_transactions(store,environment,transaction_id,user_id,product_id,coins,paid_points)
   values(p_event->>'store',p_event->>'environment',p_event->>'transactionId',u,product.product_id,credited,product.coins);
   insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
   values(u,'coins',credited,bal,'store_purchase','store_transaction',p_event->>'transactionId');
   insert into public.vip_memberships(user_id,lifetime_points,status_source) values(u,product.coins,'earned')
   on conflict(user_id) do update set lifetime_points=public.vip_memberships.lifetime_points+excluded.lifetime_points,updated_at=now();
  end if;
 elsif existing.transaction_id is null then
  -- Tombstone: a refund delivered before its purchase must never grant coins later.
  insert into public.store_transactions(store,environment,transaction_id,user_id,product_id,refunded)
  values(p_event->>'store',p_event->>'environment',p_event->>'transactionId',u,product.product_id,true);
 elsif not existing.refunded then
  select coins into bal from public.wallets where user_id=u for update;
  debit:=least(bal,existing.coins);
  update public.wallets set coins=coins-debit,updated_at=now() where user_id=u returning coins into bal;
  update public.store_transactions set refunded=true where store=existing.store and environment=existing.environment and transaction_id=existing.transaction_id;
  insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
  values(u,'coins',-debit,bal,'store_refund','store_transaction',existing.transaction_id);
  update public.vip_memberships set lifetime_points=greatest(0,lifetime_points-existing.paid_points),updated_at=now() where user_id=u;
  if debit<existing.coins then
   insert into private.billing_debts(user_id,coins) values(u,existing.coins-debit)
   on conflict(user_id) do update set coins=private.billing_debts.coins+excluded.coins;
   insert into public.account_controls(user_id,status,reason) values(u,'suspended','Refund balance requires support review')
   on conflict(user_id) do update set status='suspended',reason=excluded.reason,updated_at=now();
  end if;
 end if;
 update public.vip_memberships v set tier=(select max(tier) from public.vip_tiers t where t.required_points<=v.lifetime_points),expires_at=null
 where user_id=u and status_source='earned';
 insert into private.store_events(id) values(p_event->>'id');
 return '{"ok":true}'::jsonb;
end;$$;
revoke all on function public.apply_store_event(jsonb) from public,anon,authenticated;
grant execute on function public.apply_store_event(jsonb) to service_role;

create or replace function public.sync_store_vip(p_user uuid,p_subscriptions jsonb,p_observed_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare entry jsonb; chosen_tier smallint; chosen_expiry timestamptz; earned_tier smallint; earned_points bigint;
begin
 if jsonb_typeof(p_subscriptions)<>'array' or jsonb_array_length(p_subscriptions)>100 then raise exception 'Invalid subscriptions'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,41));
 if exists(select 1 from private.subscription_sync where user_id=p_user and observed_at>p_observed_at) then return; end if;
 if exists(select 1 from public.profiles where id=p_user and role::text in ('owner','super_admin','admin','official')) then return; end if;
 select lifetime_points into earned_points from public.vip_memberships where user_id=p_user;
 select max(tier) into earned_tier from public.vip_tiers where required_points<=coalesce(earned_points,0);
 select p.vip_tier,(s->>'expiresAt')::timestamptz into chosen_tier,chosen_expiry
 from jsonb_array_elements(p_subscriptions) s join public.billing_products p on p.product_id=s->>'productId' and p.store=s->>'store'
 where p.kind='vip' and p.active and (s->>'expiresAt')::timestamptz>now()
 order by p.vip_tier desc,(s->>'expiresAt')::timestamptz desc limit 1;
 if chosen_tier is null or coalesce(earned_tier,0)>=chosen_tier then chosen_tier:=earned_tier;chosen_expiry:=null; end if;
 insert into public.vip_memberships(user_id,tier,lifetime_points,expires_at,status_source)
 values(p_user,chosen_tier,coalesce(earned_points,0),chosen_expiry,case when chosen_expiry is null then 'earned' else 'subscription' end)
 on conflict(user_id) do update set tier=excluded.tier,expires_at=excluded.expires_at,status_source=excluded.status_source,updated_at=now();
 insert into private.subscription_sync values(p_user,p_observed_at) on conflict(user_id) do update set observed_at=excluded.observed_at;
end;$$;
revoke all on function public.sync_store_vip(uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.sync_store_vip(uuid,jsonb,timestamptz) to service_role;

-- A client still cannot edit verified. Only the audited, role-checked definer above can.
create or replace function public.protect_profile_system_fields()
returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('request.jwt.claims',true) is not null or auth.uid() is not null then
  if auth.role()='authenticated' then
   if new.public_id is distinct from old.public_id or new.role is distinct from old.role
    or new.unlimited_system_spend is distinct from old.unlimited_system_spend
    or (new.verified is distinct from old.verified and not (current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin())) then
    raise exception 'Protected profile fields cannot be changed by the client';
   end if;
  end if;
 end if;
 new.updated_at:=now();return new;
end;$$;
create or replace function private.protect_profile_sensitive_fields()
returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then
  new.public_id:=old.public_id;new.role:=old.role;new.unlimited_system_spend:=old.unlimited_system_spend;
  if not (current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin()) then new.verified:=old.verified; end if;
 end if;
 return new;
end;$$;

create or replace function private.can_read_moment(p_moment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.moments m where m.id=p_moment
 and (m.user_id=auth.uid() or m.visibility='public' or (m.visibility='friends' and exists(select 1 from public.friendships f where f.status='accepted' and ((f.user_a=auth.uid() and f.user_b=m.user_id) or (f.user_b=auth.uid() and f.user_a=m.user_id)))))
 and not exists(select 1 from public.user_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=m.user_id) or (b.blocked_id=auth.uid() and b.blocker_id=m.user_id)));
$$;
revoke all on function private.can_read_moment(uuid) from public,anon;
grant execute on function private.can_read_moment(uuid) to authenticated;
create policy release_moment_visibility on public.moments as restrictive for select to authenticated using(private.can_read_moment(id));
create policy release_moment_friends on public.moments for select to authenticated using(private.can_read_moment(id));
create policy release_moment_media_read on storage.objects for select to authenticated using(
 bucket_id='moment-media' and (split_part(name,'/',1)=(select auth.uid())::text or exists(select 1 from public.moments m where m.media_url=objects.name and private.can_read_moment(m.id))));
create policy release_like_visibility on public.moment_likes as restrictive for all to authenticated using(private.can_read_moment(moment_id)) with check(private.can_read_moment(moment_id));
create policy release_comment_visibility on public.moment_comments as restrictive for all to authenticated using(private.can_read_moment(moment_id)) with check(private.can_read_moment(moment_id));

create or replace function private.dm_pair_allowed(p_conversation uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.conversation_members where conversation_id=p_conversation and user_id=auth.uid())
 and not exists(select 1 from public.conversation_members m join public.user_blocks b
 on (b.blocker_id=m.user_id and b.blocked_id=auth.uid()) or (b.blocked_id=m.user_id and b.blocker_id=auth.uid())
 where m.conversation_id=p_conversation and m.user_id<>auth.uid())
 and not exists(select 1 from public.conversation_members m left join public.user_preferences p on p.user_id=m.user_id
 where m.conversation_id=p_conversation and m.user_id<>auth.uid()
 and (p.allow_messages_from='nobody' or (coalesce(p.allow_messages_from,'friends')='friends' and not exists(select 1 from public.friendships f where f.status='accepted' and ((f.user_a=auth.uid() and f.user_b=m.user_id) or (f.user_b=auth.uid() and f.user_a=m.user_id))))));
$$;
revoke all on function private.dm_pair_allowed(uuid) from public,anon;
grant execute on function private.dm_pair_allowed(uuid) to authenticated;
create policy release_dm_blocks on public.direct_messages as restrictive for insert to authenticated with check(private.dm_pair_allowed(conversation_id));

create table private.gift_request_keys(user_id uuid not null,request_key uuid not null,result jsonb not null,primary key(user_id,request_key));
create or replace function private.moment_gift(p_moment uuid,p_gift uuid,p_request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); recipient uuid; result jsonb;
begin
 if p_request_key is null then raise exception 'Request key required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,42));
 select k.result into result from private.gift_request_keys k where user_id=u and request_key=p_request_key;
 if found then return result; end if;
 if not private.can_read_moment(p_moment) then raise exception 'Moment unavailable'; end if;
 select user_id into recipient from public.moments where id=p_moment;
 if recipient=u then raise exception 'Choose another creator'; end if;
 result:=public.process_room_gift(u,recipient,null,p_gift,1);
 insert into private.gift_request_keys values(u,p_request_key,result);
 return result;
end;$$;
revoke all on function private.moment_gift(uuid,uuid,uuid) from public,anon;
grant execute on function private.moment_gift(uuid,uuid,uuid) to authenticated;
create or replace function public.moment_gift(p_moment uuid,p_gift uuid,p_request_key uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.moment_gift(p_moment,p_gift,p_request_key)$$;
revoke all on function public.moment_gift(uuid,uuid,uuid) from public,anon;
grant execute on function public.moment_gift(uuid,uuid,uuid) to authenticated;

create or replace function private.send_live_gift(p_room uuid,p_recipient uuid,p_gift uuid,p_quantity integer,p_request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();result jsonb;
begin
 if p_request_key is null then raise exception 'Update Snugglee before sending gifts';end if;
 if p_recipient=u then raise exception 'Choose another recipient';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,42));
 select k.result into result from private.gift_request_keys k where user_id=u and request_key=p_request_key;
 if found then return result;end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.gifts_enabled
  and (r.created_by=u or exists(select 1 from public.room_members where room_id=p_room and user_id=u))
  and (r.created_by=p_recipient or exists(select 1 from public.room_members where room_id=p_room and user_id=p_recipient)))
 then raise exception 'Join an active room and choose someone in that room';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=p_recipient) or (blocker_id=p_recipient and blocked_id=u)) then raise exception 'Gifting is unavailable for this account';end if;
 if exists(select 1 from public.account_controls where user_id=p_recipient and status<>'active') then raise exception 'Recipient unavailable';end if;
 result:=public.process_room_gift(u,p_recipient,p_room,p_gift,p_quantity);
 insert into private.gift_request_keys values(u,p_request_key,result);
 return result;
end;$$;
revoke all on function private.send_live_gift(uuid,uuid,uuid,integer,uuid) from public,anon;
grant execute on function private.send_live_gift(uuid,uuid,uuid,integer,uuid) to authenticated;
create or replace function public.send_live_gift(p_room uuid,p_recipient uuid,p_gift uuid,p_quantity integer,p_request_key uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.send_live_gift(p_room,p_recipient,p_gift,p_quantity,p_request_key)$$;
revoke all on function public.send_live_gift(uuid,uuid,uuid,integer,uuid) from public,anon;
grant execute on function public.send_live_gift(uuid,uuid,uuid,integer,uuid) to authenticated;
grant all on public.release_settings,public.account_controls,public.support_tickets,public.payout_requests,public.billing_products,public.store_transactions,public.device_push_tokens,public.notifications,public.moderation_jobs to service_role;
$snugglee_sql_0$;
 end if;
end;$snugglee_stage_0$;

-- 20260914195626_room_access_presence_quotes.sql
do $snugglee_stage_1$ declare first_present boolean:=(to_regclass('private.room_access') is not null); last_present boolean:=(to_regprocedure('public.room_session(uuid,text,jsonb)') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914195626_room_access_presence_quotes.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_1$
create table private.room_access (
 room_id uuid primary key references public.rooms(id) on delete cascade,
 password_hash text, updated_at timestamptz not null default now()
);
insert into private.room_access(room_id,password_hash)
select id,password_hash from public.rooms where password_hash is not null;
update public.rooms set password_hash=null where password_hash is not null;
alter table public.rooms add constraint room_password_private check(password_hash is null);
alter table private.room_access enable row level security;
create table private.room_invitations (
 room_id uuid references public.rooms(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,
 invited_by uuid references public.profiles(id) on delete cascade,
 expires_at timestamptz not null, created_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
alter table private.room_invitations enable row level security;
create table private.room_join_limits (
 user_id uuid references public.profiles(id) on delete cascade,
 window_start timestamptz not null, attempts integer not null,
 primary key(user_id)
);
alter table private.room_join_limits enable row level security;
create table public.room_visits (
 id uuid primary key, room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
 ended_at timestamptz, end_reason text, active_seconds integer not null default 0 check(active_seconds>=0)
);
alter table public.room_visits enable row level security;
grant select on public.room_visits to authenticated;
create policy visits_own on public.room_visits for select to authenticated using(user_id=(select auth.uid()));
create index visits_room_time on public.room_visits(room_id,started_at desc);
create index visits_user_time on public.room_visits(user_id,started_at desc);
alter table public.room_members add column visit_id uuid references public.room_visits(id) on delete set null;
alter table public.room_members add column last_seen_at timestamptz not null default now();
create index room_members_expiry on public.room_members(last_seen_at);
-- Clients must enter through room_session. Role/seat operations retain their existing authorization.
revoke insert,delete on public.room_members from authenticated,anon;
create function private.protect_room_presence() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user not in ('postgres','supabase_admin','service_role') and
 (new.room_id<>old.room_id or new.user_id<>old.user_id or new.visit_id is distinct from old.visit_id or new.last_seen_at<>old.last_seen_at or new.joined_at<>old.joined_at)
 then raise exception 'Presence can only be updated by room_session'; end if;
 return new;
end;$$;
revoke all on function private.protect_room_presence() from public,anon,authenticated;
create trigger protect_room_presence before update on public.room_members for each row execute function private.protect_room_presence();
create function private.close_room_visit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.room_visits set ended_at=coalesce(ended_at,least(now(),last_seen_at+interval '30 seconds')),end_reason=coalesce(end_reason,'removed') where id=old.visit_id;
 return old;
end;$$;
revoke all on function private.close_room_visit() from public,anon,authenticated;
create trigger close_room_visit after delete on public.room_members for each row execute function private.close_room_visit();
create or replace function private.can_access_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rooms r where r.id=p_room_id and r.created_by=auth.uid())
 or exists(select 1 from public.room_members m where m.room_id=p_room_id and m.user_id=auth.uid() and m.last_seen_at>now()-interval '90 seconds')
 or private.is_privileged_admin();
$$;
create or replace function private.can_manage_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rooms r where r.id=p_room_id and r.created_by=auth.uid())
 or exists(select 1 from public.room_members m where m.room_id=p_room_id and m.user_id=auth.uid() and m.last_seen_at>now()-interval '90 seconds' and m.room_role in ('host','cohost'))
 or private.is_privileged_admin();
$$;
create or replace function private.can_moderate_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.can_manage_room(p_room_id) or exists(select 1 from public.room_members m where m.room_id=p_room_id and m.user_id=auth.uid() and m.last_seen_at>now()-interval '90 seconds' and m.room_role='moderator');
$$;
create policy fresh_presence on public.room_members as restrictive for select to authenticated using(last_seen_at>now()-interval '90 seconds');
-- RLS protects content even when a crashed membership has not yet been swept.
create policy current_room_access on public.room_messages as restrictive for all to authenticated
 using(private.can_access_room(room_id)) with check(private.can_access_room(room_id));

create function private.room_session(p_room_id uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; m public.room_members%rowtype; v public.room_visits%rowtype;
 sid uuid; pw text; hash text; target uuid; tries integer; result jsonb; manager boolean;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid room request';end if;
 if p_action='create' then
  perform pg_advisory_xact_lock(hashtextextended(u::text,57));
  if length(trim(coalesce(p_payload->>'name',''))) not between 1 and 60 then raise exception 'Enter a room name (1–60 characters)';end if;
  if coalesce((p_payload->>'seats')::int,8) not in (4,6,8,12) then raise exception 'Invalid seat count';end if;
  select * into r from public.rooms where created_by=u and is_primary order by created_at limit 1 for update;
  if not found then insert into public.rooms(created_by,name,is_primary) values(u,trim(p_payload->>'name'),true) returning * into r;end if;
  update public.rooms set name=trim(p_payload->>'name'),description=left(p_payload->>'description',300),language_code=coalesce(p_payload->>'language','en'),theme_key=coalesce(p_payload->>'theme','midnight'),seat_count=coalesce((p_payload->>'seats')::int,8),is_private=coalesce((p_payload->>'private')::boolean,false),games_enabled=coalesce((p_payload->>'games')::boolean,true),gifts_enabled=coalesce((p_payload->>'gifts')::boolean,true),is_live=true,updated_at=now() where id=r.id;
  update public.rooms set is_live=false,updated_at=now() where created_by=u and id<>r.id;
  delete from public.room_members where room_id in (select id from public.rooms where created_by=u and id<>r.id);
  pw:=coalesce(p_payload->>'password','');
  if pw<>'' and (length(pw)<8 or octet_length(pw)>72) then raise exception 'Room password must be at least 8 characters and at most 72 bytes';end if;
  insert into private.room_access(room_id,password_hash) values(r.id,case when pw='' then null else extensions.crypt(pw,extensions.gen_salt('bf',10)) end)
  on conflict(room_id) do update set password_hash=excluded.password_hash,updated_at=now();
  return jsonb_build_object('roomId',r.id);
 end if;
 select * into r from public.rooms where id=p_room_id;
 if not found then raise exception 'Room unavailable';end if;
 manager:=private.can_manage_room(r.id);
 if p_action='access' then
  return jsonb_build_object('private',r.is_private,'passwordRequired',exists(select 1 from private.room_access where room_id=r.id and password_hash is not null),'manager',manager,'roomId',r.room_id);
 end if;
 if p_action in ('configure','invite','revoke','invitations','analytics') then
  if not manager then raise exception 'Host access required';end if;
  if p_action='configure' then
   pw:=coalesce(p_payload->>'password','');
   if pw<>'' and (length(pw)<8 or octet_length(pw)>72) then raise exception 'Room password must be at least 8 characters and at most 72 bytes';end if;
   update public.rooms set is_private=coalesce((p_payload->>'private')::boolean,is_private),updated_at=now() where id=r.id;
   if p_payload ? 'password' then
    insert into private.room_access(room_id,password_hash) values(r.id,case when pw='' then null else extensions.crypt(pw,extensions.gen_salt('bf',10)) end)
    on conflict(room_id) do update set password_hash=excluded.password_hash,updated_at=now();
   end if;
  elsif p_action in ('invite','revoke') then
   select id into target from public.profiles where public_id::text=trim(p_payload->>'publicId');
   if target is null or target=u then raise exception 'Enter another valid Snugglee ID';end if;
   if p_action='revoke' then delete from private.room_invitations where room_id=r.id and user_id=target;
   else
    if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=target) or (blocker_id=target and blocked_id=u)) then raise exception 'Invitation unavailable';end if;
    if exists(select 1 from private.room_invitations where room_id=r.id and user_id=target and created_at>now()-interval '5 minutes') then raise exception 'This person was already invited recently';end if;
    if (select count(*) from private.room_invitations where invited_by=u and created_at>now()-interval '1 hour')>=30 then raise exception 'Invitation limit reached. Try later.';end if;
    insert into private.room_invitations(room_id,user_id,invited_by,expires_at) values(r.id,target,u,now()+interval '24 hours') on conflict(room_id,user_id) do update set invited_by=u,expires_at=excluded.expires_at,created_at=now();
    insert into public.notifications(user_id,type,title,body,data) values(target,'room_invite','Room invitation',left(r.name,60)||' — invitation valid for 24 hours',jsonb_build_object('roomId',r.id));
   end if;
  elsif p_action='invitations' then
   return coalesce((select jsonb_agg(to_jsonb(t)) from (select p.public_id,p.display_name,i.expires_at from private.room_invitations i join public.profiles p on p.id=i.user_id where i.room_id=r.id and i.expires_at>now() order by i.created_at desc limit 100)t),'[]'::jsonb);
  elsif p_action='analytics' then
   return (select jsonb_build_object('visits',count(*),'uniquePeople',count(distinct user_id),'activeSeconds',coalesce(sum(active_seconds),0),'since',now()-interval '30 days') from public.room_visits where room_id=r.id and started_at>now()-interval '30 days');
  end if;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'room_'||p_action,'room',r.id::text,jsonb_build_object('targetUserId',target));
  return '{"ok":true}'::jsonb;
 end if;
 sid:=(p_payload->>'visitId')::uuid;
 if sid is null then raise exception 'Missing visit ID';end if;
 -- Serialize only this account's entry/lifecycle. Never accept another person's visit ID.
 perform pg_advisory_xact_lock(hashtextextended(u::text,58));
 select * into v from public.room_visits where id=sid;
 if found and (v.user_id<>u or v.room_id<>r.id) then raise exception 'Invalid visit ID';end if;
 if p_action='leave' then
  update public.room_visits set ended_at=coalesce(ended_at,now()),end_reason=coalesce(end_reason,'left') where id=sid and user_id=u;
  delete from public.room_members where room_id=r.id and user_id=u and visit_id=sid;
  return '{"ok":true}'::jsonb;
 end if;
 if not r.is_live then return '{"ok":false,"code":"closed","error":"This room has ended."}'::jsonb;end if;
 if exists(select 1 from public.room_bans where room_id=r.id and user_id=u and (expires_at is null or expires_at>now())) then return '{"ok":false,"code":"blocked","error":"You cannot enter this room."}'::jsonb;end if;
 if p_action='heartbeat' then
  select * into m from public.room_members where room_id=r.id and user_id=u and visit_id=sid for update;
  if not found or v.ended_at is not null then return jsonb_build_object('ok',false,'code',case when v.end_reason='timeout' then 'expired' else 'removed' end,'error','Your room session has ended.');end if;
  if m.last_seen_at<=now()-interval '90 seconds' then
   update public.room_visits set ended_at=last_seen_at,end_reason='timeout' where id=sid;
   delete from public.room_members where room_id=r.id and user_id=u and visit_id=sid;
   return '{"ok":false,"code":"expired","error":"Reconnecting to the room…"}'::jsonb;
  end if;
  update public.room_visits set active_seconds=active_seconds+greatest(0,least(30,floor(extract(epoch from now()-last_seen_at))::int)),last_seen_at=now() where id=sid and ended_at is null;
  update public.room_members set last_seen_at=now() where room_id=r.id and user_id=u and visit_id=sid;
  return '{"ok":true}'::jsonb;
 end if;
 if p_action<>'join' then raise exception 'Unknown room action';end if;
 if v.ended_at is not null then return '{"ok":false,"code":"removed","error":"This visit has ended. Reopen the room to join again."}'::jsonb;end if;
 if v.id is not null then
  if exists(select 1 from public.room_members where room_id=r.id and user_id=u and visit_id=sid and last_seen_at>now()-interval '90 seconds') then return '{"ok":true}'::jsonb;end if;
  return '{"ok":false,"code":"expired","error":"Please reconnect to the room."}'::jsonb;
 end if;
 -- A denied attempt RETURNS instead of raising: the counter must survive the transaction.
 insert into private.room_join_limits(user_id,window_start,attempts) values(u,date_trunc('minute',now()),1)
 on conflict(user_id) do update set attempts=case when private.room_join_limits.window_start=date_trunc('minute',now()) then private.room_join_limits.attempts+1 else 1 end,window_start=date_trunc('minute',now()) returning attempts into tries;
 if tries>10 then return '{"ok":false,"code":"limited","error":"Too many entry attempts. Wait a minute."}'::jsonb;end if;
 if not manager then
  if exists(select 1 from public.room_live_settings where room_id=r.id and is_locked) then return '{"ok":false,"code":"locked","error":"The host has locked this room."}'::jsonb;end if;
  if exists(select 1 from public.user_blocks where (blocker_id=r.created_by and blocked_id=u) or (blocker_id=u and blocked_id=r.created_by)) then return '{"ok":false,"code":"blocked","error":"Room unavailable."}'::jsonb;end if;
  if r.is_private and not exists(select 1 from private.room_invitations where room_id=r.id and user_id=u and expires_at>now()) then
   select password_hash into hash from private.room_access where room_id=r.id;
   pw:=coalesce(p_payload->>'password','');
   if hash is null or pw='' or octet_length(pw)>72 or extensions.crypt(pw,hash)<>hash then
    return '{"ok":false,"code":"access","error":"Enter the room password or ask the host for an invitation."}'::jsonb;
   end if;
  end if;
 end if;
 -- One active room session per account. Old devices cannot delete or renew this new visit.
 update public.room_visits set ended_at=now(),end_reason='replaced' where user_id=u and ended_at is null;
 delete from public.room_members where user_id=u;
 insert into public.room_visits(id,room_id,user_id) values(sid,r.id,u);
 -- Expired seats cannot prevent the host reclaiming seat one.
 update public.room_visits set ended_at=last_seen_at,end_reason='timeout' where id in (select visit_id from public.room_members where room_id=r.id and last_seen_at<=now()-interval '90 seconds') and ended_at is null;
 delete from public.room_members where room_id=r.id and last_seen_at<=now()-interval '90 seconds';
 insert into public.room_members(room_id,user_id,room_role,seat_number,mic_muted,visit_id,last_seen_at)
 values(r.id,u,case when r.created_by=u then 'host' else 'listener' end,case when r.created_by=u and not exists(select 1 from public.room_members where room_id=r.id and seat_number=1) then 1 else null end,r.created_by<>u,sid,now());
 return '{"ok":true}'::jsonb;
end;$$;
revoke all on function private.room_session(uuid,text,jsonb) from public,anon;
grant execute on function private.room_session(uuid,text,jsonb) to authenticated;
create function public.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.room_session(p_room_id,p_action,p_payload);$$;
revoke all on function public.room_session(uuid,text,jsonb) from public,anon;
grant execute on function public.room_session(uuid,text,jsonb) to authenticated;

create function public.sweep_room_presence() returns jsonb language plpgsql security definer set search_path='' as $$
declare removed integer; closed integer;
begin
 update public.room_visits set ended_at=last_seen_at,end_reason='timeout' where ended_at is null and last_seen_at<=now()-interval '90 seconds';
 delete from public.room_members where last_seen_at<=now()-interval '90 seconds';get diagnostics removed=row_count;
 update public.rooms r set is_live=false,updated_at=now() where is_live and updated_at<now()-interval '120 seconds' and not exists(select 1 from public.room_members m where m.room_id=r.id and m.last_seen_at>now()-interval '90 seconds');get diagnostics closed=row_count;
 delete from private.room_invitations where expires_at<now()-interval '7 days';
 delete from private.room_join_limits where window_start<now()-interval '1 day';
 return jsonb_build_object('expired',removed,'closed',closed);
end;$$;
revoke all on function public.sweep_room_presence() from public,anon,authenticated;
grant execute on function public.sweep_room_presence() to service_role;
grant all on public.room_visits to service_role;

-- Operator-defined prices only: no currency, rate, fee or terms are invented by the app.
create table public.payout_policy (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 revision uuid not null default gen_random_uuid(), currency text not null check(currency ~ '^[A-Z]{3}$'),
 currency_decimals smallint not null check(currency_decimals between 0 and 3),
 diamonds_per_unit bigint not null check(diamonds_per_unit between 1 and 1000000000),
 gross_minor_per_unit bigint not null check(gross_minor_per_unit between 1 and 1000000000),
 fee_basis_points integer not null default 0 check(fee_basis_points between 0 and 10000),
 fixed_fee_minor bigint not null default 0 check(fixed_fee_minor between 0 and 1000000000),
 minimum_diamonds bigint not null check(minimum_diamonds>0), maximum_diamonds bigint not null check(maximum_diamonds>=minimum_diamonds and maximum_diamonds<=1000000000000),
 terms_version text not null check(length(terms_version) between 1 and 80),
 terms_url text not null check(terms_url ~ '^https://[^ /]+/'),
 eligibility_text text not null check(length(eligibility_text) between 20 and 2000),
 updated_at timestamptz not null default now()
);
alter table public.payout_policy enable row level security;
grant select on public.payout_policy to authenticated;
create policy payout_policy_read on public.payout_policy for select to authenticated using(true);
create function private.version_payout_policy() returns trigger language plpgsql set search_path='' as $$begin new.revision:=gen_random_uuid();new.updated_at:=now();return new;end;$$;
revoke all on function private.version_payout_policy() from public,anon,authenticated;
create trigger version_payout_policy before update on public.payout_policy for each row execute function private.version_payout_policy();
create table public.payout_quotes (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 diamonds bigint not null check(diamonds>0), policy_revision uuid not null,
 currency text not null, currency_decimals smallint not null,
 gross_minor bigint not null, fee_minor bigint not null, net_minor bigint not null check(net_minor>0),
 destination_reference text not null check(length(destination_reference) between 3 and 150),
 terms_version text not null, terms_url text not null, eligibility_text text not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '10 minutes',
 accepted_at timestamptz, check(gross_minor=fee_minor+net_minor and fee_minor>=0)
);
alter table public.payout_quotes enable row level security;
grant select on public.payout_quotes to authenticated;
create policy quotes_own on public.payout_quotes for select to authenticated using(user_id=(select auth.uid()));
create index payout_quotes_user on public.payout_quotes(user_id,created_at desc);
alter table public.payout_requests add column quote_id uuid unique references public.payout_quotes(id) on delete set null;
alter table public.payout_requests add column quote_snapshot jsonb;
-- Preserve existing support/admin behavior while removing access to the old unquoted request API.
alter function private.release_action(text,jsonb) rename to release_action_v370;
revoke all on function private.release_action_v370(text,jsonb) from public,anon,authenticated;
create function private.release_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; amount bigint; balance bigint; request public.payout_requests%rowtype;
 cfg public.payout_policy%rowtype; quote public.payout_quotes%rowtype; gross bigint; fee bigint; destination text; key uuid;
begin
 if p_action not in ('payout_quote','payout_request') then return private.release_action_v370(p_action,p_payload);end if;
 u:=private.assert_active();
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid payout request';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 -- Retries return the exact saved request even if the operator has since paused new withdrawals.
 if p_action='payout_request' then
  key:=(p_payload->>'requestKey')::uuid;
  if key is null then raise exception 'Missing withdrawal request key';end if;
  select * into request from public.payout_requests where user_id=u and request_key=key;
  if found then
   if request.quote_id is distinct from (p_payload->>'quoteId')::uuid then raise exception 'Request key already belongs to another quote';end if;
   return to_jsonb(request);
  end if;
 end if;
 if not (select payouts_enabled from public.release_settings) then raise exception 'Withdrawals are not open yet';end if;
 if exists(select 1 from public.profiles where id=u and (role in ('owner','super_admin','admin','official') or unlimited_system_spend)) then raise exception 'Official system balances are not withdrawable';end if;
 if not exists(select 1 from public.verification_requests where user_id=u and status='approved') then raise exception 'Complete verification before requesting a payout';end if;
 if exists(select 1 from private.billing_debts where user_id=u and coins>0) then raise exception 'Resolve the outstanding store refund before requesting a payout';end if;
 select * into cfg from public.payout_policy where enabled;
 if not found then raise exception 'Withdrawal rates and terms are not configured yet';end if;
 if p_action='payout_quote' then
  if (select count(*) from public.payout_quotes where user_id=u and created_at>now()-interval '1 minute')>=5 then raise exception 'Please wait before requesting another quote';end if;
  amount:=(p_payload->>'diamonds')::bigint;destination:=trim(coalesce(p_payload->>'destination',''));
  if amount is null or amount<greatest(cfg.minimum_diamonds,(select minimum_payout_diamonds from public.release_settings)) or amount>cfg.maximum_diamonds then raise exception 'Amount is outside the withdrawal limits';end if;
  if length(destination) not between 3 and 150 then raise exception 'Enter your payout account reference';end if;
  if not exists(select 1 from public.wallets where user_id=u and diamonds>=amount) then raise exception 'Not enough eligible diamonds';end if;
  gross:=floor(amount::numeric*cfg.gross_minor_per_unit/cfg.diamonds_per_unit)::bigint;
  fee:=ceil(gross::numeric*cfg.fee_basis_points/10000)::bigint+cfg.fixed_fee_minor;
  if gross<=fee or gross>9007199254740991 then raise exception 'Amount cannot produce a valid withdrawal quote';end if;
  insert into public.payout_quotes(user_id,diamonds,policy_revision,currency,currency_decimals,gross_minor,fee_minor,net_minor,destination_reference,terms_version,terms_url,eligibility_text)
  values(u,amount,cfg.revision,cfg.currency,cfg.currency_decimals,gross,fee,gross-fee,destination,cfg.terms_version,cfg.terms_url,cfg.eligibility_text) returning * into quote;
  return to_jsonb(quote);
 end if;
 select * into quote from public.payout_quotes where id=(p_payload->>'quoteId')::uuid and user_id=u for update;
 if not found then raise exception 'Review a withdrawal quote first';end if;
 select * into request from public.payout_requests where user_id=u and quote_id=quote.id;
 if found then return to_jsonb(request);end if;
 if quote.expires_at<=now() or quote.policy_revision<>cfg.revision then raise exception 'This quote has expired or rates changed. Request a new quote.';end if;
 if (p_payload->>'termsVersion') is distinct from quote.terms_version or (p_payload->>'accepted') is distinct from 'true' then raise exception 'Accept the displayed withdrawal terms to continue';end if;
 update public.wallets set diamonds=diamonds-quote.diamonds,updated_at=now() where user_id=u and diamonds>=quote.diamonds returning diamonds into balance;
 if balance is null then raise exception 'Not enough eligible diamonds';end if;
 insert into public.payout_requests(user_id,request_key,diamonds,destination_reference,quote_id,quote_snapshot)
 values(u,key,quote.diamonds,quote.destination_reference,quote.id,to_jsonb(quote)-'user_id'-'destination_reference') returning * into request;
 update public.payout_quotes set accepted_at=now() where id=quote.id;
 insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
 values(u,'diamonds',-quote.diamonds,balance,'payout_reserved','payout',request.id::text);
 return to_jsonb(request);
end;$$;
revoke all on function private.release_action(text,jsonb) from public,anon;
grant execute on function private.release_action(text,jsonb) to authenticated;
create or replace function public.release_action(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.release_action(p_action,p_payload);$$;
grant all on public.payout_policy,public.payout_quotes to service_role;

-- Expired sessions cannot keep using privileged game/gift APIs.
create or replace function private.room_game_action(p_room uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); g public.room_game_sessions%rowtype; v_state jsonb; players jsonb;
 idx integer; n integer; turn_idx integer; round_no integer; qid integer; correct integer; cell integer;
 mark text; board jsonb; winner text; host boolean; line integer[]; answer_score integer; question_order jsonb;
begin
 if p_room is null or p_payload is null or octet_length(p_payload::text)>4096 then raise exception 'Invalid game request';end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.games_enabled and (r.created_by=u or exists(select 1 from public.room_members m where m.room_id=r.id and m.user_id=u and m.last_seen_at>now()-interval '90 seconds'))) then raise exception 'Join a live room with games enabled';end if;
 host:=exists(select 1 from public.rooms where id=p_room and created_by=u) or exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds' and room_role in ('host','cohost'));
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,44));
 select * into g from public.room_game_sessions where room_id=p_room order by updated_at desc limit 1 for update;
 if p_action='get' then return case when g.id is null then 'null'::jsonb else to_jsonb(g) end;end if;
 if p_action='create' then
  if not host then raise exception 'The host starts room games';end if;
  if g.id is not null and g.status<>'finished' then return to_jsonb(g);end if;
  insert into public.room_game_sessions(room_id,game_key,created_by,state)
  values(p_room,p_payload->>'game',u,jsonb_build_object('players',jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))),'scores','{}'::jsonb,'turn',0,'round',1))
  returning * into g;return to_jsonb(g);
 end if;
 if g.id is null or g.status='finished' then raise exception 'The host can start a new game';end if;
 if p_payload->>'sessionId' is distinct from g.id::text then raise exception 'Game changed. Refresh and try again.';end if;
 if p_action not in ('join','leave') and (p_payload->>'version')::bigint is distinct from g.version then raise exception 'Game updated. Try again.';end if;
 v_state:=g.state;players:=v_state->'players';n:=jsonb_array_length(players);
 select ord::integer-1 into idx from jsonb_array_elements(players) with ordinality x(value,ord) where value->>'id'=u::text;
 if p_action='join' then
  if g.status<>'lobby' then raise exception 'Wait for the next round';end if;
  if idx is not null then return to_jsonb(g);end if;
  if n>=(case when g.game_key='tictactoe' then 2 else 12 end) then raise exception 'Game is full';end if;
  v_state:=jsonb_set(v_state,'{players}',players||jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))));
 elsif p_action='leave' then
  if idx is null then return to_jsonb(g);end if;
  if g.status='lobby' then v_state:=jsonb_set(v_state,'{players}',players-idx);
  else g.status:='finished';v_state:=v_state||'{"result":"A player left. Start a new game."}'::jsonb;end if;
 elsif p_action='end' then
  if not host then raise exception 'Host access required';end if;g.status:='finished';v_state:=v_state||'{"result":"Game ended by the host"}'::jsonb;
 elsif p_action='start' then
  if not host or g.status<>'lobby' then raise exception 'Only the host can start the lobby';end if;
  if n<2 then raise exception 'At least two players must join';end if;
  g.status:='running';
  if g.game_key='quiz' then
   select jsonb_agg(id) into question_order from (select id from private.quiz_questions order by random() limit 5)q;
   v_state:=private.game_question(v_state||jsonb_build_object('questionOrder',question_order),1);
  elsif g.game_key='tictactoe' then v_state:=v_state||'{"board":["","","","","","","","",""],"turn":0,"deadline":null}'::jsonb;
  else v_state:=v_state||'{"prompt":"Choose Truth or Dare. You can always skip.","turn":0}'::jsonb;end if;
 elsif idx is null then raise exception 'Join the game before playing';
 elsif g.status<>'running' then raise exception 'The game has not started';
 elsif g.game_key='tictactoe' and p_action='move' then
  turn_idx:=(v_state->>'turn')::integer;cell:=(p_payload->>'cell')::integer;board:=v_state->'board';
  if idx<>turn_idx then raise exception 'It is not your turn';end if;
  if cell is null or cell<0 or cell>8 or board->>cell<>'' then raise exception 'Choose an empty square';end if;
  mark:=case when idx=0 then 'X' else 'O' end;board:=jsonb_set(board,array[cell::text],to_jsonb(mark));
  foreach line slice 1 in array array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]] loop
   if board->>line[1]=mark and board->>line[2]=mark and board->>line[3]=mark then winner:=mark;end if;
  end loop;
  v_state:=v_state||jsonb_build_object('board',board,'turn',1-turn_idx);
  if winner is not null then g.status:='finished';v_state:=v_state||jsonb_build_object('result',(players->idx->>'name')||' wins!');elsif not board @> '[""]'::jsonb then g.status:='finished';v_state:=v_state||'{"result":"Draw!"}'::jsonb;end if;
 elsif g.game_key='truth' and p_action in ('truth','dare','skip','done') then
  if idx<>(v_state->>'turn')::integer then raise exception 'It is not your turn';end if;
  if p_action in ('skip','done') then v_state:=v_state||jsonb_build_object('turn',(idx+1)%n,'prompt','Choose Truth or Dare. You can always skip.');
  elsif p_action='truth' then v_state:=v_state||jsonb_build_object('prompt',(array['What hobby would you love to try?','What is your happiest childhood memory?','What song always improves your mood?','What is a small goal you achieved recently?','Where would you like to travel?'])[1+floor(random()*5)::integer]);
  else v_state:=v_state||jsonb_build_object('prompt',(array['Do your best movie narrator voice.','Describe yourself using three funny words.','Hum a tune for the room to guess.','Give someone in the room a kind compliment.','Tell a story using only five words.'])[1+floor(random()*5)::integer]);end if;
 elsif g.game_key='quiz' and p_action in ('answer','next') then
  round_no:=(v_state->>'round')::integer;qid:=(v_state->>'questionId')::integer;
  if p_action='answer' then
   if (v_state->'answered') @> to_jsonb(array[u::text]) then raise exception 'You already answered';end if;
   if now()>(v_state->>'deadline')::timestamptz then raise exception 'Time is up';end if;
   correct:=(p_payload->>'answer')::integer;if correct is null or correct not between 0 and 3 then raise exception 'Choose an answer';end if;
   select case when answer=correct then 1 else 0 end into answer_score from private.quiz_questions where id=qid;
   v_state:=jsonb_set(v_state,'{scores}',(v_state->'scores')||jsonb_build_object(u::text,coalesce((v_state->'scores'->>u::text)::integer,0)+answer_score));
   v_state:=jsonb_set(v_state,'{answered}',(v_state->'answered')||to_jsonb(array[u::text]));
  elsif not host or now()<(v_state->>'deadline')::timestamptz then raise exception 'The host can advance after time is up';end if;
  if jsonb_array_length(v_state->'answered')=n or p_action='next' then
   if round_no>=5 then g.status:='finished';v_state:=v_state||'{"result":"Quiz complete! Final scores below."}'::jsonb;
   else v_state:=private.game_question(v_state,round_no+1);end if;
  end if;
 else raise exception 'Invalid game action';end if;
 update public.room_game_sessions set state=v_state,status=g.status,version=version+1,updated_at=now() where id=g.id returning * into g;
 return to_jsonb(g);
end;$$;

-- Expired sessions cannot keep using privileged game/gift APIs.
create or replace function private.send_live_gift(p_room uuid,p_recipient uuid,p_gift uuid,p_quantity integer,p_request_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();result jsonb;
begin
 if p_request_key is null then raise exception 'Update Snugglee before sending gifts';end if;
 if p_recipient=u then raise exception 'Choose another recipient';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,42));
 select k.result into result from private.gift_request_keys k where user_id=u and request_key=p_request_key;
 if found then return result;end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.gifts_enabled
  and (r.created_by=u or exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds'))
  and (r.created_by=p_recipient or exists(select 1 from public.room_members where room_id=p_room and user_id=p_recipient and last_seen_at>now()-interval '90 seconds')))
 then raise exception 'Join an active room and choose someone in that room';end if;
 if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=p_recipient) or (blocker_id=p_recipient and blocked_id=u)) then raise exception 'Gifting is unavailable for this account';end if;
 if exists(select 1 from public.account_controls where user_id=p_recipient and status<>'active') then raise exception 'Recipient unavailable';end if;
 result:=public.process_room_gift(u,p_recipient,p_room,p_gift,p_quantity);
 insert into private.gift_request_keys values(u,p_request_key,result);
 return result;
end;$$;

$snugglee_sql_1$;
 end if;
end;$snugglee_stage_1$;

-- 20260914201115_event_editor_reminders.sql
do $snugglee_stage_2$ declare first_present boolean:=(exists(select 1 from information_schema.columns where table_schema='public' and table_name='scheduled_events' and column_name='version')); last_present boolean:=(to_regprocedure('public.deliver_event_reminders()') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914201115_event_editor_reminders.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_2$
alter table public.scheduled_events add column version integer not null default 1;
revoke insert,update,delete on public.scheduled_events from authenticated,anon;
revoke insert,delete on public.event_reminders from authenticated,anon;
create index scheduled_events_due on public.scheduled_events(starts_at) where status='scheduled';
create table private.event_reminder_deliveries (
 event_id uuid references public.scheduled_events(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,
 event_version integer not null, delivered_at timestamptz not null default now(),
 primary key(event_id,user_id,event_version)
);
alter table private.event_reminder_deliveries enable row level security;
create function private.event_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); e public.scheduled_events%rowtype; item uuid; linked_room uuid; starts timestamptz; ends timestamptz; n integer;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid event request';end if;
 item:=(p_payload->>'id')::uuid;
 if item is null then raise exception 'Missing event ID';end if;
 perform pg_advisory_xact_lock(hashtextextended(item::text,59));
 select * into e from public.scheduled_events where id=item for update;
 if p_action='remind' then
  if e.id is null then raise exception 'Event unavailable';end if;
  if not coalesce((p_payload->>'enabled')::boolean,false) then delete from public.event_reminders where event_id=item and user_id=u;return '{"enabled":false}'::jsonb;end if;
  if e.status<>'scheduled' or e.starts_at<now() then raise exception 'This event is no longer accepting reminders';end if;
  if exists(select 1 from public.user_blocks where (blocker_id=e.host_id and blocked_id=u) or (blocker_id=u and blocked_id=e.host_id)) then raise exception 'Event unavailable';end if;
  if (select count(*) from public.event_reminders where user_id=u)>=200 then raise exception 'Reminder limit reached. Remove an old reminder first.';end if;
  insert into public.event_reminders(event_id,user_id) values(item,u) on conflict do nothing;
  return '{"enabled":true}'::jsonb;
 end if;
 if p_action not in ('save','cancel') then raise exception 'Unknown event action';end if;
 if e.id is not null and e.host_id<>u then raise exception 'Only the event host can edit it';end if;
 if p_action='save' and e.id is not null and coalesce((p_payload->>'version')::int,0)=0 then return to_jsonb(e);end if; -- idempotent create retry
 if e.id is not null and e.version is distinct from (p_payload->>'version')::int then raise exception 'Event changed. Reload before editing.';end if;
 if e.id is not null and e.status<>'scheduled' then raise exception 'Only scheduled events can be changed';end if;
 insert into private.request_limits(user_id,action,window_start,count) values(u,'event_edit',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into n;
 if n>5 then raise exception 'Please wait before editing more events';end if;
 if p_action='cancel' then
  if e.id is null then raise exception 'Event unavailable';end if;
  update public.scheduled_events set status='cancelled',updated_at=now(),version=version+1 where id=item returning * into e;
 else
  starts:=(p_payload->>'startsAt')::timestamptz;ends:=(p_payload->>'endsAt')::timestamptz;
  if starts is null or starts<now()+interval '5 minutes' or starts>now()+interval '180 days' then raise exception 'Choose a start time from 5 minutes to 180 days ahead';end if;
  if ends is null or ends<=starts or ends>starts+interval '24 hours' then raise exception 'The end must be after the start and within 24 hours';end if;
  linked_room:=nullif(p_payload->>'roomId','')::uuid;
  if linked_room is not null and not exists(select 1 from public.rooms where id=linked_room and created_by=u) then raise exception 'Choose one of your own rooms';end if;
  if coalesce(length(trim(p_payload->>'title')),0) not between 1 and 80 then raise exception 'Enter an event title (1–80 characters)';end if;
  if coalesce(p_payload->>'language','en') not in ('en','hi','ar','de','id') then raise exception 'Choose a supported event language';end if;
  if e.id is null then
   if (select count(*) from public.scheduled_events where host_id=u and status='scheduled' and starts_at>now())>=30 then raise exception 'Maximum of 30 upcoming events per host';end if;
   insert into public.scheduled_events(id,host_id,room_id,title,description,starts_at,ends_at,language_code,category)
   values(item,u,linked_room,trim(p_payload->>'title'),left(trim(p_payload->>'description'),500),starts,ends,coalesce(p_payload->>'language','en'),'Social') returning * into e;
   return to_jsonb(e);
  end if;
  update public.scheduled_events set room_id=linked_room,title=trim(p_payload->>'title'),description=left(trim(p_payload->>'description'),500),starts_at=starts,ends_at=ends,language_code=coalesce(p_payload->>'language','en'),version=version+1,updated_at=now() where id=item returning * into e;
 end if;
 insert into public.notifications(user_id,type,title,body,data)
 select r.user_id,'event_update',case when e.status='cancelled' then 'Event cancelled' else 'Event updated' end,e.title,jsonb_build_object('eventId',e.id,'startsAt',e.starts_at)
 from public.event_reminders r where r.event_id=e.id and r.user_id<>u;
 return to_jsonb(e);
end;$$;
revoke all on function private.event_action(text,jsonb) from public,anon;
grant execute on function private.event_action(text,jsonb) to authenticated;
create function public.event_action(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.event_action(p_action,p_payload);$$;
revoke all on function public.event_action(text,jsonb) from public,anon;
grant execute on function public.event_action(text,jsonb) to authenticated;
create function public.deliver_event_reminders() returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 with candidates as (
  select e.id,r.user_id,e.version from public.scheduled_events e join public.event_reminders r on r.event_id=e.id
  where e.status='scheduled' and e.starts_at between now()-interval '5 minutes' and now()+interval '15 minutes'
  and not exists(select 1 from private.event_reminder_deliveries d where d.event_id=e.id and d.user_id=r.user_id and d.event_version=e.version)
  and not exists(select 1 from public.account_controls a where a.user_id=r.user_id and a.status<>'active')
  and not exists(select 1 from public.user_blocks b where (b.blocker_id=e.host_id and b.blocked_id=r.user_id) or (b.blocker_id=r.user_id and b.blocked_id=e.host_id))
  order by e.starts_at,r.created_at limit 100
 ), delivered as (
  insert into private.event_reminder_deliveries(event_id,user_id,event_version) select id,user_id,version from candidates on conflict do nothing returning event_id,user_id
 )
 insert into public.notifications(user_id,type,title,body,data)
 select d.user_id,'event_reminder','Your event starts soon',e.title,jsonb_build_object('eventId',e.id,'startsAt',e.starts_at,'roomId',e.room_id)
 from delivered d join public.scheduled_events e on e.id=d.event_id;
 get diagnostics n=row_count;
 update public.scheduled_events set status='ended',updated_at=now() where status in ('scheduled','live') and coalesce(ends_at,starts_at+interval '2 hours')<now();
 return jsonb_build_object('notificationsCreated',n);
end;$$;
revoke all on function public.deliver_event_reminders() from public,anon,authenticated;
grant execute on function public.deliver_event_reminders() to service_role;
$snugglee_sql_2$;
 end if;
end;$snugglee_stage_2$;

-- 20260914213519_account_support_privacy.sql
do $snugglee_stage_3$ declare first_present boolean:=(to_regclass('public.support_diagnostics') is not null); last_present boolean:=(to_regprocedure('public.sweep_support_diagnostics()') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914213519_account_support_privacy.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_3$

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
$snugglee_sql_3$;
 end if;
end;$snugglee_stage_3$;

-- 20260914230040_gifts_memberships_room_hearts.sql
do $snugglee_stage_4$ declare first_present boolean:=(to_regclass('public.membership_cosmetics') is not null); last_present boolean:=(to_regprocedure('public.room_social(uuid,text,jsonb)') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914230040_gifts_memberships_room_hearts.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_4$
insert into public.gift_catalog(sku,name,artwork_key,rarity,coin_price,diamond_yield) values
 ('morning_brew','Morning Brew','coffee','common',19,7),
 ('cuddle_bear','Cuddle Bear','teddy','rare',79,30),
 ('confetti_wish','Confetti Wish','fireworks','rare',149,56),
 ('violet_wings','Violet Wings','butterfly','epic',299,114),
 ('ice_diamond','Ice Diamond','diamond','epic',399,150),
 ('moon_rocket','Moon Rocket','rocket','epic',499,189),
 ('forever_ring','Forever Ring','ring','legendary',899,341),
 ('angel_wings','Angel Wings','wings','royal',1599,608),
 ('golden_phoenix','Golden Phoenix','phoenix','mythic',1999,760),
 ('ocean_royale','Ocean Royale','yacht','mythic',4999,1899)
on conflict(sku) do nothing;

-- Earned prestige must advance when a successful gift adds points.
create function private.sync_earned_aristocracy() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status_source='earned' then
  select max(t.tier) into new.tier from public.aristocracy_tiers t where t.required_points<=new.lifetime_points;
 end if;
 return new;
end;$$;
revoke all on function private.sync_earned_aristocracy() from public,anon,authenticated;
create trigger sync_earned_aristocracy before insert or update of lifetime_points on public.aristocracy_status for each row execute function private.sync_earned_aristocracy();
update public.aristocracy_status a set tier=(select max(t.tier) from public.aristocracy_tiers t where t.required_points<=a.lifetime_points) where a.status_source='earned';

create table public.membership_cosmetics (
 kind text not null check(kind in ('vip','aristocracy')),
 tier smallint not null check(tier between 1 and 8),
 cosmetic_id uuid not null references public.cosmetics(id) on delete cascade,
 primary key(kind,cosmetic_id)
);
alter table public.membership_cosmetics enable row level security;
grant select on public.membership_cosmetics to authenticated;
grant all on public.membership_cosmetics to service_role;
create policy membership_catalog_read on public.membership_cosmetics for select to authenticated using(true);
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select 'vip',vip_required,id from public.cosmetics where active and vip_required between 1 and 8;
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select 'aristocracy',m.tier,c.id from (values
 (2,'frame_aurora_pulse'),(3,'entrance_voltage'),(4,'bubble_royal_glass'),
 (5,'frame_royal_orbit'),(5,'entrance_astral_gate'),(6,'mic_royal_throne'),
 (7,'entrance_star_cruiser'),(8,'frame_sovereign'),(8,'entrance_sovereign_gate')
)m(tier,sku) join public.cosmetics c on c.sku=m.sku and c.active;

-- Free, explicit entitlement claim. Purchasing and the existing equip API are unchanged.
create function private.claim_membership_cosmetic(p_kind text,p_item uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); needed integer; actual integer:=0; deadline timestamptz; expiry timestamptz; c public.cosmetics%rowtype;
begin
 if p_kind not in ('vip','aristocracy') or p_kind is null then raise exception 'Choose a membership';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 select m.tier into needed from public.membership_cosmetics m where m.kind=p_kind and m.cosmetic_id=p_item;
 if not found then raise exception 'This item is not a membership reward';end if;
 select * into c from public.cosmetics where id=p_item and active for share;
 if not found then raise exception 'This reward is unavailable';end if;
 if exists(select 1 from public.profiles where id=u and (role in ('owner','super_admin','admin','official') or unlimited_system_spend)) then actual:=8;
 elsif p_kind='vip' then
  select tier,expires_at into actual,deadline from public.vip_memberships where user_id=u and (expires_at is null or expires_at>now());
 else select tier into actual from public.aristocracy_status where user_id=u;
 end if;
 if coalesce(actual,0)<needed then raise exception 'This reward requires % tier %',p_kind,needed;end if;
 if exists(select 1 from public.user_cosmetics where user_id=u and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then return jsonb_build_object('ok',true,'alreadyOwned',true);end if;
 expiry:=case when c.duration_days is not null then now()+make_interval(days=>c.duration_days) else null end;
 if deadline is not null then expiry:=least(coalesce(expiry,deadline),deadline);end if;
 insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,equipped,source)
 values(u,p_item,expiry,false,p_kind||'_unlock')
 on conflict(user_id,cosmetic_id) do update set acquired_at=now(),expires_at=excluded.expires_at,equipped=false,source=excluded.source;
 return jsonb_build_object('ok',true,'expiresAt',expiry);
end;$$;
revoke all on function private.claim_membership_cosmetic(text,uuid) from public,anon;
grant execute on function private.claim_membership_cosmetic(text,uuid) to authenticated;
create function public.claim_membership_cosmetic(p_kind text,p_item uuid) returns jsonb language sql security invoker set search_path='' as $$select private.claim_membership_cosmetic(p_kind,p_item)$$;
revoke all on function public.claim_membership_cosmetic(text,uuid) from public,anon;
grant execute on function public.claim_membership_cosmetic(text,uuid) to authenticated;

create table private.room_heart_totals(room_id uuid primary key references public.rooms(id) on delete cascade,total bigint not null default 0 check(total>=0));
create table private.room_heart_limits(
 room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 minute_start timestamptz not null default now(),minute_count integer not null default 0,
 day_start date not null default (now() at time zone 'utc')::date,day_count integer not null default 0,
 last_at timestamptz,last_key uuid,request_keys uuid[] not null default '{}',primary key(room_id,user_id)
);
alter table private.room_heart_totals enable row level security;
alter table private.room_heart_limits enable row level security;
revoke all on private.room_heart_totals,private.room_heart_limits from public,anon,authenticated;
create index room_gift_playback on public.gift_receipts(room_id,created_at desc);

create function private.room_social(p_room uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; l private.room_heart_limits%rowtype; total bigint:=0; events jsonb:='[]';identities jsonb:='[]';key uuid; result_code text:='ok';stamp timestamptz:=clock_timestamp();
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1024 then raise exception 'Invalid room action';end if;
 if p_action not in ('snapshot','heart') or p_action is null then raise exception 'Unknown room action';end if;
 select * into r from public.rooms where id=p_room and is_live;
 if not found or not exists(select 1 from public.room_members m where m.room_id=p_room and m.user_id=u and m.last_seen_at>now()-interval '90 seconds') then raise exception 'Join this live room first';end if;
 if exists(select 1 from public.room_bans b where b.room_id=p_room and b.user_id=u and (b.expires_at is null or b.expires_at>now())) then raise exception 'Room access unavailable';end if;
 if p_action='heart' then
  if exists(select 1 from public.room_live_settings where room_id=p_room and not allow_reactions) then raise exception 'Reactions are paused by the host';end if;
  key:=(p_payload->>'requestKey')::uuid;
  if key is null then raise exception 'A heart request key is required';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_room::text||u::text,73));
  insert into private.room_heart_limits(room_id,user_id) values(p_room,u) on conflict do nothing;
  select * into l from private.room_heart_limits where room_id=p_room and user_id=u for update;
  if key=any(l.request_keys) then result_code:='duplicate';
  else
   if l.minute_start<stamp-interval '1 minute' then l.minute_start:=stamp;l.minute_count:=0;end if;
   if l.day_start<>(stamp at time zone 'utc')::date then l.day_start:=(stamp at time zone 'utc')::date;l.day_count:=0;end if;
   if l.day_count>=500 then result_code:='daily_limit';
   elsif l.minute_count>=60 or l.last_at>stamp-interval '500 milliseconds' then result_code:='slow_down';
   else
    update private.room_heart_limits set minute_start=l.minute_start,minute_count=l.minute_count+1,day_start=l.day_start,day_count=l.day_count+1,last_at=stamp,last_key=key,request_keys=(array_prepend(key,l.request_keys))[1:512] where room_id=p_room and user_id=u;
    insert into private.room_heart_totals(room_id,total) values(p_room,1) on conflict(room_id) do update set total=private.room_heart_totals.total+1;
   end if;
  end if;
 end if;
 select coalesce(t.total,0) into total from private.room_heart_totals t where t.room_id=p_room;
 if p_action='snapshot' then
  if coalesce(p_payload->>'after','')<>'' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) into events from (
    select g.id,g.quantity,g.system_spend as system,g.created_at,c.name as "giftName",c.artwork_key as artwork,s.display_name as sender,t.display_name as recipient
    from public.gift_receipts g join public.gift_catalog c on c.id=g.gift_id join public.profiles s on s.id=g.sender_id join public.profiles t on t.id=g.recipient_id
    where g.room_id=p_room and g.created_at>=greatest((p_payload->>'after')::timestamptz,stamp-interval '20 seconds') order by g.created_at desc,g.id desc limit 30
   ) x;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into identities from (
   select m.user_id,case when p.role='owner' then 8 else coalesce(v.tier,0) end as vip,case when p.role='owner' then 8 else coalesce(a.tier,0) end as aristocracy,at.name as "aristocracyName"
   from public.room_members m join public.profiles p on p.id=m.user_id
   left join public.vip_memberships v on v.user_id=m.user_id and (v.expires_at is null or v.expires_at>now())
   left join public.aristocracy_status a on a.user_id=m.user_id left join public.aristocracy_tiers at on at.tier=a.tier
   where m.room_id=p_room and m.last_seen_at>now()-interval '90 seconds' order by m.user_id limit 100
  )x;
 end if;
 return jsonb_build_object('total',coalesce(total,0),'code',result_code,'serverTime',stamp,'events',events,'identities',identities);
end;$$;
revoke all on function private.room_social(uuid,text,jsonb) from public,anon;
grant execute on function private.room_social(uuid,text,jsonb) to authenticated;
create function public.room_social(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_social(p_room,p_action,p_payload)$$;
revoke all on function public.room_social(uuid,text,jsonb) from public,anon;
grant execute on function public.room_social(uuid,text,jsonb) to authenticated;
$snugglee_sql_4$;
 end if;
end;$snugglee_stage_4$;

-- 20260914234547_crystal_catalog_signup_ids.sql
do $snugglee_stage_5$ declare first_present boolean:=(exists(select 1 from information_schema.columns where table_schema='public' and table_name='gift_catalog' and column_name='crystal_price')); last_present boolean:=(to_regclass('private.member_public_id_seq') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260914234547_crystal_catalog_signup_ids.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_5$
alter table public.gift_catalog add column crystal_price bigint;
alter table public.gift_catalog add constraint gift_one_currency check
 ((crystal_price is null) or (crystal_price>0 and coin_price=0 and diamond_yield=0));
alter table public.gift_receipts add column crystal_value bigint not null default 0 check(crystal_value>=0);
alter table public.gift_receipts add constraint receipt_one_currency check(coin_value=0 or crystal_value=0);
insert into public.gift_catalog(sku,name,artwork_key,rarity,coin_price,crystal_price,diamond_yield) values
 ('crystal_spark','Crystal Spark','diamond','common',0,5,0),
 ('crystal_rose','Crystal Rose','rose','rare',0,20,0),
 ('crystal_butterfly','Crystal Butterfly','butterfly','epic',0,50,0),
 ('crystal_galaxy','Crystal Galaxy','galaxy','legendary',0,150,0)
on conflict(sku) do nothing;
insert into public.cosmetics(sku,type,name,description,rarity,coin_price,crystal_price,duration_days,animation_format) values
 ('frame_crystal_frost','frame','Crystal Frost','Faceted ice crystals and an aqua halo. Yours permanently.','rare',null,350,null,'native'),
 ('frame_crystal_petal','frame','Crystal Blossom','Rose petals and a lavender halo. Yours permanently.','epic',null,700,null,'native')
on conflict(sku) do nothing;
CREATE OR REPLACE FUNCTION public.process_room_gift(p_sender uuid, p_recipient uuid, p_room uuid, p_gift uuid, p_quantity integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_gift public.gift_catalog%rowtype;
  v_sender public.profiles%rowtype;
  v_cost bigint;
  v_currency text;
  v_diamonds bigint;
  v_system boolean;
  v_sender_balance bigint;
  v_recipient_balance bigint;
  v_receipt uuid;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > 999 then raise exception 'invalid quantity'; end if;
  select * into v_gift from public.gift_catalog where id=p_gift and active=true for share;
  if not found then raise exception 'gift unavailable'; end if;
  select * into v_sender from public.profiles where id=p_sender;
  if not found then raise exception 'sender unavailable'; end if;
  if not exists(select 1 from public.profiles where id=p_recipient) then raise exception 'recipient unavailable'; end if;
  if p_room is not null and not exists(select 1 from public.rooms where id=p_room) then raise exception 'room unavailable'; end if;

  v_currency := case when v_gift.crystal_price is not null then 'crystals' else 'coins' end;
  v_cost := coalesce(v_gift.crystal_price,v_gift.coin_price) * p_quantity;
  v_diamonds := v_gift.diamond_yield * p_quantity;
  v_system := coalesce(v_sender.unlimited_system_spend,false);

  -- Ordered wallet locks prevent reciprocal simultaneous gifts from deadlocking.
  perform 1 from public.wallets where user_id in (p_sender,p_recipient) order by user_id for update;
  if not v_system and v_currency='crystals' then
    update public.wallets set crystals=crystals-v_cost,updated_at=now()
      where user_id=p_sender and crystals>=v_cost returning crystals into v_sender_balance;
    if v_sender_balance is null then raise exception 'insufficient crystals';end if;
    v_diamonds:=0;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_sender,'crystals',-v_cost,v_sender_balance,'room_gift_sent','gift',p_gift::text,
      jsonb_build_object('room_id',p_room,'recipient_id',p_recipient,'quantity',p_quantity));
  elsif not v_system then
    update public.wallets set coins=coins-v_cost,updated_at=now()
      where user_id=p_sender and coins>=v_cost
      returning coins into v_sender_balance;
    if v_sender_balance is null then raise exception 'insufficient coins'; end if;

    update public.wallets set diamonds=diamonds+v_diamonds,updated_at=now()
      where user_id=p_recipient returning diamonds into v_recipient_balance;

    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_sender,'coins',-v_cost,v_sender_balance,'room_gift_sent','gift',p_gift::text,jsonb_build_object('room_id',p_room,'recipient_id',p_recipient,'quantity',p_quantity));
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_recipient,'diamonds',v_diamonds,v_recipient_balance,'room_gift_received','gift',p_gift::text,jsonb_build_object('room_id',p_room,'sender_id',p_sender,'quantity',p_quantity));

    insert into public.level_progress(user_id,gifter_points,host_points) values(p_sender,v_cost,0)
      on conflict(user_id) do update set gifter_points=public.level_progress.gifter_points+excluded.gifter_points,updated_at=now();
    insert into public.level_progress(user_id,gifter_points,host_points) values(p_recipient,0,v_diamonds)
      on conflict(user_id) do update set host_points=public.level_progress.host_points+excluded.host_points,updated_at=now();

    insert into public.aristocracy_status(user_id,lifetime_points,status_source) values(p_sender,v_cost,'earned')
      on conflict(user_id) do update set lifetime_points=public.aristocracy_status.lifetime_points+excluded.lifetime_points,updated_at=now();
  else
    v_diamonds := 0;
  end if;

  insert into public.gift_receipts(sender_id,recipient_id,gift_id,quantity,coin_value,room_id,system_spend,crystal_value)
    values(p_sender,p_recipient,p_gift,p_quantity,case when v_currency='coins' then v_cost else 0 end,p_room,v_system,case when v_currency='crystals' then v_cost else 0 end) returning id into v_receipt;

  insert into public.user_activity_stats(user_id,gifts_sent_count,gifts_sent_value) values(p_sender,p_quantity,case when v_system or v_currency='crystals' then 0 else v_cost end)
    on conflict(user_id) do update set gifts_sent_count=public.user_activity_stats.gifts_sent_count+excluded.gifts_sent_count,gifts_sent_value=public.user_activity_stats.gifts_sent_value+excluded.gifts_sent_value,updated_at=now();
  insert into public.profile_social_stats(user_id,gifts_received_count,gift_value_received) values(p_recipient,p_quantity,case when v_system or v_currency='crystals' then 0 else v_cost end)
    on conflict(user_id) do update set gifts_received_count=public.profile_social_stats.gifts_received_count+excluded.gifts_received_count,gift_value_received=public.profile_social_stats.gift_value_received+excluded.gift_value_received,updated_at=now();

  return jsonb_build_object('receipt_id',v_receipt,'cost',v_cost,'diamonds',v_diamonds,'system_spend',v_system,'currency',v_currency);
end;$function$
;
revoke all on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) to service_role;
CREATE OR REPLACE FUNCTION private.acquire_cosmetic(p_item uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_item public.cosmetics%rowtype;
  v_profile public.profiles%rowtype;
  v_wallet public.wallets%rowtype;
  v_vip_tier smallint := 0;
  v_source text;
  v_currency text;
  v_price bigint;
  v_balance bigint;
  v_expires timestamptz;
begin
  perform private.assert_active();
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,41));
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_item from public.cosmetics where id=p_item and active=true for share;
  if not found then raise exception 'Cosmetic unavailable'; end if;

  if exists(select 1 from public.user_cosmetics where user_id=v_user and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('ok',true,'already_owned',true,'source','existing');
  end if;

  select * into v_profile from public.profiles where id=v_user;
  if not found then raise exception 'Profile not found'; end if;

  select coalesce(tier,0) into v_vip_tier
  from public.vip_memberships
  where user_id=v_user and (expires_at is null or expires_at>now())
  limit 1;
  v_vip_tier := coalesce(v_vip_tier,0);

  if v_profile.role in ('owner','super_admin','admin','official') or coalesce(v_profile.unlimited_system_spend,false) then
    v_source := 'official_free';
  elsif v_item.vip_required is not null and v_vip_tier >= v_item.vip_required then
    v_source := 'vip_unlock';
  else
    if coalesce(v_item.coin_price,0)>0 and coalesce(v_item.crystal_price,0)>0 then
      raise exception 'This item has conflicting prices. Please contact support';
    end if;
    v_currency:=case when coalesce(v_item.crystal_price,0)>0 then 'crystals' else 'coins' end;
    v_price:=case when v_currency='crystals' then v_item.crystal_price else v_item.coin_price end;
    if coalesce(v_price,0)<=0 then raise exception 'This cosmetic requires an eligible membership';end if;
    select * into v_wallet from public.wallets where user_id=v_user for update;
    if not found then raise exception 'Wallet not found';end if;
    if v_currency='crystals' then
      if v_wallet.crystals<v_price then raise exception 'Not enough crystals';end if;
      update public.wallets set crystals=crystals-v_price,updated_at=now() where user_id=v_user returning crystals into v_balance;
    else
      if v_wallet.coins<v_price then raise exception 'Not enough coins';end if;
      update public.wallets set coins=coins-v_price,updated_at=now() where user_id=v_user returning coins into v_balance;
    end if;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(v_user,v_currency,-v_price,v_balance,'cosmetic_purchase','cosmetic',v_item.id::text,
      jsonb_build_object('sku',v_item.sku,'name',v_item.name,'type',v_item.type));
    v_source:=case when v_currency='crystals' then 'crystal_purchase' else 'coin_purchase' end;
  end if;

  v_expires := case when v_item.duration_days is null then null else now() + make_interval(days => v_item.duration_days) end;

  insert into public.user_cosmetics(user_id,cosmetic_id,acquired_at,expires_at,equipped,source)
  values(v_user,v_item.id,now(),v_expires,false,v_source)
  on conflict (user_id,cosmetic_id) do update set
    acquired_at=excluded.acquired_at,
    expires_at=excluded.expires_at,
    equipped=false,
    source=excluded.source;

  return jsonb_build_object('ok',true,'source',v_source,'expires_at',v_expires,'vip_tier',v_vip_tier);
end;
$function$
;


revoke all on function private.acquire_cosmetic(uuid) from public,anon;
grant execute on function private.acquire_cosmetic(uuid) to authenticated;
create or replace function public.acquire_cosmetic(p_item uuid) returns jsonb language sql security invoker set search_path='' as $$select private.acquire_cosmetic(p_item)$$;
create or replace function public.purchase_cosmetic(p_cosmetic uuid) returns jsonb language sql security invoker set search_path='' as $$select private.acquire_cosmetic(p_cosmetic)$$;
revoke all on function public.acquire_cosmetic(uuid),public.purchase_cosmetic(uuid) from public,anon;
grant execute on function public.acquire_cosmetic(uuid),public.purchase_cosmetic(uuid) to authenticated;

-- A new sequence avoids resetting the historical six-digit allocator or reusing existing IDs.
-- Reapplying the release bundle skips this stage; it never resets allocation.
create sequence private.member_public_id_seq start with 10501 minvalue 10501;
revoke all on sequence private.member_public_id_seq from public,anon,authenticated;
alter table public.profiles drop constraint profiles_role_public_id_check;
alter table public.profiles add constraint profiles_role_public_id_check check(
 (role='owner' and public_id=1000 and unlimited_system_spend)
 or (role='super_admin' and public_id=1001 and not unlimited_system_spend)
 or (role in ('admin','moderator','official') and public_id between 1002 and 9999 and not unlimited_system_spend)
 or (role='user' and public_id>=10501 and not unlimited_system_spend));
create or replace function public.handle_new_auth_user() returns trigger language plpgsql security definer set search_path='' as $$
declare v_public_id bigint;v_name text;
begin
 v_name:=coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Snugglee User');
 loop
  v_public_id:=nextval('private.member_public_id_seq');
  insert into public.profiles(id,public_id,role,display_name,username)
   values(new.id,v_public_id,'user',left(v_name,40),'snugglee'||v_public_id::text)
   on conflict do nothing;
  exit when found;
  if exists(select 1 from public.profiles where id=new.id) then raise exception 'Account profile already exists';end if;
 end loop;
 insert into public.user_private(user_id) values(new.id);
 insert into public.user_preferences(user_id) values(new.id);
 insert into public.wallets(user_id) values(new.id);
 insert into public.level_progress(user_id) values(new.id);
 return new;
end;$$;
revoke all on function public.handle_new_auth_user() from public,anon,authenticated;
$snugglee_sql_5$;
 end if;
end;$snugglee_stage_5$;

-- 20260915154941_room_profile_moderation.sql
do $snugglee_stage_6$ declare first_present boolean:=(to_regclass('private.room_mutes') is not null); last_present boolean:=(to_regprocedure('public.room_mic_action(uuid,text,jsonb)') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260915154941_room_profile_moderation.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_6$

create table private.room_mutes (
 room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 muted_by uuid not null references public.profiles(id),
 expires_at timestamptz, created_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
alter table private.room_mutes enable row level security;
revoke all on private.room_mutes from public, anon, authenticated;
create index room_mutes_muted_by_idx on private.room_mutes(muted_by);
create index room_mutes_user_idx on private.room_mutes(user_id);
alter table public.room_members add column moderation_muted boolean not null default false;
alter table public.room_members add column moderation_muted_until timestamptz;

-- All membership/mic changes must pass a checked RPC, including self-unmute.
revoke insert, update, delete on public.room_members, public.room_mic_requests, public.room_bans, public.room_moderation_actions from anon, authenticated;

create function private.room_member_rank(p_room uuid,p_user uuid) returns integer
language sql stable security definer set search_path='' as $$
 select case p.role::text when 'owner' then 100 when 'super_admin' then 90 when 'admin' then 80 when 'moderator' then 70
 else case when r.created_by=p.id then 3 when m.room_role in ('host','cohost','moderator') then 2 else 1 end end
 from public.profiles p join public.rooms r on r.id=p_room
 left join public.room_members m on m.room_id=r.id and m.user_id=p.id and m.last_seen_at>now()-interval '90 seconds'
 where p.id=p_user;
$$;
revoke all on function private.room_member_rank(uuid,uuid) from public,anon,authenticated;

create function private.assert_room_target(p_room uuid,p_target uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); a integer; b integer;
begin
 if p_target is null or p_target=u then raise exception 'You cannot moderate yourself';end if;
 if not exists(select 1 from public.rooms where id=p_room and is_live) then raise exception 'Room has ended';end if;
 if not exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds') then raise exception 'Join the room before moderating';end if;
 -- Hold role rows throughout the decision, so concurrent privilege changes cannot race it.
 perform 1 from public.profiles where id in(u,p_target) order by id for share;
 perform 1 from public.room_members where room_id=p_room and user_id in(u,p_target) order by user_id for update;
 a:=private.room_member_rank(p_room,u);b:=private.room_member_rank(p_room,p_target);
 if a is null or b is null or a<2 or a<=b then raise exception 'You cannot moderate the host or an admin at your level or above';end if;
 return a;
end;$$;
revoke all on function private.assert_room_target(uuid,uuid) from public,anon,authenticated;

create function private.sync_room_mute() returns trigger language plpgsql security definer set search_path='' as $$
declare m private.room_mutes%rowtype;
begin
 select * into m from private.room_mutes where room_id=new.room_id and user_id=new.user_id and (expires_at is null or expires_at>now());
 new.moderation_muted:=found;
 new.moderation_muted_until:=case when new.moderation_muted then m.expires_at else null end;
 if new.moderation_muted then new.mic_muted:=true;end if;
 return new;
end;$$;
revoke all on function private.sync_room_mute() from public,anon,authenticated;
create trigger sync_room_moderation_mute before insert or update on public.room_members for each row execute function private.sync_room_mute();

create or replace function private.moderate_room_member_impl(p_room_id uuid,p_target_id uuid,p_action text,p_minutes integer default null,p_reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); a integer; deadline timestamptz;
begin
 if p_action is null or p_action not in('mute','unmute','kick','room_block','room_unblock') then raise exception 'Invalid moderation action';end if;
 if p_minutes is not null and (p_minutes<1 or p_minutes>10080 or p_action not in('mute','kick','room_block')) then raise exception 'Timer must be between 1 minute and 7 days';end if;
 if length(p_reason)>500 then raise exception 'Reason is too long';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room_id::text,388));
 a:=private.assert_room_target(p_room_id,p_target_id);
 if p_action in('room_block','room_unblock') and a<3 then raise exception 'Only the host can block or unblock room access';end if;
 if p_action not in('room_unblock','unmute') and not exists(select 1 from public.room_members where room_id=p_room_id and user_id=p_target_id and last_seen_at>now()-interval '90 seconds') then raise exception 'This member has left the room';end if;
 deadline:=case when p_minutes is null then null else now()+make_interval(mins=>p_minutes) end;
 if p_action='mute' then
  insert into private.room_mutes(room_id,user_id,muted_by,expires_at) values(p_room_id,p_target_id,u,deadline)
  on conflict(room_id,user_id) do update set muted_by=excluded.muted_by,expires_at=excluded.expires_at,created_at=now();
  update public.room_members set mic_muted=true where room_id=p_room_id and user_id=p_target_id;
 elsif p_action='unmute' then
  delete from private.room_mutes where room_id=p_room_id and user_id=p_target_id;
  -- Release permission; never turn on someone else's microphone without their consent.
  update public.room_members set mic_muted=true where room_id=p_room_id and user_id=p_target_id;
 elsif p_action in('kick','room_block') then
  if p_action='room_block' or p_minutes is not null then
   -- A timed kick is a temporary room ban. Repeating it cannot shorten a longer ban.
   insert into public.room_bans(room_id,user_id,blocked_by,reason,expires_at) values(p_room_id,p_target_id,u,p_reason,deadline)
   on conflict(room_id,user_id) do update set blocked_by=excluded.blocked_by,reason=excluded.reason,
    expires_at=case when public.room_bans.expires_at is null then null when public.room_bans.expires_at>now() then greatest(public.room_bans.expires_at,excluded.expires_at) else excluded.expires_at end;
   if p_action='room_block' and p_minutes is null then update public.room_bans set expires_at=null where room_id=p_room_id and user_id=p_target_id;end if;
  end if;
  update public.room_mic_requests set status='cancelled',decided_at=now(),decided_by=u where room_id=p_room_id and user_id=p_target_id and status='pending';
  delete from public.room_members where room_id=p_room_id and user_id=p_target_id;
 else delete from public.room_bans where room_id=p_room_id and user_id=p_target_id;
 end if;
 insert into public.room_moderation_actions(room_id,actor_id,target_id,action,reason,expires_at) values(p_room_id,u,p_target_id,p_action,p_reason,deadline);
end;$$;
revoke all on function private.moderate_room_member_impl(uuid,uuid,text,integer,text) from public,anon;
grant execute on function private.moderate_room_member_impl(uuid,uuid,text,integer,text) to authenticated;
create or replace function public.moderate_room_member(p_room_id uuid,p_target_id uuid,p_action text,p_minutes integer default null,p_reason text default null)
returns void language sql security invoker set search_path='' as $$ select private.moderate_room_member_impl(p_room_id,p_target_id,p_action,p_minutes,p_reason);$$;
revoke all on function public.moderate_room_member(uuid,uuid,text,integer,text) from public,anon;
grant execute on function public.moderate_room_member(uuid,uuid,text,integer,text) to authenticated;

create function private.room_voice_state(p_room uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); m public.room_members%rowtype; forced boolean; deadline timestamptz; gate boolean;
begin
 select * into m from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds';
 if not found or not exists(select 1 from public.rooms where id=p_room and is_live) then raise exception 'Join a live room before using voice';end if;
 if exists(select 1 from public.room_bans where room_id=p_room and user_id=u and (expires_at is null or expires_at>now())) then raise exception 'Room access is blocked';end if;
 select expires_at into deadline from private.room_mutes where room_id=p_room and user_id=u and (expires_at is null or expires_at>now());forced:=found;
 gate:=forced or coalesce((select mute_all from public.room_live_settings where room_id=p_room),false)
  or coalesce((select muted_by_host from public.room_seat_states where room_id=p_room and seat_number=m.seat_number),false);
 return jsonb_build_object('roomRole',m.room_role,'micMuted',m.mic_muted or gate,'moderationMuted',forced,'moderationMutedUntil',deadline,
 'canPublish',m.seat_number is not null and m.room_role in('host','cohost','moderator','speaker') and not gate);
end;$$;
revoke all on function private.room_voice_state(uuid) from public,anon;
grant execute on function private.room_voice_state(uuid) to authenticated;
create function public.room_voice_state(p_room uuid) returns jsonb language sql security invoker set search_path='' as $$select private.room_voice_state(p_room);$$;
revoke all on function public.room_voice_state(uuid) from public,anon;
grant execute on function public.room_voice_state(uuid) to authenticated;

-- Serialize join and moderation. Old function is no longer directly callable by clients.
alter function private.room_session(uuid,text,jsonb) rename to room_session_base_388;
revoke all on function private.room_session_base_388(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.assert_active();
 if p_room_id is not null then perform pg_advisory_xact_lock(hashtextextended(p_room_id::text,388));end if;
 result:=private.room_session_base_388(p_room_id,p_action,p_payload);
 if p_action in('join','heartbeat') and result->>'ok'='true' then result:=result||private.room_voice_state(p_room_id);end if;
 return result;
end;$$;
revoke all on function private.room_session(uuid,text,jsonb) from public,anon;
grant execute on function private.room_session(uuid,text,jsonb) to authenticated;
-- Rebind the public SQL wrapper after renaming its implementation.
create or replace function public.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.room_session(p_room_id,p_action,p_payload);$$;

create function private.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); target uuid; m public.room_members%rowtype; t public.room_members%rowtype;
 r public.rooms%rowtype; request_id uuid; seat integer; preferred integer; audio jsonb;
begin
 if p_action is null or p_action not in('request','cancel','self_mute','leave_mic','accept','reject','remove_mic') then raise exception 'Unsupported mic action';end if;
 if jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid payload';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 select * into r from public.rooms where id=p_room and is_live for share;
 if not found then raise exception 'Room has ended';end if;
 select * into m from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds' for update;
 if not found then raise exception 'Join the room before using mic controls';end if;
 audio:=private.room_voice_state(p_room);
 if p_action='self_mute' then
  if jsonb_typeof(p_payload->'muted') is distinct from 'boolean' then raise exception 'Mute state required';end if;
  if not (p_payload->>'muted')::boolean and not (audio->>'canPublish')::boolean then raise exception 'Your microphone is restricted by the room host or admin';end if;
  update public.room_members set mic_muted=(p_payload->>'muted')::boolean where room_id=p_room and user_id=u;
 elsif p_action='request' then
  if (audio->>'moderationMuted')::boolean then raise exception 'Your microphone is restricted by the room host or admin';end if;
  if m.seat_number is not null then return jsonb_build_object('ok',true,'alreadyOnMic',true);end if;
  if exists(select 1 from public.room_live_settings where room_id=p_room and not allow_raise_hand) then raise exception 'Mic requests are disabled';end if;
  preferred:=(p_payload->>'preferredSeat')::integer;
  if preferred is not null and (preferred<1 or preferred>r.seat_count) then raise exception 'Invalid mic seat';end if;
  if not exists(select 1 from public.room_mic_requests where room_id=p_room and user_id=u and status='pending') then
   insert into public.room_mic_requests(room_id,user_id,preferred_seat,status) values(p_room,u,preferred,'pending');
  end if;
 elsif p_action='cancel' then
  update public.room_mic_requests set status='cancelled',decided_at=now(),decided_by=u where room_id=p_room and user_id=u and status='pending';
 elsif p_action='leave_mic' then
  if r.created_by=u then raise exception 'The host cannot leave the host mic';end if;
  update public.room_members set room_role=case when room_role in('cohost','moderator') then room_role else 'listener' end,seat_number=null,mic_muted=true where room_id=p_room and user_id=u;
 else
  target:=(p_payload->>'targetUserId')::uuid;
  perform private.assert_room_target(p_room,target);
  select * into t from public.room_members where room_id=p_room and user_id=target and last_seen_at>now()-interval '90 seconds' for update;
  if not found then raise exception 'This member has left the room';end if;
  if p_action='reject' then
   update public.room_mic_requests set status='rejected',decided_at=now(),decided_by=u where room_id=p_room and user_id=target and status='pending';
  elsif p_action='remove_mic' then
   update public.room_members set room_role=case when room_role in('cohost','moderator') then room_role else 'listener' end,seat_number=null,mic_muted=true where room_id=p_room and user_id=target;
  else
   if exists(select 1 from private.room_mutes where room_id=p_room and user_id=target and (expires_at is null or expires_at>now())) then raise exception 'Release the member mute before approving a mic';end if;
   if t.seat_number is not null then return jsonb_build_object('ok',true,'seatNumber',t.seat_number);end if;
   select id,preferred_seat into request_id,preferred from public.room_mic_requests where room_id=p_room and user_id=target and status='pending' order by created_at limit 1 for update;
   if not found then raise exception 'Pending mic request not found';end if;
   select n into seat from generate_series(2,r.seat_count) n where not exists(select 1 from public.room_members where room_id=p_room and seat_number=n)
    and not exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=n and (locked or (reserved_for is not null and reserved_for<>target)))
    order by (n=preferred) desc,n limit 1;
   if seat is null then raise exception 'No open mic seat is available';end if;
   update public.room_members set room_role=case when room_role in('cohost','moderator') then room_role else 'speaker' end,seat_number=seat,mic_muted=true where room_id=p_room and user_id=target;
   update public.room_mic_requests set status='accepted',decided_at=now(),decided_by=u where id=request_id;
  end if;
 end if;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.room_mic_action(uuid,text,jsonb) from public,anon;
grant execute on function private.room_mic_action(uuid,text,jsonb) to authenticated;
create function public.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.room_mic_action(p_room,p_action,p_payload);$$;
revoke all on function public.room_mic_action(uuid,text,jsonb) from public,anon;
grant execute on function public.room_mic_action(uuid,text,jsonb) to authenticated;

-- Cohosts previously inherited unrestricted room-wide and seat mute controls.
-- Those controls are host/platform-only; admins use the checked member actions above.
create function private.can_control_room_audio(p_room uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(private.room_member_rank(p_room,auth.uid())>=3,false)
 and exists(select 1 from public.room_members where room_id=p_room and user_id=auth.uid() and last_seen_at>now()-interval '90 seconds');
$$;
revoke all on function private.can_control_room_audio(uuid) from public,anon;
grant execute on function private.can_control_room_audio(uuid) to authenticated;
create policy moderation_seat_insert on public.room_seat_states as restrictive for insert to authenticated with check(private.can_control_room_audio(room_id));
create policy moderation_seat_update on public.room_seat_states as restrictive for update to authenticated using(private.can_control_room_audio(room_id)) with check(private.can_control_room_audio(room_id));
create policy moderation_seat_delete on public.room_seat_states as restrictive for delete to authenticated using(private.can_control_room_audio(room_id));
create policy moderation_settings_insert on public.room_live_settings as restrictive for insert to authenticated with check(private.can_control_room_audio(room_id));
create policy moderation_settings_update on public.room_live_settings as restrictive for update to authenticated using(private.can_control_room_audio(room_id)) with check(private.can_control_room_audio(room_id));

create or replace function private.can_manage_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rooms where id=p_room_id and created_by=auth.uid()) or private.is_privileged_admin();
$$;
create or replace function private.can_moderate_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.can_manage_room(p_room_id) or exists(select 1 from public.room_members where room_id=p_room_id and user_id=auth.uid() and last_seen_at>now()-interval '90 seconds' and room_role in('cohost','moderator'));
$$;

$snugglee_sql_6$;
 end if;
end;$snugglee_stage_6$;

-- 20260915161114_membership_collection.sql
do $snugglee_stage_7$ declare first_present boolean:=(to_regclass('public.membership_decorations') is not null); last_present boolean:=(to_regprocedure('public.equip_member_style(text,uuid,boolean)') is not null); begin
 if first_present<>last_present then raise exception 'Incomplete earlier upgrade: 20260915161114_membership_collection.sql. No changes committed. Review the database before proceeding.';
 elsif not first_present then execute $snugglee_sql_7$
create table public.membership_decorations (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('vip','aristocracy')),
 tier smallint not null check(tier between 1 and 8),
 category text not null check(category in ('entrance_banner','profile_border','profile_cover','room_aura','custom_id','custom_theme','exclusive_banner')),
 name text not null,
 duration_days integer not null check(duration_days between 1 and 365),
 active boolean not null default true,
 unique(kind,tier,category)
);
create table public.user_membership_decorations (
 user_id uuid not null references public.profiles(id) on delete cascade,
 decoration_id uuid not null references public.membership_decorations(id),
 acquired_at timestamptz not null default now(),
 expires_at timestamptz not null,
 equipped boolean not null default false,
 settings jsonb not null default '{}',
 primary key(user_id,decoration_id)
);
alter table public.membership_decorations enable row level security;
alter table public.user_membership_decorations enable row level security;
revoke all on public.membership_decorations, public.user_membership_decorations from public,anon,authenticated;
grant select on public.membership_decorations,public.user_membership_decorations to authenticated;
grant all on public.membership_decorations,public.user_membership_decorations to service_role;
create policy membership_decoration_catalog on public.membership_decorations for select to authenticated using(active);
create policy membership_decoration_visible on public.user_membership_decorations for select to authenticated using(user_id=auth.uid() or (equipped and expires_at>now()));
create index membership_decoration_equipped on public.user_membership_decorations(user_id,expires_at) where equipped;
create index membership_decoration_alias on public.user_membership_decorations((settings->>'alias')) where equipped;
insert into public.membership_decorations(kind,tier,category,name,duration_days)
select k.kind,t.n,c.category,(case when k.kind='vip' then 'VIP ' else 'Noble ' end)||t.n||' · '||c.label,
 case when c.category in ('custom_id','custom_theme','exclusive_banner') then 7 else 7*t.n end
from (values('vip'),('aristocracy')) k(kind) cross join generate_series(1,8) t(n)
cross join (values('entrance_banner',1,'Arrival ribbon'),('profile_border',2,'Portrait border'),('profile_cover',3,'Signature cover'),('room_aura',4,'Room aura'),('custom_id',6,'Custom ID'),('custom_theme',7,'Custom theme'),('exclusive_banner',8,'Exclusive banner')) c(category,minimum,label)
where t.n>=c.minimum;

-- A complete frame + entrance for each tier, using the shipped motion collection.
insert into public.cosmetics(sku,type,name,description,rarity,coin_price,crystal_price,duration_days,vip_required,active,animation_format)
select 'membership_'||k.kind||'_'||t.n||'_frame','frame',
 (case when k.kind='vip' then 'VIP ' else 'Noble ' end)||t.n||' Portrait',
 'A tier-coloured signature frame for your avatar and live-room seat.',
 case when t.n>=7 then 'mythic'::public.rarity_tier when t.n>=4 then 'royal'::public.rarity_tier else 'rare'::public.rarity_tier end,
 null,null,(7*t.n)::smallint,case when k.kind='vip' then t.n::smallint else null end,true,'native_vector'
from (values('vip'),('aristocracy')) k(kind) cross join generate_series(1,8) t(n)
on conflict(sku) do nothing;
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select split_part(sku,'_',2),split_part(sku,'_',3)::smallint,id from public.cosmetics where sku like 'membership_%_frame'
on conflict do nothing;
-- Existing entrance assets are deliberately reused, with no new coin price or fake assets.
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select k.kind,m.tier,c.id from (values('vip'),('aristocracy')) k(kind)
cross join (values(1,'entrance_voltage'),(2,'entrance_astral_gate'),(3,'entrance_star_cruiser'),(4,'entrance_royal_yacht'),(5,'entrance_dragon_rider'),(6,'entrance_phoenix_rebirth'),(7,'entrance_kings_arrival'),(8,'entrance_sovereign_gate')) m(tier,sku)
join public.cosmetics c on c.sku=m.sku and c.active
on conflict(kind,cosmetic_id) do update set tier=least(public.membership_cosmetics.tier,excluded.tier);

create function private.membership_decoration(p_action text,p_reward uuid,p_settings jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); d public.membership_decorations%rowtype; o public.user_membership_decorations%rowtype;
 actual integer; deadline timestamptz; expiry timestamptz; a text; image_path text; config jsonb:='{}';
begin
 if p_action not in ('claim','equip','unequip','customize') or p_action is null then raise exception 'Invalid decoration action';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 select * into d from public.membership_decorations where id=p_reward and active for share;
 if not found then raise exception 'This reward is unavailable';end if;
 select * into o from public.user_membership_decorations where user_id=u and decoration_id=p_reward for update;
 if p_action='claim' then
  if exists(select 1 from public.profiles where id=u and role in ('owner','super_admin')) then actual:=8;
  elsif d.kind='vip' then select tier,expires_at into actual,deadline from public.vip_memberships where user_id=u and (expires_at is null or expires_at>now());
  else select tier into actual from public.aristocracy_status where user_id=u;end if;
  if coalesce(actual,0)<d.tier then raise exception 'This reward requires tier %',d.tier;end if;
  if o.expires_at>now() then return jsonb_build_object('ok',true,'alreadyOwned',true);end if;
  expiry:=now()+make_interval(days=>d.duration_days);
  if deadline is not null then expiry:=least(expiry,deadline);end if;
  insert into public.user_membership_decorations(user_id,decoration_id,expires_at) values(u,d.id,expiry)
  on conflict(user_id,decoration_id) do update set acquired_at=now(),expires_at=excluded.expires_at,equipped=false,settings='{}';
 elsif p_action='unequip' then
  update public.user_membership_decorations set equipped=false where user_id=u and decoration_id=d.id;
 else
  if o.expires_at is null or o.expires_at<=now() then raise exception 'Claim an active reward first';end if;
  config:=o.settings;
  if p_action='customize' then
   if p_settings is null or jsonb_typeof(p_settings)<>'object' or octet_length(p_settings::text)>2048 then raise exception 'Invalid customization';end if;
   if d.category='custom_id' then
    a:=lower(trim(p_settings->>'alias'));
    if a is null or a!~'^[a-z][a-z0-9]{2,11}$' or a ~ '(admin|owner|support|snugglee|official|moderator|staff)' then raise exception 'Use 3–12 letters and numbers, starting with a letter. Staff names are reserved.';end if;
    config:=jsonb_build_object('alias',a);
   elsif d.category='custom_theme' then
    image_path:=p_settings->>'image_path';
    if image_path is not null and (image_path!~('^'||u::text||'/membership-[a-zA-Z0-9-]+\.(jpg|png|webp)$')) then raise exception 'Choose your own uploaded theme image';end if;
    if coalesce(p_settings->>'accent','')!~'^#[0-9A-Fa-f]{6}$' then raise exception 'Choose a valid accent colour';end if;
    config:=jsonb_build_object('accent',upper(p_settings->>'accent'),'image_path',image_path);
   else raise exception 'This reward does not have custom settings';end if;
  end if;
  if d.category='custom_id' then
   a:=config->>'alias';
   if a is null then raise exception 'Choose your custom ID first';end if;
   perform pg_advisory_xact_lock(hashtextextended(a,389));
   if exists(select 1 from public.user_membership_decorations x join public.membership_decorations c on c.id=x.decoration_id where c.category='custom_id' and x.user_id<>u and x.equipped and x.expires_at>now() and x.settings->>'alias'=a) then raise exception 'That custom ID is already taken';end if;
  end if;
  update public.user_membership_decorations x set equipped=false from public.membership_decorations c where c.id=x.decoration_id and c.category=d.category and x.user_id=u and x.equipped;
  update public.user_membership_decorations set equipped=true,settings=config where user_id=u and decoration_id=d.id;
 end if;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.membership_decoration(text,uuid,jsonb) from public,anon;
grant execute on function private.membership_decoration(text,uuid,jsonb) to authenticated;
create function public.membership_decoration(p_action text,p_reward uuid,p_settings jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.membership_decoration(p_action,p_reward,p_settings)$$;
revoke all on function public.membership_decoration(text,uuid,jsonb) from public,anon;
grant execute on function public.membership_decoration(text,uuid,jsonb) to authenticated;

-- Atomic cosmetic/badge equip: clear + equip can never leave two items in one slot.
create function private.equip_member_style(p_kind text,p_item uuid,p_equip boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); c public.cosmetics%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 if p_equip is null then raise exception 'Choose equip or unequip';end if;
 if p_kind='badge' then
  if not exists(select 1 from public.user_badges where user_id=u and badge_id=p_item) then raise exception 'You do not own this badge';end if;
  if p_equip then update public.user_badges set equipped=false where user_id=u and equipped;end if;
  update public.user_badges set equipped=p_equip where user_id=u and badge_id=p_item;
 elsif p_kind='cosmetic' then
  select * into c from public.cosmetics where id=p_item and active for share;
  if not found then raise exception 'This cosmetic is unavailable';end if;
  if not exists(select 1 from public.user_cosmetics where user_id=u and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
   if p_equip and exists(select 1 from public.profiles where id=u and role in ('owner','super_admin')) then
    insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,source) values(u,p_item,null,'platform_owner') on conflict(user_id,cosmetic_id) do update set expires_at=null;
   else raise exception 'You do not own an active copy of this cosmetic';end if;
  end if;
  if p_equip then update public.user_cosmetics x set equipped=false from public.cosmetics y where x.cosmetic_id=y.id and x.user_id=u and y.type=c.type and x.equipped;end if;
  update public.user_cosmetics set equipped=p_equip where user_id=u and cosmetic_id=p_item;
 else raise exception 'Invalid style kind';end if;
 insert into public.audit_logs(actor_id,action,target_type,target_id) values(u,case when p_equip then 'style_equipped' else 'style_unequipped' end,p_kind,p_item);
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.equip_member_style(text,uuid,boolean) from public,anon;
grant execute on function private.equip_member_style(text,uuid,boolean) to authenticated;
create function public.equip_member_style(p_kind text,p_item uuid,p_equip boolean) returns jsonb language sql security invoker set search_path='' as $$select private.equip_member_style(p_kind,p_item,p_equip)$$;
revoke all on function public.equip_member_style(text,uuid,boolean) from public,anon;
grant execute on function public.equip_member_style(text,uuid,boolean) to authenticated;
$snugglee_sql_7$;
 end if;
end;$snugglee_stage_7$;

commit;
select 'Snugglee 3.8.9 database ready' as result,
 (select count(*) from public.gift_catalog where active) as active_gifts,
 (select count(*) from public.membership_cosmetics) as membership_rewards,
 to_regprocedure('public.room_social(uuid,text,jsonb)') is not null as room_hearts_ready;
