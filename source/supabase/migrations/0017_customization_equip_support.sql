-- Milestone 3.3: indexes supporting server-side equip / unequip lookups.
create index if not exists user_cosmetics_user_equipped_idx on public.user_cosmetics(user_id, equipped) where equipped = true;
create index if not exists user_badges_user_equipped_idx on public.user_badges(user_id, equipped) where equipped = true;
