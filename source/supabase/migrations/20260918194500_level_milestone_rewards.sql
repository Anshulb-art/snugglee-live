-- Original Snugglee 1–100 milestone rewards. No third-party artwork is stored.
insert into public.badge_catalog(sku,name,description,rarity,artwork_key)
select format('level_%s_%s',t,m),format('%s Level %s',initcap(t),m),format('Earned by reaching %s level %s.',t,m),
 case when m=100 then 'mythic'::public.rarity_tier when m>=70 then 'legendary'::public.rarity_tier when m>=40 then 'epic'::public.rarity_tier else 'rare'::public.rarity_tier end,
 format('level_%s_%s',t,m)
from unnest(array['user','host','gifter']) t cross join generate_series(10,100,10) m
on conflict(sku) do update set name=excluded.name,description=excluded.description,rarity=excluded.rarity,artwork_key=excluded.artwork_key,active=true;

insert into public.cosmetics(sku,name,type,rarity,coin_price,asset_url,animation_format,active) values
('level_20_dynamic_frame','Silver Orbit','frame','rare',0,'snugglee://frame/level20','static',true),
('level_40_dynamic_frame','Amethyst Halo','frame','epic',0,'snugglee://frame/level40','static',true),
('level_60_dynamic_frame','Emerald Pulse','frame','epic',0,'snugglee://frame/level60','static',true),
('level_80_dynamic_frame','Royal Nova','frame','legendary',0,'snugglee://frame/level80','static',true),
('level_100_dynamic_frame','Celestial Crown','frame','mythic',0,'snugglee://frame/level100','static',true),
('level_50_signature_entrance','Phoenix Rebirth','entrance','legendary',0,'snugglee://entrance/phoenix_rebirth','static',true),
('level_100_signature_entrance','Sovereign Gate','entrance','mythic',0,'snugglee://entrance/sovereign_gate','static',true)
on conflict(sku) do update set name=excluded.name,type=excluded.type,rarity=excluded.rarity,asset_url=excluded.asset_url,active=true;

create or replace function private.grant_level_milestones()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare t text; old_level int; new_level int; m int; badge uuid; cosmetic uuid;
begin
 foreach t in array array['user','host','gifter'] loop
  old_level:=case t when 'user' then public.level_for_points('user',coalesce(old.user_points,0)) when 'host' then public.level_for_points('host',coalesce(old.host_points,0)) else public.level_for_points('gifter',coalesce(old.gifter_points,0)) end;
  new_level:=case t when 'user' then public.level_for_points('user',coalesce(new.user_points,0)) when 'host' then public.level_for_points('host',coalesce(new.host_points,0)) else public.level_for_points('gifter',coalesce(new.gifter_points,0)) end;
  if new_level>old_level then
   for m in select generate_series(((old_level/10)+1)*10,(new_level/10)*10,10) loop
    select id into badge from public.badge_catalog where sku=format('level_%s_%s',t,m) and active;
    if badge is not null then insert into public.user_badges(user_id,badge_id,source) values(new.user_id,badge,'level_milestone') on conflict do nothing; end if;
    if m in (20,40,60,80,100) then
     select id into cosmetic from public.cosmetics where sku=format('level_%s_dynamic_frame',m) and active;
     if cosmetic is not null then insert into public.user_cosmetics(user_id,cosmetic_id) values(new.user_id,cosmetic) on conflict do nothing; end if;
    end if;
    if m in (50,100) then
     select id into cosmetic from public.cosmetics where sku=format('level_%s_signature_entrance',m) and active;
     if cosmetic is not null then insert into public.user_cosmetics(user_id,cosmetic_id) values(new.user_id,cosmetic) on conflict do nothing; end if;
    end if;
   end loop;
  end if;
 end loop;
 return new;
end $$;
revoke all on function private.grant_level_milestones() from public,anon,authenticated;
drop trigger if exists grant_level_milestones on public.level_progress;
create trigger grant_level_milestones after update of user_points,host_points,gifter_points on public.level_progress for each row execute function private.grant_level_milestones();

-- Existing members receive every milestone already earned.
insert into public.user_badges(user_id,badge_id,source)
select lp.user_id,b.id,'level_milestone'
from public.level_progress lp cross join lateral (values
 ('user',public.level_for_points('user',lp.user_points)),('host',public.level_for_points('host',lp.host_points)),('gifter',public.level_for_points('gifter',lp.gifter_points))) x(track,lvl)
join generate_series(10,100,10) m on m<=x.lvl join public.badge_catalog b on b.sku=format('level_%s_%s',x.track,m)
on conflict do nothing;
insert into public.user_cosmetics(user_id,cosmetic_id)
select distinct lp.user_id,c.id from public.level_progress lp cross join generate_series(20,100,20) m
join public.cosmetics c on c.sku=format('level_%s_dynamic_frame',m)
where greatest(public.level_for_points('user',lp.user_points),public.level_for_points('host',lp.host_points),public.level_for_points('gifter',lp.gifter_points))>=m
on conflict do nothing;
insert into public.user_cosmetics(user_id,cosmetic_id)
select distinct lp.user_id,c.id from public.level_progress lp cross join (values(50),(100)) v(m)
join public.cosmetics c on c.sku=format('level_%s_signature_entrance',v.m)
where greatest(public.level_for_points('user',lp.user_points),public.level_for_points('host',lp.host_points),public.level_for_points('gifter',lp.gifter_points))>=v.m
on conflict do nothing;
