-- Snugglee Milestone 2.3: SOW completeness layer
-- Adds social graph, safety/reporting, notifications, events, referrals,
-- user analytics, real messaging schema, room moderation history,
-- verification requests and configurable monetization metadata.

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows(following_id, created_at desc);

create table if not exists public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','removed')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (user_a, user_b),
  check (user_a <> user_b),
  check (user_a::text < user_b::text)
);
create index if not exists friendships_status_idx on public.friendships(status, created_at desc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.rooms(id) on delete set null,
  category text not null check (category in ('harassment','hate','sexual','spam','impersonation','privacy','scam','other')),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists user_reports_reported_idx on public.user_reports(reported_user_id, created_at desc);
create index if not exists user_reports_status_idx on public.user_reports(status, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);

create table if not exists public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android','ios','web')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists device_push_tokens_user_idx on public.device_push_tokens(user_id, active);

create table if not exists public.scheduled_events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid references public.rooms(id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  starts_at timestamptz not null,
  ends_at timestamptz,
  country_code text check (country_code is null or char_length(country_code)=2),
  language_code text not null default 'en',
  category text,
  promoted boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled','live','ended','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists scheduled_events_starts_idx on public.scheduled_events(starts_at, status);

create table if not exists public.event_reminders (
  event_id uuid not null references public.scheduled_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.referral_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (char_length(code) between 4 and 20),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid references public.profiles(id) on delete set null,
  code text not null,
  status text not null default 'invited' check (status in ('invited','joined','qualified','rewarded','invalid')),
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  rewarded_at timestamptz
);
create index if not exists referrals_inviter_idx on public.referrals(inviter_id, created_at desc);

create table if not exists public.user_activity_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  room_seconds bigint not null default 0 check (room_seconds >= 0),
  rooms_joined bigint not null default 0 check (rooms_joined >= 0),
  rooms_hosted bigint not null default 0 check (rooms_hosted >= 0),
  room_messages_sent bigint not null default 0 check (room_messages_sent >= 0),
  direct_messages_sent bigint not null default 0 check (direct_messages_sent >= 0),
  gifts_sent_count bigint not null default 0 check (gifts_sent_count >= 0),
  gifts_sent_value bigint not null default 0 check (gifts_sent_value >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  reply_to uuid references public.room_messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists room_messages_room_created_idx on public.room_messages(room_id, created_at desc);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'direct' check (kind in ('direct','group')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  muted boolean not null default false,
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id, joined_at desc);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_type text not null default 'text' check (message_type in ('text','image','video','audio','gift','system')),
  body text check (body is null or char_length(body) <= 4000),
  media_url text,
  gift_id uuid references public.gift_catalog(id) on delete set null,
  created_at timestamptz not null default now(),
  check (body is not null or media_url is not null or gift_id is not null or message_type='system')
);
create index if not exists direct_messages_conversation_created_idx on public.direct_messages(conversation_id, created_at desc);

create table if not exists public.room_moderation_actions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('mute','unmute','kick','room_block','room_unblock','seat_lock','seat_unlock')),
  reason text check (reason is null or char_length(reason) <= 500),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists room_moderation_actions_room_idx on public.room_moderation_actions(room_id, created_at desc);
create index if not exists room_moderation_actions_target_idx on public.room_moderation_actions(target_id, created_at desc);

create table if not exists public.verification_requests (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started','pending','approved','rejected','needs_info')),
  requested_at timestamptz,
  reviewed_at timestamptz,
  public_note text check (public_note is null or char_length(public_note) <= 300),
  updated_at timestamptz not null default now()
);

create table if not exists public.coin_packages (
  sku text primary key,
  base_coins bigint not null check (base_coins > 0),
  bonus_coins bigint not null default 0 check (bonus_coins >= 0),
  ios_product_id text,
  android_product_id text,
  first_recharge_bonus jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0
);

alter table public.user_preferences add column if not exists translate_room_messages boolean not null default false;
alter table public.user_preferences add column if not exists translation_language_code text not null default 'en';
alter table public.user_preferences add column if not exists profile_visibility text not null default 'everyone' check (profile_visibility in ('everyone','followers','friends'));
alter table public.user_preferences add column if not exists allow_follows_from text not null default 'everyone' check (allow_follows_from in ('everyone','friends_of_friends','nobody'));

alter table public.follows enable row level security;
alter table public.friendships enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.device_push_tokens enable row level security;
alter table public.scheduled_events enable row level security;
alter table public.event_reminders enable row level security;
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
alter table public.user_activity_stats enable row level security;
alter table public.room_messages enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.direct_messages enable row level security;
alter table public.room_moderation_actions enable row level security;
alter table public.verification_requests enable row level security;
alter table public.coin_packages enable row level security;

-- Social graph
create policy "follows readable" on public.follows for select to authenticated using (true);
create policy "follows own insert" on public.follows for insert to authenticated with check (follower_id=(select auth.uid()));
create policy "follows own delete" on public.follows for delete to authenticated using (follower_id=(select auth.uid()));

create policy "friendships member read" on public.friendships for select to authenticated using (user_a=(select auth.uid()) or user_b=(select auth.uid()));
create policy "friendships own insert" on public.friendships for insert to authenticated with check (requested_by=(select auth.uid()) and (user_a=(select auth.uid()) or user_b=(select auth.uid())));
create policy "friendships member update" on public.friendships for update to authenticated using (user_a=(select auth.uid()) or user_b=(select auth.uid())) with check (user_a=(select auth.uid()) or user_b=(select auth.uid()));

create policy "blocks own read" on public.user_blocks for select to authenticated using (blocker_id=(select auth.uid()));
create policy "blocks own insert" on public.user_blocks for insert to authenticated with check (blocker_id=(select auth.uid()));
create policy "blocks own delete" on public.user_blocks for delete to authenticated using (blocker_id=(select auth.uid()));

create policy "reports own read" on public.user_reports for select to authenticated using (reporter_id=(select auth.uid()));
create policy "reports own insert" on public.user_reports for insert to authenticated with check (reporter_id=(select auth.uid()));

-- Notifications / push tokens
create policy "notifications own read" on public.notifications for select to authenticated using (user_id=(select auth.uid()));
create policy "notifications own update" on public.notifications for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "push tokens own read" on public.device_push_tokens for select to authenticated using (user_id=(select auth.uid()));
create policy "push tokens own insert" on public.device_push_tokens for insert to authenticated with check (user_id=(select auth.uid()));
create policy "push tokens own update" on public.device_push_tokens for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "push tokens own delete" on public.device_push_tokens for delete to authenticated using (user_id=(select auth.uid()));

-- Events
create policy "events readable" on public.scheduled_events for select to authenticated using (true);
create policy "events host insert" on public.scheduled_events for insert to authenticated with check (host_id=(select auth.uid()));
create policy "events host update" on public.scheduled_events for update to authenticated using (host_id=(select auth.uid())) with check (host_id=(select auth.uid()));
create policy "events host delete" on public.scheduled_events for delete to authenticated using (host_id=(select auth.uid()));
create policy "event reminders own read" on public.event_reminders for select to authenticated using (user_id=(select auth.uid()));
create policy "event reminders own insert" on public.event_reminders for insert to authenticated with check (user_id=(select auth.uid()));
create policy "event reminders own delete" on public.event_reminders for delete to authenticated using (user_id=(select auth.uid()));

-- Referrals
create policy "referral code own read" on public.referral_codes for select to authenticated using (user_id=(select auth.uid()));
create policy "referral code own insert" on public.referral_codes for insert to authenticated with check (user_id=(select auth.uid()));
create policy "referrals own read" on public.referrals for select to authenticated using (inviter_id=(select auth.uid()) or invitee_id=(select auth.uid()));
create policy "referrals inviter insert" on public.referrals for insert to authenticated with check (inviter_id=(select auth.uid()));

-- Analytics
create policy "activity stats own read" on public.user_activity_stats for select to authenticated using (user_id=(select auth.uid()));

-- Room chat
create policy "room messages member read" on public.room_messages for select to authenticated using (
  exists (select 1 from public.room_members rm where rm.room_id=room_messages.room_id and rm.user_id=(select auth.uid()))
  or exists (select 1 from public.rooms r where r.id=room_messages.room_id and r.created_by=(select auth.uid()))
);
create policy "room messages own insert" on public.room_messages for insert to authenticated with check (
  user_id=(select auth.uid()) and (
    exists (select 1 from public.room_members rm where rm.room_id=room_messages.room_id and rm.user_id=(select auth.uid()))
    or exists (select 1 from public.rooms r where r.id=room_messages.room_id and r.created_by=(select auth.uid()))
  )
);

-- Direct messaging. Use a private helper to avoid recursive RLS on conversation_members.
create schema if not exists private;
create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id=p_conversation_id and cm.user_id=(select auth.uid())
  );
$$;
revoke all on function private.is_conversation_member(uuid) from public,anon;
grant execute on function private.is_conversation_member(uuid) to authenticated;

create policy "conversations member read" on public.conversations for select to authenticated using (private.is_conversation_member(id));
create policy "conversation members member read" on public.conversation_members for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "direct messages member read" on public.direct_messages for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "direct messages member insert" on public.direct_messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id)
);

-- Moderation / verification
create policy "moderation involved read" on public.room_moderation_actions for select to authenticated using (actor_id=(select auth.uid()) or target_id=(select auth.uid()));
create policy "verification own read" on public.verification_requests for select to authenticated using (user_id=(select auth.uid()));
create policy "verification own insert" on public.verification_requests for insert to authenticated with check (user_id=(select auth.uid()));
create policy "verification own update" on public.verification_requests for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and status in ('not_started','pending'));

create policy "coin packages readable" on public.coin_packages for select to authenticated using (active=true);

-- Keep social counts synced to actual follows/friends.
create or replace function public.sync_follow_stats()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    update public.profile_social_stats set following_count=following_count+1,updated_at=now() where user_id=new.follower_id;
    update public.profile_social_stats set followers_count=followers_count+1,updated_at=now() where user_id=new.following_id;
    return new;
  elsif tg_op='DELETE' then
    update public.profile_social_stats set following_count=greatest(0,following_count-1),updated_at=now() where user_id=old.follower_id;
    update public.profile_social_stats set followers_count=greatest(0,followers_count-1),updated_at=now() where user_id=old.following_id;
    return old;
  end if;
  return null;
end;$$;
revoke all on function public.sync_follow_stats() from public,anon,authenticated;
drop trigger if exists trg_sync_follow_stats on public.follows;
create trigger trg_sync_follow_stats after insert or delete on public.follows for each row execute function public.sync_follow_stats();

create or replace function public.sync_friend_stats()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and old.status is distinct from new.status then
    if new.status='accepted' then
      update public.profile_social_stats set friends_count=friends_count+1,updated_at=now() where user_id in (new.user_a,new.user_b);
    elsif old.status='accepted' and new.status<>'accepted' then
      update public.profile_social_stats set friends_count=greatest(0,friends_count-1),updated_at=now() where user_id in (new.user_a,new.user_b);
    end if;
  end if;
  return new;
end;$$;
revoke all on function public.sync_friend_stats() from public,anon,authenticated;
drop trigger if exists trg_sync_friend_stats on public.friendships;
create trigger trg_sync_friend_stats after update on public.friendships for each row execute function public.sync_friend_stats();

create or replace function public.ensure_sow_identity_rows()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.user_activity_stats(user_id) values (new.id) on conflict do nothing;
  insert into public.verification_requests(user_id) values (new.id) on conflict do nothing;
  insert into public.referral_codes(user_id,code)
    values (new.id, 'SN' || new.public_id::text)
    on conflict do nothing;
  return new;
end;$$;
revoke all on function public.ensure_sow_identity_rows() from public,anon,authenticated;
drop trigger if exists trg_profile_sow_identity on public.profiles;
create trigger trg_profile_sow_identity after insert on public.profiles for each row execute function public.ensure_sow_identity_rows();

insert into public.user_activity_stats(user_id) select id from public.profiles on conflict do nothing;
insert into public.verification_requests(user_id) select id from public.profiles on conflict do nothing;
insert into public.referral_codes(user_id,code) select id, 'SN' || public_id::text from public.profiles on conflict do nothing;

-- The SOW coin quantities are preserved as configurable package metadata.
-- Store-localized prices must come from Apple/Google billing in production.
insert into public.coin_packages(sku,base_coins,bonus_coins,sort_order) values
 ('coins_99',99,0,10),
 ('coins_499',499,50,20),
 ('coins_999',999,99,30),
 ('coins_1999',1999,199,40),
 ('coins_4999',4999,499,50),
 ('coins_9999',9999,999,60),
 ('coins_19999',19999,1999,70),
 ('coins_49999',49999,4999,80),
 ('coins_99999',99999,9999,90)
on conflict (sku) do update set base_coins=excluded.base_coins,bonus_coins=excluded.bonus_coins,sort_order=excluded.sort_order,active=true;
