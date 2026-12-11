-- Snugglee 3.8.5. Keep existing balances, receipt values, ownership and member IDs.
begin;
alter table public.gift_catalog add column crystal_price bigint;
alter table public.gift_catalog add constraint gift_one_currency check
 ((crystal_price is null) or (crystal_price>0 and coin_price=0 and diamond_yield=0));
alter table public.gift_receipts add column crystal_value bigint not null default 0 check(crystal_value>=0);
alter table public.gift_receipts add constraint receipt_one_currency check(coin_value=0 or crystal_value=0);
insert into public.gift_catalog(sku,name,artwork_key,rarity,coin_price,crystal_price,diamond_yield) values
 ('crystal_spark','Crystal Spark','diamond','common',0,5,0),
 ('crystal_rose','Crystal Rose','rose','rare',0,20,0),
 ('crystal_butterfly','Crystal Butterfly','butterfly','epic',0,50,0),
 ('crystal_galaxy','Crystal Galaxy','galaxy','legendary',0,150,0)
on conflict(sku) do nothing;
insert into public.cosmetics(sku,type,name,description,rarity,coin_price,crystal_price,duration_days,animation_format) values
 ('frame_crystal_frost','frame','Crystal Frost','Faceted ice crystals and an aqua halo. Yours permanently.','rare',null,350,null,'native'),
 ('frame_crystal_petal','frame','Crystal Blossom','Rose petals and a lavender halo. Yours permanently.','epic',null,700,null,'native')
on conflict(sku) do nothing;
CREATE OR REPLACE FUNCTION public.process_room_gift(p_sender uuid, p_recipient uuid, p_room uuid, p_gift uuid, p_quantity integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_gift public.gift_catalog%rowtype;
  v_sender public.profiles%rowtype;
  v_cost bigint;
  v_currency text;
  v_diamonds bigint;
  v_system boolean;
  v_sender_balance bigint;
  v_recipient_balance bigint;
  v_receipt uuid;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > 999 then raise exception 'invalid quantity'; end if;
  select * into v_gift from public.gift_catalog where id=p_gift and active=true for share;
  if not found then raise exception 'gift unavailable'; end if;
  select * into v_sender from public.profiles where id=p_sender;
  if not found then raise exception 'sender unavailable'; end if;
  if not exists(select 1 from public.profiles where id=p_recipient) then raise exception 'recipient unavailable'; end if;
  if p_room is not null and not exists(select 1 from public.rooms where id=p_room) then raise exception 'room unavailable'; end if;

  v_currency := case when v_gift.crystal_price is not null then 'crystals' else 'coins' end;
  v_cost := coalesce(v_gift.crystal_price,v_gift.coin_price) * p_quantity;
  v_diamonds := v_gift.diamond_yield * p_quantity;
  v_system := coalesce(v_sender.unlimited_system_spend,false);

  -- Ordered wallet locks prevent reciprocal simultaneous gifts from deadlocking.
  perform 1 from public.wallets where user_id in (p_sender,p_recipient) order by user_id for update;
  if not v_system and v_currency='crystals' then
    update public.wallets set crystals=crystals-v_cost,updated_at=now()
      where user_id=p_sender and crystals>=v_cost returning crystals into v_sender_balance;
    if v_sender_balance is null then raise exception 'insufficient crystals';end if;
    v_diamonds:=0;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_sender,'crystals',-v_cost,v_sender_balance,'room_gift_sent','gift',p_gift::text,
      jsonb_build_object('room_id',p_room,'recipient_id',p_recipient,'quantity',p_quantity));
  elsif not v_system then
    update public.wallets set coins=coins-v_cost,updated_at=now()
      where user_id=p_sender and coins>=v_cost
      returning coins into v_sender_balance;
    if v_sender_balance is null then raise exception 'insufficient coins'; end if;

    update public.wallets set diamonds=diamonds+v_diamonds,updated_at=now()
      where user_id=p_recipient returning diamonds into v_recipient_balance;

    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_sender,'coins',-v_cost,v_sender_balance,'room_gift_sent','gift',p_gift::text,jsonb_build_object('room_id',p_room,'recipient_id',p_recipient,'quantity',p_quantity));
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
      values(p_recipient,'diamonds',v_diamonds,v_recipient_balance,'room_gift_received','gift',p_gift::text,jsonb_build_object('room_id',p_room,'sender_id',p_sender,'quantity',p_quantity));

    insert into public.level_progress(user_id,gifter_points,host_points) values(p_sender,v_cost,0)
      on conflict(user_id) do update set gifter_points=public.level_progress.gifter_points+excluded.gifter_points,updated_at=now();
    insert into public.level_progress(user_id,gifter_points,host_points) values(p_recipient,0,v_diamonds)
      on conflict(user_id) do update set host_points=public.level_progress.host_points+excluded.host_points,updated_at=now();

    insert into public.aristocracy_status(user_id,lifetime_points,status_source) values(p_sender,v_cost,'earned')
      on conflict(user_id) do update set lifetime_points=public.aristocracy_status.lifetime_points+excluded.lifetime_points,updated_at=now();
  else
    v_diamonds := 0;
  end if;

  insert into public.gift_receipts(sender_id,recipient_id,gift_id,quantity,coin_value,room_id,system_spend,crystal_value)
    values(p_sender,p_recipient,p_gift,p_quantity,case when v_currency='coins' then v_cost else 0 end,p_room,v_system,case when v_currency='crystals' then v_cost else 0 end) returning id into v_receipt;

  insert into public.user_activity_stats(user_id,gifts_sent_count,gifts_sent_value) values(p_sender,p_quantity,case when v_system or v_currency='crystals' then 0 else v_cost end)
    on conflict(user_id) do update set gifts_sent_count=public.user_activity_stats.gifts_sent_count+excluded.gifts_sent_count,gifts_sent_value=public.user_activity_stats.gifts_sent_value+excluded.gifts_sent_value,updated_at=now();
  insert into public.profile_social_stats(user_id,gifts_received_count,gift_value_received) values(p_recipient,p_quantity,case when v_system or v_currency='crystals' then 0 else v_cost end)
    on conflict(user_id) do update set gifts_received_count=public.profile_social_stats.gifts_received_count+excluded.gifts_received_count,gift_value_received=public.profile_social_stats.gift_value_received+excluded.gift_value_received,updated_at=now();

  return jsonb_build_object('receipt_id',v_receipt,'cost',v_cost,'diamonds',v_diamonds,'system_spend',v_system,'currency',v_currency);
end;$function$
;
revoke all on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.process_room_gift(uuid,uuid,uuid,uuid,integer) to service_role;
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

  if v_profile.role in ('owner','super_admin','admin','official') or coalesce(v_profile.unlimited_system_spend,false) then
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


revoke all on function private.acquire_cosmetic(uuid) from public,anon;
grant execute on function private.acquire_cosmetic(uuid) to authenticated;
create or replace function public.acquire_cosmetic(p_item uuid) returns jsonb language sql security invoker set search_path='' as $$select private.acquire_cosmetic(p_item)$$;
create or replace function public.purchase_cosmetic(p_cosmetic uuid) returns jsonb language sql security invoker set search_path='' as $$select private.acquire_cosmetic(p_cosmetic)$$;
revoke all on function public.acquire_cosmetic(uuid),public.purchase_cosmetic(uuid) from public,anon;
grant execute on function public.acquire_cosmetic(uuid),public.purchase_cosmetic(uuid) to authenticated;

-- A new sequence avoids resetting the historical six-digit allocator or reusing existing IDs.
-- Reapplying the release bundle skips this stage; it never resets allocation.
create sequence private.member_public_id_seq start with 10501 minvalue 10501;
revoke all on sequence private.member_public_id_seq from public,anon,authenticated;
alter table public.profiles drop constraint profiles_role_public_id_check;
alter table public.profiles add constraint profiles_role_public_id_check check(
 (role='owner' and public_id=1000 and unlimited_system_spend)
 or (role='super_admin' and public_id=1001 and not unlimited_system_spend)
 or (role in ('admin','moderator','official') and public_id between 1002 and 9999 and not unlimited_system_spend)
 or (role='user' and public_id>=10501 and not unlimited_system_spend));
create or replace function public.handle_new_auth_user() returns trigger language plpgsql security definer set search_path='' as $$
declare v_public_id bigint;v_name text;
begin
 v_name:=coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''),nullif(trim(new.raw_user_meta_data->>'full_name'),''),'Snugglee User');
 loop
  v_public_id:=nextval('private.member_public_id_seq');
  insert into public.profiles(id,public_id,role,display_name,username)
   values(new.id,v_public_id,'user',left(v_name,40),'snugglee'||v_public_id::text)
   on conflict do nothing;
  exit when found;
  if exists(select 1 from public.profiles where id=new.id) then raise exception 'Account profile already exists';end if;
 end loop;
 insert into public.user_private(user_id) values(new.id);
 insert into public.user_preferences(user_id) values(new.id);
 insert into public.wallets(user_id) values(new.id);
 insert into public.level_progress(user_id) values(new.id);
 return new;
end;$$;
revoke all on function public.handle_new_auth_user() from public,anon,authenticated;
commit;
