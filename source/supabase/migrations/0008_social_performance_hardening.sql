-- Performance hardening for Milestone 2.2 social tables.
create index if not exists aristocracy_status_tier_idx on public.aristocracy_status(tier);
create index if not exists vip_memberships_tier_idx on public.vip_memberships(tier);
create index if not exists gift_receipts_gift_id_idx on public.gift_receipts(gift_id);
create index if not exists gift_receipts_room_id_idx on public.gift_receipts(room_id);
create index if not exists moment_comments_user_id_idx on public.moment_comments(user_id);
create index if not exists moment_likes_user_id_idx on public.moment_likes(user_id);
create index if not exists user_achievements_achievement_id_idx on public.user_achievements(achievement_id);
create index if not exists user_badges_badge_id_idx on public.user_badges(badge_id);

drop policy if exists "moments readable" on public.moments;
create policy "moments readable" on public.moments for select to authenticated using (visibility='public' or user_id=(select auth.uid()));
drop policy if exists "moments own insert" on public.moments;
create policy "moments own insert" on public.moments for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "moments own update" on public.moments;
create policy "moments own update" on public.moments for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists "moments own delete" on public.moments;
create policy "moments own delete" on public.moments for delete to authenticated using (user_id=(select auth.uid()));

drop policy if exists "moment likes own insert" on public.moment_likes;
create policy "moment likes own insert" on public.moment_likes for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "moment likes own delete" on public.moment_likes;
create policy "moment likes own delete" on public.moment_likes for delete to authenticated using (user_id=(select auth.uid()));

drop policy if exists "moment comments own insert" on public.moment_comments;
create policy "moment comments own insert" on public.moment_comments for insert to authenticated with check (user_id=(select auth.uid()));
drop policy if exists "moment comments own delete" on public.moment_comments;
create policy "moment comments own delete" on public.moment_comments for delete to authenticated using (user_id=(select auth.uid()));

drop policy if exists "user badge equip own" on public.user_badges;
create policy "user badge equip own" on public.user_badges for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

drop policy if exists "gift receipts readable" on public.gift_receipts;
create policy "gift receipts readable" on public.gift_receipts for select to authenticated using (
 sender_id=(select auth.uid()) or recipient_id=(select auth.uid()) or exists (
   select 1 from public.user_preferences p where p.user_id=gift_receipts.recipient_id and p.show_gift_activity=true
 )
);
