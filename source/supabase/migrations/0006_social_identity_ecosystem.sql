-- Snugglee Milestone 2.2: social identity ecosystem
-- Moments, badges, gifts, Top Gifters, VIP, Aristocracy, achievements, crystal center.

create table if not exists public.profile_social_stats (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  followers_count bigint not null default 0 check (followers_count >= 0),
  following_count bigint not null default 0 check (following_count >= 0),
  friends_count bigint not null default 0 check (friends_count >= 0),
  visitors_count bigint not null default 0 check (visitors_count >= 0),
  moments_count bigint not null default 0 check (moments_count >= 0),
  gifts_received_count bigint not null default 0 check (gifts_received_count >= 0),
  gift_value_received bigint not null default 0 check (gift_value_received >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  media_url text,
  media_type text check (media_type is null or media_type in ('image','video')),
  visibility text not null default 'public' check (visibility in ('public','friends','private')),
  likes_count bigint not null default 0 check (likes_count >= 0),
  comments_count bigint not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (body is not null or media_url is not null),
  check (body is null or char_length(body) <= 1200)
);
create index if not exists moments_user_created_idx on public.moments(user_id, created_at desc);

create table if not exists public.moment_likes (
  moment_id uuid not null references public.moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (moment_id, user_id)
);

create table if not exists public.moment_comments (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists moment_comments_moment_created_idx on public.moment_comments(moment_id, created_at);

create table if not exists public.badge_catalog (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  description text,
  rarity public.rarity_tier not null default 'common',
  artwork_key text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_id uuid not null references public.badge_catalog(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  source text not null default 'achievement',
  equipped boolean not null default false,
  primary key (user_id, badge_id)
);
create index if not exists user_badges_user_idx on public.user_badges(user_id, acquired_at desc);

create table if not exists public.gift_catalog (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  artwork_key text not null,
  rarity public.rarity_tier not null default 'common',
  coin_price bigint not null check (coin_price >= 0),
  diamond_yield bigint not null default 0 check (diamond_yield >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.gift_receipts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references public.profiles(id) on delete set null,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  gift_id uuid not null references public.gift_catalog(id),
  quantity integer not null default 1 check (quantity > 0),
  coin_value bigint not null check (coin_value >= 0),
  room_id uuid references public.rooms(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists gift_receipts_recipient_created_idx on public.gift_receipts(recipient_id, created_at desc);
create index if not exists gift_receipts_sender_recipient_idx on public.gift_receipts(sender_id, recipient_id);

create table if not exists public.vip_tiers (
  tier smallint primary key check (tier between 1 and 8),
  name text not null,
  required_points bigint not null check (required_points >= 0),
  accent text not null,
  benefit_summary text not null
);

create table if not exists public.vip_memberships (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tier smallint references public.vip_tiers(tier),
  lifetime_points bigint not null default 0 check (lifetime_points >= 0),
  expires_at timestamptz,
  status_source text not null default 'earned',
  updated_at timestamptz not null default now()
);

create table if not exists public.aristocracy_tiers (
  tier smallint primary key check (tier between 1 and 8),
  name text not null unique,
  required_points bigint not null check (required_points >= 0),
  accent text not null,
  privilege_summary text not null
);

create table if not exists public.aristocracy_status (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tier smallint references public.aristocracy_tiers(tier),
  lifetime_points bigint not null default 0 check (lifetime_points >= 0),
  status_source text not null default 'earned',
  updated_at timestamptz not null default now()
);

create table if not exists public.achievement_catalog (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  description text not null,
  category text not null,
  points integer not null default 0 check (points >= 0),
  artwork_key text not null,
  active boolean not null default true
);

create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievement_catalog(id) on delete cascade,
  progress integer not null default 0 check (progress >= 0),
  unlocked_at timestamptz,
  primary key (user_id, achievement_id)
);

create table if not exists public.crystal_shop_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category text not null,
  description text not null,
  artwork_key text not null,
  crystal_price bigint not null check (crystal_price >= 0),
  duration_days smallint,
  active boolean not null default true,
  sort_order integer not null default 0
);

alter table public.profile_social_stats enable row level security;
alter table public.moments enable row level security;
alter table public.moment_likes enable row level security;
alter table public.moment_comments enable row level security;
alter table public.badge_catalog enable row level security;
alter table public.user_badges enable row level security;
alter table public.gift_catalog enable row level security;
alter table public.gift_receipts enable row level security;
alter table public.vip_tiers enable row level security;
alter table public.vip_memberships enable row level security;
alter table public.aristocracy_tiers enable row level security;
alter table public.aristocracy_status enable row level security;
alter table public.achievement_catalog enable row level security;
alter table public.user_achievements enable row level security;
alter table public.crystal_shop_items enable row level security;

-- Public identity data is visible to signed-in members.
drop policy if exists "social stats readable" on public.profile_social_stats;
create policy "social stats readable" on public.profile_social_stats for select to authenticated using (true);

drop policy if exists "moments readable" on public.moments;
create policy "moments readable" on public.moments for select to authenticated using (visibility='public' or user_id=auth.uid());
drop policy if exists "moments own insert" on public.moments;
create policy "moments own insert" on public.moments for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "moments own update" on public.moments;
create policy "moments own update" on public.moments for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "moments own delete" on public.moments;
create policy "moments own delete" on public.moments for delete to authenticated using (user_id=auth.uid());

drop policy if exists "moment likes readable" on public.moment_likes;
create policy "moment likes readable" on public.moment_likes for select to authenticated using (true);
drop policy if exists "moment likes own insert" on public.moment_likes;
create policy "moment likes own insert" on public.moment_likes for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "moment likes own delete" on public.moment_likes;
create policy "moment likes own delete" on public.moment_likes for delete to authenticated using (user_id=auth.uid());

drop policy if exists "moment comments readable" on public.moment_comments;
create policy "moment comments readable" on public.moment_comments for select to authenticated using (true);
drop policy if exists "moment comments own insert" on public.moment_comments;
create policy "moment comments own insert" on public.moment_comments for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "moment comments own delete" on public.moment_comments;
create policy "moment comments own delete" on public.moment_comments for delete to authenticated using (user_id=auth.uid());

drop policy if exists "badge catalog readable" on public.badge_catalog;
create policy "badge catalog readable" on public.badge_catalog for select to authenticated using (active);
drop policy if exists "user badges readable" on public.user_badges;
create policy "user badges readable" on public.user_badges for select to authenticated using (true);
drop policy if exists "user badge equip own" on public.user_badges;
create policy "user badge equip own" on public.user_badges for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

drop policy if exists "gift catalog readable" on public.gift_catalog;
create policy "gift catalog readable" on public.gift_catalog for select to authenticated using (active);
drop policy if exists "gift receipts readable" on public.gift_receipts;
create policy "gift receipts readable" on public.gift_receipts for select to authenticated using (
  sender_id=auth.uid() or recipient_id=auth.uid() or exists (
    select 1 from public.user_preferences p where p.user_id=recipient_id and p.show_gift_activity=true
  )
);

drop policy if exists "vip tiers readable" on public.vip_tiers;
create policy "vip tiers readable" on public.vip_tiers for select to authenticated using (true);
drop policy if exists "vip status readable" on public.vip_memberships;
create policy "vip status readable" on public.vip_memberships for select to authenticated using (true);
drop policy if exists "aristocracy tiers readable" on public.aristocracy_tiers;
create policy "aristocracy tiers readable" on public.aristocracy_tiers for select to authenticated using (true);
drop policy if exists "aristocracy status readable" on public.aristocracy_status;
create policy "aristocracy status readable" on public.aristocracy_status for select to authenticated using (true);
drop policy if exists "achievement catalog readable" on public.achievement_catalog;
create policy "achievement catalog readable" on public.achievement_catalog for select to authenticated using (active);
drop policy if exists "user achievements readable" on public.user_achievements;
create policy "user achievements readable" on public.user_achievements for select to authenticated using (true);
drop policy if exists "crystal shop readable" on public.crystal_shop_items;
create policy "crystal shop readable" on public.crystal_shop_items for select to authenticated using (active);

grant select on public.profile_social_stats, public.badge_catalog, public.user_badges, public.gift_catalog, public.gift_receipts,
  public.vip_tiers, public.vip_memberships, public.aristocracy_tiers, public.aristocracy_status,
  public.achievement_catalog, public.user_achievements, public.crystal_shop_items to authenticated;
grant select, insert, update, delete on public.moments, public.moment_likes, public.moment_comments to authenticated;

-- Catalog seed: intentionally original Snugglee naming/artwork keys.
insert into public.badge_catalog(sku,name,description,rarity,artwork_key) values
  ('snugglee_founder','Founder','Founding platform identity badge.','royal','founder'),
  ('snugglee_verified','Verified','Verified Snugglee identity.','epic','verified'),
  ('room_star','Room Star','Recognized for standout room hosting.','rare','champion'),
  ('generous_heart','Generous Heart','Recognized for gifting and supporting creators.','epic','gifter'),
  ('social_spark','Social Spark','Recognized for community participation.','rare','spark')
on conflict (sku) do update set name=excluded.name, description=excluded.description, rarity=excluded.rarity, artwork_key=excluded.artwork_key, active=true;

insert into public.gift_catalog(sku,name,artwork_key,rarity,coin_price,diamond_yield) values
  ('velvet_rose','Velvet Rose','rose','common',9,3),
  ('heartlight','Heartlight','heart','rare',49,18),
  ('sovereign_crown','Sovereign Crown','crown','epic',199,75),
  ('night_gt','Night GT','car','legendary',699,265),
  ('astral_orbit','Astral Orbit','galaxy','royal',1299,495),
  ('moonlit_estate','Moonlit Estate','castle','mythic',2499,960)
on conflict (sku) do update set name=excluded.name, artwork_key=excluded.artwork_key, rarity=excluded.rarity, coin_price=excluded.coin_price, diamond_yield=excluded.diamond_yield, active=true;

insert into public.vip_tiers(tier,name,required_points,accent,benefit_summary) values
  (1,'VIP I',1000,'#B9A978','VIP badge · priority profile styling'),
  (2,'VIP II',5000,'#C4B27C','Exclusive chat accent · extra crystal rewards'),
  (3,'VIP III',15000,'#D0B980','Profile frame access · room spotlight'),
  (4,'VIP IV',40000,'#D9BF84','Entrance effect access · expanded cosmetics'),
  (5,'VIP V',100000,'#E2C88F','Premium name treatment · enhanced room identity'),
  (6,'VIP VI',250000,'#E9D09B','Royal cosmetics access · priority support'),
  (7,'VIP VII',600000,'#EFD8AC','Signature entrance · advanced profile aura'),
  (8,'VIP VIII',1500000,'#F5E2BC','Top VIP identity · premium cosmetic collection')
on conflict (tier) do update set name=excluded.name, required_points=excluded.required_points, accent=excluded.accent, benefit_summary=excluded.benefit_summary;

insert into public.aristocracy_tiers(tier,name,required_points,accent,privilege_summary) values
  (1,'Patron',10000,'#8F7C65','Prestige crest · supporter identity'),
  (2,'Noble',30000,'#9C856B','Noble frame · room badge'),
  (3,'Baron',80000,'#A88D70','Enhanced entrance · priority seat styling'),
  (4,'Count',200000,'#B59776','Prestige nameplate · room aura'),
  (5,'Marquis',500000,'#C3A27E','Royal chat treatment · profile crest'),
  (6,'Duke',1200000,'#D0AE87','High prestige entrance · mic throne skin'),
  (7,'Prince',3000000,'#DEBC94','Royal stage aura · elite identity effects'),
  (8,'Sovereign',7500000,'#ECD0A7','Highest aristocracy crest · signature global entrance')
on conflict (tier) do update set name=excluded.name, required_points=excluded.required_points, accent=excluded.accent, privilege_summary=excluded.privilege_summary;

insert into public.achievement_catalog(sku,name,description,category,points,artwork_key) values
  ('founding_owner','Founding Owner','Established the original Snugglee platform identity.','legacy',1000,'crown'),
  ('first_moment','First Moment','Publish your first Moment.','social',50,'spark'),
  ('room_rookie','Room Rookie','Host your first live room.','host',75,'mic'),
  ('gift_starter','Gift Starter','Send your first eligible gift.','gifter',50,'gifter'),
  ('seven_day_streak','Seven-Day Streak','Complete a seven-day login streak.','engagement',100,'streak')
on conflict (sku) do update set name=excluded.name, description=excluded.description, category=excluded.category, points=excluded.points, artwork_key=excluded.artwork_key, active=true;

insert into public.crystal_shop_items(sku,name,category,description,artwork_key,crystal_price,duration_days,sort_order) values
  ('crystal_orbit_frame','Orbit Frame Trial','frame','A polished orbital avatar frame for three days.','orbit',350,3,10),
  ('crystal_velvet_theme','Velvet Theme Trial','theme','Unlock the Velvet profile theme for seven days.','velvet',700,7,20),
  ('crystal_game_ticket','Game Ticket','game','One premium room-game ticket.','ticket',120,null,30),
  ('crystal_xp_boost','XP Boost','boost','Two-hour User XP boost for eligible activity.','boost',220,null,40),
  ('crystal_badge_fragment','Badge Fragment','collectible','Collect fragments toward seasonal badges.','fragment',80,null,50),
  ('crystal_entrance_trial','Electric Entrance Trial','entrance','Use the Electric entrance effect for one day.','electric',500,1,60)
on conflict (sku) do update set name=excluded.name, category=excluded.category, description=excluded.description, artwork_key=excluded.artwork_key, crystal_price=excluded.crystal_price, duration_days=excluded.duration_days, active=true, sort_order=excluded.sort_order;

-- Ensure identity rows exist for current and future profiles.
create or replace function public.ensure_social_identity_rows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profile_social_stats(user_id) values (new.id) on conflict do nothing;
  insert into public.vip_memberships(user_id) values (new.id) on conflict do nothing;
  insert into public.aristocracy_status(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.ensure_social_identity_rows() from public, anon, authenticated;

drop trigger if exists trg_profile_social_identity on public.profiles;
create trigger trg_profile_social_identity after insert on public.profiles for each row execute function public.ensure_social_identity_rows();

insert into public.profile_social_stats(user_id) select id from public.profiles on conflict do nothing;
insert into public.vip_memberships(user_id) select id from public.profiles on conflict do nothing;
insert into public.aristocracy_status(user_id) select id from public.profiles on conflict do nothing;

-- Owner presentation is role-based/complementary, not a fake consumer purchase.
update public.vip_memberships v set tier=8, status_source='platform_owner', expires_at=null, updated_at=now()
where v.user_id in (select id from public.profiles where role='owner');
update public.aristocracy_status a set tier=8, status_source='platform_owner', updated_at=now()
where a.user_id in (select id from public.profiles where role='owner');

insert into public.user_badges(user_id,badge_id,source,equipped)
select p.id,b.id,'platform_owner',true from public.profiles p cross join public.badge_catalog b
where p.role='owner' and b.sku='snugglee_founder'
on conflict (user_id,badge_id) do update set equipped=true, source='platform_owner';

insert into public.user_badges(user_id,badge_id,source,equipped)
select p.id,b.id,'verification',false from public.profiles p cross join public.badge_catalog b
where p.verified=true and b.sku='snugglee_verified'
on conflict (user_id,badge_id) do nothing;

insert into public.user_achievements(user_id,achievement_id,progress,unlocked_at)
select p.id,a.id,1,now() from public.profiles p cross join public.achievement_catalog a
where p.role='owner' and a.sku='founding_owner'
on conflict (user_id,achievement_id) do update set progress=1, unlocked_at=coalesce(public.user_achievements.unlocked_at, excluded.unlocked_at);

create or replace view public.gift_supporter_totals
with (security_invoker = true)
as
select recipient_id, sender_id, sum(coin_value)::bigint as total_coin_value, sum(quantity)::bigint as gifts_count, max(created_at) as last_gift_at
from public.gift_receipts
where sender_id is not null
group by recipient_id, sender_id;

grant select on public.gift_supporter_totals to authenticated;
