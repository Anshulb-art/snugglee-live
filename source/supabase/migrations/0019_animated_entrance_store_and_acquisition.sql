-- Applied to production as animated_entrance_store_and_acquisition.
-- Premium entrance items + secure acquisition through official privilege, VIP eligibility, or coins.

insert into public.cosmetics (sku,type,name,description,rarity,animation_format,coin_price,crystal_price,duration_days,vip_required,active)
values
('entrance_infernal_rider','entrance','Infernal Rider','Cinematic flaming superbike entrance with portal, chains, sparks and a final hero reveal.','mythic','frame_sequence',8999,null,30,7,true),
('entrance_thunder_hypercar','entrance','Thunder Hypercar','Electric portal hypercar entrance with lightning, debris, speed trails and a premium reveal.','legendary','frame_sequence',5999,null,30,5,true),
('entrance_dragon_rider','entrance','Dragon Sovereign','Majestic blue-and-gold dragon rider entrance with portal energy, flight trails and a sovereign finish.','mythic','frame_sequence',11999,null,30,8,true)
on conflict (sku) do update set
  name=excluded.name, description=excluded.description, rarity=excluded.rarity,
  animation_format=excluded.animation_format, coin_price=excluded.coin_price,
  duration_days=excluded.duration_days, vip_required=excluded.vip_required, active=true;

create or replace function public.acquire_cosmetic(p_item uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_user uuid := auth.uid();
  v_item public.cosmetics%rowtype;
  v_profile public.profiles%rowtype;
  v_wallet public.wallets%rowtype;
  v_vip_tier smallint := 0;
  v_source text;
  v_expires timestamptz;
begin
  if v_user is null then raise exception 'Not authenticated'; end if;
  select * into v_item from public.cosmetics where id=p_item and active=true for share;
  if not found then raise exception 'Cosmetic unavailable'; end if;
  if exists(select 1 from public.user_cosmetics where user_id=v_user and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('ok',true,'already_owned',true,'source','existing');
  end if;
  select * into v_profile from public.profiles where id=v_user;
  if not found then raise exception 'Profile not found'; end if;
  select coalesce(tier,0) into v_vip_tier from public.vip_memberships where user_id=v_user and (expires_at is null or expires_at>now()) limit 1;
  v_vip_tier := coalesce(v_vip_tier,0);

  if v_profile.role in ('owner','super_admin','admin','official') or coalesce(v_profile.unlimited_system_spend,false) then
    v_source := 'official_free';
  elsif v_item.vip_required is not null and v_vip_tier >= v_item.vip_required then
    v_source := 'vip_unlock';
  else
    if coalesce(v_item.coin_price,0)<=0 then raise exception 'This cosmetic is not available for coin purchase'; end if;
    select * into v_wallet from public.wallets where user_id=v_user for update;
    if not found then raise exception 'Wallet not found'; end if;
    if v_wallet.coins < v_item.coin_price then raise exception 'Not enough coins'; end if;
    update public.wallets set coins=coins-v_item.coin_price,updated_at=now() where user_id=v_user returning * into v_wallet;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
    values(v_user,'coins',-v_item.coin_price,v_wallet.coins,'cosmetic_purchase','cosmetic',v_item.id::text,jsonb_build_object('sku',v_item.sku,'name',v_item.name,'type',v_item.type));
    v_source := 'coin_purchase';
  end if;

  v_expires := case when v_item.duration_days is null then null else now()+make_interval(days=>v_item.duration_days) end;
  insert into public.user_cosmetics(user_id,cosmetic_id,acquired_at,expires_at,equipped,source)
  values(v_user,v_item.id,now(),v_expires,false,v_source)
  on conflict (user_id,cosmetic_id) do update set acquired_at=excluded.acquired_at,expires_at=excluded.expires_at,equipped=false,source=excluded.source;

  return jsonb_build_object('ok',true,'source',v_source,'expires_at',v_expires,'vip_tier',v_vip_tier);
end;$$;

grant execute on function public.acquire_cosmetic(uuid) to authenticated;
