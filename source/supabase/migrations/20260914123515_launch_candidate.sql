-- Incremental upgrade for the EXISTING Snugglee production schema.
-- Do not replay historical starter migrations. Apply this file in a transaction.
begin;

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
commit;
