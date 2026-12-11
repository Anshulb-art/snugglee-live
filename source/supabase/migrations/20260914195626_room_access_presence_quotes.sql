-- Apply AFTER 20260914123515_launch_candidate.sql to the inspected production schema.
-- Password hashing uses the existing Supabase extensions.pgcrypto installation.
begin;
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

commit;
