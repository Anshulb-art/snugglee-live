-- Snugglee Milestone 2.3 - room moderation, activity counters, notifications and private Moments media.

create table if not exists public.room_bans (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  blocked_by uuid not null references public.profiles(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 500),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (room_id,user_id)
);
create index if not exists room_bans_expiry_idx on public.room_bans(room_id,expires_at);
alter table public.room_bans enable row level security;

create or replace function private.can_moderate_room(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select private.is_privileged_admin()
  or exists(select 1 from public.rooms r where r.id=p_room_id and r.created_by=(select auth.uid()))
  or exists(select 1 from public.room_members rm where rm.room_id=p_room_id and rm.user_id=(select auth.uid()) and rm.room_role in ('host','cohost','moderator'));
$$;
revoke all on function private.can_moderate_room(uuid) from public,anon;
grant execute on function private.can_moderate_room(uuid) to authenticated;

create policy "room bans own or moderator read" on public.room_bans for select to authenticated using (
  user_id=(select auth.uid()) or private.can_moderate_room(room_id)
);

create or replace function public.moderate_room_member(
  p_room_id uuid,
  p_target_id uuid,
  p_action text,
  p_minutes integer default null,
  p_reason text default null
) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_room_role text;
  v_target_role public.platform_role;
  v_actor_role public.platform_role;
  v_expires timestamptz;
begin
  if v_actor is null then raise exception 'not authenticated'; end if;
  if p_target_id=v_actor then raise exception 'cannot moderate yourself'; end if;
  if not private.can_moderate_room(p_room_id) then raise exception 'not allowed'; end if;

  select role into v_actor_role from public.profiles where id=v_actor;
  select role into v_target_role from public.profiles where id=p_target_id;
  select room_role into v_actor_room_role from public.room_members where room_id=p_room_id and user_id=v_actor;

  if v_target_role='owner' and v_actor_role<>'owner' then raise exception 'owner account is protected'; end if;
  if v_actor_role not in ('owner','super_admin','admin') and v_actor_room_role='moderator' and p_action in ('room_block','room_unblock') then
    raise exception 'room moderators cannot block users';
  end if;
  if p_action not in ('mute','unmute','kick','room_block','room_unblock') then raise exception 'invalid moderation action'; end if;

  if p_action='mute' then
    update public.room_members set mic_muted=true where room_id=p_room_id and user_id=p_target_id;
  elsif p_action='unmute' then
    update public.room_members set mic_muted=false where room_id=p_room_id and user_id=p_target_id;
  elsif p_action='kick' then
    delete from public.room_members where room_id=p_room_id and user_id=p_target_id;
  elsif p_action='room_block' then
    v_expires := case when p_minutes is null or p_minutes<=0 then null else now()+make_interval(mins=>p_minutes) end;
    insert into public.room_bans(room_id,user_id,blocked_by,reason,expires_at)
    values(p_room_id,p_target_id,v_actor,p_reason,v_expires)
    on conflict(room_id,user_id) do update set blocked_by=excluded.blocked_by,reason=excluded.reason,expires_at=excluded.expires_at,created_at=now();
    delete from public.room_members where room_id=p_room_id and user_id=p_target_id;
  elsif p_action='room_unblock' then
    delete from public.room_bans where room_id=p_room_id and user_id=p_target_id;
  end if;

  insert into public.room_moderation_actions(room_id,actor_id,target_id,action,reason,expires_at)
  values(p_room_id,v_actor,p_target_id,p_action,p_reason,v_expires);
end;$$;
revoke all on function public.moderate_room_member(uuid,uuid,text,integer,text) from public,anon;
grant execute on function public.moderate_room_member(uuid,uuid,text,integer,text) to authenticated;

-- Replace room-join policy so locked/private/banned users cannot bypass the UI.
drop policy if exists "join unlocked room as self" on public.room_members;
create policy "join unlocked room as self" on public.room_members for insert to authenticated with check (
  user_id=(select auth.uid()) and (
    private.is_privileged_admin()
    or exists(select 1 from public.rooms r where r.id=room_members.room_id and r.created_by=(select auth.uid()))
    or (
      exists(select 1 from public.rooms r left join public.room_live_settings s on s.room_id=r.id
        where r.id=room_members.room_id and r.is_private=false and coalesce(s.is_locked,false)=false)
      and not exists(select 1 from public.room_bans b where b.room_id=room_members.room_id and b.user_id=(select auth.uid()) and (b.expires_at is null or b.expires_at>now()))
    )
  )
);

-- Activity counters are server-maintained; clients only read them.
create or replace function public.snugglee_activity_counter()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_table_name='direct_messages' then
    update public.user_activity_stats set direct_messages_sent=direct_messages_sent+1,updated_at=now() where user_id=new.sender_id;
  elsif tg_table_name='room_messages' then
    update public.user_activity_stats set room_messages_sent=room_messages_sent+1,updated_at=now() where user_id=new.user_id;
  elsif tg_table_name='rooms' then
    update public.user_activity_stats set rooms_hosted=rooms_hosted+1,updated_at=now() where user_id=new.created_by;
  elsif tg_table_name='room_members' then
    update public.user_activity_stats set rooms_joined=rooms_joined+1,updated_at=now() where user_id=new.user_id;
  end if;
  return new;
end;$$;
revoke all on function public.snugglee_activity_counter() from public,anon,authenticated;

drop trigger if exists trg_activity_direct_message on public.direct_messages;
create trigger trg_activity_direct_message after insert on public.direct_messages for each row execute function public.snugglee_activity_counter();
drop trigger if exists trg_activity_room_message on public.room_messages;
create trigger trg_activity_room_message after insert on public.room_messages for each row execute function public.snugglee_activity_counter();
drop trigger if exists trg_activity_room_created on public.rooms;
create trigger trg_activity_room_created after insert on public.rooms for each row execute function public.snugglee_activity_counter();
drop trigger if exists trg_activity_room_joined on public.room_members;
create trigger trg_activity_room_joined after insert on public.room_members for each row execute function public.snugglee_activity_counter();

-- Lightweight in-app notifications for DMs and follows. Device push delivery is handled by a server worker later.
create or replace function public.notify_direct_message()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.notifications(user_id,type,title,body,data)
  select cm.user_id,'direct_message','New message',
    case when new.message_type='text' then left(coalesce(new.body,'Message'),140) else initcap(new.message_type)||' attachment' end,
    jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id,'sender_id',new.sender_id)
  from public.conversation_members cm
  where cm.conversation_id=new.conversation_id and cm.user_id<>new.sender_id;
  return new;
end;$$;
revoke all on function public.notify_direct_message() from public,anon,authenticated;
drop trigger if exists trg_notify_direct_message on public.direct_messages;
create trigger trg_notify_direct_message after insert on public.direct_messages for each row execute function public.notify_direct_message();

create or replace function public.notify_follow()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.notifications(user_id,type,title,body,data)
  values(new.following_id,'follow','New follower','Someone followed your Snugglee profile',jsonb_build_object('follower_id',new.follower_id));
  return new;
end;$$;
revoke all on function public.notify_follow() from public,anon,authenticated;
drop trigger if exists trg_notify_follow on public.follows;
create trigger trg_notify_follow after insert on public.follows for each row execute function public.notify_follow();

-- Private object storage for Moments. Public Moments are readable through RLS while private media stays protected.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('moment-media','moment-media',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "moment media own upload" on storage.objects;
create policy "moment media own upload" on storage.objects for insert to authenticated with check (
  bucket_id='moment-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
);
drop policy if exists "moment media permitted read" on storage.objects;
create policy "moment media permitted read" on storage.objects for select to authenticated using (
  bucket_id='moment-media' and (
    (storage.foldername(name))[1]=(select auth.uid()::text)
    or exists(select 1 from public.moments m where m.media_url=storage.objects.name and m.visibility='public')
  )
);
drop policy if exists "moment media own delete" on storage.objects;
create policy "moment media own delete" on storage.objects for delete to authenticated using (
  bucket_id='moment-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
);

-- Explicit grants for 2.3 tables; RLS remains the security boundary.
grant select,insert,delete on public.direct_message_reactions to authenticated;
grant select on public.message_translations to authenticated;
grant select,insert,update on public.room_live_settings to authenticated;
grant select,insert,update,delete on public.room_seat_states to authenticated;
grant select,insert,update,delete on public.room_music_queue to authenticated;
grant select,insert on public.room_reactions to authenticated;
grant select on public.content_moderation_flags to authenticated;
grant select on public.room_bans to authenticated;
