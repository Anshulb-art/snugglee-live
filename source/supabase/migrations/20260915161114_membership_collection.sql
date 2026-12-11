-- Snugglee 3.8.9: complete membership presentation slots; existing prices and tiers stay intact.
begin;
create table public.membership_decorations (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('vip','aristocracy')),
 tier smallint not null check(tier between 1 and 8),
 category text not null check(category in ('entrance_banner','profile_border','profile_cover','room_aura','custom_id','custom_theme','exclusive_banner')),
 name text not null,
 duration_days integer not null check(duration_days between 1 and 365),
 active boolean not null default true,
 unique(kind,tier,category)
);
create table public.user_membership_decorations (
 user_id uuid not null references public.profiles(id) on delete cascade,
 decoration_id uuid not null references public.membership_decorations(id),
 acquired_at timestamptz not null default now(),
 expires_at timestamptz not null,
 equipped boolean not null default false,
 settings jsonb not null default '{}',
 primary key(user_id,decoration_id)
);
alter table public.membership_decorations enable row level security;
alter table public.user_membership_decorations enable row level security;
revoke all on public.membership_decorations, public.user_membership_decorations from public,anon,authenticated;
grant select on public.membership_decorations,public.user_membership_decorations to authenticated;
grant all on public.membership_decorations,public.user_membership_decorations to service_role;
create policy membership_decoration_catalog on public.membership_decorations for select to authenticated using(active);
create policy membership_decoration_visible on public.user_membership_decorations for select to authenticated using(user_id=auth.uid() or (equipped and expires_at>now()));
create index membership_decoration_equipped on public.user_membership_decorations(user_id,expires_at) where equipped;
create index membership_decoration_alias on public.user_membership_decorations((settings->>'alias')) where equipped;
insert into public.membership_decorations(kind,tier,category,name,duration_days)
select k.kind,t.n,c.category,(case when k.kind='vip' then 'VIP ' else 'Noble ' end)||t.n||' · '||c.label,
 case when c.category in ('custom_id','custom_theme','exclusive_banner') then 7 else 7*t.n end
from (values('vip'),('aristocracy')) k(kind) cross join generate_series(1,8) t(n)
cross join (values('entrance_banner',1,'Arrival ribbon'),('profile_border',2,'Portrait border'),('profile_cover',3,'Signature cover'),('room_aura',4,'Room aura'),('custom_id',6,'Custom ID'),('custom_theme',7,'Custom theme'),('exclusive_banner',8,'Exclusive banner')) c(category,minimum,label)
where t.n>=c.minimum;

-- A complete frame + entrance for each tier, using the shipped motion collection.
insert into public.cosmetics(sku,type,name,description,rarity,coin_price,crystal_price,duration_days,vip_required,active,animation_format)
select 'membership_'||k.kind||'_'||t.n||'_frame','frame',
 (case when k.kind='vip' then 'VIP ' else 'Noble ' end)||t.n||' Portrait',
 'A tier-coloured signature frame for your avatar and live-room seat.',
 case when t.n>=7 then 'mythic'::public.rarity_tier when t.n>=4 then 'royal'::public.rarity_tier else 'rare'::public.rarity_tier end,
 null,null,(7*t.n)::smallint,case when k.kind='vip' then t.n::smallint else null end,true,'native_vector'
from (values('vip'),('aristocracy')) k(kind) cross join generate_series(1,8) t(n)
on conflict(sku) do nothing;
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select split_part(sku,'_',2),split_part(sku,'_',3)::smallint,id from public.cosmetics where sku like 'membership_%_frame'
on conflict do nothing;
-- Existing entrance assets are deliberately reused, with no new coin price or fake assets.
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select k.kind,m.tier,c.id from (values('vip'),('aristocracy')) k(kind)
cross join (values(1,'entrance_voltage'),(2,'entrance_astral_gate'),(3,'entrance_star_cruiser'),(4,'entrance_royal_yacht'),(5,'entrance_dragon_rider'),(6,'entrance_phoenix_rebirth'),(7,'entrance_kings_arrival'),(8,'entrance_sovereign_gate')) m(tier,sku)
join public.cosmetics c on c.sku=m.sku and c.active
on conflict(kind,cosmetic_id) do update set tier=least(public.membership_cosmetics.tier,excluded.tier);

create function private.membership_decoration(p_action text,p_reward uuid,p_settings jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); d public.membership_decorations%rowtype; o public.user_membership_decorations%rowtype;
 actual integer; deadline timestamptz; expiry timestamptz; a text; image_path text; config jsonb:='{}';
begin
 if p_action not in ('claim','equip','unequip','customize') or p_action is null then raise exception 'Invalid decoration action';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 select * into d from public.membership_decorations where id=p_reward and active for share;
 if not found then raise exception 'This reward is unavailable';end if;
 select * into o from public.user_membership_decorations where user_id=u and decoration_id=p_reward for update;
 if p_action='claim' then
  if exists(select 1 from public.profiles where id=u and role in ('owner','super_admin')) then actual:=8;
  elsif d.kind='vip' then select tier,expires_at into actual,deadline from public.vip_memberships where user_id=u and (expires_at is null or expires_at>now());
  else select tier into actual from public.aristocracy_status where user_id=u;end if;
  if coalesce(actual,0)<d.tier then raise exception 'This reward requires tier %',d.tier;end if;
  if o.expires_at>now() then return jsonb_build_object('ok',true,'alreadyOwned',true);end if;
  expiry:=now()+make_interval(days=>d.duration_days);
  if deadline is not null then expiry:=least(expiry,deadline);end if;
  insert into public.user_membership_decorations(user_id,decoration_id,expires_at) values(u,d.id,expiry)
  on conflict(user_id,decoration_id) do update set acquired_at=now(),expires_at=excluded.expires_at,equipped=false,settings='{}';
 elsif p_action='unequip' then
  update public.user_membership_decorations set equipped=false where user_id=u and decoration_id=d.id;
 else
  if o.expires_at is null or o.expires_at<=now() then raise exception 'Claim an active reward first';end if;
  config:=o.settings;
  if p_action='customize' then
   if p_settings is null or jsonb_typeof(p_settings)<>'object' or octet_length(p_settings::text)>2048 then raise exception 'Invalid customization';end if;
   if d.category='custom_id' then
    a:=lower(trim(p_settings->>'alias'));
    if a is null or a!~'^[a-z][a-z0-9]{2,11}$' or a ~ '(admin|owner|support|snugglee|official|moderator|staff)' then raise exception 'Use 3–12 letters and numbers, starting with a letter. Staff names are reserved.';end if;
    config:=jsonb_build_object('alias',a);
   elsif d.category='custom_theme' then
    image_path:=p_settings->>'image_path';
    if image_path is not null and (image_path!~('^'||u::text||'/membership-[a-zA-Z0-9-]+\.(jpg|png|webp)$')) then raise exception 'Choose your own uploaded theme image';end if;
    if coalesce(p_settings->>'accent','')!~'^#[0-9A-Fa-f]{6}$' then raise exception 'Choose a valid accent colour';end if;
    config:=jsonb_build_object('accent',upper(p_settings->>'accent'),'image_path',image_path);
   else raise exception 'This reward does not have custom settings';end if;
  end if;
  if d.category='custom_id' then
   a:=config->>'alias';
   if a is null then raise exception 'Choose your custom ID first';end if;
   perform pg_advisory_xact_lock(hashtextextended(a,389));
   if exists(select 1 from public.user_membership_decorations x join public.membership_decorations c on c.id=x.decoration_id where c.category='custom_id' and x.user_id<>u and x.equipped and x.expires_at>now() and x.settings->>'alias'=a) then raise exception 'That custom ID is already taken';end if;
  end if;
  update public.user_membership_decorations x set equipped=false from public.membership_decorations c where c.id=x.decoration_id and c.category=d.category and x.user_id=u and x.equipped;
  update public.user_membership_decorations set equipped=true,settings=config where user_id=u and decoration_id=d.id;
 end if;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.membership_decoration(text,uuid,jsonb) from public,anon;
grant execute on function private.membership_decoration(text,uuid,jsonb) to authenticated;
create function public.membership_decoration(p_action text,p_reward uuid,p_settings jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.membership_decoration(p_action,p_reward,p_settings)$$;
revoke all on function public.membership_decoration(text,uuid,jsonb) from public,anon;
grant execute on function public.membership_decoration(text,uuid,jsonb) to authenticated;

-- Atomic cosmetic/badge equip: clear + equip can never leave two items in one slot.
create function private.equip_member_style(p_kind text,p_item uuid,p_equip boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); c public.cosmetics%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 if p_equip is null then raise exception 'Choose equip or unequip';end if;
 if p_kind='badge' then
  if not exists(select 1 from public.user_badges where user_id=u and badge_id=p_item) then raise exception 'You do not own this badge';end if;
  if p_equip then update public.user_badges set equipped=false where user_id=u and equipped;end if;
  update public.user_badges set equipped=p_equip where user_id=u and badge_id=p_item;
 elsif p_kind='cosmetic' then
  select * into c from public.cosmetics where id=p_item and active for share;
  if not found then raise exception 'This cosmetic is unavailable';end if;
  if not exists(select 1 from public.user_cosmetics where user_id=u and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
   if p_equip and exists(select 1 from public.profiles where id=u and role in ('owner','super_admin')) then
    insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,source) values(u,p_item,null,'platform_owner') on conflict(user_id,cosmetic_id) do update set expires_at=null;
   else raise exception 'You do not own an active copy of this cosmetic';end if;
  end if;
  if p_equip then update public.user_cosmetics x set equipped=false from public.cosmetics y where x.cosmetic_id=y.id and x.user_id=u and y.type=c.type and x.equipped;end if;
  update public.user_cosmetics set equipped=p_equip where user_id=u and cosmetic_id=p_item;
 else raise exception 'Invalid style kind';end if;
 insert into public.audit_logs(actor_id,action,target_type,target_id) values(u,case when p_equip then 'style_equipped' else 'style_unequipped' end,p_kind,p_item);
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.equip_member_style(text,uuid,boolean) from public,anon;
grant execute on function private.equip_member_style(text,uuid,boolean) to authenticated;
create function public.equip_member_style(p_kind text,p_item uuid,p_equip boolean) returns jsonb language sql security invoker set search_path='' as $$select private.equip_member_style(p_kind,p_item,p_equip)$$;
revoke all on function public.equip_member_style(text,uuid,boolean) from public,anon;
grant execute on function public.equip_member_style(text,uuid,boolean) to authenticated;
commit;
