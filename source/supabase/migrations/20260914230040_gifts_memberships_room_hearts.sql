-- Apply after the 3.8.2 account-support migration. No existing prices or balances are changed.
begin;
insert into public.gift_catalog(sku,name,artwork_key,rarity,coin_price,diamond_yield) values
 ('morning_brew','Morning Brew','coffee','common',19,7),
 ('cuddle_bear','Cuddle Bear','teddy','rare',79,30),
 ('confetti_wish','Confetti Wish','fireworks','rare',149,56),
 ('violet_wings','Violet Wings','butterfly','epic',299,114),
 ('ice_diamond','Ice Diamond','diamond','epic',399,150),
 ('moon_rocket','Moon Rocket','rocket','epic',499,189),
 ('forever_ring','Forever Ring','ring','legendary',899,341),
 ('angel_wings','Angel Wings','wings','royal',1599,608),
 ('golden_phoenix','Golden Phoenix','phoenix','mythic',1999,760),
 ('ocean_royale','Ocean Royale','yacht','mythic',4999,1899)
on conflict(sku) do nothing;

-- Earned prestige must advance when a successful gift adds points.
create function private.sync_earned_aristocracy() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status_source='earned' then
  select max(t.tier) into new.tier from public.aristocracy_tiers t where t.required_points<=new.lifetime_points;
 end if;
 return new;
end;$$;
revoke all on function private.sync_earned_aristocracy() from public,anon,authenticated;
create trigger sync_earned_aristocracy before insert or update of lifetime_points on public.aristocracy_status for each row execute function private.sync_earned_aristocracy();
update public.aristocracy_status a set tier=(select max(t.tier) from public.aristocracy_tiers t where t.required_points<=a.lifetime_points) where a.status_source='earned';

create table public.membership_cosmetics (
 kind text not null check(kind in ('vip','aristocracy')),
 tier smallint not null check(tier between 1 and 8),
 cosmetic_id uuid not null references public.cosmetics(id) on delete cascade,
 primary key(kind,cosmetic_id)
);
alter table public.membership_cosmetics enable row level security;
grant select on public.membership_cosmetics to authenticated;
grant all on public.membership_cosmetics to service_role;
create policy membership_catalog_read on public.membership_cosmetics for select to authenticated using(true);
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select 'vip',vip_required,id from public.cosmetics where active and vip_required between 1 and 8;
insert into public.membership_cosmetics(kind,tier,cosmetic_id)
select 'aristocracy',m.tier,c.id from (values
 (2,'frame_aurora_pulse'),(3,'entrance_voltage'),(4,'bubble_royal_glass'),
 (5,'frame_royal_orbit'),(5,'entrance_astral_gate'),(6,'mic_royal_throne'),
 (7,'entrance_star_cruiser'),(8,'frame_sovereign'),(8,'entrance_sovereign_gate')
)m(tier,sku) join public.cosmetics c on c.sku=m.sku and c.active;

-- Free, explicit entitlement claim. Purchasing and the existing equip API are unchanged.
create function private.claim_membership_cosmetic(p_kind text,p_item uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); needed integer; actual integer:=0; deadline timestamptz; expiry timestamptz; c public.cosmetics%rowtype;
begin
 if p_kind not in ('vip','aristocracy') or p_kind is null then raise exception 'Choose a membership';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,41));
 select m.tier into needed from public.membership_cosmetics m where m.kind=p_kind and m.cosmetic_id=p_item;
 if not found then raise exception 'This item is not a membership reward';end if;
 select * into c from public.cosmetics where id=p_item and active for share;
 if not found then raise exception 'This reward is unavailable';end if;
 if exists(select 1 from public.profiles where id=u and (role in ('owner','super_admin','admin','official') or unlimited_system_spend)) then actual:=8;
 elsif p_kind='vip' then
  select tier,expires_at into actual,deadline from public.vip_memberships where user_id=u and (expires_at is null or expires_at>now());
 else select tier into actual from public.aristocracy_status where user_id=u;
 end if;
 if coalesce(actual,0)<needed then raise exception 'This reward requires % tier %',p_kind,needed;end if;
 if exists(select 1 from public.user_cosmetics where user_id=u and cosmetic_id=p_item and (expires_at is null or expires_at>now())) then return jsonb_build_object('ok',true,'alreadyOwned',true);end if;
 expiry:=case when c.duration_days is not null then now()+make_interval(days=>c.duration_days) else null end;
 if deadline is not null then expiry:=least(coalesce(expiry,deadline),deadline);end if;
 insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,equipped,source)
 values(u,p_item,expiry,false,p_kind||'_unlock')
 on conflict(user_id,cosmetic_id) do update set acquired_at=now(),expires_at=excluded.expires_at,equipped=false,source=excluded.source;
 return jsonb_build_object('ok',true,'expiresAt',expiry);
end;$$;
revoke all on function private.claim_membership_cosmetic(text,uuid) from public,anon;
grant execute on function private.claim_membership_cosmetic(text,uuid) to authenticated;
create function public.claim_membership_cosmetic(p_kind text,p_item uuid) returns jsonb language sql security invoker set search_path='' as $$select private.claim_membership_cosmetic(p_kind,p_item)$$;
revoke all on function public.claim_membership_cosmetic(text,uuid) from public,anon;
grant execute on function public.claim_membership_cosmetic(text,uuid) to authenticated;

create table private.room_heart_totals(room_id uuid primary key references public.rooms(id) on delete cascade,total bigint not null default 0 check(total>=0));
create table private.room_heart_limits(
 room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 minute_start timestamptz not null default now(),minute_count integer not null default 0,
 day_start date not null default (now() at time zone 'utc')::date,day_count integer not null default 0,
 last_at timestamptz,last_key uuid,request_keys uuid[] not null default '{}',primary key(room_id,user_id)
);
alter table private.room_heart_totals enable row level security;
alter table private.room_heart_limits enable row level security;
revoke all on private.room_heart_totals,private.room_heart_limits from public,anon,authenticated;
create index room_gift_playback on public.gift_receipts(room_id,created_at desc);

create function private.room_social(p_room uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; l private.room_heart_limits%rowtype; total bigint:=0; events jsonb:='[]';identities jsonb:='[]';key uuid; result_code text:='ok';stamp timestamptz:=clock_timestamp();
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>1024 then raise exception 'Invalid room action';end if;
 if p_action not in ('snapshot','heart') or p_action is null then raise exception 'Unknown room action';end if;
 select * into r from public.rooms where id=p_room and is_live;
 if not found or not exists(select 1 from public.room_members m where m.room_id=p_room and m.user_id=u and m.last_seen_at>now()-interval '90 seconds') then raise exception 'Join this live room first';end if;
 if exists(select 1 from public.room_bans b where b.room_id=p_room and b.user_id=u and (b.expires_at is null or b.expires_at>now())) then raise exception 'Room access unavailable';end if;
 if p_action='heart' then
  if exists(select 1 from public.room_live_settings where room_id=p_room and not allow_reactions) then raise exception 'Reactions are paused by the host';end if;
  key:=(p_payload->>'requestKey')::uuid;
  if key is null then raise exception 'A heart request key is required';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_room::text||u::text,73));
  insert into private.room_heart_limits(room_id,user_id) values(p_room,u) on conflict do nothing;
  select * into l from private.room_heart_limits where room_id=p_room and user_id=u for update;
  if key=any(l.request_keys) then result_code:='duplicate';
  else
   if l.minute_start<stamp-interval '1 minute' then l.minute_start:=stamp;l.minute_count:=0;end if;
   if l.day_start<>(stamp at time zone 'utc')::date then l.day_start:=(stamp at time zone 'utc')::date;l.day_count:=0;end if;
   if l.day_count>=500 then result_code:='daily_limit';
   elsif l.minute_count>=60 or l.last_at>stamp-interval '500 milliseconds' then result_code:='slow_down';
   else
    update private.room_heart_limits set minute_start=l.minute_start,minute_count=l.minute_count+1,day_start=l.day_start,day_count=l.day_count+1,last_at=stamp,last_key=key,request_keys=(array_prepend(key,l.request_keys))[1:512] where room_id=p_room and user_id=u;
    insert into private.room_heart_totals(room_id,total) values(p_room,1) on conflict(room_id) do update set total=private.room_heart_totals.total+1;
   end if;
  end if;
 end if;
 select coalesce(t.total,0) into total from private.room_heart_totals t where t.room_id=p_room;
 if p_action='snapshot' then
  if coalesce(p_payload->>'after','')<>'' then
   select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]'::jsonb) into events from (
    select g.id,g.quantity,g.system_spend as system,g.created_at,c.name as "giftName",c.artwork_key as artwork,s.display_name as sender,t.display_name as recipient
    from public.gift_receipts g join public.gift_catalog c on c.id=g.gift_id join public.profiles s on s.id=g.sender_id join public.profiles t on t.id=g.recipient_id
    where g.room_id=p_room and g.created_at>=greatest((p_payload->>'after')::timestamptz,stamp-interval '20 seconds') order by g.created_at desc,g.id desc limit 30
   ) x;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into identities from (
   select m.user_id,case when p.role='owner' then 8 else coalesce(v.tier,0) end as vip,case when p.role='owner' then 8 else coalesce(a.tier,0) end as aristocracy,at.name as "aristocracyName"
   from public.room_members m join public.profiles p on p.id=m.user_id
   left join public.vip_memberships v on v.user_id=m.user_id and (v.expires_at is null or v.expires_at>now())
   left join public.aristocracy_status a on a.user_id=m.user_id left join public.aristocracy_tiers at on at.tier=a.tier
   where m.room_id=p_room and m.last_seen_at>now()-interval '90 seconds' order by m.user_id limit 100
  )x;
 end if;
 return jsonb_build_object('total',coalesce(total,0),'code',result_code,'serverTime',stamp,'events',events,'identities',identities);
end;$$;
revoke all on function private.room_social(uuid,text,jsonb) from public,anon;
grant execute on function private.room_social(uuid,text,jsonb) to authenticated;
create function public.room_social(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_social(p_room,p_action,p_payload)$$;
revoke all on function public.room_social(uuid,text,jsonb) from public,anon;
grant execute on function public.room_social(uuid,text,jsonb) to authenticated;
commit;
