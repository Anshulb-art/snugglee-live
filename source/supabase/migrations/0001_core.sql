-- Snugglee core schema (starter migration)
-- Run in a fresh Supabase project. Review all RLS before production.

create extension if not exists pgcrypto;

create type public.app_role as enum ('user','host','room_mod','platform_mod','admin','super_admin','owner');
create type public.room_visibility as enum ('public','private','friends');
create type public.ledger_kind as enum ('purchase','gift_send','gift_receive','admin_grant','refund','bonus','system');

-- Public Snugglee IDs: 1000 Owner, 1001 Super Admin, 1002-99999 reserved for official/staff, 100000+ normal users.
create sequence if not exists public.snugglee_user_id_seq start with 100000 increment by 1;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  public_id bigint unique not null default nextval('public.snugglee_user_id_seq'),
  username text unique not null,
  display_name text not null,
  avatar_url text,
  bio text default '',
  role public.app_role not null default 'user',
  level int not null default 1 check(level between 1 and 999),
  vip_tier int not null default 0 check(vip_tier between 0 and 99),
  is_verified boolean not null default false,
  is_protected boolean not null default false,
  unlimited_system_spend boolean not null default false,
  constraint protected_public_ids check (
    (role='owner' and public_id=1000) or
    (role='super_admin' and public_id=1001) or
    (role not in ('owner','super_admin') and public_id not in (1000,1001))
  ),
  constraint public_id_floor check (public_id >= 1000),
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  topic text default '',
  language text default 'en',
  visibility public.room_visibility not null default 'public',
  seat_count int not null default 8 check(seat_count between 4 and 20),
  is_live boolean not null default true,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table public.room_members (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  room_role text not null default 'audience' check(room_role in ('audience','speaker','host','moderator')),
  server_muted boolean not null default false,
  banned boolean not null default false,
  primary key(room_id,user_id)
);

create table public.room_seats (
  room_id uuid references public.rooms(id) on delete cascade,
  seat_index int not null,
  user_id uuid references public.profiles(id) on delete set null,
  locked boolean not null default false,
  muted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(room_id,seat_index)
);

create table public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  paid_coins bigint not null default 0 check(paid_coins >= 0),
  bonus_coins bigint not null default 0 check(bonus_coins >= 0),
  earned_points bigint not null default 0 check(earned_points >= 0),
  updated_at timestamptz not null default now()
);

create table public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind public.ledger_kind not null,
  coin_delta bigint not null,
  monetary_value_eur numeric(12,2) not null default 0,
  reference_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.cosmetics (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  type text not null check(type in ('avatar_frame','entrance','chat_bubble','nameplate','mic_effect','room_theme','badge')),
  rarity text not null default 'common',
  coin_price bigint not null default 0,
  asset_url text not null,
  preview_url text,
  animation_format text check(animation_format in ('lottie','rive','svga','video','static')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.user_cosmetics (
  user_id uuid references public.profiles(id) on delete cascade,
  cosmetic_id uuid references public.cosmetics(id) on delete cascade,
  expires_at timestamptz,
  equipped boolean not null default false,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(user_id,cosmetic_id)
);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  coin_price bigint not null check(coin_price >= 0),
  animation_url text,
  rarity text not null default 'common',
  active boolean not null default true
);

create table public.gift_transactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete set null,
  gift_id uuid not null references public.gifts(id),
  sender_id uuid not null references public.profiles(id),
  recipient_id uuid not null references public.profiles(id),
  quantity int not null default 1 check(quantity between 1 and 999),
  charged_coins bigint not null default 0,
  spend_class text not null check(spend_class in ('user_paid_or_bonus','system_non_withdrawable')),
  created_at timestamptz not null default now()
);

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  game_key text not null,
  state jsonb not null default '{}'::jsonb,
  status text not null default 'lobby' check(status in ('lobby','running','finished','cancelled')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  check(blocker_id <> blocked_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  target_user_id uuid references public.profiles(id),
  room_id uuid references public.rooms(id),
  reason text not null,
  details text,
  status text not null default 'open' check(status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table public.moderation_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  target_user_id uuid references public.profiles(id),
  room_id uuid references public.rooms(id),
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Basic RLS
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_seats enable row level security;
alter table public.room_messages enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.user_cosmetics enable row level security;
alter table public.gift_transactions enable row level security;
alter table public.game_sessions enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_audit enable row level security;

create policy "profiles readable" on public.profiles for select using (true);
create policy "user updates own public profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "rooms readable" on public.rooms for select using (visibility='public' or owner_id=auth.uid());
create policy "messages readable in public rooms" on public.room_messages for select using (exists(select 1 from public.rooms r where r.id=room_id and r.visibility='public'));
create policy "messages insert own" on public.room_messages for insert with check (sender_id=auth.uid());
create policy "wallet own read" on public.wallets for select using (user_id=auth.uid());
create policy "ledger own read" on public.wallet_ledger for select using (user_id=auth.uid());
create policy "cosmetics own read" on public.user_cosmetics for select using (user_id=auth.uid());
create policy "blocks own manage" on public.blocks for all using (blocker_id=auth.uid()) with check (blocker_id=auth.uid());
create policy "reports insert own" on public.reports for insert with check (reporter_id=auth.uid());

-- SECURITY NOTE:
-- Wallet mutation, owner/admin actions, room kicks/bans, VIP grants and gift charging
-- must happen through trusted server/Edge Functions using service credentials.
-- Never expose service-role keys to the mobile app.


-- Owner/Super Admin reservation notes:
-- Create the two privileged auth users first, then assign public_id 1000 / 1001 and roles
-- from trusted server/admin tooling. Never let the mobile client promote roles or assign reserved IDs.

-- Commercial UI/content systems added in milestone 1.6
create table if not exists public.app_banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null default 'home_top',
  title text not null,
  eyebrow text default '',
  action_label text,
  action_type text,
  action_value text,
  gradient_start text default '#6D28D9',
  gradient_end text default '#DB2777',
  starts_at timestamptz,
  ends_at timestamptz,
  priority int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.coin_packages (
  id uuid primary key default gen_random_uuid(),
  store_product_id text unique not null,
  paid_coins bigint not null check(paid_coins > 0),
  bonus_coins bigint not null default 0 check(bonus_coins >= 0),
  display_price text not null,
  first_recharge_eligible boolean not null default false,
  active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.legal_documents (
  key text not null,
  version text not null,
  title text not null,
  body text not null,
  effective_at timestamptz not null,
  active boolean not null default true,
  primary key(key, version)
);

create table if not exists public.legal_acceptances (
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_key text not null,
  document_version text not null,
  accepted_at timestamptz not null default now(),
  primary key(user_id, document_key, document_version)
);

alter table public.app_banners enable row level security;
alter table public.coin_packages enable row level security;
alter table public.legal_documents enable row level security;
alter table public.legal_acceptances enable row level security;

create policy "active banners readable" on public.app_banners for select using (active=true);
create policy "active coin packages readable" on public.coin_packages for select using (active=true);
create policy "active legal docs readable" on public.legal_documents for select using (active=true);
create policy "own legal acceptances readable" on public.legal_acceptances for select using (user_id=auth.uid());
create policy "own legal acceptances insert" on public.legal_acceptances for insert with check (user_id=auth.uid());

-- Banner, price-package and legal-document writes belong to trusted admin/server tooling.
