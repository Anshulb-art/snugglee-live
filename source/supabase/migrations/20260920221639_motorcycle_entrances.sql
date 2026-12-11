-- Original bundled alpha artwork. Prices and ownership stay server-authoritative.
-- Both items reuse acquire_cosmetic -> user_cosmetics -> equip_member_style;
-- this migration never grants balances, inventory, or free Official perks.
insert into public.cosmetics
  (sku,type,name,description,rarity,animation_format,coin_price,crystal_price,duration_days,vip_required,active)
values
  ('entrance_motorcycle','entrance','Motorcycle',
   'A graphite and brushed-silver motorcycle arrival. A smooth four-second entrance with a quiet studio finish.',
   'epic','static',2999,null,30,4,true),
  ('entrance_blazing_motorcycle','entrance','Blazing Motorcycle',
   'A titanium superbike with ember-lit wheels, flowing fire and a cinematic four-second arrival.',
   'legendary','static',5999,null,30,6,true)
on conflict (sku) do update set
  type=excluded.type,name=excluded.name,description=excluded.description,
  rarity=excluded.rarity,animation_format=excluded.animation_format,
  coin_price=excluded.coin_price,crystal_price=excluded.crystal_price,
  duration_days=excluded.duration_days,vip_required=excluded.vip_required,active=excluded.active;

-- Static describes the transparent source asset. The native client animates it;
-- we do not mislabel a PNG as SVGA/VAP or accept client-supplied entitlement data.

-- Badge/Official status alone never grants vehicle, bubble or theme access.
-- Preserve the existing wallet lock, ledger, ownership deduplication and suspension checks.
CREATE OR REPLACE FUNCTION private.acquire_cosmetic(p_item uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_item public.cosmetics%rowtype;
  v_profile public.profiles%rowtype;
  v_wallet public.wallets%rowtype;
  v_vip_tier smallint := 0;
  v_source text;
  v_currency text;
  v_price bigint;
  v_balance bigint;
  v_expires timestamptz;
begin
  perform private.assert_active();
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,41));
  if v_user is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_item from public.cosmetics where id=p_item and active=true for share;
  if not found then raise exception 'Cosmetic unavailable'; end if;

  if exists(select 1 from public.user_cosmetics where user_id=v_user and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then
    return jsonb_build_object('ok',true,'already_owned',true,'source','existing');
  end if;

  select * into v_profile from public.profiles where id=v_user;
  if not found then raise exception 'Profile not found'; end if;

  select coalesce(tier,0) into v_vip_tier
  from public.vip_memberships
  where user_id=v_user and (expires_at is null or expires_at>now())
  limit 1;
  v_vip_tier := coalesce(v_vip_tier,0);

  if v_profile.role in ('owner','super_admin') or (v_profile.role in ('admin','official') and v_item.type='frame') then
    v_source := 'official_free';
  elsif v_item.vip_required is not null and v_vip_tier >= v_item.vip_required then
    v_source := 'vip_unlock';
  else
    if coalesce(v_item.coin_price,0)>0 and coalesce(v_item.crystal_price,0)>0 then
      raise exception 'This item has conflicting prices. Please contact support';
    end if;
    v_currency:=case when coalesce(v_item.crystal_price,0)>0 then 'crystals' else 'coins' end;
    v_price:=case when v_currency='crystals' then v_item.crystal_price else v_item.coin_price end;
    if coalesce(v_price,0)<=0 then raise exception 'This cosmetic requires an eligible membership';end if;
    select * into v_wallet from public.wallets where user_id=v_user for update;
    if not found then raise exception 'Wallet not found';end if;
    if v_currency='crystals' then
      if v_wallet.crystals<v_price then raise exception 'Not enough crystals';end if;
      update public.wallets set crystals=crystals-v_price,updated_at=now() where user_id=v_user returning crystals into v_balance;
    else
      if v_wallet.coins<v_price then raise exception 'Not enough coins';end if;
      update public.wallets set coins=coins-v_price,updated_at=now() where user_id=v_user returning coins into v_balance;
    end if;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(v_user,v_currency,-v_price,v_balance,'cosmetic_purchase','cosmetic',v_item.id::text,
      jsonb_build_object('sku',v_item.sku,'name',v_item.name,'type',v_item.type));
    v_source:=case when v_currency='crystals' then 'crystal_purchase' else 'coin_purchase' end;
  end if;

  v_expires := case when v_item.duration_days is null then null else now() + make_interval(days => v_item.duration_days) end;

  insert into public.user_cosmetics(user_id,cosmetic_id,acquired_at,expires_at,equipped,source)
  values(v_user,v_item.id,now(),v_expires,false,v_source)
  on conflict (user_id,cosmetic_id) do update set
    acquired_at=excluded.acquired_at,
    expires_at=excluded.expires_at,
    equipped=false,
    source=excluded.source;

  return jsonb_build_object('ok',true,'source',v_source,'expires_at',v_expires,'vip_tier',v_vip_tier);
end;
$function$
;

