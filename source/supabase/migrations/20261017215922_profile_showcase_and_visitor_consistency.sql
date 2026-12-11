begin;

-- Public presentation only. This does not expose acquisition provenance,
-- wallet values, staff controls, private visitor identities, or expired items.
create or replace function private.public_profile_showcase(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := private.assert_active(); result jsonb;
begin
 if p_user is null or not exists(select 1 from public.profiles where id=p_user) then
  raise exception 'Profile unavailable';
 end if;
 if exists(select 1 from public.user_blocks where
  (blocker_id=viewer and blocked_id=p_user) or (blocker_id=p_user and blocked_id=viewer))
  or exists(select 1 from public.account_controls where user_id=p_user and status<>'active') then
  return '{"badges":[],"cosmetics":[]}'::jsonb;
 end if;
 select jsonb_build_object(
  'badges', coalesce((
   select jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'rarity',b.rarity,'artwork_key',b.artwork_key,'equipped',ub.equipped) order by ub.equipped desc,ub.acquired_at desc,b.id)
   from public.user_badges ub join public.badge_catalog b on b.id=ub.badge_id
   where ub.user_id=p_user and b.active
  ),'[]'::jsonb),
  'cosmetics', coalesce((
   select jsonb_agg(jsonb_build_object('id',c.id,'sku',c.sku,'name',c.name,'type',c.type,'rarity',c.rarity,'equipped',uc.equipped,'expires_at',uc.expires_at) order by uc.equipped desc,uc.acquired_at desc,c.id)
   from public.user_cosmetics uc join public.cosmetics c on c.id=uc.cosmetic_id
   where uc.user_id=p_user and c.active and (uc.expires_at is null or uc.expires_at>now())
  ),'[]'::jsonb)
 ) into result;
 return result;
end;$$;
revoke all on function private.public_profile_showcase(uuid) from public,anon;
grant execute on function private.public_profile_showcase(uuid) to authenticated;

create or replace function public.public_profile_showcase(p_user uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select private.public_profile_showcase(p_user);
$$;
revoke all on function public.public_profile_showcase(uuid) from public,anon;
grant execute on function public.public_profile_showcase(uuid) to authenticated;
comment on function public.public_profile_showcase(uuid) is 'Authenticated public profile presentation; excludes blocked profiles, inactive catalog and expired inventory.';

commit;
