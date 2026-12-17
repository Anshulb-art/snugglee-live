-- Engagement rewards are earned in Crystals only. No changes to existing
-- memberships, balances, ledger rows or campaign history.
begin;

-- Arcade play is unaffected. The old RPC accepted a caller's game and currency
-- without verifying a completed match. No client may use it to create value.
revoke execute on function public.claim_room_arcade_reward(uuid,text,text) from public,anon,authenticated;
revoke insert,update,delete on public.referrals,public.referral_codes,public.room_visits,
 public.daily_reward_claims from public,anon,authenticated;

-- Reuse the app's admitted device hash. The first accepted registration for a
-- signed session wins. It is an abuse signal, not hardware attestation.
create table private.crystal_device_sessions (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null, device_hash text not null,
 foreign key(device_hash,user_id) references private.device_accounts(device_hash,user_id) on delete cascade
);
create index crystal_session_device on private.crystal_device_sessions(device_hash,user_id);
create table private.crystal_days (
 user_id uuid not null references public.profiles(id) on delete cascade,
 day_utc date not null, device_hash text not null,
 earned integer not null default 50 check(earned between 50 and 500 and earned%50=0),
 room_earned integer not null default 0 check(room_earned>=0 and room_earned%50=0 and room_earned<=earned-50),
 primary key(user_id,day_utc), unique(device_hash,day_utc)
);
create table private.crystal_room_time (
 user_id uuid not null references public.profiles(id) on delete cascade,
 device_hash text not null, day_utc date not null, seconds integer not null check(seconds between 0 and 8100),
 last_pulse timestamptz not null, primary key(user_id,device_hash,day_utc)
);
-- Only invitations qualified by this function qualify for a reward.
-- A client-written historical 'qualified' row must never mint Crystals.
create table private.crystal_invites (
 invitee_id uuid primary key references public.profiles(id) on delete cascade,
 inviter_id uuid not null references public.profiles(id) on delete cascade,
 device_hash text not null unique, referral_id uuid not null unique references public.referrals(id) on delete cascade,
 collected_at timestamptz,check(inviter_id<>invitee_id)
);
create index crystal_invites_pending on private.crystal_invites(inviter_id,referral_id) where collected_at is null;
create table private.crystal_device_limits (
 device_hash text primary key, window_start timestamptz not null, count integer not null
);
alter table private.crystal_device_sessions enable row level security;
alter table private.crystal_days enable row level security;
alter table private.crystal_room_time enable row level security;
alter table private.crystal_invites enable row level security;
alter table private.crystal_device_limits enable row level security;
revoke all on private.crystal_device_sessions,private.crystal_days,private.crystal_room_time,
 private.crystal_invites,private.crystal_device_limits from public,anon,authenticated;

create function private.crystal_bind_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.user_id=auth.uid() then
  insert into private.crystal_device_sessions(session_id,user_id,device_hash)
   select s.id,s.user_id,new.device_hash from auth.sessions s
   where s.user_id=new.user_id and s.id=nullif(auth.jwt()->>'session_id','')::uuid
   and (s.not_after is null or s.not_after>now())
   on conflict(session_id) do nothing;
 end if;
 return new;
end;$$;
revoke all on function private.crystal_bind_session() from public,anon,authenticated;
create trigger crystal_bind_device after insert or update of last_seen_at on private.device_accounts
 for each row execute function private.crystal_bind_session();

create function private.crystal_device() returns text
language sql stable set search_path='' as $$
 select d.device_hash from private.crystal_device_sessions d
 join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
 where d.user_id=auth.uid() and d.session_id=nullif(auth.jwt()->>'session_id','')::uuid
 and (s.not_after is null or s.not_after>now());
$$;
revoke all on function private.crystal_device() from public,anon,authenticated;

create function private.crystal_verified(p_user uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and (
  (nullif(u.phone,'') is not null and u.phone_confirmed_at is not null) or
  (u.email_confirmed_at is not null and exists(select 1 from auth.identities i
    where i.user_id=u.id and i.provider in ('google','apple')))));
$$;
revoke all on function private.crystal_verified(uuid) from public,anon,authenticated;

-- Only the existing room_session heartbeat can advance active_seconds.
-- Never use a join timestamp alone, an exit timestamp or a duration from an RPC.
create function private.crystal_record_pulse() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 d text; today date:=(now() at time zone 'UTC')::date; delta integer;
begin
 if new.user_id is distinct from auth.uid() or new.ended_at is not null or old.ended_at is not null
    or old.last_seen_at is null or old.last_seen_at<=now()-interval '90 seconds'
    or new.last_seen_at is distinct from now() then return new; end if;
 delta:=least(30,new.active_seconds-old.active_seconds,
   floor(extract(epoch from now()-greatest(old.last_seen_at,today::timestamp at time zone 'UTC')))::integer);
 if delta<=0 or not exists(select 1 from public.room_members m
    join public.rooms r on r.id=m.room_id where m.user_id=new.user_id and m.room_id=new.room_id
    and m.visit_id=new.id and m.last_seen_at>now()-interval '90 seconds' and r.is_live)
    then return new; end if;
 d:=private.crystal_device();
 if d is null or not private.crystal_verified(new.user_id) then return new; end if;
 insert into private.crystal_room_time as t(user_id,device_hash,day_utc,seconds,last_pulse)
 values(new.user_id,d,today,delta,now())
 on conflict(user_id,device_hash,day_utc) do update set
 -- Overlapping visits never count the same wall-clock second twice.
 seconds=least(8100,t.seconds+least(excluded.seconds,floor(extract(epoch from now()-t.last_pulse))::integer)),
 last_pulse=now() where t.last_pulse<now() and t.seconds<8100;
 return new;
end;$$;
revoke all on function private.crystal_record_pulse() from public,anon,authenticated;
create trigger crystal_room_pulse after update of active_seconds on public.room_visits
 for each row when(new.active_seconds>old.active_seconds) execute function private.crystal_record_pulse();

-- Keep the lock order used by register_device_account. Denials are returned
-- (rather than raised) so invalid referral codes also count towards the limit.
create function private.crystal_gate(u uuid,d text) returns text
language plpgsql set search_path='' as $$
declare n integer; minute_start timestamptz:=date_trunc('minute',now());
begin
 insert into private.request_limits as l(user_id,action,window_start,count)
 values(u,'crystal_earning',minute_start,1)
 on conflict(user_id,action) do update set window_start=excluded.window_start,
 count=case when l.window_start=excluded.window_start then l.count+1 else 1 end returning count into n;
 if n>30 then return 'Too many requests. Try again in a minute.'; end if;
 if d is null then return 'Reopen the mobile app and sign in to register your device.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(d,3812));
 perform pg_advisory_xact_lock(hashtextextended(u::text,3813));
 insert into private.crystal_device_limits as l(device_hash,window_start,count)
 values(d,minute_start,1)
 on conflict(device_hash) do update set window_start=excluded.window_start,
 count=case when l.window_start=excluded.window_start then l.count+1 else 1 end returning count into n;
 if n>40 then return 'Too many requests. Try again in a minute.'; end if;
 if not private.crystal_verified(u) then return 'Verify your phone or sign in with Google or Apple to earn Crystals.'; end if;
 return null;
end;$$;
revoke all on function private.crystal_gate(uuid,text) from public,anon,authenticated;

create function private.apply_crystal_referral(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=private.assert_active(); d text:=private.crystal_device();
 today date:=(now() at time zone 'UTC')::date;
 msg text:=private.crystal_gate(u,d); inviter uuid; ref uuid;
 normalized text:=upper(btrim(p_code)); repeated boolean:=false;
begin
 if msg is null then
  if exists(select 1 from private.crystal_invites where invitee_id=u or device_hash=d) then
   repeated:=true;
   msg:='An invitation has already been used on this account or device.';
  elsif not exists(select 1 from auth.users where id=u and created_at>now()-interval '7 days') then
   msg:='Invitation codes are available for the first seven days after joining.';
  elsif not exists(select 1 from private.crystal_days where user_id=u and day_utc=today and device_hash=d) then
   msg:='Check in on this device today before using a code.';
  elsif not exists(select 1 from private.crystal_room_time
                   where user_id=u and device_hash=d and day_utc=today and seconds>=900) then
   msg:='Spend 15 minutes in live rooms on this device today before using a code.';
  else
   select c.user_id into inviter from public.referral_codes c
    join auth.users a on a.id=c.user_id
    where c.code=normalized and length(normalized) between 4 and 20 and c.user_id<>u
    and a.created_at<(select created_at from auth.users where id=u)
    and private.crystal_verified(c.user_id)
    and exists(select 1 from private.crystal_days where user_id=c.user_id)
    and not exists(select 1 from public.account_controls where user_id=c.user_id and status<>'active')
    and not exists(select 1 from private.device_accounts i join private.device_accounts j using(device_hash)
                   where i.user_id=c.user_id and j.user_id=u);
   if inviter is null then
    msg:='Code unavailable. Your friend must have checked in and use a separate device.';
   end if;
  end if;
 end if;
 if msg is not null then
  return jsonb_build_object('ok',false,'alreadyApplied',repeated,'reason',msg);
 end if;
 insert into public.referrals(inviter_id,invitee_id,code,status,qualified_at)
 values(inviter,u,normalized,'qualified',now()) returning id into ref;
 insert into private.crystal_invites(inviter_id,invitee_id,device_hash,referral_id) values(inviter,u,d,ref);
 return jsonb_build_object('ok',true,'alreadyApplied',false,
  'reason','Your friend can collect 50 Crystals in the Crystal Center.');
end;$$;
revoke all on function private.apply_crystal_referral(text) from public,anon;
grant execute on function private.apply_crystal_referral(text) to authenticated;
create function public.apply_crystal_referral(p_code text) returns jsonb
language sql security invoker set search_path='' as $$select private.apply_crystal_referral(p_code);$$;
revoke all on function public.apply_crystal_referral(text) from public,anon;
grant execute on function public.apply_crystal_referral(text) to authenticated;

create or replace function private.daily_check_in(p_action text default 'claim') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=private.assert_active(); d text:=private.crystal_device();
 today date:=(now() at time zone 'UTC')::date;
 msg text:=private.crystal_gate(u,d);
 earned_now integer:=0; room_paid integer:=0; minutes integer:=0;
 credited integer:=0; after_balance bigint; pending uuid[];
 checked boolean:=false; repeated boolean:=false; eligible boolean;
begin
 if msg is null then
  if p_action is null or p_action not in ('status','claim','room','referrals') then
   msg:='Unknown Crystal reward.';
  elsif exists(select 1 from private.crystal_days
               where user_id=u and day_utc=today and device_hash<>d) then
   msg:='Use the device you checked in with today. The limit resets at midnight UTC.';
  elsif exists(select 1 from private.crystal_days
               where device_hash=d and day_utc=today and user_id<>u) then
   msg:='This device already has a check-in today. Try again after midnight UTC.';
  elsif exists(select 1 from public.daily_reward_claims
               where user_id=u and claimed_at>=today::timestamp at time zone 'UTC')
     or exists(select 1 from public.arcade_reward_claims
               where user_id=u and claim_date=today and currency='crystals') then
   -- Do not pay a second reward on the migration day.
   checked:=true;
   msg:='You already collected a reward today. Come back after midnight UTC.';
  end if;
 end if;
 eligible:=msg is null;
 if eligible then
  select earned,room_earned into earned_now,room_paid from private.crystal_days
   where user_id=u and day_utc=today for update;
  checked:=found;
  if not checked then earned_now:=0; room_paid:=0; end if;
  select coalesce((select seconds/60 from private.crystal_room_time
                   where user_id=u and day_utc=today and device_hash=d),0) into minutes;

  if p_action='claim' then
   if checked then
    repeated:=true;
    msg:='You already checked in today.';
   else
    insert into private.crystal_days(user_id,day_utc,device_hash) values(u,today,d);
    insert into public.level_progress(user_id,user_points) values(u,50)
    on conflict(user_id) do update set user_points=public.level_progress.user_points+50,updated_at=now();
    checked:=true;
    credited:=50;
    earned_now:=50;
   end if;
  end if;
  if checked then
   -- Uncollected referrals carry forward. Stale public rows have no authority.
   pending:=array(select referral_id from private.crystal_invites
    where inviter_id=u and collected_at is null order by referral_id limit (500-earned_now)/50 for update);
  end if;
  if p_action in ('room','referrals') then
   if not checked then msg:='Check in first to collect rewards.';
   elsif earned_now>=500 then msg:='You reached the daily limit. Come back after midnight UTC.';
   elsif p_action='room' then
    credited:=least(500-earned_now,greatest(0,(minutes/15)*50-room_paid));
    room_paid:=room_paid+credited;
    if credited=0 then msg:='Earn 50 Crystals for every 15 active room minutes.'; end if;
   else
    credited:=cardinality(pending)*50;
    if credited=0 then msg:='No new qualified invitations to collect.';
    else
     update private.crystal_invites set collected_at=now() where referral_id=any(pending);
     update public.referrals set status='rewarded',rewarded_at=now() where id=any(pending);
     pending:='{}';
    end if;
   end if;
   if credited>0 then
    earned_now:=earned_now+credited;
    update private.crystal_days set earned=earned_now,room_earned=room_paid where user_id=u and day_utc=today;
   end if;
  end if;
  if credited>0 then
   insert into public.wallets(user_id,crystals) values(u,credited)
    on conflict(user_id) do update set crystals=public.wallets.crystals+excluded.crystals,updated_at=now()
    returning crystals into after_balance;
   insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
   values(u,'crystals',credited,after_balance,
     case p_action when 'claim' then 'Daily check-in' when 'room' then 'Room time' else 'Qualified invitations' end,
     'crystal_reward',today::text||':'||earned_now::text,
     jsonb_build_object('action',p_action,'dayUtc',today,'cashValue',false));
   msg:=credited::text||' Crystals added.';
   if p_action='claim' then
    insert into public.notifications(user_id,type,title,body,data)
    values(u,'reward','Daily check-in','You earned 50 Crystals and 50 User points.',
           jsonb_build_object('sender','Snugglee Team','crystals',50,'userPoints',50));
   end if;
  end if;
 end if;
 return jsonb_build_object(
   'claimedToday',checked,'alreadyClaimed',repeated,'dayNumber',extract(isodow from today),
   'reward',jsonb_build_object('crystals',50,'user_points',50),
   'dailyCap',500,'earnedToday',earned_now,'remainingToday',case when eligible then 500-earned_now else 0 end,
   'roomMinutes',minutes,'roomAvailable',case when checked and eligible then
    least(500-earned_now,greatest(0,(minutes/15)*50-room_paid)) else 0 end,
   'referralAvailable',least(500-earned_now,coalesce(cardinality(pending),0)*50),
   'credited',credited,'eligible',eligible,'reason',coalesce(msg,''));
end;$$;
revoke all on function private.daily_check_in(text) from public,anon;
grant execute on function private.daily_check_in(text) to authenticated;
create or replace function public.daily_check_in(p_action text default 'claim') returns jsonb
language sql security invoker set search_path='' as $$select private.daily_check_in(p_action);$$;
revoke all on function public.daily_check_in(text) from public,anon;
grant execute on function public.daily_check_in(text) to authenticated;
commit;
