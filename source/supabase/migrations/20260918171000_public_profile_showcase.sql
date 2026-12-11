create or replace function public.public_profile_showcase(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'rarity',b.rarity,'artwork_key',b.artwork_key,'equipped',ub.equipped,'source',ub.source) order by ub.equipped desc, ub.acquired_at desc)
      from public.user_badges ub join public.badge_catalog b on b.id=ub.badge_id
      where ub.user_id=p_user and b.active
    ), '[]'::jsonb),
    'cosmetics', coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'sku',c.sku,'name',c.name,'type',c.type,'rarity',c.rarity,'equipped',uc.equipped,'expires_at',uc.expires_at) order by uc.equipped desc, uc.acquired_at desc)
      from public.user_cosmetics uc join public.cosmetics c on c.id=uc.cosmetic_id
      where uc.user_id=p_user and c.active and (uc.expires_at is null or uc.expires_at>now())
    ), '[]'::jsonb)
  ) where auth.uid() is not null;
$$;

revoke all on function public.public_profile_showcase(uuid) from public;
grant execute on function public.public_profile_showcase(uuid) to authenticated;
comment on function public.public_profile_showcase(uuid) is 'Public-facing achievement and cosmetic inventory for a member profile.';
