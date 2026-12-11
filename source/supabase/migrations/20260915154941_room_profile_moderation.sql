-- Snugglee 3.8.8: room hierarchy, durable timed moderation, atomic mic controls.
begin;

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

commit;
