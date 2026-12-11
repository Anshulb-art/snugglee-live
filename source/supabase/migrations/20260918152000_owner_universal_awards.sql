begin;
create table if not exists private.owner_grants(request_id uuid primary key,owner_id uuid not null references public.profiles(id),recipient_id uuid not null references public.profiles(id),kind text not null,item_id uuid,amount bigint,track text,reason text not null,created_at timestamptz not null default now());
alter table private.owner_grants enable row level security;
revoke all on private.owner_grants from public,anon,authenticated;
create or replace function private.owner_grant(p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();target uuid;req uuid;item uuid;k text;why text;qty bigint;level_no integer;track_name text;label text;balance bigint;result jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 if p_action='catalog' then return jsonb_build_object('items',coalesce((select jsonb_agg(x order by x.kind,x.name) from(
  select id,name,sku,'badge'::text kind,'badge'::text type from public.badge_catalog where active
  union all select id,name,sku,'cosmetic',type::text from public.cosmetics where active)x),'[]'::jsonb));end if;
 if p_action<>'grant' then raise exception 'Unsupported owner award action';end if;
 target:=nullif(p_payload->>'userId','')::uuid;req:=nullif(p_payload->>'requestId','')::uuid;item:=nullif(p_payload->>'itemId','')::uuid;k:=p_payload->>'kind';why:=btrim(p_payload->>'reason');qty:=coalesce(nullif(p_payload->>'amount','')::bigint,0);level_no:=coalesce(nullif(p_payload->>'level','')::integer,0);track_name:=p_payload->>'track';
 if target is null or req is null or k not in('badge','cosmetic','coins','crystals','diamonds','vip','aristocracy','level') or why is null or length(why) not between 3 and 500 then raise exception 'Choose a recipient, award and reason';end if;
 if not exists(select 1 from public.profiles where id=target) then raise exception 'Recipient unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,61520));select to_jsonb(g) into result from private.owner_grants g where request_id=req;if result is not null then return result;end if;
 if k='badge' then
  select name into label from public.badge_catalog where id=item and active;if label is null then raise exception 'Badge unavailable';end if;
  insert into public.user_badges(user_id,badge_id,source,equipped) values(target,item,'owner_award',true) on conflict(user_id,badge_id) do update set equipped=true;
 elsif k='cosmetic' then
  select name into label from public.cosmetics where id=item and active;if label is null then raise exception 'Item unavailable';end if;
  insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,equipped,source) values(target,item,null,false,'owner_award') on conflict(user_id,cosmetic_id) do update set expires_at=null,source='owner_award';
 elsif k in('coins','crystals','diamonds') then
  if qty not between 1 and 1000000000 then raise exception 'Amount must be between 1 and 1,000,000,000';end if;
  insert into public.wallets(user_id) values(target) on conflict do nothing;
  if k='coins' then update public.wallets set coins=coins+qty,updated_at=now() where user_id=target returning coins into balance;
  elsif k='crystals' then update public.wallets set crystals=crystals+qty,updated_at=now() where user_id=target returning crystals into balance;
  else update public.wallets set diamonds=diamonds+qty,updated_at=now() where user_id=target returning diamonds into balance;end if;
  label:=qty||' '||k;insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata) values(target,k,qty,balance,why,'owner_award',req::text,jsonb_build_object('ownerId',u));
 elsif k='vip' then
  if qty not between 1 and 8 then raise exception 'VIP tier must be 1–8';end if;
  insert into public.vip_memberships(user_id,tier,lifetime_points,expires_at,status_source) values(target,qty,0,null,'owner_award') on conflict(user_id) do update set tier=excluded.tier,expires_at=null,status_source='owner_award',updated_at=now();label:='VIP '||qty;
 elsif k='aristocracy' then
  if qty not between 1 and 8 then raise exception 'Aristocracy tier must be 1–8';end if;
  insert into public.aristocracy_status(user_id,tier,lifetime_points,status_source) values(target,qty,0,'owner_award') on conflict(user_id) do update set tier=excluded.tier,status_source='owner_award',updated_at=now();label:='Aristocracy '||qty;
 else
  if track_name not in('user','host','gifter') or level_no not between 1 and 100 then raise exception 'Choose User, Host or Gifter level 1–100';end if;
  select required_points into qty from public.level_thresholds where track=track_name::public.level_track and level=level_no;if qty is null then raise exception 'Level threshold unavailable';end if;
  insert into public.level_progress(user_id) values(target) on conflict do nothing;
  if track_name='user' then update public.level_progress set user_points=qty,updated_at=now() where user_id=target;
  elsif track_name='host' then update public.level_progress set host_points=qty,updated_at=now() where user_id=target;
  else update public.level_progress set gifter_points=qty,updated_at=now() where user_id=target;end if;label:=initcap(track_name)||' level '||level_no;
 end if;
 insert into private.owner_grants(request_id,owner_id,recipient_id,kind,item_id,amount,track,reason) values(req,u,target,k,item,case when k='level' then level_no else qty end,track_name,why) returning to_jsonb(owner_grants) into result;
 perform private.snugglee_message(target,'owner_award','Congratulations! The Owner sent you a reward','You received '||label||'. '||why||case when k in('badge','cosmetic') then ' Open My Bag to view and equip it.' else '' end,jsonb_build_object('requestId',req,'kind',k,'itemId',item,'amount',case when k='level' then level_no else qty end,'track',track_name));
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_award','user',target::text,result);return result;
end;$$;
revoke all on function private.owner_grant(text,jsonb) from public,anon;grant execute on function private.owner_grant(text,jsonb) to authenticated;
create or replace function public.owner_grant(p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.owner_grant(p_action,p_payload);$$;
revoke all on function public.owner_grant(text,jsonb) from public,anon;grant execute on function public.owner_grant(text,jsonb) to authenticated;
commit;
