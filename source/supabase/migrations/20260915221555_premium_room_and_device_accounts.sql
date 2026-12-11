-- 3.8.12: separate host stage, checked room admins, bounded notices and three device accounts.
begin;

create table private.room_notices (
 id uuid primary key default gen_random_uuid(),room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in('joined','admin_added','admin_removed')),
 display_name text not null, created_at timestamptz not null default clock_timestamp()
);
alter table private.room_notices enable row level security;
revoke all on private.room_notices from public,anon,authenticated;
create index room_notices_recent_idx on private.room_notices(room_id,created_at desc,id desc);
create index room_notices_user_idx on private.room_notices(user_id);
create function private.record_room_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; n text;
begin
 if tg_op='INSERT' then k:='joined';
 elsif (old.room_role in('cohost','moderator')) is distinct from (new.room_role in('cohost','moderator')) then
  k:=case when new.room_role in('cohost','moderator') then 'admin_added' else 'admin_removed' end;
 else return new;end if;
 select display_name into n from public.profiles where id=new.user_id;
 insert into private.room_notices(room_id,user_id,kind,display_name) values(new.room_id,new.user_id,k,coalesce(n,'Member'));
 -- Room mutations already serialize on the room lock. Keep a bounded, recent feed.
 delete from private.room_notices where room_id=new.room_id and id in(select id from private.room_notices where room_id=new.room_id order by created_at desc,id desc offset 100);
 return new;
end;$$;
revoke all on function private.record_room_notice() from public,anon,authenticated;
create trigger room_notice after insert or update of room_role on public.room_members for each row execute function private.record_room_notice();

create function private.room_admin(p_room uuid,p_target uuid,p_enabled boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a integer;t public.room_members%rowtype;
begin
 perform private.assert_active();
 if p_enabled is null then raise exception 'Choose an admin action';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 a:=private.assert_room_target(p_room,p_target);
 if a<3 or exists(select 1 from public.rooms where id=p_room and created_by=p_target) then raise exception 'Only the host can manage room admins';end if;
 select * into t from public.room_members where room_id=p_room and user_id=p_target and last_seen_at>now()-interval '90 seconds' for update;
 if not found then raise exception 'This member has left the room';end if;
 update public.room_members set room_role=case when p_enabled then 'cohost' when t.seat_number is null then 'listener' else 'speaker' end where room_id=p_room and user_id=p_target;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.room_admin(uuid,uuid,boolean) from public,anon;
grant execute on function private.room_admin(uuid,uuid,boolean) to authenticated;
create function public.room_admin(p_room uuid,p_target uuid,p_enabled boolean) returns jsonb language sql security invoker set search_path='' as $$select private.room_admin(p_room,p_target,p_enabled)$$;
revoke all on function public.room_admin(uuid,uuid,boolean) from public,anon;
grant execute on function public.room_admin(uuid,uuid,boolean) to authenticated;

create table private.room_gift_totals(room_id uuid primary key references public.rooms(id) on delete cascade,total bigint not null default 0 check(total>=0));
alter table private.room_gift_totals enable row level security;
revoke all on private.room_gift_totals from public,anon,authenticated;
insert into private.room_gift_totals(room_id,total) select room_id,sum(coin_value) from public.gift_receipts where room_id is not null group by room_id;
create function private.count_room_gift() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.room_id is not null then insert into private.room_gift_totals(room_id,total) values(new.room_id,new.coin_value) on conflict(room_id) do update set total=private.room_gift_totals.total+excluded.total;end if;
 return new;
end;$$;
revoke all on function private.count_room_gift() from public,anon,authenticated;
create trigger room_gift_total after insert on public.gift_receipts for each row execute function private.count_room_gift();

create table private.device_accounts (
 device_hash text not null check(device_hash~'^[a-f0-9]{64}$'),user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),last_seen_at timestamptz not null default now(),primary key(device_hash,user_id)
);
alter table private.device_accounts enable row level security;
revoke all on private.device_accounts from public,anon,authenticated;
create index device_accounts_user_idx on private.device_accounts(user_id);
create function private.register_device_account(p_device_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();n integer;
begin
 if p_device_hash is null or p_device_hash!~'^[a-f0-9]{64}$' then raise exception 'Unable to identify this device. Update the app and try again.';end if;
 -- Device lock prevents two new accounts from both claiming the third slot.
 perform pg_advisory_xact_lock(hashtextextended(p_device_hash,3812));
 select count(*) into n from private.device_accounts where device_hash=p_device_hash;
 if exists(select 1 from private.device_accounts where device_hash=p_device_hash and user_id=u) then
  update private.device_accounts set last_seen_at=now() where device_hash=p_device_hash and user_id=u;
  return jsonb_build_object('allowed',true,'count',n,'limit',3);
 end if;
 if n>=3 then return jsonb_build_object('allowed',false,'count',n,'limit',3,'code','device_account_limit');end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,3813));
 if (select count(*) from private.device_accounts where user_id=u)>=20 then raise exception 'Contact support to add another device.';end if;
 insert into private.device_accounts(device_hash,user_id) values(p_device_hash,u);
 return jsonb_build_object('allowed',true,'count',n+1,'limit',3);
end;$$;
revoke all on function private.register_device_account(text) from public,anon;
grant execute on function private.register_device_account(text) to authenticated;
create function public.register_device_account(p_device_hash text) returns jsonb language sql security invoker set search_path='' as $$select private.register_device_account(p_device_hash)$$;
revoke all on function public.register_device_account(text) from public,anon;
grant execute on function public.register_device_account(text) to authenticated;

-- Preserve every existing seat; add a separate guest slot to legacy room sizes.
update public.rooms set seat_count=seat_count+1 where seat_count in(4,6,8,12);
alter table public.rooms alter column seat_count set default 9;

create or replace function private.moderate_room_member_impl(p_room_id uuid,p_target_id uuid,p_action text,p_minutes integer default null,p_reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); a integer; deadline timestamptz;
begin
 if p_action is null or p_action not in('mute','unmute','kick','room_block','room_unblock') then raise exception 'Invalid moderation action';end if;
 if p_minutes is not null and (p_minutes<1 or p_minutes>43200 or p_action not in('mute','kick','room_block')) then raise exception 'Timer must be between 1 minute and 30 days';end if;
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

create or replace function private.room_voice_state(p_room uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); m public.room_members%rowtype; forced boolean; deadline timestamptz; gate boolean;
begin
 select * into m from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds';
 if not found or not exists(select 1 from public.rooms where id=p_room and is_live) then raise exception 'Join a live room before using voice';end if;
 if exists(select 1 from public.room_bans where room_id=p_room and user_id=u and (expires_at is null or expires_at>now())) then raise exception 'Room access is blocked';end if;
 select expires_at into deadline from private.room_mutes where room_id=p_room and user_id=u and (expires_at is null or expires_at>now());forced:=found;
 gate:=forced or (coalesce((select mute_all from public.room_live_settings where room_id=p_room),false) and not exists(select 1 from public.rooms where id=p_room and created_by=u))
  or coalesce((select muted_by_host from public.room_seat_states where room_id=p_room and seat_number=m.seat_number),false);
 return jsonb_build_object('roomRole',m.room_role,'micMuted',m.mic_muted or gate,'moderationMuted',forced,'moderationMutedUntil',deadline,
 'canPublish',m.seat_number is not null and m.room_role in('host','cohost','moderator','speaker') and not gate);
end;$$;

create or replace function private.room_session_base_388(p_room_id uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; m public.room_members%rowtype; v public.room_visits%rowtype;
 sid uuid; pw text; hash text; target uuid; tries integer; result jsonb; manager boolean;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid room request';end if;
 if p_action='create' then
  perform pg_advisory_xact_lock(hashtextextended(u::text,57));
  if length(trim(coalesce(p_payload->>'name',''))) not between 1 and 60 then raise exception 'Enter a room name (1–60 characters)';end if;
  if coalesce((p_payload->>'seats')::int,9) not in (4,5,6,7,8,9,12,13) then raise exception 'Invalid seat count';end if;
  select * into r from public.rooms where created_by=u and is_primary order by created_at limit 1 for update;
  if not found then insert into public.rooms(created_by,name,is_primary) values(u,trim(p_payload->>'name'),true) returning * into r;end if;
  update public.rooms set name=trim(p_payload->>'name'),description=left(p_payload->>'description',300),language_code=coalesce(p_payload->>'language','en'),theme_key=coalesce(p_payload->>'theme','midnight'),seat_count=coalesce((p_payload->>'seats')::int,9),is_private=coalesce((p_payload->>'private')::boolean,false),games_enabled=coalesce((p_payload->>'games')::boolean,true),gifts_enabled=coalesce((p_payload->>'gifts')::boolean,true),is_live=true,updated_at=now() where id=r.id;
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

create or replace function private.room_social(p_room uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; l private.room_heart_limits%rowtype; total bigint:=0; events jsonb:='[]';identities jsonb:='[]'; notices jsonb:='[]';gift_coins bigint:=0;key uuid; result_code text:='ok';stamp timestamptz:=clock_timestamp();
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
 select coalesce(t.total,0) into gift_coins from private.room_gift_totals t where t.room_id=p_room;
 select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at,n.id),'[]'::jsonb) into notices from (select id,kind,user_id,display_name,created_at from private.room_notices where room_id=p_room order by created_at desc,id desc limit 60)n;
 return jsonb_build_object('giftCoins',coalesce(gift_coins,0),'notices',notices,'total',coalesce(total,0),'code',result_code,'serverTime',stamp,'events',events,'identities',identities);
end;$$;

-- Align in-app and server policy records with the device account check.
update public.legal_documents set content='{"subtitle": "How Snugglee handles your information when you visit this website or use the app.", "sections": [["Who is responsible", "Snugglee is operated by Anshul Bidwai, an individual developer based in Germany. He is the controller of personal data processed for Snugglee. For privacy questions, access requests or deletion, email support@snuggleeliveapp.com. This policy covers the Snugglee app and snuggleeliveapp.com. It does not replace the policies of Google, your app store or other services you use independently."], ["Google sign-in", "When you choose Continue with Google, Google authenticates you and shares the account identifier, email address and verification status, name and profile picture made available through the basic openid, email and profile permissions. Supabase processes that information for Snugglee to create or identify your account and manage your login session. We use it for sign-in, account security and profile setup. You can choose a different public display name in Snugglee. Your email is not intended to be your public profile name. Snugglee does not receive your Google password and does not request access to Gmail messages, Google Drive files, Google Contacts or your calendar. We do not sell Google user data, use it for advertising, or use it to train general-purpose AI models. Our use and transfer of information received from Google APIs will adhere to the Google API Services User Data Policy, including its Limited Use requirements. You can remove Snugglee''s connection in your Google Account permissions. Removing that connection does not itself erase the Snugglee account; use the deletion process below."], ["Account and profile information", "We store your internal account identifier, public Snugglee ID, chosen display name, username, account creation and setup status, and profile information you provide. Optional profile fields can include a bio, country, languages, avatar and cover image. We also keep your settings, follows, blocks and participation information needed to operate the community. Existing accounts may contain a phone number supplied for an earlier login method. The current Google-first release does not require a phone number. Use the same sign-in method as before when accessing an existing account; a new Google login does not automatically merge a separate phone account or its wallet."], ["Rooms, messages and uploads", "We process room membership and role information, live-room activity, messages, Moments, reactions, gifts and uploaded photos, videos, audio and room media that you choose to share. Public profiles, room information and public posts are visible to their audience; private messages and private-room content are intended for the relevant participants, subject to safety and support processing described here. Profile and cover images can be delivered through public asset URLs. Do not upload identity documents or other sensitive material as a public photo. Agora processes live audio and connection information to transmit voice to room participants. Snugglee''s current room implementation does not record live room audio to its own storage. Audio files you deliberately upload are stored content. Other participants could record or copy what they hear or see using their own devices. Do not assume live rooms or messages are end-to-end encrypted."], ["Technical information and permissions", "The app and infrastructure providers process connection and service information such as IP addresses, request times, errors, app or operating-system information, session identifiers and security events as needed to deliver and protect the service. Microphone permission is used for speaking in voice rooms. Camera and photo permissions support the images you choose to add. Notification permission and a push token are used if you enable notifications. You can change permissions in your device settings. This release does not request access to your address book or precise device location. Your chosen profile country is not a GPS reading."], ["Device account limit", "Snugglee allows up to three accounts on a device. For this check, the installed app hashes its Android app-scoped device identifier or iOS vendor identifier before sending it to Supabase. We store that pseudonymous hash with your Snugglee account identifier and first/last registration times. The raw device identifier is not sent. This is used to enforce the account limit and reduce account farming, not for advertising or location tracking. These links remain while the linked account exists and are removed with account deletion. Signing out does not free a slot. Device resets, OS user profiles, signing changes or iOS app removal may change the identifier. Contact support if the limit prevents legitimate access or to request review."], ["Optional support diagnostics", "If you explicitly choose to share device details with support, Snugglee stores the phone model, operating system, app version, notice version and sharing time for 30 days. You can preview these details and remove them through Settings → Contact support. Expired details stop appearing in support tools, with stored records removed by cleanup. This optional diagnostic record does not contain your IP address, contacts, passwords, login codes or chat history. Service-provider connection logs are separate. Authorized support administrators can view relevant account and public-profile information for support; this access records the administrator, time and reason."], ["Safety and optional automated features", "Reports, reported content, blocks, moderation actions and account restrictions are processed to investigate abuse and protect people. Authorized reviewers may examine information relevant to a report. Where the automated moderation service is enabled, queued text content is sent to OpenAI to help flag potentially unsafe content for review. Where message assistance is enabled and you request it, up to eight recent text messages in the selected conversation and your draft are sent to OpenAI to generate a reply, rewrite or summary; the generated text is not sent to another user automatically. Where translation is enabled and you request it, the selected message is sent to DeepL. These features may be unavailable in a release until their providers are configured. The request is made to the relevant provider only when the feature is active. We do not send live room audio to these text assistance or translation features. You may contact support to contest a restriction or request human review."], ["Purchases and virtual items", "If purchases become available in your build and region, the relevant app store and RevenueCat process billing and purchase validation. Snugglee processes account-linked product identifiers, purchase and entitlement status, transaction references, virtual balances, gift transactions and membership ownership to deliver and protect digital items. Snugglee does not receive your full payment-card details from the app stores. Purchase, payout and membership features can remain unavailable until their separate activation requirements are met. Any additional payout verification will require its own notice before information is collected."], ["Why we process data", "We process account information, content and service activity to perform our contract with you and provide the functions you request (GDPR Article 6(1)(b)). We rely on legitimate interests for proportionate security, abuse prevention, service diagnostics and defending legal claims (Article 6(1)(f)), balancing those interests against your rights. We rely on consent where required for optional permissions or optional processing, including voluntarily shared device diagnostics (Article 6(1)(a)); you may withdraw that consent. We process data to meet applicable legal obligations when required (Article 6(1)(c)). Reading this policy is not blanket consent to every kind of processing. We do not intentionally request sensitive personal information; avoid including it in public content."], ["Who receives information", "Information is shared with the users and room participants you choose to interact with and with providers needed for the functions described above: Google for sign-in; Supabase for authentication, database and file storage; Agora for live voice; Expo and the device notification services for enabled push notifications; and, when active, RevenueCat and app stores for purchases, OpenAI for moderation or requested text assistance, and DeepL for requested translation. The website is hosted through OpenAI Sites and Cloudflare, which process web requests and infrastructure logs. Support email is handled through Google Workspace. We may disclose relevant information where required by law, to respond to a valid legal request, or to protect users and investigate serious abuse. We limit such disclosures to what is necessary. We do not sell personal data or provide Google account data to advertising networks."], ["Processing locations", "Snugglee''s current Supabase project is configured in the Ireland region. This does not mean all processing takes place only in Ireland: voice routing, sign-in, support, hosting and other providers may process data internationally, including outside the European Economic Area. International transfers subject to the GDPR require an applicable transfer safeguard, such as an adequacy decision or standard contractual clauses with appropriate protections. Contact support for information about the arrangements applicable to your data and copies or details of relevant safeguards."], ["Retention and account deletion", "Account, profile and service content is retained while needed to provide your account and the functions you use. You can request deletion through Settings → Delete account, or email support@snuggleeliveapp.com if you cannot access that control. We may ask you to confirm account ownership; do not send your password or login code. Account deletion removes access and triggers removal of the profile and owned media, with erasure or de-identification of other account-linked data as appropriate. Limited transaction, fraud, moderation and legal records may be retained where needed for an applicable legal obligation or a specific unresolved dispute or safety issue. Retention depends on the relevant obligation, investigation or limitation period; such records are restricted from ordinary use. Backup copies may persist until the provider''s backup rotation removes them. We cannot erase copies independently made by other users or records another provider controls under its own policy. Cancel any store subscription separately in your store account."], ["Your rights", "Depending on applicable law, you may request access, correction, erasure, restriction or portability of your personal data, object to processing based on legitimate interests, and withdraw consent without affecting earlier lawful processing. Contact support@snuggleeliveapp.com and tell us the request and your account identifier. GDPR requests are normally answered within one month; if a lawful extension is necessary, we will explain it. You may complain to the data-protection supervisory authority where you live or work, or where you believe an infringement occurred. In Berlin this is the Berliner Beauftragte für Datenschutz und Informationsfreiheit. You can also manage your Google connection, app permissions, notifications and blocked users through their respective settings."], ["Website storage and cookies", "This public information website has no account-registration form, advertising scripts or analytics scripts added by Snugglee. The hosting infrastructure processes requests and may use security or essential delivery mechanisms. Following a link to Google, your app store or another provider opens a service governed by that provider''s policy. In the mobile app, local storage holds login-session information and settings so you can stay signed in; signing out clears the active app session."], ["Age and policy changes", "This initial Snugglee release is intended for adults aged 18 and over. If you believe someone under 18 has provided personal data, contact support so we can investigate and take appropriate action. We will update this policy when data practices change, display a new date and provide additional notice of material changes where required. New processing that requires consent will require that consent before it begins."]]}',version='2026-09-15.1',effective_at=now() where document_type='privacy' and active;
update public.legal_documents set content='{"subtitle": "The agreement for using Snugglee, its community features and this website.", "sections": [["1. Operator and agreement", "Snugglee is operated by Anshul Bidwai, an individual developer based in Germany. Contact: support@snuggleeliveapp.com. These terms govern your use of the Snugglee app and snuggleeliveapp.com. By choosing to accept them when signing in, you agree to follow these terms and the community rules described below. The Privacy Policy explains how personal data is handled; accepting these terms does not waive your privacy rights."], ["2. Eligibility and accounts", "The initial release is for people aged 18 or over. Provide accurate account information, use an account you control and choose a display name that does not deceptively impersonate someone else. Keep access to your Google account and your device secure. Tell us promptly if you believe your Snugglee account has been compromised. You are not automatically liable for actions outside your control. A Google account and a separate phone account are not automatically merged, and their virtual balances do not automatically transfer. A device may be linked to up to three Snugglee accounts. Signing out does not free a slot. Contact support for help with a device limit; do not circumvent account or moderation restrictions."], ["3. What the service offers", "Snugglee provides community profiles, live voice rooms, messages, Moments and digital social features as they become available in your build and region. Some features require internet access, microphone permission or separately enabled provider services. APK access is provided separately from this information website. Availability may be affected by maintenance, network conditions, security incidents or provider outages. We do not promise uninterrupted access or a service that never contains errors. Snugglee is not an emergency communication service."], ["4. Your content and permissions", "You retain ownership of content you create. You give Snugglee a non-exclusive permission to host, transmit, display and technically adapt that content only as reasonably needed to provide, maintain and protect the service and present it to the audience you choose. This does not transfer ownership of your content or authorize unrelated advertising use. The permission ends when the content is deleted, except for limited copies lawfully retained for backups, legal obligations or specific disputes as explained in the Privacy Policy. Share only content you are entitled to share. Obtain any permission needed before posting another person''s image, private information or copyrighted material."], ["5. Community rules", "Do not harass, threaten, stalk, exploit, scam, dox or discriminate against other people. Do not share non-consensual intimate material, child sexual abuse material, illegal sexual content, credible threats, identity documents or private contact details without lawful permission. Sexual solicitation and explicit sexual content are not permitted in this initial release. Do not impersonate staff, spread malware, steal accounts, sell illicit goods, spam, farm accounts, manipulate gifts or rankings, bypass moderation, or interfere with the service. A gift, membership or administrator role never grants an exemption from these rules."], ["6. Rooms and moderation", "Hosts and administrators can use the controls available to their role, including muting, removing or restricting participants. Room rules must be consistent with these terms. Moderators must use their powers proportionately and must not use them to intimidate or exploit users. Snugglee may remove or restrict content, rooms or accounts where reasonably necessary to address violations, protect people, investigate fraud or comply with law. Where appropriate and legally permitted, we provide a reason and a way to contact support. Urgent safety measures may take effect before notice. You can request human review at support@snuggleeliveapp.com."], ["7. Reporting and privacy", "Use in-app report and block controls, or email support with the relevant public account ID, room or content and a short explanation. Include only information needed to understand the issue. Do not send passwords, login codes or unnecessary identity documents. For immediate danger contact local emergency services. Live participants or message recipients may copy or record content using their own tools; share with that possibility in mind. Any recording or publication must respect applicable law and the rights of those involved."], ["8. Virtual items and purchases", "Coins, crystals, gifts, frames, entrance effects, VIP and Aristocracy benefits are digital features, not deposits, investments or ownership interests in Snugglee. Their availability, price, duration and requirements must be shown before you obtain them. Receiving an item does not promise cash income. Transfers, resale, withdrawal or conversion are allowed only where an expressly available feature and its additional terms permit them. Purchases and payouts may be disabled in the initial release. Do not arrange unofficial recharges or payments with people claiming to represent Snugglee."], ["9. Billing and consumer rights", "If a purchase is offered, the checkout identifies the price, currency, applicable taxes, billing period and whether it renews. Manage a store subscription and cancellation through the store account used to purchase it. Account deletion does not cancel a store subscription automatically. Refund, withdrawal and digital-content rights depend on the applicable law and the store''s process; contact support if you need help identifying the transaction. Nothing here excludes statutory refund, withdrawal, conformity or other consumer rights. Where a right of withdrawal can lawfully end when digital supply begins, the required express consent and acknowledgement must be obtained separately at purchase; these general terms alone do not provide them."], ["10. Optional automated tools", "Where available, translation and text assistance may produce errors or inappropriate suggestions. Review any suggestion before relying on or sending it. Do not use the app''s suggestions as professional medical, legal or financial advice. Requesting a text tool involves the processing explained in the Privacy Policy. Snugglee does not send a generated draft to another user without your action."], ["11. Ending your account", "You may stop using Snugglee and request account deletion in Settings or by emailing support. Deletion ends access to the account and may remove remaining virtual items and balances, subject to your statutory rights and any unresolved transaction. Snugglee may suspend or end access for serious or repeated violations, legal requirements or material safety risks. We aim to use proportionate measures and provide a review route where appropriate. Limited records may remain for the purposes set out in the Privacy Policy."], ["12. Changes and responsibility", "We may make reasonable changes to improve the service, maintain compatibility or address security and legal requirements. Material changes affecting your rights will be communicated with reasonable notice where required. Changes are not accepted merely because you are silent where the law requires active agreement. You remain free to stop using the service. Nothing in these terms limits liability that cannot lawfully be limited, including liability for intentional misconduct, gross negligence, or injury to life, body or health. Mandatory protections for consumers remain in force."], ["13. Law, disputes and contact", "German law applies to this agreement, without depriving consumers of mandatory protections of the law that applies where they ordinarily reside. These terms do not impose mandatory private arbitration or require consumers to bring claims only in a particular court. Contact support@snuggleeliveapp.com first if you want help with an account, purchase, content report or dispute. These terms take effect for a user when accepted; the version date identifies this published text."]]}',version='2026-09-15.1',effective_at=now() where document_type='terms' and active;
commit;
