-- Snugglee Milestone 2.3 - messaging, translation-ready inbox, host controls and room interaction foundation.

alter table public.direct_messages add column if not exists reply_to uuid references public.direct_messages(id) on delete set null;
alter table public.direct_messages add column if not exists media_mime_type text;
alter table public.direct_messages add column if not exists media_name text;
alter table public.direct_messages add column if not exists media_size_bytes bigint check (media_size_bytes is null or media_size_bytes >= 0);
alter table public.direct_messages add column if not exists original_language_code text;
alter table public.direct_messages add column if not exists edited_at timestamptz;
alter table public.direct_messages add column if not exists deleted_at timestamptz;

alter table public.conversations add column if not exists direct_key text;
create unique index if not exists conversations_direct_key_uidx on public.conversations(direct_key) where direct_key is not null;

alter table public.user_preferences add column if not exists auto_translate_direct_messages boolean not null default false;
alter table public.user_preferences add column if not exists smart_reply_enabled boolean not null default true;
alter table public.user_preferences add column if not exists media_autoplay boolean not null default false;

create table if not exists public.direct_message_reactions (
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 12),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.message_translations (
  message_id uuid not null references public.direct_messages(id) on delete cascade,
  language_code text not null,
  translated_body text not null,
  provider text not null default 'server',
  created_at timestamptz not null default now(),
  primary key (message_id, language_code)
);

create table if not exists public.room_live_settings (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  is_locked boolean not null default false,
  allow_raise_hand boolean not null default true,
  allow_reactions boolean not null default true,
  chat_enabled boolean not null default true,
  slow_mode_seconds smallint not null default 0 check (slow_mode_seconds between 0 and 300),
  music_enabled boolean not null default true,
  music_volume smallint not null default 70 check (music_volume between 0 and 100),
  mute_all boolean not null default false,
  announcement text check (announcement is null or char_length(announcement) <= 500),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.room_seat_states (
  room_id uuid not null references public.rooms(id) on delete cascade,
  seat_number smallint not null check (seat_number between 1 and 20),
  locked boolean not null default false,
  muted_by_host boolean not null default false,
  reserved_for uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (room_id, seat_number)
);

create table if not exists public.room_music_queue (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  artist text check (artist is null or char_length(artist) <= 120),
  storage_path text,
  source_url text,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  sort_order integer not null default 0,
  status text not null default 'queued' check (status in ('queued','playing','paused','played','removed')),
  created_at timestamptz not null default now(),
  check (storage_path is not null or source_url is not null)
);
create index if not exists room_music_queue_room_idx on public.room_music_queue(room_id, status, sort_order, created_at);

create table if not exists public.room_reactions (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 12),
  created_at timestamptz not null default now()
);
create index if not exists room_reactions_room_created_idx on public.room_reactions(room_id, created_at desc);

create table if not exists public.content_moderation_flags (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('direct_message','room_message','moment','profile')),
  source_id text not null,
  user_id uuid references public.profiles(id) on delete set null,
  category text not null,
  confidence numeric(5,4) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  provider text not null default 'rules',
  status text not null default 'open' check (status in ('open','reviewing','cleared','actioned')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists content_moderation_flags_status_idx on public.content_moderation_flags(status, created_at desc);

alter table public.direct_message_reactions enable row level security;
alter table public.message_translations enable row level security;
alter table public.room_live_settings enable row level security;
alter table public.room_seat_states enable row level security;
alter table public.room_music_queue enable row level security;
alter table public.room_reactions enable row level security;
alter table public.content_moderation_flags enable row level security;

create or replace function private.can_manage_room(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.rooms r where r.id=p_room_id and r.created_by=(select auth.uid()))
  or exists(select 1 from public.room_members rm where rm.room_id=p_room_id and rm.user_id=(select auth.uid()) and rm.room_role in ('host','cohost'))
  or private.is_privileged_admin();
$$;
revoke all on function private.can_manage_room(uuid) from public,anon;
grant execute on function private.can_manage_room(uuid) to authenticated;

create or replace function private.can_access_room(p_room_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.rooms r where r.id=p_room_id and r.created_by=(select auth.uid()))
  or exists(select 1 from public.room_members rm where rm.room_id=p_room_id and rm.user_id=(select auth.uid()))
  or private.is_privileged_admin();
$$;
revoke all on function private.can_access_room(uuid) from public,anon;
grant execute on function private.can_access_room(uuid) to authenticated;

create policy "dm reactions member read" on public.direct_message_reactions for select to authenticated using (
  exists(select 1 from public.direct_messages dm where dm.id=message_id and private.is_conversation_member(dm.conversation_id))
);
create policy "dm reactions own insert" on public.direct_message_reactions for insert to authenticated with check (
  user_id=(select auth.uid()) and exists(select 1 from public.direct_messages dm where dm.id=message_id and private.is_conversation_member(dm.conversation_id))
);
create policy "dm reactions own delete" on public.direct_message_reactions for delete to authenticated using (user_id=(select auth.uid()));

create policy "message translations member read" on public.message_translations for select to authenticated using (
  exists(select 1 from public.direct_messages dm where dm.id=message_id and private.is_conversation_member(dm.conversation_id))
);

create policy "room live settings readable" on public.room_live_settings for select to authenticated using (true);
create policy "room live settings manager insert" on public.room_live_settings for insert to authenticated with check (private.can_manage_room(room_id));
create policy "room live settings manager update" on public.room_live_settings for update to authenticated using (private.can_manage_room(room_id)) with check (private.can_manage_room(room_id));

create policy "room seat states readable" on public.room_seat_states for select to authenticated using (true);
create policy "room seat states manager insert" on public.room_seat_states for insert to authenticated with check (private.can_manage_room(room_id));
create policy "room seat states manager update" on public.room_seat_states for update to authenticated using (private.can_manage_room(room_id)) with check (private.can_manage_room(room_id));
create policy "room seat states manager delete" on public.room_seat_states for delete to authenticated using (private.can_manage_room(room_id));

create policy "room music member read" on public.room_music_queue for select to authenticated using (private.can_access_room(room_id));
create policy "room music manager insert" on public.room_music_queue for insert to authenticated with check (requested_by=(select auth.uid()) and private.can_manage_room(room_id));
create policy "room music manager update" on public.room_music_queue for update to authenticated using (private.can_manage_room(room_id)) with check (private.can_manage_room(room_id));
create policy "room music manager delete" on public.room_music_queue for delete to authenticated using (private.can_manage_room(room_id));

create policy "room reactions member read" on public.room_reactions for select to authenticated using (private.can_access_room(room_id));
create policy "room reactions own insert" on public.room_reactions for insert to authenticated with check (user_id=(select auth.uid()) and private.can_access_room(room_id));

create policy "moderation flags privileged read" on public.content_moderation_flags for select to authenticated using (private.is_privileged_admin() or user_id=(select auth.uid()));

create policy "conversation member updates self" on public.conversation_members for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create or replace function public.get_or_create_direct_conversation(p_peer_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_me uuid := (select auth.uid());
  v_key text;
  v_id uuid;
begin
  if v_me is null then raise exception 'not authenticated'; end if;
  if p_peer_id is null or p_peer_id=v_me then raise exception 'invalid peer'; end if;
  if not exists(select 1 from public.profiles where id=p_peer_id) then raise exception 'peer not found'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=v_me and b.blocked_id=p_peer_id) or (b.blocker_id=p_peer_id and b.blocked_id=v_me)) then
    raise exception 'conversation unavailable';
  end if;
  v_key := least(v_me::text,p_peer_id::text) || ':' || greatest(v_me::text,p_peer_id::text);
  select id into v_id from public.conversations where kind='direct' and direct_key=v_key limit 1;
  if v_id is null then
    insert into public.conversations(kind,direct_key) values ('direct',v_key) returning id into v_id;
    insert into public.conversation_members(conversation_id,user_id) values (v_id,v_me),(v_id,p_peer_id) on conflict do nothing;
  end if;
  return v_id;
end;$$;
revoke all on function public.get_or_create_direct_conversation(uuid) from public,anon;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;

create or replace function public.ensure_room_live_settings()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.room_live_settings(room_id,updated_by) values(new.id,new.created_by) on conflict do nothing;
  return new;
end;$$;
revoke all on function public.ensure_room_live_settings() from public,anon,authenticated;
drop trigger if exists trg_ensure_room_live_settings on public.rooms;
create trigger trg_ensure_room_live_settings after insert on public.rooms for each row execute function public.ensure_room_live_settings();
insert into public.room_live_settings(room_id,updated_by)
select id,created_by from public.rooms on conflict do nothing;

-- Private message media. Paths are <user_uuid>/<conversation_uuid>/<filename>.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('message-media','message-media',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/ogg'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('room-music','room-music',false,52428800,array['audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/ogg'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy "message media upload own folder" on storage.objects for insert to authenticated with check (
  bucket_id='message-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
);
create policy "message media read conversation" on storage.objects for select to authenticated using (
  bucket_id='message-media' and (
    (storage.foldername(name))[1]=(select auth.uid()::text)
    or exists(select 1 from public.direct_messages dm where dm.media_url=storage.objects.name and private.is_conversation_member(dm.conversation_id))
  )
);
create policy "message media delete own folder" on storage.objects for delete to authenticated using (
  bucket_id='message-media' and (storage.foldername(name))[1]=(select auth.uid()::text)
);

create policy "room music upload own folder" on storage.objects for insert to authenticated with check (
  bucket_id='room-music' and (storage.foldername(name))[1]=(select auth.uid()::text)
);
create policy "room music read own folder" on storage.objects for select to authenticated using (
  bucket_id='room-music' and (storage.foldername(name))[1]=(select auth.uid()::text)
);
create policy "room music delete own folder" on storage.objects for delete to authenticated using (
  bucket_id='room-music' and (storage.foldername(name))[1]=(select auth.uid()::text)
);
