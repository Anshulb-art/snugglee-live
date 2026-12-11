begin;

create table private.room_admin_assignments(room_id uuid not null references public.rooms(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,assigned_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),primary key(room_id,user_id));
alter table private.room_admin_assignments enable row level security;
revoke all on private.room_admin_assignments from public,anon,authenticated;
create index room_admin_user on private.room_admin_assignments(user_id);
create index room_admin_actor on private.room_admin_assignments(assigned_by);
insert into private.room_admin_assignments(room_id,user_id,assigned_by)select m.room_id,m.user_id,r.created_by from public.room_members m join public.rooms r on r.id=m.room_id where m.room_role in('cohost','moderator') and m.user_id<>r.created_by on conflict do nothing;

create table private.live_restrictions (
 id uuid primary key default gen_random_uuid(),target_user_id uuid not null references public.profiles(id) on delete cascade,
 moderator_id uuid not null references public.profiles(id),room_id uuid references public.rooms(id) on delete cascade,
 scope text not null check(scope in('ROOM_CHAT','ROOM_MIC','ROOM_MIC_MUTE','ROOM_CHAT_MIC','ROOM_ACCESS','GLOBAL_CHAT','GLOBAL_MIC','GLOBAL_ACCOUNT')),
 reason text not null default '',created_at timestamptz not null default now(),expires_at timestamptz,revoked_at timestamptz,revoked_by uuid references public.profiles(id),
 check((scope like 'GLOBAL_%' and room_id is null) or (scope like 'ROOM_%' and room_id is not null))
);
alter table private.live_restrictions enable row level security;
revoke all on private.live_restrictions from public,anon,authenticated;
create index live_restriction_target on private.live_restrictions(target_user_id,scope,room_id,expires_at) where revoked_at is null;
create index live_restriction_room on private.live_restrictions(room_id,created_at desc);
create index live_restriction_moderator on private.live_restrictions(moderator_id);
create table public.live_account_versions(user_id uuid primary key references public.profiles(id) on delete cascade,version bigint not null default 1);
create table public.room_live_versions(room_id uuid primary key references public.rooms(id) on delete cascade,version bigint not null default 1);
alter table public.live_account_versions enable row level security;
alter table public.room_live_versions enable row level security;
revoke all on public.live_account_versions,public.room_live_versions from public,anon,authenticated;
grant select on public.live_account_versions,public.room_live_versions to authenticated;
create policy account_version_own on public.live_account_versions for select to authenticated using(user_id=(select auth.uid()));
create policy room_version_member on public.room_live_versions for select to authenticated using(private.can_access_room(room_id));

create function private.live_restricted(p_user uuid,p_scope text,p_room uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.profiles where id=p_user and role::text in('owner','super_admin')) and exists(select 1 from private.live_restrictions
 where target_user_id=p_user and revoked_at is null and (expires_at is null or expires_at>now())
 and ((scope=p_scope and room_id is not distinct from p_room) or (scope='ROOM_CHAT_MIC' and p_scope in('ROOM_CHAT','ROOM_MIC') and room_id=p_room)));
$$;
revoke all on function private.live_restricted(uuid,text,uuid) from public,anon,authenticated;
create or replace function private.assert_active() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();begin
 if u is null then raise exception 'Sign in to continue';end if;
 if not exists(select 1 from public.profiles where id=u) then raise exception 'Account unavailable';end if;
 if exists(select 1 from public.account_controls where user_id=u and status<>'active') or private.live_restricted(u,'GLOBAL_ACCOUNT') then raise exception 'Account access restricted. Contact support.';end if;
 return u;
end;$$;
create function public.live_account_state() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r private.live_restrictions%rowtype;begin
 if u is null then raise exception 'Sign in to continue';end if;
 select * into r from private.live_restrictions where target_user_id=u and scope='GLOBAL_ACCOUNT' and revoked_at is null and (expires_at is null or expires_at>now())
 and not exists(select 1 from public.profiles where id=u and role::text in('owner','super_admin')) order by expires_at desc nulls first limit 1;
 if found then return jsonb_build_object('status','suspended','reason',r.reason,'startsAt',r.created_at,'expiresAt',r.expires_at);end if;
 return coalesce((select jsonb_build_object('status',status,'reason',reason) from public.account_controls where user_id=u),'{"status":"active"}'::jsonb);
end;$$;
revoke all on function public.live_account_state() from public,anon;
grant execute on function public.live_account_state() to authenticated;

-- Official identity grants no implicit room authority; room assignments remain authoritative.
create or replace function private.room_member_rank(p_room uuid,p_user uuid) returns integer language sql stable security definer set search_path='' as $$
 select case p.role::text when 'owner' then 100 when 'super_admin' then 90 else
 case when r.created_by=p.id then 3 when m.room_role in('host','cohost','moderator') or exists(select 1 from private.room_admin_assignments where room_id=p_room and user_id=p.id) then 2 else 1 end end
 from public.profiles p join public.rooms r on r.id=p_room left join public.room_members m on m.room_id=r.id and m.user_id=p.id and m.last_seen_at>now()-interval '90 seconds' where p.id=p_user;
$$;
create or replace function private.assert_room_target(p_room uuid,p_target uuid) returns integer language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();a integer;b integer;begin
 if p_target is null or p_target=u then raise exception 'You cannot moderate yourself';end if;
 perform 1 from public.profiles where id in(u,p_target) order by id for share;
 if exists(select 1 from public.profiles where id=p_target and role::text in('owner','super_admin')) then raise exception 'PROTECTED_ACCOUNT' using errcode='42501';end if;
 if not exists(select 1 from public.rooms where id=p_room and is_live) then raise exception 'Room has ended';end if;
 if not exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds') then raise exception 'Join the room before moderating';end if;
 a:=private.room_member_rank(p_room,u);b:=private.room_member_rank(p_room,p_target);
 if a is null or b is null or a<2 or a<=b then raise exception 'You cannot moderate the host or an admin at your level or above';end if;
 return a;
end;$$;
create or replace function private.can_manage_room(p_room_id uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.rooms where id=p_room_id and created_by=auth.uid()) or exists(select 1 from public.profiles where id=auth.uid() and role::text in('owner','super_admin'));$$;

create function private.live_version_bump() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid;begin
 if tg_table_name='room_members' and tg_op='UPDATE' then
  if (to_jsonb(new)-'last_seen_at')=(to_jsonb(old)-'last_seen_at') then return new;end if;
 end if;
 if tg_table_name='rooms' then r:=coalesce(new.id,old.id);else r:=coalesce(new.room_id,old.room_id);end if;
 if exists(select 1 from public.rooms where id=r) then insert into public.room_live_versions(room_id) values(r) on conflict(room_id) do update set version=public.room_live_versions.version+1;end if;
 return coalesce(new,old);
end;$$;
revoke all on function private.live_version_bump() from public,anon,authenticated;
do $$declare t text;begin foreach t in array array['rooms','room_members','room_live_settings','room_seat_states','room_mic_requests'] loop
 execute format('create trigger live_version_bump after insert or update or delete on public.%I for each row execute function private.live_version_bump()',t);end loop;end;$$;
alter table public.room_live_settings add column free_mic_join boolean not null default false;
alter table public.room_messages add column if not exists reply_to uuid references public.room_messages(id) on delete set null;
create index room_message_reply_idx on public.room_messages(reply_to) where reply_to is not null;
create table public.room_mic_invites (
 id uuid primary key default gen_random_uuid(),room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,invited_by uuid not null references public.profiles(id),seat_number integer not null,
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '2 minutes',
 status text not null default 'pending' check(status in('pending','accepted','declined','expired','cancelled'))
);
alter table public.room_mic_invites enable row level security;
revoke all on public.room_mic_invites from public,anon,authenticated;
grant select on public.room_mic_invites to authenticated;
create policy mic_invites_members on public.room_mic_invites for select to authenticated using(private.can_access_room(room_id));
create index mic_invites_active on public.room_mic_invites(room_id,user_id,status,expires_at);
create index mic_invites_sender on public.room_mic_invites(invited_by,created_at);
create trigger live_invite_version after insert or update or delete on public.room_mic_invites for each row execute function private.live_version_bump();

create function private.live_restriction_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.live_account_versions(user_id) values(new.target_user_id) on conflict(user_id) do update set version=public.live_account_versions.version+1;
 if new.room_id is not null then insert into public.room_live_versions(room_id) values(new.room_id) on conflict(room_id) do update set version=public.room_live_versions.version+1;end if;
 return new;
end;$$;
revoke all on function private.live_restriction_changed() from public,anon,authenticated;
create trigger restriction_changed after insert or update on private.live_restrictions for each row execute function private.live_restriction_changed();

create function private.live_message_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid;r uuid;begin
 if tg_table_name='room_messages' then u:=new.user_id;r:=new.room_id;else u:=new.sender_id;end if;
 if private.live_restricted(u,'GLOBAL_ACCOUNT') or private.live_restricted(u,'GLOBAL_CHAT') or (r is not null and private.live_restricted(u,'ROOM_CHAT',r)) then raise exception 'Your chat access is temporarily restricted.' using errcode='42501';end if;
 if tg_table_name='room_messages' then
  if new.reply_to is not null and not exists(select 1 from public.room_messages where id=new.reply_to and room_id=r) then raise exception 'Reply must belong to this room';end if;
 end if;
 return new;
end;$$;
revoke all on function private.live_message_guard() from public,anon,authenticated;
create trigger live_room_chat_guard before insert or update on public.room_messages for each row execute function private.live_message_guard();
create trigger live_direct_chat_guard before insert or update on public.direct_messages for each row execute function private.live_message_guard();

alter function private.room_voice_state(uuid) rename to room_voice_state_before_live;
revoke all on function private.room_voice_state_before_live(uuid) from public,anon,authenticated;
create function private.room_voice_state(p_room uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();v jsonb;blocked boolean;muted boolean;begin
 v:=private.room_voice_state_before_live(p_room);
 blocked:=private.live_restricted(u,'GLOBAL_MIC') or private.live_restricted(u,'ROOM_MIC',p_room);
 muted:=blocked or private.live_restricted(u,'ROOM_MIC_MUTE',p_room);
 if private.live_restricted(u,'ROOM_ACCESS',p_room) then raise exception 'Room access is blocked';end if;
 return v||jsonb_build_object('canPublish',(v->>'canPublish')::boolean and not muted,'micMuted',(v->>'micMuted')::boolean or muted,'micRestricted',blocked,'moderationMuted',(v->>'moderationMuted')::boolean or muted,'chatRestricted',private.live_restricted(u,'GLOBAL_CHAT') or private.live_restricted(u,'ROOM_CHAT',p_room));
end;$$;
revoke all on function private.room_voice_state(uuid) from public,anon;
grant execute on function private.room_voice_state(uuid) to authenticated;
create or replace function public.room_voice_state(p_room uuid) returns jsonb language sql security invoker set search_path='' as $$select private.room_voice_state(p_room)$$;

alter function private.room_mic_action(uuid,text,jsonb) rename to room_mic_action_before_live;
revoke all on function private.room_mic_action_before_live(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();target uuid:=coalesce(nullif(p_payload->>'targetUserId','')::uuid,u);chosen integer;begin
 if (p_action in('request','accept') or p_action='self_mute' and not coalesce((p_payload->>'muted')::boolean,true)) and (private.live_restricted(target,'GLOBAL_MIC') or private.live_restricted(target,'ROOM_MIC',p_room) or private.live_restricted(target,'ROOM_MIC_MUTE',p_room)) then raise exception 'Microphone access is restricted';end if;
 if p_action='accept' then
  perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));perform private.assert_room_target(p_room,target);
  select n into chosen from public.rooms r cross join lateral generate_series(2,r.seat_count)n where r.id=p_room
  and not exists(select 1 from public.room_members where room_id=p_room and seat_number=n)
  and not exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=n and (locked or reserved_for is not null and reserved_for<>target))
  and not exists(select 1 from public.room_mic_invites where room_id=p_room and seat_number=n and status='pending' and expires_at>now())
  order by (n=(select preferred_seat from public.room_mic_requests where room_id=p_room and user_id=target and status='pending' limit 1)) desc nulls last,n limit 1;
  if chosen is null then raise exception 'No open microphone is available';end if;
  update public.room_mic_requests set preferred_seat=chosen where room_id=p_room and user_id=target and status='pending';
 end if;
 return private.room_mic_action_before_live(p_room,p_action,p_payload);
end;$$;
revoke all on function private.room_mic_action(uuid,text,jsonb) from public,anon;
grant execute on function private.room_mic_action(uuid,text,jsonb) to authenticated;
create or replace function public.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_mic_action(p_room,p_action,p_payload)$$;

alter function private.room_session(uuid,text,jsonb) rename to room_session_before_live;
revoke all on function private.room_session_before_live(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();result jsonb;deadline timestamptz;begin
 if p_action in('join','heartbeat') and private.live_restricted(u,'ROOM_ACCESS',p_room_id) then
  select expires_at into deadline from private.live_restrictions where target_user_id=u and room_id=p_room_id and scope='ROOM_ACCESS' and revoked_at is null and (expires_at is null or expires_at>now()) order by expires_at desc nulls first limit 1;
  return jsonb_build_object('ok',false,'code','blocked','expiresAt',deadline,'error',case when deadline is null then 'You cannot currently join this room.' else 'You cannot join this room until '||to_char(deadline at time zone 'UTC','DD Mon YYYY HH24:MI')||' UTC.' end);
 end if;
 result:=private.room_session_before_live(p_room_id,p_action,p_payload);
 if p_action='join' and (result->>'ok')::boolean then update public.room_members set room_role='cohost' where room_id=p_room_id and user_id=u and room_role not in('host','cohost','moderator') and exists(select 1 from private.room_admin_assignments where room_id=p_room_id and user_id=u);end if;
 return result;
end;$$;
revoke all on function private.room_session(uuid,text,jsonb) from public,anon;
grant execute on function private.room_session(uuid,text,jsonb) to authenticated;
create or replace function public.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_session(p_room_id,p_action,p_payload)$$;

create function private.live_moderation(p_room uuid,p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();target uuid;scope_name text;minutes integer;staff boolean;r private.live_restrictions%rowtype;rank integer;result jsonb;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid moderation request';end if;
 staff:=exists(select 1 from public.profiles where id=u and role::text in('owner','super_admin'));
 if p_action='search' then
  if not staff then raise exception 'Staff access required';end if;
  return coalesce((select jsonb_agg(to_jsonb(p)) from(select id,public_id::text,display_name,username,avatar_url,role from public.profiles where length(trim(p_payload->>'query'))>=2 and (display_name ilike '%'||left(p_payload->>'query',60)||'%' or username ilike '%'||left(p_payload->>'query',60)||'%' or public_id::text=p_payload->>'query') order by public_id limit 30)p),'[]'::jsonb);
 end if;
 if p_action in('note','notes') then
  if not staff then raise exception 'Staff access required';end if;
  target:=(p_payload->>'userId')::uuid;
  if p_action='note' then
   if length(trim(coalesce(p_payload->>'note',''))) not between 1 and 1000 then raise exception 'Write a note of 1–1000 characters';end if;
   insert into private.live_moderation_notes(target_user_id,moderator_id,room_id,body)values(target,u,p_room,trim(p_payload->>'note'));
   return '{"ok":true}'::jsonb;
  end if;
  return coalesce((select jsonb_agg(to_jsonb(x))from(select n.id,n.body,n.created_at,p.display_name as moderator_name from private.live_moderation_notes n join public.profiles p on p.id=n.moderator_id where target_user_id=target order by created_at desc limit 100)x),'[]'::jsonb);
 end if;
 if p_action='release_mic' then
  target:=(p_payload->>'userId')::uuid;perform private.assert_room_target(p_room,target);
  update private.live_restrictions set revoked_at=now(),revoked_by=u where target_user_id=target and room_id=p_room and scope='ROOM_MIC_MUTE' and revoked_at is null and (expires_at is null or expires_at>now()) and (staff or private.room_member_rank(p_room,moderator_id)<=private.room_member_rank(p_room,u));
  if exists(select 1 from private.live_restrictions where target_user_id=target and room_id=p_room and scope='ROOM_MIC_MUTE' and revoked_at is null and (expires_at is null or expires_at>now())) then raise exception 'A higher authority must release this restriction';end if;
  perform private.moderate_room_member_impl(p_room,target,'unmute',null,null);
  return '{"ok":true}'::jsonb;
 end if;
 if p_action='history' then
  if not staff and not exists(select 1 from public.rooms where id=p_room and created_by=u) then raise exception 'Host access required';end if;
  return coalesce((select jsonb_agg(to_jsonb(h)) from(select a.id,a.target_user_id,p.display_name as target_name,a.moderator_id,m.display_name as moderator_name,a.room_id,a.scope,a.reason,a.created_at,a.expires_at,a.revoked_at,
   (staff or not exists(select 1 from public.profiles issuer where issuer.id=a.moderator_id and issuer.role::text in('owner','super_admin'))) as can_revoke,
   case when a.revoked_at is not null then 'revoked' when a.expires_at<=now() then 'expired' else 'active' end as status
   from private.live_restrictions a join public.profiles p on p.id=a.target_user_id join public.profiles m on m.id=a.moderator_id
   where (p_room is not null and a.room_id=p_room or p_room is null and staff) and (nullif(p_payload->>'userId','') is null or a.target_user_id=(p_payload->>'userId')::uuid)
   order by a.created_at desc limit 100)h),'[]'::jsonb);
 end if;
 if p_action='revoke' then
  select * into r from private.live_restrictions where id=(p_payload->>'id')::uuid for update;
  if not found then raise exception 'Restriction unavailable';end if;
  if not staff and (r.room_id is null or not exists(select 1 from public.rooms where id=r.room_id and created_by=u) or exists(select 1 from public.profiles where id=r.moderator_id and role::text in('owner','super_admin'))) then raise exception 'Not permitted to revoke this restriction';end if;
  update private.live_restrictions set revoked_at=now(),revoked_by=u where id=r.id and revoked_at is null;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'restriction_revoked','user',r.target_user_id::text,jsonb_build_object('restrictionId',r.id));
  return '{"ok":true}'::jsonb;
 end if;
 if p_action<>'restrict' then raise exception 'Invalid moderation action';end if;
 target:=(p_payload->>'userId')::uuid;scope_name:=p_payload->>'scope';minutes:=nullif(p_payload->>'minutes','')::integer;
 if target is null or target=u then raise exception 'Choose another user';end if;
 perform 1 from public.profiles where id in(u,target) order by id for share;
 if exists(select 1 from public.profiles where id=target and role::text in('owner','super_admin')) then raise exception 'PROTECTED_ACCOUNT' using errcode='42501';end if;
 if scope_name not in('ROOM_CHAT','ROOM_MIC','ROOM_MIC_MUTE','ROOM_CHAT_MIC','ROOM_ACCESS','GLOBAL_CHAT','GLOBAL_MIC','GLOBAL_ACCOUNT') or scope_name is null then raise exception 'Invalid restriction scope';end if;
 if scope_name like 'GLOBAL_%' then if not staff or p_room is not null then raise exception 'Staff access required';end if;
 else
  if p_room is null then raise exception 'Choose a room';end if;
  if not staff then rank:=private.assert_room_target(p_room,target);end if;
 end if;
 if minutes is not null and minutes not in(5,30,1440,10080,43200) then raise exception 'Choose a supported duration';end if;
 if minutes is null and not staff and not exists(select 1 from public.rooms where id=p_room and created_by=u) then raise exception 'Only the host can apply permanent restrictions';end if;
 if length(coalesce(p_payload->>'reason',''))>500 then raise exception 'Reason is too long';end if;
 insert into private.live_restrictions(target_user_id,moderator_id,room_id,scope,reason,expires_at) values(target,u,p_room,scope_name,coalesce(p_payload->>'reason',''),case when minutes is null then null else now()+make_interval(mins=>minutes) end) returning * into r;
 if scope_name in('ROOM_ACCESS','GLOBAL_ACCOUNT') then delete from public.room_members where user_id=target and (scope_name='GLOBAL_ACCOUNT' or room_id=p_room);
 elsif scope_name in('ROOM_MIC','ROOM_CHAT_MIC','GLOBAL_MIC') then
  update public.room_members set seat_number=null,mic_muted=true,room_role=case when room_role in('host','cohost','moderator') then room_role else 'listener' end where user_id=target and (scope_name='GLOBAL_MIC' or room_id=p_room);
  update public.room_mic_requests set status='cancelled',decided_at=now(),decided_by=u where user_id=target and status='pending' and (scope_name='GLOBAL_MIC' or room_id=p_room);
 elsif scope_name='ROOM_MIC_MUTE' then update public.room_members set mic_muted=true where room_id=p_room and user_id=target;
 end if;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'live_restriction','user',target::text,jsonb_build_object('restrictionId',r.id,'scope',scope_name,'roomId',p_room,'expiresAt',r.expires_at));
 return jsonb_build_object('ok',true,'id',r.id);
end;$$;
revoke all on function private.live_moderation(uuid,text,jsonb) from public,anon;
grant execute on function private.live_moderation(uuid,text,jsonb) to authenticated;
create function public.live_moderation(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.live_moderation(p_room,p_action,p_payload)$$;
revoke all on function public.live_moderation(uuid,text,jsonb) from public,anon;
grant execute on function public.live_moderation(uuid,text,jsonb) to authenticated;

create function private.live_room(p_room uuid,p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();r public.rooms%rowtype;own_member public.room_members%rowtype;target uuid;seat integer;i public.room_mic_invites%rowtype;v jsonb;staff boolean;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>8192 then raise exception 'Invalid room action';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 select * into r from public.rooms where id=p_room;
 if not found then raise exception 'Room unavailable';end if;
 select * into own_member from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds';
 if not found or private.live_restricted(u,'ROOM_ACCESS',p_room) or exists(select 1 from public.room_bans where room_id=p_room and user_id=u and (expires_at is null or expires_at>now())) then raise exception 'Join this live room first';end if;
 staff:=exists(select 1 from public.profiles where id=u and role::text in('owner','super_admin'));
 if p_action='snapshot' then
  return jsonb_build_object('room',to_jsonb(r)-'password_hash','me',private.room_voice_state(p_room),'settings',(select to_jsonb(s) from public.room_live_settings s where room_id=p_room),
   'members',coalesce((select jsonb_agg(to_jsonb(x)) from(select m.user_id,m.room_role,m.seat_number,m.mic_muted,(private.live_restricted(m.user_id,'ROOM_MIC_MUTE',p_room) or private.live_restricted(m.user_id,'ROOM_MIC',p_room) or private.live_restricted(m.user_id,'GLOBAL_MIC') or exists(select 1 from private.room_mutes mu where mu.room_id=p_room and mu.user_id=m.user_id and (mu.expires_at is null or mu.expires_at>now()))) as moderation_muted,m.last_seen_at,
    jsonb_build_object('id',p.id,'display_name',p.display_name,'username',p.username,'avatar_url',p.avatar_url,'cover_url',p.cover_url,'bio',p.bio,'country_code',p.country_code,'public_id',p.public_id,'role',p.role,'verified',p.verified,'level',(select user_level from public.profile_levels where user_id=p.id),'gender',case when coalesce((to_jsonb(p)->>'show_gender')::boolean,false) and to_jsonb(p)->>'gender' in('woman','man','non_binary','self_described') then to_jsonb(p)->>'gender' else null end) as profiles
    from public.room_members m join public.profiles p on p.id=m.user_id where m.room_id=p_room and m.last_seen_at>now()-interval '90 seconds' and (not private.room_staff_hidden(p_room,m.user_id) or m.user_id=u or staff) order by m.joined_at limit 1000)x),'[]'::jsonb),
   'admins',coalesce((select jsonb_agg(jsonb_build_object('user_id',p.id,'room_role',case when p.id=r.created_by then 'host' else 'cohost' end,'seat_number',m.seat_number,'mic_muted',coalesce(m.mic_muted,true),'last_seen_at',m.last_seen_at,'profiles',jsonb_build_object('display_name',p.display_name,'public_id',p.public_id,'avatar_url',p.avatar_url,'role',p.role,'verified',p.verified))) from public.profiles p left join public.room_members m on m.room_id=p_room and m.user_id=p.id where p.id=r.created_by or exists(select 1 from private.room_admin_assignments a where a.room_id=p_room and a.user_id=p.id)),'[]'::jsonb),
   'seats',coalesce((select jsonb_agg(to_jsonb(s)) from public.room_seat_states s where room_id=p_room),'[]'::jsonb),
   'requests',coalesce((select jsonb_agg(to_jsonb(q)) from public.room_mic_requests q where room_id=p_room and status='pending' and (user_id=u or private.room_member_rank(p_room,u)>=2)),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(to_jsonb(iv)) from public.room_mic_invites iv where room_id=p_room and status='pending' and expires_at>now()),'[]'::jsonb));
 end if;
 if not r.is_live then raise exception 'Room has ended';end if;
 if p_action='end' then
  if r.created_by<>u then raise exception 'Only the host can end the room';end if;
  update public.rooms set is_live=false,updated_at=now() where id=p_room;delete from public.room_members where room_id=p_room;
  return '{"ok":true}'::jsonb;
 elsif p_action='settings' then
  if r.created_by<>u then raise exception 'Only the host can change room settings';end if;
  if p_payload ? 'name' and length(trim(p_payload->>'name')) not between 2 and 60 then raise exception 'Room name must contain 2–60 characters';end if;
  if p_payload ? 'background' and coalesce(p_payload->>'background','')<>'' and (p_payload->>'background' !~ '^https://[^/]+/storage/v1/object/public/room-backgrounds/' or p_payload->>'background' not like '%/'||u::text||'/'||p_room::text||'/%') then raise exception 'Choose an uploaded room background';end if;
  update public.rooms set background_url=case when p_payload ? 'background' then nullif(p_payload->>'background','') else background_url end,name=coalesce(nullif(trim(p_payload->>'name'),''),name),description=coalesce(left(p_payload->>'description',300),description),category=coalesce(left(p_payload->>'category',40),category),language_code=coalesce(left(p_payload->>'language',12),language_code),gifts_enabled=coalesce((p_payload->>'gifts')::boolean,gifts_enabled),games_enabled=coalesce((p_payload->>'games')::boolean,games_enabled),updated_at=now() where id=p_room;
  insert into public.room_live_settings(room_id) values(p_room) on conflict do nothing;
  update public.room_live_settings set announcement=coalesce(left(p_payload->>'announcement',500),announcement),allow_raise_hand=coalesce((p_payload->>'requests')::boolean,allow_raise_hand),free_mic_join=coalesce((p_payload->>'freeMic')::boolean,free_mic_join),allow_reactions=coalesce((p_payload->>'reactions')::boolean,allow_reactions),music_enabled=coalesce((p_payload->>'music')::boolean,music_enabled),chat_enabled=coalesce((p_payload->>'chat')::boolean,chat_enabled),updated_at=now() where room_id=p_room;
  return '{"ok":true}'::jsonb;
 elsif p_action='invite_mic' then
  target:=(p_payload->>'userId')::uuid;perform private.assert_room_target(p_room,target);
  if not exists(select 1 from public.room_members where room_id=p_room and user_id=target and seat_number is null and last_seen_at>now()-interval '90 seconds') then raise exception 'Choose a listener in this room';end if;
  if private.live_restricted(target,'GLOBAL_MIC') or private.live_restricted(target,'ROOM_MIC',p_room) or private.live_restricted(target,'ROOM_MIC_MUTE',p_room) then raise exception 'Microphone access is restricted';end if;
  seat:=(p_payload->>'seat')::int;
  if seat is null then select n into seat from generate_series(2,r.seat_count)n where not exists(select 1 from public.room_members where room_id=p_room and seat_number=n) and not exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=n and locked) and not exists(select 1 from public.room_mic_invites where room_id=p_room and seat_number=n and status='pending' and expires_at>now()) order by n limit 1;end if;
  if seat is null or seat<2 or seat>r.seat_count or exists(select 1 from public.room_members where room_id=p_room and seat_number=seat) or exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=seat and (locked or reserved_for is not null and reserved_for<>target)) then raise exception 'This seat is unavailable';end if;
  if exists(select 1 from public.room_mic_invites where room_id=p_room and (user_id=target or seat_number=seat) and status='pending' and expires_at>now()) then raise exception 'An invitation is already pending';end if;
  insert into public.room_mic_invites(room_id,user_id,invited_by,seat_number) values(p_room,target,u,seat);
  return '{"ok":true}'::jsonb;
 elsif p_action in('accept_invite','decline_invite','cancel_invite') then
  select * into i from public.room_mic_invites where id=(p_payload->>'id')::uuid and room_id=p_room and status='pending' and expires_at>now() for update;
  if not found then raise exception 'This invitation has expired';end if;
  if p_action='cancel_invite' then perform private.assert_room_target(p_room,i.user_id);
  elsif i.user_id<>u then raise exception 'This invitation belongs to another listener';end if;
  if p_action<>'accept_invite' then update public.room_mic_invites set status=case when p_action='cancel_invite' then 'cancelled' else 'declined' end where id=i.id;return '{"ok":true}'::jsonb;end if;
  seat:=i.seat_number;target:=u;
 elsif p_action='join_mic' then
  if not coalesce((select free_mic_join from public.room_live_settings where room_id=p_room),false) and private.room_member_rank(p_room,u)<2 then raise exception 'Request a microphone first';end if;
  seat:=(p_payload->>'seat')::int;target:=u;
 elsif p_action='move_mic' then
  target:=(p_payload->>'userId')::uuid;perform private.assert_room_target(p_room,target);seat:=(p_payload->>'seat')::int;
  if not exists(select 1 from public.room_members where room_id=p_room and user_id=target and seat_number is not null) then raise exception 'Invite this listener first';end if;
 else raise exception 'Unknown room action';end if;
 if private.live_restricted(target,'GLOBAL_MIC') or private.live_restricted(target,'ROOM_MIC',p_room) or private.live_restricted(target,'ROOM_MIC_MUTE',p_room) or exists(select 1 from private.room_mutes where room_id=p_room and user_id=target and (expires_at is null or expires_at>now())) then raise exception 'Microphone access is restricted';end if;
 if seat is null or seat<1 or (seat=1 and target<>r.created_by) or seat>r.seat_count or exists(select 1 from public.room_members where room_id=p_room and seat_number=seat and user_id<>target) or exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=seat and (locked or reserved_for is not null and reserved_for<>target)) or exists(select 1 from public.room_mic_invites where room_id=p_room and seat_number=seat and user_id<>target and status='pending' and expires_at>now()) then raise exception 'This seat is unavailable';end if;
 update public.room_members set seat_number=seat,mic_muted=true,room_role=case when room_role in('host','cohost','moderator') then room_role else 'speaker' end where room_id=p_room and user_id=target;
 if i.id is not null then update public.room_mic_invites set status='accepted' where id=i.id;end if;
 update public.room_mic_requests set status='accepted',decided_at=now(),decided_by=u where room_id=p_room and user_id=target and status='pending';
 return jsonb_build_object('ok',true,'seat',seat);
end;$$;
revoke all on function private.live_room(uuid,text,jsonb) from public,anon;
grant execute on function private.live_room(uuid,text,jsonb) to authenticated;
create function public.live_room(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.live_room(p_room,p_action,p_payload)$$;
revoke all on function public.live_room(uuid,text,jsonb) from public,anon;
grant execute on function public.live_room(uuid,text,jsonb) to authenticated;
do $$declare t text;begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then foreach t in array array['room_live_versions','live_account_versions','room_mic_invites'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t);end if;end loop;end if;end;$$;

create function private.protect_live_account() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;begin
 target:=case when tg_table_name='live_restrictions' then (to_jsonb(new)->>'target_user_id')::uuid else (to_jsonb(new)->>'user_id')::uuid end;
 if exists(select 1 from public.profiles where id=target and role::text in('owner','super_admin')) and (tg_table_name<>'account_controls' or to_jsonb(new)->>'status'<>'active') then raise exception 'PROTECTED_ACCOUNT' using errcode='42501';end if;
 return new;end;$$;
revoke all on function private.protect_live_account() from public,anon,authenticated;
create trigger live_protected_ban before insert or update on public.room_bans for each row execute function private.protect_live_account();
create trigger live_protected_mute before insert or update on private.room_mutes for each row execute function private.protect_live_account();
create trigger live_protected_restriction before insert or update on private.live_restrictions for each row execute function private.protect_live_account();
create trigger live_protected_account before insert or update on public.account_controls for each row execute function private.protect_live_account();
create function private.live_room_end_guard() returns trigger language plpgsql security definer set search_path='' as $$begin
 if old.is_live and not new.is_live and auth.uid() is not null and auth.uid()<>old.created_by then raise exception 'Only the host can end the room' using errcode='42501';end if;return new;end;$$;
revoke all on function private.live_room_end_guard() from public,anon,authenticated;
create trigger live_host_only_end before update on public.rooms for each row execute function private.live_room_end_guard();

-- Prevent an older client from allocating a seat reserved by an unexpired invitation.
create function private.live_seat_guard() returns trigger language plpgsql security definer set search_path='' as $$begin
 if new.seat_number is not null and new.seat_number is distinct from old.seat_number and exists(select 1 from public.room_mic_invites where room_id=new.room_id and seat_number=new.seat_number and user_id<>new.user_id and status='pending' and expires_at>now()) then raise exception 'This seat has a pending invitation';end if;
 if new.seat_number is not null and (private.live_restricted(new.user_id,'GLOBAL_MIC') or private.live_restricted(new.user_id,'ROOM_MIC',new.room_id)) then raise exception 'Microphone access is restricted';end if;
 return new;end;$$;
revoke all on function private.live_seat_guard() from public,anon,authenticated;
create trigger live_seat_restriction before insert or update on public.room_members for each row execute function private.live_seat_guard();

create table private.live_moderation_notes(id uuid primary key default gen_random_uuid(),target_user_id uuid not null references public.profiles(id) on delete cascade,moderator_id uuid not null references public.profiles(id),room_id uuid references public.rooms(id) on delete set null,body text not null check(length(body) between 1 and 1000),created_at timestamptz not null default now());
alter table private.live_moderation_notes enable row level security;
revoke all on private.live_moderation_notes from public,anon,authenticated;
create index live_notes_target on private.live_moderation_notes(target_user_id,created_at desc);
create index live_notes_moderator on private.live_moderation_notes(moderator_id);
create index live_notes_room on private.live_moderation_notes(room_id);

create table public.room_reaction_pulses(room_id uuid primary key references public.rooms(id) on delete cascade,actor_id uuid not null references public.profiles(id) on delete cascade,amount integer not null check(amount between 1 and 20),updated_at timestamptz not null default clock_timestamp());
alter table public.room_reaction_pulses enable row level security;
revoke all on public.room_reaction_pulses from public,anon,authenticated;
grant select on public.room_reaction_pulses to authenticated;
create policy room_pulse_member on public.room_reaction_pulses for select to authenticated using(private.can_access_room(room_id));
create index room_pulse_actor on public.room_reaction_pulses(actor_id);
create function public.room_reaction_burst(p_room uuid,p_count integer,p_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();l private.room_heart_limits%rowtype;n integer;stamp timestamptz:=clock_timestamp();code text:='ok';begin
 if p_count is null or p_count not between 1 and 20 or p_key is null then raise exception 'Invalid heart burst';end if;
 perform private.room_voice_state(p_room);
 if private.room_staff_hidden(p_room,u) then raise exception 'Become visible before reacting';end if;
 if exists(select 1 from public.room_live_settings where room_id=p_room and not allow_reactions) then raise exception 'Reactions are paused by the host';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text||u::text,73));
 insert into private.room_heart_limits(room_id,user_id)values(p_room,u)on conflict do nothing;
 select * into l from private.room_heart_limits where room_id=p_room and user_id=u for update;
 if p_key=any(l.request_keys) then code:='duplicate';else
  if l.day_start<>(stamp at time zone 'utc')::date then l.day_count:=0;l.day_start:=(stamp at time zone 'utc')::date;end if;
  if l.minute_start<stamp-interval '1 minute' then l.minute_start:=stamp;l.minute_count:=0;end if;
  n:=greatest(0,least(p_count,500-l.day_count,240-l.minute_count));
  if n=0 then code:='daily_limit';else
   update private.room_heart_limits set day_start=l.day_start,day_count=l.day_count+n,minute_start=l.minute_start,minute_count=l.minute_count+n,last_at=stamp,last_key=p_key,request_keys=(array_prepend(p_key,l.request_keys))[1:512] where room_id=p_room and user_id=u;
   insert into private.room_heart_totals(room_id,total)values(p_room,n)on conflict(room_id)do update set total=private.room_heart_totals.total+n;
   insert into public.room_reaction_pulses(room_id,actor_id,amount)values(p_room,u,n)on conflict(room_id)do update set actor_id=u,amount=n,updated_at=stamp;
  end if;
 end if;
 return jsonb_build_object('code',code,'total',coalesce((select total from private.room_heart_totals where room_id=p_room),0));end;$$;
revoke all on function public.room_reaction_burst(uuid,integer,uuid) from public,anon;
grant execute on function public.room_reaction_burst(uuid,integer,uuid) to authenticated;

alter table private.room_notices drop constraint room_notices_kind_check;
alter table private.room_notices add constraint room_notices_kind_check check(kind in('joined','left','joined_mic','left_mic','seat_moved','admin_added','admin_removed','followed_host'));
create or replace function private.record_room_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare k text;n text;r uuid;u uuid;begin
 r:=coalesce(new.room_id,old.room_id);u:=coalesce(new.user_id,old.user_id);
 if tg_op='INSERT' then k:='joined';elsif tg_op='DELETE' then k:='left';
 elsif (old.room_role in('cohost','moderator')) is distinct from (new.room_role in('cohost','moderator')) then k:=case when new.room_role in('cohost','moderator') then 'admin_added' else 'admin_removed' end;
 elsif old.seat_number is distinct from new.seat_number then k:=case when new.seat_number is null then 'left_mic' when old.seat_number is null then 'joined_mic' else 'seat_moved' end;
 else return coalesce(new,old);end if;
 if not exists(select 1 from public.rooms where id=r) then return coalesce(new,old);end if;
 select display_name into n from public.profiles where id=u;
 insert into private.room_notices(room_id,user_id,kind,display_name)values(r,u,k,coalesce(n,'Member'));
 delete from private.room_notices where room_id=r and id in(select id from private.room_notices where room_id=r order by created_at desc,id desc offset 100);
 return coalesce(new,old);end;$$;
create function private.live_follow_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.room_notices(room_id,user_id,kind,display_name)
 select r.id,new.follower_id,'followed_host',p.display_name from public.rooms r join public.room_members m on m.room_id=r.id and m.user_id=new.follower_id and m.last_seen_at>now()-interval '90 seconds' join public.profiles p on p.id=new.follower_id where r.created_by=new.following_id and r.is_live
 and not exists(select 1 from private.room_notices n where n.room_id=r.id and n.user_id=new.follower_id and n.kind='followed_host' and n.created_at>now()-interval '1 day');
 return new;end;$$;
revoke all on function private.live_follow_notice() from public,anon,authenticated;
create trigger live_follow_notice after insert on public.follows for each row execute function private.live_follow_notice();
drop trigger room_notice on public.room_members;
create trigger room_notice after insert or update of room_role,seat_number or delete on public.room_members for each row execute function private.record_room_notice();

do $$begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then alter publication supabase_realtime add table public.room_reaction_pulses;end if;end;$$;
alter function private.room_admin(uuid,uuid,boolean) rename to room_admin_before_live;
revoke all on function private.room_admin_before_live(uuid,uuid,boolean) from public,anon,authenticated;
create function private.room_admin(p_room uuid,p_target uuid,p_enabled boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;begin
 if not p_enabled and exists(select 1 from private.room_admin_assignments where room_id=p_room and user_id=p_target) and not exists(select 1 from public.room_members where room_id=p_room and user_id=p_target and last_seen_at>now()-interval '90 seconds') then
  if private.assert_room_target(p_room,p_target)<3 then raise exception 'Only the host can manage room admins';end if;
  update public.room_members set room_role=case when seat_number is null then 'listener' else 'speaker' end where room_id=p_room and user_id=p_target;
  insert into private.room_notices(room_id,user_id,kind,display_name)select p_room,p_target,'admin_removed',display_name from public.profiles where id=p_target;
  result:='{"ok":true}'::jsonb;
 else result:=private.room_admin_before_live(p_room,p_target,p_enabled);end if;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata)values(auth.uid(),case when p_enabled then 'room_admin_added' else 'room_admin_removed' end,'user',p_target::text,jsonb_build_object('roomId',p_room));
 insert into public.room_live_versions(room_id)values(p_room)on conflict(room_id)do update set version=public.room_live_versions.version+1;
 if p_enabled then insert into private.room_admin_assignments(room_id,user_id,assigned_by)values(p_room,p_target,auth.uid())on conflict(room_id,user_id)do update set assigned_by=auth.uid();else delete from private.room_admin_assignments where room_id=p_room and user_id=p_target;end if;
 return result;end;$$;
revoke all on function private.room_admin(uuid,uuid,boolean) from public,anon;
grant execute on function private.room_admin(uuid,uuid,boolean) to authenticated;
create or replace function public.room_admin(p_room uuid,p_target uuid,p_enabled boolean) returns jsonb language sql security invoker set search_path='' as $$select private.room_admin(p_room,p_target,p_enabled)$$;

create function private.live_account_allowed() returns boolean language sql stable security definer set search_path='' as $$select not private.live_restricted(auth.uid(),'GLOBAL_ACCOUNT')$$;
revoke all on function private.live_account_allowed() from public,anon;
grant execute on function private.live_account_allowed() to authenticated;
do $$declare t text;begin foreach t in array array['rooms','room_members','room_messages','direct_messages','friendships','follows','moments','moment_comments','moment_likes','room_mic_requests','room_music_queue'] loop
 execute format('create policy active_live_account on public.%I as restrictive for all to authenticated using(private.live_account_allowed()) with check(private.live_account_allowed())',t);end loop;end;$$;
-- Durable invalidation of already-issued RTC privileges. The service worker uses
-- short provider rules; database authorization remains authoritative at renewal.
create table private.room_audio_jobs (
 room_id uuid not null references public.rooms(id) on delete cascade,user_id uuid not null references public.profiles(id) on delete cascade,
 actor_id uuid,version bigint not null default 1,applied_version bigint not null default 0,
 leased_until timestamptz,join_rule bigint,publish_rule bigint,updated_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
alter table private.room_audio_jobs enable row level security;
revoke all on private.room_audio_jobs from public,anon,authenticated;
create index audio_jobs_pending on private.room_audio_jobs(updated_at) where version>applied_version;
create index audio_jobs_user on private.room_audio_jobs(user_id);
create function private.queue_room_audio() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid;u uuid;begin
 if tg_table_name='live_restrictions' then
  u:=new.target_user_id;
  if new.scope in('GLOBAL_CHAT','ROOM_CHAT') then return new;end if;
  if new.room_id is null then
   insert into private.room_audio_jobs(room_id,user_id,actor_id) select m.room_id,u,auth.uid() from public.room_members m where m.user_id=u
   on conflict(room_id,user_id) do update set version=private.room_audio_jobs.version+1,actor_id=auth.uid(),updated_at=now();
   update private.room_audio_jobs set version=version+1,actor_id=auth.uid(),updated_at=now() where user_id=u;
   return new;
  end if;r:=new.room_id;
 else
  r:=coalesce(new.room_id,old.room_id);u:=coalesce(new.user_id,old.user_id);
  if tg_op='UPDATE' and new.seat_number is not distinct from old.seat_number and new.mic_muted=old.mic_muted and new.room_role=old.room_role then return new;end if;
 end if;
 if exists(select 1 from public.rooms where id=r) then insert into private.room_audio_jobs(room_id,user_id,actor_id) values(r,u,auth.uid()) on conflict(room_id,user_id)do update set version=private.room_audio_jobs.version+1,actor_id=auth.uid(),updated_at=now();end if;
 return coalesce(new,old);end;$$;
revoke all on function private.queue_room_audio() from public,anon,authenticated;
create trigger live_audio_members after insert or update or delete on public.room_members for each row execute function private.queue_room_audio();
create trigger live_audio_restrictions after insert or update on private.live_restrictions for each row execute function private.queue_room_audio();

alter table private.room_audio_jobs add column lease_token uuid,add column desired_join boolean,add column desired_publish boolean;
create function private.room_audio_desired(p_room uuid,p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('block_join',
 not r.is_live or m.user_id is null or private.live_restricted(p.id,'GLOBAL_ACCOUNT') or private.live_restricted(p.id,'ROOM_ACCESS',r.id) or
 (p.role not in('owner','super_admin') and exists(select 1 from public.room_bans b where b.room_id=r.id and b.user_id=p.id and (b.expires_at is null or b.expires_at>now()))),
 'block_publish',coalesce(m.seat_number is null or m.mic_muted or private.room_staff_hidden(r.id,p.id) or private.live_restricted(p.id,'GLOBAL_MIC') or private.live_restricted(p.id,'ROOM_MIC',r.id) or private.live_restricted(p.id,'ROOM_MIC_MUTE',r.id) or
 (p.role not in('owner','super_admin') and (exists(select 1 from private.room_mutes mu where mu.room_id=r.id and mu.user_id=p.id and (mu.expires_at is null or mu.expires_at>now())) or
 exists(select 1 from public.room_seat_states st where st.room_id=r.id and st.seat_number=m.seat_number and st.muted_by_host) or
 (r.created_by<>p.id and exists(select 1 from public.room_live_settings ls where ls.room_id=r.id and ls.mute_all)))),true))
 from public.rooms r join public.profiles p on p.id=p_user left join public.room_members m on m.room_id=r.id and m.user_id=p.id and m.last_seen_at>now()-interval '90 seconds' where r.id=p_room;
$$;
revoke all on function private.room_audio_desired(uuid,uuid) from public,anon,authenticated;
-- Seat gates, legacy moderation APIs and room end must invalidate issued tokens too.
create function private.queue_room_audio_gate() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid;begin
 if tg_table_name='rooms' then r:=coalesce(new.id,old.id);if tg_op='UPDATE' and new.is_live=old.is_live then return new;end if;
 else r:=coalesce(new.room_id,old.room_id);end if;
 insert into private.room_audio_jobs(room_id,user_id,actor_id) select r,m.user_id,auth.uid() from public.room_members m where m.room_id=r
 on conflict(room_id,user_id) do update set version=private.room_audio_jobs.version+1,actor_id=auth.uid(),updated_at=now();
 return coalesce(new,old);end;$$;
revoke all on function private.queue_room_audio_gate() from public,anon,authenticated;
create trigger live_audio_seats after insert or update or delete on public.room_seat_states for each row execute function private.queue_room_audio_gate();
create trigger live_audio_settings after insert or update or delete on public.room_live_settings for each row execute function private.queue_room_audio_gate();
create trigger live_audio_mutes after insert or update or delete on private.room_mutes for each row execute function private.queue_room_audio_gate();
create trigger live_audio_bans after insert or update or delete on public.room_bans for each row execute function private.queue_room_audio_gate();
create trigger live_audio_end after update on public.rooms for each row execute function private.queue_room_audio_gate();
create function public.claim_room_audio_jobs(p_actor uuid default null,p_user uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;begin
 -- Re-evaluate time-based restrictions, so expiry does not require a database write.
 update private.room_audio_jobs j set version=j.version+1,updated_at=now()
 where j.version=j.applied_version and (p_actor is null or j.actor_id=p_actor or j.user_id=p_actor) and (p_user is null or j.user_id=p_user)
 and (j.desired_join is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_join')::boolean
 or j.desired_publish is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_publish')::boolean);
 with picked as(select j.room_id,j.user_id from private.room_audio_jobs j where j.version>j.applied_version and (j.leased_until is null or j.leased_until<now()) and (p_actor is null or j.actor_id=p_actor or j.user_id=p_actor) and (p_user is null or j.user_id=p_user) order by j.updated_at limit 5 for update skip locked),
 claimed as(update private.room_audio_jobs j set leased_until=now()+interval '120 seconds',lease_token=gen_random_uuid(),
 desired_join=(private.room_audio_desired(j.room_id,j.user_id)->>'block_join')::boolean,
 desired_publish=(private.room_audio_desired(j.room_id,j.user_id)->>'block_publish')::boolean
 from picked p where j.room_id=p.room_id and j.user_id=p.user_id returning j.*)
 select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('uid',p.public_id,'block_join',c.desired_join,'block_publish',c.desired_publish)),'[]'::jsonb) into result from claimed c join public.profiles p on p.id=c.user_id;
 return result;end;$$;
create function public.finish_room_audio_job(p_room uuid,p_user uuid,p_version bigint,p_lease uuid,p_join_rule bigint,p_publish_rule bigint,p_success boolean,p_checkpoint boolean default false) returns void language plpgsql security definer set search_path='' as $$
begin
 update private.room_audio_jobs set join_rule=p_join_rule,publish_rule=p_publish_rule,
 applied_version=case when p_success then greatest(applied_version,p_version) else applied_version end,
 leased_until=case when p_checkpoint then now()+interval '120 seconds' when p_success then null else now()+interval '5 seconds' end,
 lease_token=case when p_checkpoint then lease_token else null end
 where room_id=p_room and user_id=p_user and lease_token=p_lease and leased_until>now();
 if not found then raise exception 'RTC job lease expired';end if;
end;$$;
create function public.pending_room_audio_jobs(p_actor uuid default null,p_user uuid default null) returns bigint language sql stable security definer set search_path='' as $$
 select count(*) from private.room_audio_jobs j where (p_actor is null or j.actor_id=p_actor or j.user_id=p_actor) and (p_user is null or j.user_id=p_user)
 and (j.version>j.applied_version or j.desired_join is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_join')::boolean or j.desired_publish is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_publish')::boolean);
$$;
revoke all on function public.claim_room_audio_jobs(uuid,uuid),public.finish_room_audio_job(uuid,uuid,bigint,uuid,bigint,bigint,boolean,boolean),public.pending_room_audio_jobs(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_room_audio_jobs(uuid,uuid),public.finish_room_audio_job(uuid,uuid,bigint,uuid,bigint,bigint,boolean,boolean),public.pending_room_audio_jobs(uuid,uuid) to service_role;

commit;
